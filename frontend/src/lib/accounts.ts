import { cleanupStalePushIfLoggedOut, syncSwAuthState } from './push';

export interface VondicAccount {
  id: string;
  username: string;
  token: string;
  addedAt: number;
}

const ACCOUNTS_KEY = 'vondic_accounts';
const ACTIVE_KEY = 'vondic_active_username';
export const MAX_ACCOUNTS = 5;

export function getAccounts(): VondicAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getActiveAccount(): VondicAccount | null {
  const list = getAccounts();
  if (list.length === 0) return null;
  const activeName = localStorage.getItem(ACTIVE_KEY);
  return list.find((a) => a.username === activeName) || list[0];
}

export function addAccount(acc: VondicAccount): { ok: boolean; error?: string } {
  const list = getAccounts();
  const idx = list.findIndex((a) => a.username === acc.username);
  if (idx >= 0) {
    list[idx] = acc;
  } else {
    if (list.length >= MAX_ACCOUNTS) {
      return {
        ok: false,
        error: `Достигнут лимит аккаунтов (максимум ${MAX_ACCOUNTS}). Выйдите из одного из них, чтобы добавить новый.`,
      };
    }
    list.push(acc);
  }
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list));
  localStorage.setItem(ACTIVE_KEY, acc.username);
  void syncSwAuthState(list.map((a) => a.username));
  return { ok: true };
}

export function switchAccount(username: string): void {
  const list = getAccounts();
  if (list.some((a) => a.username === username)) {
    localStorage.setItem(ACTIVE_KEY, username);
  }
}

export function removeAccount(username: string): void {
  const list = getAccounts().filter((a) => a.username !== username);
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list));
  if (localStorage.getItem(ACTIVE_KEY) === username) {
    if (list.length > 0) {
      localStorage.setItem(ACTIVE_KEY, list[0].username);
    } else {
      localStorage.removeItem(ACTIVE_KEY);
    }
  }
  void cleanupStalePushIfLoggedOut(list.map((a) => a.username));
}
