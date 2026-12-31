import { MemoryStorage } from './fsm.js';
import type {
  BotContext,
  HandlerFn,
  InlineQueryResultArticle,
  MiddlewareFn,
  ModalDialog,
  RawUpdate,
  ReplyMarkup,
} from './types.js';

interface RegisteredHandler {
  kind: RawUpdate['kind'] | '*';
  predicate: (ctx: BotContext, currentState: string | null) => boolean;
  fn: HandlerFn;
}

export class VondicBot {
  public readonly token: string;
  public readonly apiUrl: string;
  public readonly storage: MemoryStorage;
  private middlewares: MiddlewareFn[] = [];
  private handlers: RegisteredHandler[] = [];
  private running = false;

  constructor(token: string, apiUrl = 'http://127.0.0.1:8080', storage?: MemoryStorage) {
    this.token = token;
    this.apiUrl = apiUrl.replace(/\/+$/, '');
    this.storage = storage ?? new MemoryStorage();
  }

  private async request<T = Record<string, unknown>>(path: string, body: Record<string, unknown> = {}): Promise<T> {
    const res = await fetch(`${this.apiUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: this.token, ...body }),
    });
    const text = await res.text();
    return (text ? JSON.parse(text) : {}) as T;
  }

  getMe() {
    return this.request('/bot/getMe');
  }

  async getUpdates(offset = 0): Promise<RawUpdate[]> {
    const res = await this.request<RawUpdate[] | Record<string, unknown>>('/bot/getUpdates', {
      offset: String(offset),
    });
    return Array.isArray(res) ? res : [];
  }

  sendMessage(chatId: string, text: string, opts?: { replyMarkup?: ReplyMarkup; modal?: ModalDialog }) {
    const ui: Record<string, unknown> = {};
    if (opts?.replyMarkup) Object.assign(ui, opts.replyMarkup);
    if (opts?.modal) ui.modal = opts.modal;
    const finalText = Object.keys(ui).length > 0 ? `${text}\n[bot_ui:${JSON.stringify(ui)}]` : text;
    return this.request('/bot/sendMessage', { chat_id: chatId, text: finalText });
  }

  editMessage(chatId: string, messageId: string, text: string) {
    return this.request('/bot/editMessage', { chat_id: chatId, message_id: messageId, text });
  }

  deleteMessage(chatId: string, messageId: string) {
    return this.request('/bot/deleteMessage', { chat_id: chatId, message_id: messageId });
  }

  answerCallbackQuery(chatId: string, toUser: string, text: string, showAlert = false) {
    return this.request('/bot/answerCallbackQuery', {
      chat_id: chatId,
      to_user: toUser,
      text,
      show_alert: showAlert ? 'true' : 'false',
    });
  }

  setWebhook(url: string, secret = '') {
    return this.request('/bot/setWebhook', { url, secret });
  }

  deleteWebhook() {
    return this.request('/bot/deleteWebhook');
  }

  getWebhookInfo() {
    return this.request('/bot/getWebhookInfo');
  }

  sendPhoto(chatId: string, photoUrl: string, caption = '') {
    return this.request('/bot/sendPhoto', { chat_id: chatId, photo_url: photoUrl, caption });
  }

  sendDocument(chatId: string, documentUrl: string, filename = 'document', caption = '') {
    return this.request('/bot/sendDocument', { chat_id: chatId, document_url: documentUrl, filename, caption });
  }

  sendVoice(chatId: string, voiceUrl: string, duration = '0:05', caption = '') {
    return this.request('/bot/sendVoice', { chat_id: chatId, voice_url: voiceUrl, duration, caption });
  }

  sendPoll(chatId: string, question: string, options: string[], isQuiz = false, correctIdx = -1) {
    return this.request('/bot/sendPoll', {
      chat_id: chatId,
      question,
      options_json: JSON.stringify(options),
      is_quiz: isQuiz ? 'true' : 'false',
      correct_idx: String(correctIdx),
    });
  }

  sendChannelPost(channelSlug: string, text: string) {
    return this.request('/bot/sendChannelPost', { channel_slug: channelSlug, text });
  }

  answerInlineQuery(queryId: string, results: InlineQueryResultArticle[]) {
    return this.request('/bot/answerInlineQuery', {
      query_id: queryId,
      results_json: JSON.stringify(results),
    });
  }

  kickMember(chatId: string, username: string) {
    return this.request('/bot/kickMember', { chat_id: chatId, username });
  }

  static async verifyWebhook(updateJson: string, secret: string, signature: string): Promise<boolean> {
    const data = new TextEncoder().encode(`${updateJson}:${secret}`);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
    const expected = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return expected === signature;
  }

  use(mw: MiddlewareFn): this {
    this.middlewares.push(mw);
    return this;
  }

  command(name: string, fn: HandlerFn): this {
    const clean = name.replace(/^\//, '');
    this.handlers.push({
      kind: 'message',
      predicate: (ctx) => ctx.text === `/${clean}` || ctx.text.startsWith(`/${clean} `),
      fn,
    });
    return this;
  }

  onMessage(predicateOrFn: HandlerFn | ((ctx: BotContext, state: string | null) => boolean), fn?: HandlerFn): this {
    if (fn) {
      this.handlers.push({
        kind: 'message',
        predicate: predicateOrFn as (ctx: BotContext, state: string | null) => boolean,
        fn,
      });
    } else {
      this.handlers.push({
        kind: 'message',
        predicate: () => true,
        fn: predicateOrFn as HandlerFn,
      });
    }
    return this;
  }

  onState(stateName: string, fn: HandlerFn): this {
    this.handlers.push({
      kind: 'message',
      predicate: (_ctx, st) => st === stateName,
      fn,
    });
    return this;
  }

  onCallback(dataOrPredicate: string | ((data: string) => boolean), fn: HandlerFn): this {
    this.handlers.push({
      kind: 'callback_query',
      predicate: (ctx) =>
        typeof dataOrPredicate === 'string' ? ctx.data === dataOrPredicate : dataOrPredicate(ctx.data ?? ''),
      fn,
    });
    return this;
  }

  onModal(modalId: string, fn: HandlerFn): this {
    this.handlers.push({
      kind: 'modal_submit',
      predicate: (ctx) => ctx.modalId === modalId,
      fn,
    });
    return this;
  }

  onInlineQuery(fn: HandlerFn): this {
    this.handlers.push({
      kind: 'inline_query',
      predicate: () => true,
      fn,
    });
    return this;
  }

  async handleUpdate(raw: RawUpdate): Promise<void> {
    const state = this.storage.createContext(raw.chat_id, raw.from_user);
    const currentState = await state.getState();

    let modalId: string | undefined;
    let modalValues: Record<string, string> | undefined;
    let queryId: string | undefined;
    let inlineQuery: string | undefined;

    if (raw.kind === 'modal_submit') {
      try {
        const parsed = JSON.parse(raw.payload);
        modalId = String(parsed.modal_id ?? '');
        modalValues = parsed.values ?? {};
      } catch {
        // ignore malformed modal payload
      }
    } else if (raw.kind === 'inline_query') {
      try {
        const parsed = JSON.parse(raw.payload);
        queryId = String(parsed.query_id ?? '');
        inlineQuery = String(parsed.query ?? '');
      } catch {
        // ignore malformed inline payload
      }
    }

    const ctx: BotContext = {
      updateId: Number(raw.update_id) || 0,
      kind: raw.kind,
      chatId: raw.chat_id,
      fromUser: raw.from_user,
      text: raw.kind === 'message' ? raw.payload : '',
      data: raw.kind === 'callback_query' ? raw.payload : undefined,
      modalId,
      modalValues,
      queryId,
      inlineQuery,
      state,
      reply: (text, opts) => this.sendMessage(raw.chat_id, text, opts),
      toast: (text, showAlert = false) => this.answerCallbackQuery(raw.chat_id, raw.from_user, text, showAlert),
      answerInline: (results) => this.answerInlineQuery(queryId ?? '', results),
    };

    const match = this.handlers.find(
      (h) => (h.kind === '*' || h.kind === raw.kind) && h.predicate(ctx, currentState)
    );
    if (!match) return;

    let idx = 0;
    const runNext = async (): Promise<void> => {
      if (idx < this.middlewares.length) {
        const mw = this.middlewares[idx++];
        await mw(ctx, runNext);
      } else {
        await match.fn(ctx);
      }
    };
    await runNext();
  }

  async startPolling(intervalMs = 800): Promise<void> {
    this.running = true;
    const me = await this.getMe();
    console.log(`[vondic-ts-bot] Бот @${me.username ?? '?'} запущен (TS SDK v2)`);
    let offset = 0;
    while (this.running) {
      try {
        const updates = await this.getUpdates(offset);
        for (const u of updates) {
          const uid = Number(u.update_id) || 0;
          if (uid > offset) offset = uid;
          await this.handleUpdate(u);
        }
      } catch (err) {
        console.error('[vondic-ts-bot] Ошибка polling:', err);
      }
      await new Promise((r) => setTimeout(r, intervalMs));
    }
  }

  stop(): void {
    this.running = false;
  }
}
