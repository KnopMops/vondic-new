// Local App Passcode Lock (4-digit PIN hashed with SHA-256 + auto-lock inactivity timer)

const PIN_HASH_KEY = 'vondic_passcode_hash';
const PIN_TIMEOUT_KEY = 'vondic_passcode_timeout_min';
const PIN_LOCKED_KEY = 'vondic_passcode_locked';

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(`vondic-pin-v1:${text}`);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function isPasscodeEnabled(): boolean {
  return Boolean(localStorage.getItem(PIN_HASH_KEY));
}

export function getPasscodeTimeoutMin(): number {
  const n = Number(localStorage.getItem(PIN_TIMEOUT_KEY) || '5');
  return Number.isFinite(n) && n >= 0 ? n : 5;
}

export function setPasscodeTimeoutMin(minutes: number): void {
  localStorage.setItem(PIN_TIMEOUT_KEY, String(minutes));
}

export async function setAppPasscode(pin4: string, timeoutMin = 5): Promise<void> {
  const hash = await sha256Hex(pin4);
  localStorage.setItem(PIN_HASH_KEY, hash);
  localStorage.setItem(PIN_TIMEOUT_KEY, String(timeoutMin));
  sessionStorage.removeItem(PIN_LOCKED_KEY);
}

export function disableAppPasscode(): void {
  localStorage.removeItem(PIN_HASH_KEY);
  sessionStorage.removeItem(PIN_LOCKED_KEY);
}

export async function verifyAppPasscode(pin4: string): Promise<boolean> {
  const expected = localStorage.getItem(PIN_HASH_KEY);
  if (!expected) return true;
  const actual = await sha256Hex(pin4);
  if (actual === expected) {
    sessionStorage.removeItem(PIN_LOCKED_KEY);
    return true;
  }
  return false;
}

export function isAppLocked(): boolean {
  if (!isPasscodeEnabled()) return false;
  return sessionStorage.getItem(PIN_LOCKED_KEY) === '1';
}

export function lockAppNow(): void {
  if (isPasscodeEnabled()) {
    sessionStorage.setItem(PIN_LOCKED_KEY, '1');
  }
}
