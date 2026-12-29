// PWA registration, Web Audio notification chimes, repeating Call Ringtone, and local OS/SW notifications

let audioCtx: AudioContext | null = null;
let ringtoneTimer: number | null = null;
let ringtoneAutoStopTimer: number | null = null;
let activeRingtoneGain: GainNode | null = null;
let activeRingtoneOscs: OscillatorNode[] = [];

function getAudioContext(): AudioContext | null {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  } catch {
    return null;
  }
}

function isMutedNow(): boolean {
  if (localStorage.getItem('vondic_notif_sound') === 'false') return true;
  const muteUntil = Number(localStorage.getItem('vondic_notif_mute_until') || '0');
  return muteUntil > Date.now();
}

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

type TauriGlobal = {
  core?: {
    invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
  };
};

function getTauriInvoke() {
  if (typeof window === 'undefined') return null;
  const t = (window as unknown as { __TAURI__?: TauriGlobal }).__TAURI__;
  return t?.core?.invoke ?? null;
}

export function isVondicDesktop(): boolean {
  return getTauriInvoke() !== null;
}

export function setDesktopUnreadBadge(unread: number) {
  const invoke = getTauriInvoke();
  if (invoke) {
    invoke('desktop_set_badge_title', { unread }).catch(() => {});
  }
}

function showLocalOsNotification(title: string, body: string, opts?: { tag?: string; requireInteraction?: boolean; alwaysShow?: boolean }) {
  const muteUntil = Number(localStorage.getItem('vondic_notif_mute_until') || '0');
  if (muteUntil > Date.now()) return;
  if (!opts?.alwaysShow && typeof document !== 'undefined' && document.visibilityState === 'visible') return;

  // Native Desktop Toast + taskbar attention via Tauri v2
  const invoke = getTauriInvoke();
  if (invoke) {
    invoke('desktop_notify', {
      title,
      body: body.slice(0, 140),
      urgent: Boolean(opts?.requireInteraction),
    }).catch(() => {});
    return;
  }

  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return;

  try {
    const nOpts: NotificationOptions = {
      body: body.slice(0, 140),
      icon: '/logo.png',
      tag: opts?.tag,
      requireInteraction: opts?.requireInteraction,
      data: { url: '/web' },
    };
    if (navigator.serviceWorker?.controller) {
      navigator.serviceWorker.ready.then((reg) => reg.showNotification(title, nOpts));
    } else {
      new Notification(title, nOpts);
    }
  } catch {
    // ignore
  }
}

export function playNotificationSound(kind: 'message' | 'mention' | 'friend' = 'message') {
  if (isMutedNow()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind === 'mention' ? 'triangle' : 'sine';
    if (kind === 'mention') {
      osc.frequency.setValueAtTime(784, now);
      osc.frequency.setValueAtTime(1046.5, now + 0.08);
    } else if (kind === 'friend') {
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(784, now + 0.14);
    } else {
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  } catch {
    // ignore autoplay restriction
  }
}

function stopActiveRingtoneNodes() {
  if (activeRingtoneGain) {
    try {
      activeRingtoneGain.gain.cancelScheduledValues(0);
      activeRingtoneGain.gain.value = 0;
      activeRingtoneGain.disconnect();
    } catch {
      // ignore
    }
    activeRingtoneGain = null;
  }
  for (const osc of activeRingtoneOscs) {
    try {
      osc.stop();
      osc.disconnect();
    } catch {
      // ignore
    }
  }
  activeRingtoneOscs = [];
}

function playRingtoneBurst() {
  if (isMutedNow()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  // Never queue oscillators while AudioContext is suspended (prevents delayed replay after Accept!)
  if (ctx.state !== 'running') {
    ctx.resume().catch(() => {});
    return;
  }
  stopActiveRingtoneNodes();
  try {
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(1, now);
    master.connect(ctx.destination);
    activeRingtoneGain = master;

    const notes = [
      { f: 523.25, t: 0.0, d: 0.18 },
      { f: 659.25, t: 0.2, d: 0.18 },
      { f: 783.99, t: 0.4, d: 0.28 },
      { f: 659.25, t: 0.72, d: 0.22 },
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.f, now + n.t);
      gain.gain.setValueAtTime(0.0001, now + n.t);
      gain.gain.exponentialRampToValueAtTime(0.14, now + n.t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.02);
      activeRingtoneOscs.push(osc);
    }
  } catch {
    // ignore
  }
}

export function startIncomingCallRingtone() {
  stopIncomingCallRingtone();
  playRingtoneBurst();
  ringtoneTimer = window.setInterval(playRingtoneBurst, 2200);
  // Safety cap: never ring longer than 35 seconds
  ringtoneAutoStopTimer = window.setTimeout(stopIncomingCallRingtone, 35000);
}

export function stopIncomingCallRingtone() {
  if (ringtoneTimer !== null) {
    window.clearInterval(ringtoneTimer);
    ringtoneTimer = null;
  }
  if (ringtoneAutoStopTimer !== null) {
    window.clearTimeout(ringtoneAutoStopTimer);
    ringtoneAutoStopTimer = null;
  }
  stopActiveRingtoneNodes();
  const invoke = getTauriInvoke();
  if (invoke) {
    invoke('desktop_clear_attention').catch(() => {});
  }
}

export function notifyIncomingCall(caller: string, withVideo: boolean) {
  startIncomingCallRingtone();
  showLocalOsNotification(
    `Входящий ${withVideo ? 'видеозвонок' : 'звонок'} · Vondic`,
    `Звонит @${caller} — откройте Vondic, чтобы ответить`,
    { tag: 'vondic-incoming-call', requireInteraction: true, alwaysShow: true }
  );
}

export function notifyIncomingMessage(title: string, body: string, isMention = false) {
  playNotificationSound(isMention ? 'mention' : 'message');
  showLocalOsNotification(
    isMention ? `${title} упомянул(а) вас` : title,
    body,
    { tag: `vondic-msg-${title}` }
  );
}

export function notifyFriendEvent(text: string) {
  playNotificationSound('friend');
  showLocalOsNotification('Контакты · Vondic', text, { tag: 'vondic-friend' });
}

export function notifyChannelPost(channelTitle: string, text: string) {
  playNotificationSound('message');
  showLocalOsNotification(
    `Новый пост · ${channelTitle}`,
    text,
    { tag: `vondic-channel-${channelTitle}` }
  );
}
