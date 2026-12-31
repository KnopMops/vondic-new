export type ButtonStyle = 'primary' | 'secondary' | 'success' | 'danger';

export interface InlineKeyboardButton {
  text: string;
  callback_data?: string;
  url?: string;
  style?: ButtonStyle;
}

export interface ReplyMarkup {
  inline?: InlineKeyboardButton[][];
  keyboard?: InlineKeyboardButton[][];
  keyboard_replace_input?: boolean;
  keyboard_remove?: boolean;
}

export interface ModalField {
  name: string;
  label: string;
  placeholder?: string;
}

export interface ModalDialog {
  id: string;
  title: string;
  submit_text?: string;
  fields: ModalField[];
}

export interface InlineQueryResultArticle {
  id: string;
  title: string;
  description?: string;
  message_text: string;
  thumb_url?: string;
}

export interface RawUpdate {
  update_id: number | string;
  kind: 'message' | 'callback_query' | 'modal_submit' | 'inline_query' | 'my_chat_member' | string;
  chat_id: string;
  from_user: string;
  payload: string;
  ts: number | string;
}

export interface BotContext {
  updateId: number;
  kind: RawUpdate['kind'];
  chatId: string;
  fromUser: string;
  text: string;
  data?: string;
  modalId?: string;
  modalValues?: Record<string, string>;
  queryId?: string;
  inlineQuery?: string;
  state: FSMContext;
  reply: (text: string, opts?: { replyMarkup?: ReplyMarkup; modal?: ModalDialog }) => Promise<unknown>;
  toast: (text: string, showAlert?: boolean) => Promise<unknown>;
  answerInline: (results: InlineQueryResultArticle[]) => Promise<unknown>;
}

export interface FSMContext {
  getState: () => Promise<string | null>;
  setState: (state: string | null) => Promise<void>;
  getData: () => Promise<Record<string, unknown>>;
  updateData: (patch: Record<string, unknown>) => Promise<Record<string, unknown>>;
  clear: () => Promise<void>;
}

export type MiddlewareFn = (ctx: BotContext, next: () => Promise<void>) => Promise<void>;
export type HandlerFn = (ctx: BotContext) => Promise<void> | void;
