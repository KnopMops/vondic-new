import { VondicBot } from '../src/index.js';

const bot = new VondicBot(
  process.env.VONDIC_BOT_TOKEN ?? 'PASTE_YOUR_VBOT_TOKEN_HERE',
  process.env.VONDIC_API_URL ?? 'http://127.0.0.1:8080'
);

bot.use(async (ctx, next) => {
  console.log(`[mw] ${ctx.kind} from @${ctx.fromUser} in ${ctx.chatId}`);
  await next();
});

bot.command('start', async (ctx) => {
  await ctx.reply(`Привет, @${ctx.fromUser}! Я бот на TypeScript SDK (@vondic/bot-sdk).`, {
    replyMarkup: {
      inline: [
        [
          { text: '🔔 Toast', callback_data: 'ping', style: 'success' },
          { text: '📝 Анкета FSM', callback_data: 'fsm_start', style: 'primary' },
        ],
      ],
    },
  });
});

bot.onCallback('ping', async (ctx) => {
  await ctx.toast('✅ Pong от TypeScript-бота!');
});

bot.onCallback('fsm_start', async (ctx) => {
  await ctx.state.setState('ask_city');
  await ctx.toast('Анкета запущена');
  await ctx.reply('Из какого вы города?');
});

bot.onState('ask_city', async (ctx) => {
  await ctx.state.clear();
  await ctx.reply(`Отлично, город «${ctx.text}» сохранён!`);
});

bot.onInlineQuery(async (ctx) => {
  const q = ctx.inlineQuery || 'Vondic';
  await ctx.answerInline([
    {
      id: 'ts_1',
      title: `Отправить: ${q}`,
      description: 'Inline-результат от TypeScript-бота',
      message_text: `🚀 ${q}`,
    },
  ]);
});

bot.startPolling();
