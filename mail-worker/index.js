'use strict';

const fs = require('fs');
const path = require('path');
const { Kafka, logLevel, Partitioners } = require('kafkajs');
const nodemailer = require('nodemailer');

// Для локального запуска вне Docker: подхватываем ../.env, если переменные не заданы окружением
function loadDotenvFallback() {
  const candidates = [
    path.resolve(__dirname, '.env'),
    path.resolve(__dirname, '..', '.env'),
  ];
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
    for (const line of raw.split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      const eq = t.indexOf('=');
      if (eq === -1) continue;
      const key = t.slice(0, eq).trim();
      let val = t.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key] && val !== '') {
        process.env[key] = val;
      }
    }
    break;
  }
}

loadDotenvFallback();

const BROKERS = (process.env.KAFKA_BROKERS || 'kafka:9092')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const MAIL_TOPIC = process.env.MAIL_TOPIC || 'vondic.mail';
const DLQ_TOPIC = process.env.MAIL_DLQ_TOPIC || 'vondic.mail.dlq';
const GROUP_ID = process.env.KAFKA_MAIL_GROUP || 'vondic-mail-workers';
const MAX_RETRIES = Number(process.env.MAIL_MAX_RETRIES || '3');

const SMTP_HOST = (process.env.SMTP_HOST || '').trim();
const SMTP_PORT = Number(process.env.SMTP_PORT || '465');
const SMTP_SECURE_RAW = (process.env.SMTP_SECURE || 'ssl').trim().toLowerCase();
const SMTP_USER = (process.env.SMTP_USER || '').trim();
const SMTP_PASS = (process.env.SMTP_PASS || '').trim();
const SMTP_FROM = (process.env.SMTP_FROM || SMTP_USER).trim();

function ts() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

function log(level, msg) {
  const line = `[${ts()}] [${level}] [mail-worker] ${msg}`;
  if (level === 'ERROR') console.error(line);
  else console.log(line);
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function createTransporter(portOverride) {
  const port = portOverride || SMTP_PORT;
  const secure = port === 465 || (SMTP_SECURE_RAW === 'ssl' && port !== 587 && port !== 2525);
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
}

async function deliverWithRetries(job) {
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    throw new Error('SMTP не настроен (проверьте SMTP_HOST, SMTP_USER, SMTP_PASS в .env)');
  }

  const mailOptions = {
    from: `Vondic <${SMTP_FROM}>`,
    to: job.to,
    subject: job.subject,
    text: job.body,
  };

  let lastErr = null;
  const backoffs = [2000, 6000, 15000];

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const transporter = createTransporter();
      const info = await transporter.sendMail(mailOptions);
      return info;
    } catch (err) {
      lastErr = err;
      // Резервная попытка через STARTTLS :587 при недоступности :465
      if (SMTP_PORT === 465 && attempt === 1) {
        log('WARN', `Порт 465 недоступен (${err.message}), пробую STARTTLS :587...`);
        try {
          const fallback = createTransporter(587);
          const info = await fallback.sendMail(mailOptions);
          return info;
        } catch (err587) {
          lastErr = err587;
        }
      }
      log('WARN', `Ошибка SMTP (попытка ${attempt}/${MAX_RETRIES}) для ${job.to}: ${lastErr.message}`);
      if (attempt < MAX_RETRIES) {
        await sleep(backoffs[Math.min(attempt - 1, backoffs.length - 1)]);
      }
    }
  }
  throw lastErr || new Error('Неизвестная ошибка SMTP');
}

async function main() {
  log('INFO', `Старт воркера: brokers=${BROKERS.join(',')} topic=${MAIL_TOPIC} group=${GROUP_ID}`);

  const kafka = new Kafka({
    clientId: 'vondic-mail-worker',
    brokers: BROKERS,
    logLevel: logLevel.WARN,
    retry: {
      initialRetryTime: 500,
      retries: 15,
    },
  });

  const admin = kafka.admin();
  const producer = kafka.producer({ createPartitioner: Partitioners.DefaultPartitioner });
  const consumer = kafka.consumer({ groupId: GROUP_ID });

  // Убеждаемся, что недостающие топики созданы до подписки
  await admin.connect();
  try {
    const existing = new Set(await admin.listTopics());
    const toCreate = [MAIL_TOPIC, DLQ_TOPIC]
      .filter((t) => !existing.has(t))
      .map((t) => ({ topic: t, numPartitions: 1, replicationFactor: 1 }));
    if (toCreate.length > 0) {
      await admin.createTopics({ waitForLeaders: true, topics: toCreate });
    }
  } catch (e) {
    // ignore
  } finally {
    await admin.disconnect();
  }

  await producer.connect();
  await consumer.connect();
  await consumer.subscribe({ topic: MAIL_TOPIC, fromBeginning: true });

  log('INFO', `Подключено к Kafka -> слушаю топик ${MAIL_TOPIC} (DLQ: ${DLQ_TOPIC})`);

  await consumer.run({
    eachMessage: async ({ partition, message }) => {
      const offset = message.offset;
      const raw = message.value ? message.value.toString('utf8') : '';
      if (!raw) return;

      let job;
      try {
        job = JSON.parse(raw);
      } catch (e) {
        log('ERROR', `Битый JSON в ${MAIL_TOPIC} (p=${partition}, offset=${offset}): ${e.message}`);
        return;
      }

      if (!job.to || !job.subject || typeof job.body !== 'string' || job.body.trim() === '') {
        log('WARN', `Пропуск устаревшего события без body (offset=${offset}, to=${job.to || '?'})`);
        return;
      }

      // Не отправляем слишком старые коды (> 15 минут), если воркер долго лежал
      if (job.ts && Date.now() - Number(job.ts) > 15 * 60 * 1000) {
        log('WARN', `Пропуск просроченной задачи (>15 мин, offset=${offset}, id=${job.id || '-'}) -> ${job.to}`);
        return;
      }

      log('INFO', `Получено из Kafka (offset=${offset}, id=${job.id || '-'}) -> ${job.to} | ${job.subject}`);
      try {
        const info = await deliverWithRetries(job);
        log('INFO', `Письмо доставлено через Kafka -> SMTP: ${job.to} (messageId=${info.messageId || 'ok'})`);
      } catch (err) {
        log('ERROR', `Не удалось доставить письмо ${job.to} после ${MAX_RETRIES} попыток: ${err.message} -> отправка в DLQ (${DLQ_TOPIC})`);
        try {
          await producer.send({
            topic: DLQ_TOPIC,
            messages: [
              {
                key: job.to,
                value: JSON.stringify({
                  ...job,
                  failed_at: Date.now(),
                  error: err.message,
                }),
              },
            ],
          });
        } catch (dlqErr) {
          log('ERROR', `Не удалось записать в DLQ: ${dlqErr.message}`);
        }
      }
    },
  });

  const shutdown = async () => {
    log('INFO', 'Остановка mail-worker...');
    try { await consumer.disconnect(); } catch {}
    try { await producer.disconnect(); } catch {}
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  log('ERROR', `Критическая ошибка запуска: ${err.message}`);
  process.exit(1);
});
