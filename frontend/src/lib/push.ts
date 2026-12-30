import { API_BASE } from './config';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i++) {
    out[i] = raw.charCodeAt(i);
  }
  return out;
}

export function isIosSafariNotInstalled(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    Boolean((navigator as unknown as { standalone?: boolean }).standalone);
  return isIos && !standalone;
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    Boolean((navigator as unknown as { standalone?: boolean }).standalone)
  );
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

async function getSwRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing) return existing;
    return await navigator.serviceWorker.register('/sw.js');
  } catch {
    return null;
  }
}

export async function subscribeToWebPush(token: string): Promise<{ ok: boolean; error?: string }> {
  if (isIosSafariNotInstalled()) {
    return {
      ok: false,
      error: 'На iPhone сначала добавьте Vondic на экран «Домой» (Safari → Поделиться → На экран «Домой»), затем откройте иконку и включите Push.',
    };
  }
  if (!isWebPushSupported()) {
    return { ok: false, error: 'Этот браузер не поддерживает Web Push (VAPID)' };
  }

  const perm = await Notification.requestPermission();
  if (perm !== 'granted') {
    return { ok: false, error: 'Разрешение на уведомления отклонено' };
  }

  const reg = await getSwRegistration();
  if (!reg) {
    return { ok: false, error: 'Service Worker не зарегистрирован (требуется HTTPS)' };
  }
  await navigator.serviceWorker.ready;

  const keyRes = await fetch(`${API_BASE}/api/push/vapid-key`);
  const keyData = await keyRes.json().catch(() => ({}));
  const publicKey = String(keyData?.public_key || '').trim();
  if (!publicKey) {
    return { ok: false, error: 'На сервере не настроен VAPID_PUBLIC_KEY' };
  }

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  const json = sub.toJSON();
  const endpoint = json.endpoint || '';
  const p256dh = json.keys?.p256dh || '';
  const auth = json.keys?.auth || '';
  if (!endpoint || !p256dh || !auth) {
    return { ok: false, error: 'Не удалось получить ключи подписки PushManager' };
  }

  const saveRes = await fetch(`${API_BASE}/api/push/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, endpoint, p256dh, auth }),
  });
  const saved = await saveRes.json().catch(() => ({}));
  if (saved?.error) {
    return { ok: false, error: saved.message || 'Ошибка сохранения подписки на сервере' };
  }
  return { ok: true };
}

export async function syncExistingWebPush(token: string): Promise<boolean> {
  if (!isWebPushSupported() || Notification.permission !== 'granted') return false;
  try {
    const reg = await getSwRegistration();
    if (!reg) return false;
    await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const res = await subscribeToWebPush(token);
      return res.ok;
    }
    const json = sub.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return false;
    await fetch(`${API_BASE}/api/push/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token,
        endpoint: json.endpoint,
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
      }),
    });
    return true;
  } catch {
    return false;
  }
}

export async function unsubscribeWebPush(token: string): Promise<void> {
  try {
    const reg = await getSwRegistration();
    const sub = await reg?.pushManager.getSubscription();
    const endpoint = sub?.endpoint || '';
    if (sub) await sub.unsubscribe().catch(() => {});
    await fetch(`${API_BASE}/api/push/unsubscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, endpoint }),
    }).catch(() => {});
  } catch {
    // ignore
  }
}

export async function sendTestWebPush(token: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/api/push/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    const d = await res.json().catch(() => ({}));
    if (d?.error) return { ok: false, error: d.message || d.error };
    return { ok: true };
  } catch {
    return { ok: false, error: 'Ошибка сети при отправке тестового Push' };
  }
}
