// PWA registration, Web Audio warm chime notifications, melodic Call Ringtone, and local OS/Desktop notifications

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

function showLocalOsNotification(
  title: string,
  body: string,
  opts?: { tag?: string; requireInteraction?: boolean; alwaysShow?: boolean }
) {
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

// Soft acoustic-style chime helper: fundamental sine + gentle warm 2nd harmonic overtone
function playWarmTone(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startAt: number,
  duration: number,
  peakGain: number,
  trackOscs?: OscillatorNode[]
) {
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const g1 = ctx.createGain();
  const g2 = ctx.createGain();

  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(freq, startAt);

  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(freq * 2, startAt);

  g1.gain.setValueAtTime(0.0001, startAt);
  g1.gain.exponentialRampToValueAtTime(peakGain, startAt + 0.012);
  g1.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  g2.gain.setValueAtTime(0.0001, startAt);
  g2.gain.exponentialRampToValueAtTime(peakGain * 0.22, startAt + 0.008);
  g2.gain.exponentialRampToValueAtTime(0.0001, startAt + duration * 0.55);

  osc1.connect(g1);
  osc2.connect(g2);
  g1.connect(dest);
  g2.connect(dest);

  osc1.start(startAt);
  osc2.start(startAt);
  osc1.stop(startAt + duration + 0.02);
  osc2.stop(startAt + duration + 0.02);

  if (trackOscs) {
    trackOscs.push(osc1, osc2);
  }
}

export function playNotificationSound(kind: 'message' | 'mention' | 'friend' | 'channel' = 'message') {
  if (isMutedNow()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    if (kind === 'mention') {
      // Bright sparkling 3-note crystal triad (G5 -> B5 -> D6)
      playWarmTone(ctx, ctx.destination, 783.99, now, 0.16, 0.09);
      playWarmTone(ctx, ctx.destination, 987.77, now + 0.065, 0.18, 0.09);
      playWarmTone(ctx, ctx.destination, 1174.66, now + 0.13, 0.28, 0.1);
    } else if (kind === 'friend') {
      // Warm friendly major-fifth pop (D5 -> A5)
      playWarmTone(ctx, ctx.destination, 587.33, now, 0.17, 0.085);
      playWarmTone(ctx, ctx.destination, 880.0, now + 0.08, 0.26, 0.095);
    } else if (kind === 'channel') {
      // Subtle soft single marimba tap (E5 -> G5)
      playWarmTone(ctx, ctx.destination, 659.25, now, 0.14, 0.065);
      playWarmTone(ctx, ctx.destination, 783.99, now + 0.07, 0.2, 0.06);
    } else {
      // Soft modern glass-drop double chime (E5 -> B5)
      playWarmTone(ctx, ctx.destination, 659.25, now, 0.15, 0.085);
      playWarmTone(ctx, ctx.destination, 987.77, now + 0.07, 0.24, 0.09);
    }
  } catch {
    // ignore autoplay restriction
  }
}

export function playCallConnectedSound() {
  if (isMutedNow()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    playWarmTone(ctx, ctx.destination, 523.25, now, 0.12, 0.075);
    playWarmTone(ctx, ctx.destination, 783.99, now + 0.075, 0.22, 0.085);
  } catch {
    // ignore
  }
}

export function playCallEndedSound() {
  if (isMutedNow()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    playWarmTone(ctx, ctx.destination, 523.25, now, 0.14, 0.07);
    playWarmTone(ctx, ctx.destination, 349.23, now + 0.09, 0.24, 0.07);
  } catch {
    // ignore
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
  // Never queue oscillators while AudioContext is suspended (prevents delayed replay after Accept)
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

    // Warm melodic modern ringtone (A major 9 arpeggio shimmer)
    const phrase = [
      { f: 440.0, t: 0.0, d: 0.32, g: 0.09 },    // A4
      { f: 554.37, t: 0.11, d: 0.32, g: 0.095 }, // C#5
      { f: 659.25, t: 0.22, d: 0.36, g: 0.105 }, // E5
      { f: 987.77, t: 0.35, d: 0.48, g: 0.09 },  // B5
      { f: 659.25, t: 0.72, d: 0.28, g: 0.085 }, // E5
      { f: 880.0, t: 0.86, d: 0.52, g: 0.105 },  // A5
    ];
    for (const n of phrase) {
      playWarmTone(ctx, master, n.f, now + n.t, n.d, n.g, activeRingtoneOscs);
    }
  } catch {
    // ignore
  }
}

export function startIncomingCallRingtone() {
  stopIncomingCallRingtone();
  playRingtoneBurst();
  ringtoneTimer = window.setInterval(playRingtoneBurst, 2700);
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
  playNotificationSound('channel');
  showLocalOsNotification(
    `Новый пост · ${channelTitle}`,
    text,
    { tag: `vondic-channel-${channelTitle}` }
  );
}
