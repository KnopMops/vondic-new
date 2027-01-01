import {
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  Code2,
  Copy,
  Cpu,
  Globe,
  Layers,
  Megaphone,
  MessageCircle,
  Moon,
  Phone,
  Rocket,
  Search,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { VondicLogo } from '../components/VondicLogo';

interface CodeBlock {
  label?: string;
  code: string;
}

interface DocStep {
  title: string;
  text: string;
}

interface DocSection {
  id: string;
  group: 'Vondic' | 'Разработчикам' | 'VPHP & Инфраструктура';
  title: string;
  subtitle: string;
  icon: typeof Rocket;
  intro: string[];
  steps?: DocStep[];
  bullets?: { label: string; text: string }[];
  codeBlocks?: CodeBlock[];
  tip?: string;
}

const DOC_SECTIONS: DocSection[] = [
  {
    id: 'getting-started',
    group: 'Vondic',
    title: '1. Знакомство с Vondic и быстрый старт',
    subtitle: 'Как устроен мессенджер и как начать работу за 2 минуты',
    icon: Rocket,
    intro: [
      'Vondic — быстрый защищённый мессенджер с чистым интерфейсом (светлая и тёмная темы), личными и групповыми чатами, каналами, HD-звонками WebRTC, сквозным шифрованием E2EE, 24-часовыми историями, ботами, Public API v1 и десктопным приложением.',
      'Бэкенд Vondic написан на PHP 8.x и скомпилирован в одиночный нативный C++20 бинарник собственным компилятором VPHP v2.5.0 — с event-driven epoll/WSAPoll HTTP/1.1 + HTTP/2 (ALPN) сервером, Auto-TLS ACME v2, пулом PostgreSQL (TLS + SCRAM-SHA-256), пулом Redis 7 (TLS + pipelining), Gzip и WebSocket.',
    ],
    steps: [
      {
        title: 'Шаг 1. Регистрация аккаунта',
        text: 'Откройте https://vondic.ru/register, выберите уникальный @username, отображаемое имя, надёжный пароль и подтвердите согласие с Пользовательским соглашением и Политикой обработки ПДн.',
      },
      {
        title: 'Шаг 2. Обязательная защита аккаунта (/setup)',
        text: 'Сразу после регистрации система переведёт вас на шаг первичной настройки безопасности: привяжите действующий email (для обязательной 2FA-проверки при входе) и задайте облачный пароль. Этот шаг нельзя обойти — он защищает переписки от несанкционированного доступа.',
      },
      {
        title: 'Шаг 3. Установка на ПК или телефон',
        text: 'На Windows скачайте нативное Desktop-приложение (Tauri) с главной страницы. На Android (Chrome) выберите «Установить приложение», на iPhone (Safari, iOS 16.4+) нажмите «Поделиться → На экран „Домой“», затем включите Push-уведомления в Настройках.',
      },
      {
        title: 'Шаг 4. Настройка профиля и приватности',
        text: 'В разделе «Настройки → Профиль» загрузите аватар, заполните описание и выберите эмодзи-статус. В «Приватности» настройте видимость времени последнего входа, звонков, пересылки и чёрный список.',
      },
      {
        title: 'Шаг 5. Пригласите друзей',
        text: 'Откройте свой профиль или любой чат и нажмите иконку QR-кода — отправьте друзьям прямую ссылку https://vondic.ru/@ваш_ник или покажите QR-код с экрана.',
      },
    ],
    tip: 'В Vondic можно подключить до 5 аккаунтов одновременно и переключаться между ними в один клик без повторного ввода пароля.',
  },
  {
    id: 'chats-groups',
    group: 'Vondic',
    title: '2. Чаты, группы, архив и вложения',
    subtitle: 'Полный набор инструментов для повседневного и командного общения',
    icon: MessageCircle,
    intro: [
      'Интерфейс чатов Vondic спроектирован так, чтобы все привычные действия выполнялись за 1 клик или по правой кнопке мыши (ПКМ) / меню «⋯».',
    ],
    bullets: [
      { label: 'Закреплённые чаты (до 5 шт.)', text: 'ПКМ на чате → «Закрепить». Закреплённые диалоги всегда держатся вверху списка.' },
      { label: 'Архив чатов и каналов', text: 'Строка «Архив» расположена прямо над «Избранным». Скрывайте туда неактивные чаты, каналы и удалённые аккаунты через ПКМ или свайп влево.' },
      { label: 'Без звука (Mute)', text: 'Отключайте уведомления на 1 час, 8 часов или навсегда для любого чата или канала.' },
      { label: 'Пометить непрочитанным', text: 'Через ПКМ можно вернуть бейдж непрочитанного на любой чат, чтобы не забыть ответить позже.' },
      { label: 'Вкладки вложений', text: 'Кнопка папки в шапке чата или канала открывает окно «Медиа / Файлы / Ссылки / Голосовые» со всеми материалами переписки.' },
      { label: 'Избранное с напоминаниями', text: 'Используйте «Избранное» как личные заметки и ставьте напоминания на нужное время.' },
      { label: 'Медиа, ручная обрезка и лимит 10 МБ', text: 'Изображения автоматически сжимаются в WebP (с ручной обрезкой перед отправкой), видео — в WebM, поддерживаются фотоальбомы, голосовые и видеокружочки. Максимальный размер файла — 10 МБ; для более тяжёлых файлов Vondic сразу предлагает вставить ссылку на облако (Яндекс Диск / Google Диск).' },
      { label: 'Продуктивность', text: 'Быстрый поиск Ctrl+K, переход к дате (Date Jump календарь), облачные черновики, отложенная отправка, отправка без звука (ПКМ на кнопке отправки), оффлайн-очередь IndexedDB и экспорт истории в JSON/HTML.' },
    ],
  },
  {
    id: 'channels-stories',
    group: 'Vondic',
    title: '3. Каналы, истории, голосовые комнаты и /@username',
    subtitle: 'Публикация контента, рост аудитории и публичные веб-страницы',
    icon: Megaphone,
    intro: [
      'Каналы Vondic подходят для блогов, новостей, рабочих анонсов и закрытых сообществ. Каждый публичный канал и профиль автоматически получает красивую веб-страницу.',
    ],
    steps: [
      {
        title: 'Шаг 1. Создание канала',
        text: 'Нажмите «+» в списке чатов → «Создать канал», укажите название, уникальный @slug, описание и выберите тип: публичный (виден в поиске и по ссылке) или приватный (вход по заявке).',
      },
      {
        title: 'Шаг 2. Публикации, опросы и комментарии',
        text: 'Пишите посты, прикрепляйте фотоальбомы/файлы, создавайте опросы и викторины, планируйте отложенный выход постов и включайте комментарии для подписчиков.',
      },
      {
        title: 'Шаг 3. Публичная ссылка https://vondic.ru/@username',
        text: 'Любой пользователь, бот или публичный канал доступен по короткому адресу https://vondic.ru/@slug даже без входа в аккаунт: отображается аватар, описание, счётчик подписчиков, последние 5 постов канала, QR-код и кнопка «Открыть в Vondic».',
      },
      {
        title: 'Шаг 4. Истории и голосовые комнаты',
        text: 'Публикуйте 24-часовые истории (фото/видео/текст) и запускайте живые голосовые комнаты / аудиостримы для общения в реальном времени.',
      },
    ],
  },
  {
    id: 'calls-webrtc',
    group: 'Vondic',
    title: '4. HD-звонки WebRTC и LiveKit SFU',
    subtitle: 'Кристальный звук Opus 48 kHz, экран 1080p60 и запись звонков',
    icon: Phone,
    intro: [
      'Vondic поддерживает личные и групповые аудио/видеозвонки на базе WebRTC и SFU-сервера LiveKit.',
    ],
    bullets: [
      { label: 'Качество звука и видео', text: 'Кодек Opus 48 kHz с аппаратным шумоподавлением, веб-камера HD, демонстрация экрана до 1080p 60fps.' },
      { label: 'Приглашение участников в чат', text: 'При создании звонка можно одной кнопкой отправить приглашение прямо в нужный чат или группу.' },
      { label: 'Запись звонка в «Избранное»', text: 'Включите запись во время звонка — после завершения файл автоматически отправится в «Избранное» организатора.' },
      { label: 'Удобство в процессе', text: 'Выбор микрофона/камеры/динамиков, индивидуальная громкость собеседников, VAD-индикатор голоса, Push-to-Talk и сворачивание звонка в мини-окно (PiP), чтобы продолжать читать чаты.' },
    ],
  },
  {
    id: 'security-privacy',
    group: 'Vondic',
    title: '5. Безопасность, E2EE и модерация',
    subtitle: 'Как Vondic защищает аккаунты, медиафайлы и переписки',
    icon: ShieldCheck,
    intro: [
      'Безопасность заложена на уровне архитектуры Vondic и компилятора VPHP — от криптографии до строгой изоляции API.',
    ],
    bullets: [
      { label: 'Секретные чаты E2EE', text: 'Сквозное шифрование Web Crypto (ECDH P-256 + AES-256-GCM) с таймером самоуничтожения сообщений. Ключи хранятся только на устройствах участников.' },
      { label: 'Облачное шифрование VProto AEAD', text: 'Сообщения в облачных чатах дополнительно защищены на сервере (SHA-256 CTR + HMAC-SHA256).' },
      { label: 'Пароли и 2FA', text: 'Хэширование Argon2id, обязательная 2FA по email + облачный пароль на /setup, а также TOTP-приложения и Passkeys (WebAuthn).' },
      { label: 'Redis 7: быстрые сессии и защита от DoS/DDoS', text: 'Сессии кэшируются в Redis 7 с мгновенной проверкой и отзывом токенов. Распределённый per-IP rate limiting (HTTP 429) ограничивает попытки входа (15/мин), регистрации (5/мин), восстановления (6/мин), тикетов (10/мин) и общий API (180/мин).' },
      { label: 'Защита от XSS и SQL-инъекций', text: 'Строгая Content-Security-Policy (script-src \'self\') блокирует любые сторонние inline-скрипты; серверный xss_clean() экранирует HTML-ответы; все запросы к PostgreSQL идут строго через ORM и бинарные параметризованные запросы (0 сырых SQL-строк).' },
      { label: 'Защита медиафайлов', text: 'Все /media/* проверяют JWT + Site Gate в заголовках (никаких секретных токенов в URL).' },
      { label: 'Антиспам, жалобы и «Удалённый аккаунт»', text: 'Кнопка «Пожаловаться» в любом чате/канале отправляет тикет в модерацию. Администраторы могут переключаться в режим поддержки и блокировать нарушителей (пользователей, ботов, группы и каналы) с переводом в статус «Удалённый аккаунт».' },
      { label: 'Контроль данных', text: 'Полное удаление аккаунта в настройках, список активных сессий с IP/страной/браузером и открытые правовые документы на /documents.' },
    ],
  },
  {
    id: 'bots-sdk',
    group: 'Разработчикам',
    title: '6. Платформа ботов (@BotFather) и Bot SDK',
    subtitle: 'Создание ботов, inline-кнопок, клавиатур и Mini Apps за 5 минут',
    icon: Bot,
    intro: [
      'В Vondic встроена полноценная платформа ботов, совместимая по стилю разработки с Telegram (aiogram-подобный Python SDK и компилируемый VPHP SDK).',
    ],
    steps: [
      {
        title: 'Шаг 1. Создайте бота через @BotFather',
        text: 'Найдите @BotFather в поиске Vondic, отправьте команду /newbot, задайте имя и username (должен заканчиваться на bot) — вы получите уникальный Bot Token.',
      },
      {
        title: 'Шаг 2. Выберите способ получения обновлений',
        text: 'Используйте Long Polling (getUpdates) для быстрого запуска локально или настройте Webhook URL для продакшна.',
      },
      {
        title: 'Шаг 3. Подключите Python SDK или PHP SDK',
        text: 'Исходники SDK находятся в папке sdk/python/vondic_bot и sdk/php/vondic_bot.php. Поддерживаются inline-кнопки, нижняя клавиатура, callback-запросы и Bot Mini Apps (initData).',
      },
    ],
    codeBlocks: [
      {
        label: 'Python Bot SDK (sdk/python/examples/demo_bot.py)',
        code: `from vondic_bot import Bot, Dispatcher, InlineKeyboardMarkup, InlineKeyboardButton

bot = Bot(token="ВАШ_BOT_TOKEN", base_url="https://vondic.ru")
dp = Dispatcher(bot)

@dp.message(commands=["start"])
async def on_start(msg):
    kb = InlineKeyboardMarkup(inline_keyboard=[[
        InlineKeyboardButton(text="Открыть документацию", url="https://vondic.ru/docs"),
        InlineKeyboardButton(text="Проверить статус", callback_data="ping"),
    ]])
    await bot.send_message(msg.chat_id, "Привет! Я бот на Vondic Bot SDK.", reply_markup=kb)

dp.run_polling()`,
      },
    ],
  },
  {
    id: 'public-api',
    group: 'Разработчикам',
    title: '7. Public API v1 и OAuth 2.0',
    subtitle: 'Интеграция Vondic с внешними сайтами и сервисами',
    icon: Globe,
    intro: [
      'В разделе «Настройки → Разработчикам / OAuth» можно создать OAuth 2.0 приложение и получить персональный X-API-Key для работы с Public API v1.',
    ],
    bullets: [
      { label: 'GET /public/v1/status', text: 'Открытый мониторинг состояния API, PostgreSQL, WebSocket и аптайма (ключ не требуется).' },
      { label: 'GET /public/v1/profile?u=slug', text: 'Открытое получение публичного профиля пользователя, бота или канала (ключ не требуется).' },
      { label: 'POST /public/v1/auth/me', text: 'Проверка пользовательского токена внешним сайтом (требуется заголовок X-API-Key).' },
      { label: 'POST /public/v1/oauth/token & /userinfo', text: 'Авторизация «Войти через Vondic» по стандарту OAuth 2.0.' },
      { label: 'POST /public/v1/bot/getMe, getUpdates, sendMessage', text: 'Управление ботами через Public API.' },
    ],
    codeBlocks: [
      {
        label: 'Пример запроса статуса и профиля через curl',
        code: `curl -s https://vondic.ru/public/v1/status
curl -s "https://vondic.ru/public/v1/profile?u=BotFather"

# Запрос с персональным X-API-Key:
curl -X POST https://vondic.ru/public/v1/auth/me \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: YOUR_API_KEY" \\
  -d '{"token":"USER_JWT_TOKEN"}'`,
      },
    ],
  },
  {
    id: 'vphp-compiler',
    group: 'VPHP & Инфраструктура',
    title: '8. Компилятор VPHP v2.5.0 (vphpc)',
    subtitle: 'Нативный AOT-компилятор PHP 8.x → C++20 (epoll + HTTP/2 + Auto-TLS ACME v2 + ASan/TSan CI)',
    icon: Cpu,
    intro: [
      'VPHP (vphpc) — самостоятельный бесплатный компилятор на Rust, который транспилирует PHP 8.1–8.4 в чистый C++20 и собирает один исполняемый файл для Windows x64 или Linux x64 без PHP-FPM и Nginx.',
      'Исходный код компилятора находится в репозитории KnopMops/vphp-compilator, а базовые пакеты — в KnopMops/vphp-base-packages. В v2.5.0 добавлены нативный HTTP/2 (ALPN h2, RFC 7540 + HPACK), Auto-TLS ACME v2 (Let’s Encrypt с горячей перезагрузкой SSL_CTX), флаги --sanitize=address|thread и CI-прогоны ASan/UBSan + TSan + wrk.',
    ],
    steps: [
      {
        title: 'Шаг 1. Установите vphpc',
        text: 'Скачайте vphpc v2.5.0 из GitHub Releases (или соберите командой cargo build --release в KnopMops/vphp-compilator). Убедитесь, что в системе установлен g++ (C++20).',
      },
      {
        title: 'Шаг 2. Создайте проект из шаблона',
        text: 'Используйте один из 4 встроенных шаблонов: api (REST + Gzip + SSE + /metrics), crud (со встроенной SQLite/PDO БД), ws (HTTP + WebSocket) или cli (лёгкая нативная утилита).',
      },
      {
        title: 'Шаг 3. Подключите LSP в VS Code / Antigravity',
        text: 'Распакуйте vscode-vphp-v1.6.1.zip в ~/.vscode/extensions/vscode-vphp и перезагрузите редактор — встроенный сервер vphpc lsp даст живые диагностики за 2 мс, 180+ автодополнений, Hover, Go-to-Definition и форматирование.',
      },
      {
        title: 'Шаг 4. Проверяйте, тестируйте и собирайте',
        text: 'vphpc check проверяет весь проект за ~37 мс до запуска g++, vphpc test запускает нативные юнит-тесты test_*(), а vphpc build --prod собирает оптимизированный бинарник с Multi-TU кэшем и Precompiled Header (vphp_common.hpp.gch).',
      },
    ],
    codeBlocks: [
      {
        label: 'Основные команды CLI vphpc v2.4.0',
        code: `vphpc init my-api --template api     # REST API + epoll/WSAPoll + TLS + Gzip + /metrics
vphpc init my-crud --template crud   # Автономный CRUD на нативном libsqlite3 PDO
vphpc select                         # Интерактивный TUI выбор пакетов из vphp-base-packages
vphpc check                          # Мгновенная проверка типов и синтаксиса
vphpc test tests/                    # Запуск юнит-тестов test_*() в нативном коде
vphpc fmt index.php                  # Автоформатирование
vphpc lsp                            # Запуск встроенного Language Server (stdio)
vphpc watch                          # Горячая пересборка при сохранении .php
vphpc build --prod --argon2 --sqlite # Продакшн-сборка (-O3 + Multi-TU + Argon2id + SQLite3)`,
      },
    ],
    bullets: [
      { label: 'Синтаксис PHP 8.1–8.4', text: 'declare(strict_types=1), namespace/use + PSR-4 из composer.json, enum, match, readonly, constructor promotion, замыкания use (...), try/catch/finally, ?->, union/nullable типы.' },
      { label: 'Production-драйверы БД и кэша', text: 'PostgreSQL Wire v3 (TLS SSLRequest + SCRAM-SHA-256 + пул 16–64 слотов + Extended Query), Redis RESP2/RESP3 (пул 16–64 слотов + TLS rediss:// + pipelining), нативный libsqlite3 PDO (WAL, ACID, JOIN), HTTP/HTTPS клиент, Kafka, Native TLS SMTP, Argon2id/scrypt/AES-256-GCM.' },
      { label: 'Event-Driven HTTP/1.1 + HTTP/2 + Auto-TLS', text: 'epoll + eventfd на Linux (WSAPoll на Windows), нативный HTTP/2 (ALPN h2, HPACK + Huffman), Auto-TLS ACME v2 (Let’s Encrypt HTTP-01 + горячее обновление сертификата), HSTS, Gzip (до 18.5×), SSE, Prometheus /metrics, ASan/TSan + wrk в CI.' },
    ],
  },
  {
    id: 'vphp-framework',
    group: 'VPHP & Инфраструктура',
    title: '9. VPHP Framework v2.4 (Laravel / Symfony Style)',
    subtitle: 'Удобная разработка веб-сервисов и API на нативном PHP',
    icon: Layers,
    intro: [
      'VPHP Framework v2.4 (устанавливается через vphpc select из KnopMops/vphp-base-packages и используется в backend/lib/vphp_framework) даёт привычный синтаксис уровня Laravel/Symfony со 100% нативной компиляцией, поддержкой PG TLS/Pool и Redis TLS/Pool.',
    ],
    bullets: [
      { label: 'Параметризованный роутер (Router.php)', text: 'route_get($req, "/api/users/{id}"), route_post/put/patch/delete, route_param($req, $pattern, "id").' },
      { label: 'Валидатор (Validator.php)', text: 'validator_make($req->json()) → required, email, url, minLen, maxLen, intRange, inList, regex, errorResponse() (HTTP 422).' },
      { label: 'Пагинатор (Paginator.php)', text: 'paginate_from_request($req, 20, 100) → offset, perPage, wrapJson($itemsJson, $total).' },
      { label: 'Статус-ответы (Response.php)', text: 'res_ok(), res_created(), res_no_content(), res_bad_request(), res_unauthorized(), res_forbidden(), res_not_found(), res_unprocessable(), res_html(), res_sse(), res_stream().' },
      { label: 'Middleware, DI и Event Bus (Middleware.php)', text: 'mw_rate_limit_response(), container_set/get(), event_emit/last().' },
    ],
    codeBlocks: [
      {
        label: 'Пример REST-контроллера на VPHP Framework v2.0',
        code: `<?php
declare(strict_types=1);
require_once "framework/vphp.php";

function handle(string $method, string $path, string $body): string {
    $req = new Request($method, $path, $body);

    // Rate-limit защита: не более 60 запросов/мин на IP
    $limited = mw_rate_limit_response("api:" . $req->ip(), 60);
    if ($limited !== "") { return $limited; }

    // GET /api/users/42
    if (route_get($req, "/api/users/{id}")) {
        $id = route_param($req, "/api/users/{id}", "id");
        return res_ok(["id" => $id, "page" => $req->intInput("page", 1)]);
    }

    // POST /api/users с валидацией и событием
    if (route_post($req, "/api/users")) {
        $v = validator_make($req->json());
        $v->required("email");
        $v->email("email");
        $v->minLen("password", 8);
        if ($v->fails()) {
            return $v->errorResponse(); // HTTP 422 JSON
        }
        event_emit("user_created", json_encode(["email" => $req->input("email")]));
        return res_created(["status" => "ok"]);
    }

    return res_not_found("Маршрут не найден");
}`,
      },
    ],
  },
  {
    id: 'vphp-packages',
    group: 'VPHP & Инфраструктура',
    title: '10. Пакетный менеджер VPHP v2.4.0, Composer и создание библиотеки',
    subtitle: 'Установка VPHP/GitHub/Packagist пакетов, самообновление и публикация своей библиотеки',
    icon: Code2,
    intro: [
      'В бинарник vphpc v2.4.0 встроен собственный пакетный менеджер с интерактивным TUI (vphpc select из KnopMops/vphp-base-packages, включая vphp/framework, vphp/orm, vphp/auth, vphp/sqlite, vphp/redis), поддержкой GitHub и Composer/Packagist, а также самообновление vphpc update с проверкой SHA-256.',
      'Любой разработчик может подключить готовую библиотеку с Packagist или создать свою на PHP 8.x, выложить в GitHub и устанавливать одной командой.',
    ],
    steps: [
      {
        title: 'Шаг 1. Создайте репозиторий библиотеки',
        text: 'Создайте папку (например, my-vphp-lib) и положите в корень точку входа index.php (или vphp.php) с вашими функциями/классами. Рекомендуется добавить declare(strict_types=1); и файл README.md.',
      },
      {
        title: 'Шаг 2. Проверьте библиотеку компилятором и тестами',
        text: 'Напишите юнит-тесты test_*.php и прогоните vphpc check index.php и vphpc test tests/ — так вы гарантируете, что библиотека компилируется в C++20 без ошибок.',
      },
      {
        title: 'Шаг 3. Залейте библиотеку на GitHub',
        text: 'Опубликуйте код в публичный репозиторий на GitHub (например, github.com/username/my-vphp-lib). Никакой модерации не требуется — пакет уже готов к установке!',
      },
      {
        title: 'Шаг 4. Установите и подключите в любом проекте',
        text: 'Выполните vphpc add github:username/my-vphp-lib — пакет скачается в vphp_packages/username/my-vphp-lib, пропишется в [dependencies] файла vphp.cfg и зафиксируется с SHA-256 в vphp.lock. В PHP подключайте короткой строкой require_once "@username/my-vphp-lib";.',
      },
      {
        title: 'Шаг 5. (По желанию) Добавьте в официальный реестр',
        text: 'Откройте Pull Request в ветку vphp-compiler с добавлением вашего пакета в файл registry.json — после принятия он появится в vphpc search и будет ставиться коротким именем vphpc add vendor/pkg.',
      },
    ],
    codeBlocks: [
      {
        label: 'Пример своей библиотеки (index.php)',
        code: `<?php
declare(strict_types=1);

function slugify(string $text): string {
    $s = strtolower(trim($text));
    $s = preg_replace("/[^a-z0-9]+/", "-", $s);
    return trim($s);
}`,
      },
      {
        label: 'Установка и использование пакетов + автообновление',
        code: `# Поиск и установка официальных пакетов:
vphpc search
vphpc add vphp/framework
vphpc add vphp/mailer

# Установка своей библиотеки напрямую с GitHub:
vphpc add github:username/my-vphp-lib

# Прямая установка Composer-пакетов с Packagist (PSR-4 + AOT-аудит):
vphpc add composer:psr/log
vphpc add composer:firebase/php-jwt

# Подключение в PHP-коде:
# require_once "@vphp/framework";
# require_once "@username/my-vphp-lib";
# require_once "@psr/log";

# Восстановление всех зависимостей из vphp.cfg:
vphpc install
vphpc pkg list

# Обновление самого компилятора vphpc:
vphpc update`,
      },
    ],
    tip: 'При vphpc build компилятор автоматически проверяет наличие новой версии раз в 24 часа и предлагает обновиться. В Docker/CI проверка безопасно отключается флагом --no-update-check.',
  },
];

function CodeCard({ block, dark }: { block: CodeBlock; dark: boolean }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(block.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  }

  return (
    <div
      className={`overflow-hidden rounded-2xl border ${
        dark ? 'border-[#232E3C] bg-[#0E1621]' : 'border-[#E2E8F0] bg-[#0F172A] text-[#F1F5F9]'
      }`}
    >
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-[11px] text-[#94A3B8]">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Code2 className="h-3.5 w-3.5 text-[#38BDF8]" />
          <span>{block.label || 'Код'}</span>
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-[#CBD5E1] hover:bg-white/10"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copied ? 'Скопировано' : 'Копировать'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-4 text-[12.5px] leading-relaxed text-[#E2E8F0]">
        <code>{block.code}</code>
      </pre>
    </div>
  );
}

export function DocsPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [query, setQuery] = useState('');
  const [activeId, setActiveId] = useState<string>(DOC_SECTIONS[0].id);
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    localStorage.getItem('vondic_theme') === 'dark' || localStorage.getItem('vondic_theme') === 'midnight'
      ? 'dark'
      : 'light'
  );
  const dark = theme === 'dark';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DOC_SECTIONS;
    return DOC_SECTIONS.filter((s) => {
      const hay = [
        s.title,
        s.subtitle,
        ...s.intro,
        ...(s.steps || []).map((st) => `${st.title} ${st.text}`),
        ...(s.bullets || []).map((b) => `${b.label} ${b.text}`),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [query]);

  const current = filtered.find((s) => s.id === activeId) || filtered[0] || DOC_SECTIONS[0];
  const groups: DocSection['group'][] = ['Vondic', 'Разработчикам', 'VPHP & Инфраструктура'];

  function toggleTheme() {
    const next: 'light' | 'dark' = dark ? 'light' : 'dark';
    setTheme(next);
    localStorage.setItem('vondic_theme', next);
  }

  return (
    <div className={`min-h-screen transition-colors ${dark ? 'bg-[#17212B] text-[#F5F7FA]' : 'bg-[#FFFFFF] text-[#222222]'}`}>
      <header className={`sticky top-0 z-30 border-b backdrop-blur-md ${dark ? 'border-[#232E3C] bg-[#17212B]/90' : 'border-[#EAECEF] bg-white/90'}`}>
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className={`inline-flex items-center gap-1.5 text-sm font-medium ${dark ? 'text-[#2AABEE]' : 'text-[#0088CC]'}`}
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">На главную</span>
            </button>
            <span className="opacity-30">|</span>
            <div className="flex items-center gap-2">
              <VondicLogo size={24} />
              <span className="text-sm font-semibold">Документация Vondic &amp; VPHP</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative hidden sm:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 opacity-50" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Поиск по гайдам..."
                className={`w-52 rounded-full border py-1.5 pl-8 pr-3 text-xs focus:outline-none ${
                  dark
                    ? 'border-[#2E3C4E] bg-[#0E1621] text-white placeholder-[#6B7E91] focus:border-[#2AABEE]'
                    : 'border-[#DCE1E8] bg-[#F8FAFC] text-[#222222] placeholder-[#94A3B8] focus:border-[#0088CC]'
                }`}
              />
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/web')}
              className="rounded-full bg-[#0088CC] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0077B5]"
            >
              Открыть Vondic
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Переключить тему"
              className={`flex h-8 w-8 items-center justify-center rounded-full ${
                dark ? 'text-[#8B9EB0] hover:bg-[#232E3C]' : 'text-[#6B7685] hover:bg-[#F2F4F7]'
              }`}
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[260px_1fr]">
        {/* Sidebar Navigation */}
        <aside className="space-y-5 lg:sticky lg:top-20 lg:self-start">
          <div className="relative sm:hidden">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 opacity-50" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск по документации..."
              className={`w-full rounded-xl border py-2 pl-8 pr-3 text-xs focus:outline-none ${
                dark
                  ? 'border-[#2E3C4E] bg-[#0E1621] text-white placeholder-[#6B7E91]'
                  : 'border-[#DCE1E8] bg-[#F8FAFC] text-[#222222] placeholder-[#94A3B8]'
              }`}
            />
          </div>

          {groups.map((grp) => {
            const items = filtered.filter((s) => s.group === grp);
            if (items.length === 0) return null;
            return (
              <div key={grp}>
                <div className={`mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider ${dark ? 'text-[#6B7E91]' : 'text-[#8C8C8C]'}`}>
                  {grp}
                </div>
                <nav className="space-y-1">
                  {items.map((sec) => {
                    const active = current.id === sec.id;
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => {
                          setActiveId(sec.id);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[13px] transition-colors ${
                          active
                            ? 'bg-[#0088CC] font-medium text-white'
                            : dark
                              ? 'text-[#B8C7D6] hover:bg-[#1F2C39] hover:text-white'
                              : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                        }`}
                      >
                        <sec.icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{sec.title}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>
            );
          })}

          <div className={`rounded-2xl border p-3.5 text-xs ${dark ? 'border-[#232E3C] bg-[#1F2C39]/50' : 'border-[#EAECEF] bg-[#F8FAFC]'}`}>
            <div className="mb-1.5 flex items-center gap-1.5 font-semibold">
              <BookOpen className="h-3.5 w-3.5 text-[#2AABEE]" />
              <span>Быстрые ссылки</span>
            </div>
            <div className="flex flex-col gap-1.5 text-[12px]">
              <button type="button" onClick={() => onNavigate('/status')} className="text-left text-[#2AABEE] hover:underline">
                Статус сервисов (/status)
              </button>
              <button type="button" onClick={() => onNavigate('/documents')} className="text-left text-[#2AABEE] hover:underline">
                Правовые документы (/documents)
              </button>
              <button type="button" onClick={() => onNavigate('/support')} className="text-left text-[#2AABEE] hover:underline">
                Служба поддержки (/support)
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <article className="min-w-0 space-y-6">
          <div className={`rounded-3xl border p-6 sm:p-8 ${dark ? 'border-[#232E3C] bg-[#1F2C39]/50' : 'border-[#EAECEF] bg-[#F8FAFC]'}`}>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-[#0088CC]/15 px-3 py-1 text-xs font-semibold text-[#2AABEE]">
              <current.icon className="h-3.5 w-3.5" />
              <span>{current.group}</span>
            </div>
            <h1 className="text-2xl font-bold sm:text-3xl">{current.title}</h1>
            <p className={`mt-2 text-sm ${dark ? 'text-[#8B9EB0]' : 'text-[#64748B]'}`}>{current.subtitle}</p>
            <div className={`mt-4 space-y-2.5 text-[14.5px] leading-relaxed ${dark ? 'text-[#D1DCE7]' : 'text-[#334155]'}`}>
              {current.intro.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          </div>

          {current.steps && current.steps.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-lg font-semibold">Пошаговое руководство</h2>
              <div className="space-y-3">
                {current.steps.map((st, idx) => (
                  <div
                    key={st.title}
                    className={`flex gap-3.5 rounded-2xl border p-4 ${
                      dark ? 'border-[#232E3C] bg-[#1F2C39]/40' : 'border-[#EAECEF] bg-white'
                    }`}
                  >
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0088CC] text-xs font-bold text-white">
                      {idx + 1}
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold">{st.title}</h3>
                      <p className={`mt-1 text-[13.5px] leading-relaxed ${dark ? 'text-[#B8C7D6]' : 'text-[#475569]'}`}>
                        {st.text}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {current.bullets && current.bullets.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-lg font-semibold">Ключевые возможности и детали</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {current.bullets.map((b) => (
                  <div
                    key={b.label}
                    className={`rounded-2xl border p-4 ${
                      dark ? 'border-[#232E3C] bg-[#1F2C39]/40' : 'border-[#EAECEF] bg-white'
                    }`}
                  >
                    <div className={`text-sm font-semibold ${dark ? 'text-[#2AABEE]' : 'text-[#0088CC]'}`}>{b.label}</div>
                    <p className={`mt-1 text-[13px] leading-relaxed ${dark ? 'text-[#B8C7D6]' : 'text-[#475569]'}`}>
                      {b.text}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {current.codeBlocks && current.codeBlocks.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-lg font-semibold">Примеры кода и команд</h2>
              <div className="space-y-4">
                {current.codeBlocks.map((cb, idx) => (
                  <CodeCard key={idx} block={cb} dark={dark} />
                ))}
              </div>
            </section>
          )}

          {current.tip && (
            <div className="rounded-2xl border border-[#2AABEE]/30 bg-[#2AABEE]/10 px-4 py-3 text-[13px] leading-relaxed text-[#2AABEE]">
              <strong>Совет:</strong> {current.tip}
            </div>
          )}

          {/* Prev / Next Section Navigation */}
          {(() => {
            const idx = DOC_SECTIONS.findIndex((s) => s.id === current.id);
            const prev = idx > 0 ? DOC_SECTIONS[idx - 1] : null;
            const next = idx >= 0 && idx + 1 < DOC_SECTIONS.length ? DOC_SECTIONS[idx + 1] : null;
            return (
              <div className={`flex flex-wrap items-center justify-between gap-3 border-t pt-6 ${dark ? 'border-[#232E3C]' : 'border-[#EAECEF]'}`}>
                {prev ? (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveId(prev.id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`rounded-xl border px-4 py-2.5 text-left text-xs ${
                      dark ? 'border-[#2E3C4E] hover:bg-[#1F2C39]' : 'border-[#DCE1E8] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="opacity-60">← Предыдущий раздел</div>
                    <div className="mt-0.5 font-semibold">{prev.title}</div>
                  </button>
                ) : (
                  <div />
                )}
                {next && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveId(next.id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`rounded-xl border px-4 py-2.5 text-right text-xs ${
                      dark ? 'border-[#2E3C4E] hover:bg-[#1F2C39]' : 'border-[#DCE1E8] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="opacity-60">Следующий раздел →</div>
                    <div className="mt-0.5 font-semibold">{next.title}</div>
                  </button>
                )}
              </div>
            );
          })()}
        </article>
      </div>
    </div>
  );
}
