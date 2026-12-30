/**
 * Lightweight local offline/weak-network cache + outbox queue so Vondic
 * always loads chats & messages even on slow 2G/EDGE connections and flushes
 * queued outgoing messages automatically once connectivity recovers.
 */

export interface QueuedOutboxMessage {
  tempId: string;
  chatId: string;
  text: string;
  replyToId?: string;
  replyAuthor?: string;
  replyPreview?: string;
  ts: number;
}

function key(username: string, suffix: string): string {
  return `vondic_cache_v1_${username}_${suffix}`;
}

export function cacheSaveJson(username: string, suffix: string, data: unknown): void {
  if (!username) return;
  try {
    localStorage.setItem(key(username, suffix), JSON.stringify(data));
  } catch {
    // quota exceeded — ignore safely
  }
}

export function cacheReadJson<T>(username: string, suffix: string, fallback: T): T {
  if (!username) return fallback;
  try {
    const raw = localStorage.getItem(key(username, suffix));
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function cacheSaveChatMessages(username: string, chatId: string, messages: unknown[]): void {
  if (!username || !chatId) return;
  cacheSaveJson(username, `msgs_${chatId}`, messages.slice(-60));
}

export function cacheReadChatMessages<T>(username: string, chatId: string): T[] {
  if (!username || !chatId) return [];
  return cacheReadJson<T[]>(username, `msgs_${chatId}`, []);
}

export function readOutbox(username: string): QueuedOutboxMessage[] {
  return cacheReadJson<QueuedOutboxMessage[]>(username, 'outbox', []);
}

export function enqueueOutboxMessage(username: string, msg: QueuedOutboxMessage): QueuedOutboxMessage[] {
  const cur = readOutbox(username);
  const next = [...cur.filter((x) => x.tempId !== msg.tempId), msg];
  cacheSaveJson(username, 'outbox', next);
  return next;
}

export function removeOutboxMessage(username: string, tempId: string): QueuedOutboxMessage[] {
  const next = readOutbox(username).filter((x) => x.tempId !== tempId);
  cacheSaveJson(username, 'outbox', next);
  return next;
}
