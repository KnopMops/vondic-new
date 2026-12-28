// PWA registration, Web Audio notification chime, and native OS/Push notifications

let audioCtx: AudioContext | null = null;

export function registerVondicPwa() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'denied';
  if (Notification.permission === 'granted') return 'granted';
  return Notification.requestPermission();
}

export function playNotificationSound() {
  try {
    if (localStorage.getItem('vondic_notif_sound') === 'false') return;
    const muteUntil = Number(localStorage.getItem('vondic_notif_mute_until') || '0');
    if (muteUntil > Date.now()) return;

    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  } catch {
    // ignore autoplay restriction
  }
}

export function notifyIncomingMessage(title: string, body: string) {
  const muteUntil = Number(localStorage.getItem('vondic_notif_mute_until') || '0');
  if (muteUntil > Date.now()) return;
  playNotificationSound();
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') return;
  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return;

  try {
    if (navigator.serviceWorker?.controller) {
      navigator.serviceWorker.ready.then((reg) => {
        reg.showNotification(title, {
          body: body.slice(0, 120),
          icon: '/vondic-logo.png',
          data: { url: '/web' },
        });
      });
    } else {
      new Notification(title, { body: body.slice(0, 120), icon: '/vondic-logo.png' });
    }
  } catch {
    // ignore
  }
}
