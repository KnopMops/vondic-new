// Per-account local preferences for Pinned chats (up to 5), Muted chats/channels, and Manual Unread markers

const MAX_PINNED = 5;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, val: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

export function getPinnedIds(user: string): string[] {
  return readJson<string[]>(`vondic_pinned:${user}`, []);
}

export function togglePinnedId(user: string, id: string): { list: string[]; pinned: boolean; limitReached?: boolean } {
  const cur = getPinnedIds(user);
  if (cur.includes(id)) {
    const next = cur.filter((x) => x !== id);
    writeJson(`vondic_pinned:${user}`, next);
    return { list: next, pinned: false };
  }
  if (cur.length >= MAX_PINNED) {
    return { list: cur, pinned: false, limitReached: true };
  }
  const next = [id, ...cur];
  writeJson(`vondic_pinned:${user}`, next);
  return { list: next, pinned: true };
}

// value: timestamp ms until muted, or -1 for forever
export function getMutedMap(user: string): Record<string, number> {
  return readJson<Record<string, number>>(`vondic_muted:${user}`, {});
}

export function isItemMuted(mutedMap: Record<string, number>, id: string): boolean {
  const until = mutedMap[id];
  if (!until) return false;
  if (until === -1) return true;
  return until > Date.now();
}

export function setItemMute(user: string, id: string, mode: 'off' | '1h' | '8h' | 'forever'): Record<string, number> {
  const map = { ...getMutedMap(user) };
  if (mode === 'off') {
    delete map[id];
  } else if (mode === 'forever') {
    map[id] = -1;
  } else if (mode === '1h') {
    map[id] = Date.now() + 3600 * 1000;
  } else if (mode === '8h') {
    map[id] = Date.now() + 8 * 3600 * 1000;
  }
  writeJson(`vondic_muted:${user}`, map);
  return map;
}

export function getManualUnreadIds(user: string): string[] {
  return readJson<string[]>(`vondic_unread_mark:${user}`, []);
}

export function toggleManualUnreadId(user: string, id: string): { list: string[]; marked: boolean } {
  const cur = getManualUnreadIds(user);
  if (cur.includes(id)) {
    const next = cur.filter((x) => x !== id);
    writeJson(`vondic_unread_mark:${user}`, next);
    return { list: next, marked: false };
  }
  const next = [...cur, id];
  writeJson(`vondic_unread_mark:${user}`, next);
  return { list: next, marked: true };
}

export function clearManualUnreadId(user: string, id: string): string[] {
  const cur = getManualUnreadIds(user);
  if (!cur.includes(id)) return cur;
  const next = cur.filter((x) => x !== id);
  writeJson(`vondic_unread_mark:${user}`, next);
  return next;
}
