import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Copy, Check, FileText, Download, Play, Volume2, VolumeX, ExternalLink, Maximize2, PhoneCall, PhoneMissed, Lock, Video, CheckSquare, Square, EyeOff, UserCheck } from 'lucide-react';
import { API_BASE } from '../lib/config';
import { safeExternalUrl } from '../lib/security';
import { useSecureMedia, downloadSecureMedia } from '../lib/mediaLoader';
import { e2eeDecryptBlob } from '../lib/e2ee';

export interface LightboxItem {
  url: string;
  kind: 'image' | 'video';
  gallery?: string[];
  index?: number;
}

interface LinkPreviewData {
  url?: string;
  domain?: string;
  title?: string;
  description?: string;
  image?: string;
}

const linkPreviewCache = new Map<string, LinkPreviewData | null>();

function resolveMediaUrl(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  if (trimmed.startsWith('/')) return `${API_BASE}${trimmed}`;
  return `${API_BASE}/${trimmed}`;
}

function formatBytes(raw: string): string {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n < 1024) return `${n} Б`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} КБ`;
  return `${(n / (1024 * 1024)).toFixed(1)} МБ`;
}

function SpoilerSpan({ children }: { children: ReactNode }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <span
      role="button"
      tabIndex={0}
      onClick={(e) => {
        e.stopPropagation();
        setRevealed((r) => !r);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setRevealed((r) => !r);
        }
      }}
      title={revealed ? 'Нажмите, чтобы скрыть' : 'Спойлер — нажмите, чтобы показать'}
      className={`cursor-pointer rounded px-1 transition-all ${
        revealed ? 'bg-white/10' : 'bg-white/25 text-transparent blur-[5px] select-none hover:bg-white/30'
      }`}
    >
      {children}
    </span>
  );
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="my-1.5 overflow-hidden rounded-xl border border-white/10 bg-[#0A0D14] text-left">
      <div className="flex items-center justify-between border-b border-white/[0.08] bg-white/[0.03] px-3 py-1 text-[10px] text-[#8A94A6]">
        <span className="font-mono uppercase">{lang || 'code'}</span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            navigator.clipboard?.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-[#A3ACBC] hover:bg-white/10 hover:text-white"
        >
          {copied ? <Check className="h-3 w-3 text-[#34D399]" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? 'Скопировано' : 'Копировать'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-2.5 font-mono text-[12px] leading-relaxed text-[#E2E8F0]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function VideoNoteCircle({ src }: { src: string }) {
  const blobSrc = useSecureMedia(src);
  const vref = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);
  const [progress, setProgress] = useState(0);

  function togglePlay() {
    const v = vref.current;
    if (!v) return;
    if (v.paused) {
      v.playbackRate = speed;
      v.play().then(() => setPlaying(true)).catch(() => {});
    } else {
      v.pause();
      setPlaying(false);
    }
  }

  function cycleSpeed(e: React.MouseEvent) {
    e.stopPropagation();
    const next: 1 | 1.5 | 2 = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
    setSpeed(next);
    if (vref.current) vref.current.playbackRate = next;
  }

  return (
    <div className="relative my-1 inline-flex h-[212px] w-[212px] items-center justify-center">
      <svg className="pointer-events-none absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="48" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="2.5" />
        <circle
          cx="50"
          cy="50"
          r="48"
          fill="none"
          stroke="#4F9EFF"
          strokeWidth="2.5"
          strokeDasharray={2 * Math.PI * 48}
          strokeDashoffset={2 * Math.PI * 48 * (1 - progress)}
          strokeLinecap="round"
        />
      </svg>
      <div
        onClick={togglePlay}
        className="relative h-[200px] w-[200px] cursor-pointer overflow-hidden rounded-full bg-black shadow-lg"
      >
        {blobSrc && (
          <video
            ref={vref}
            src={blobSrc}
            muted={muted}
            playsInline
            onEnded={() => {
              setPlaying(false);
              setProgress(0);
            }}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              if (v.duration > 0) setProgress(v.currentTime / v.duration);
            }}
            className="h-full w-full object-cover"
          />
        )}
        {!playing && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/35">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/20 backdrop-blur-md">
              <Play className="ml-0.5 h-5 w-5 text-white" />
            </div>
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={cycleSpeed}
        className="absolute bottom-2 left-2 flex h-7 items-center justify-center rounded-full bg-black/70 px-2 text-[10px] font-bold text-white backdrop-blur hover:bg-black"
        title="Скорость воспроизведения"
      >
        {speed}x
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setMuted((m) => !m);
        }}
        className="absolute bottom-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white backdrop-blur hover:bg-black"
        title={muted ? 'Включить звук' : 'Без звука'}
      >
        {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}

function LinkPreviewCard({ url, token, mine }: { url: string; token?: string; mine: boolean }) {
  const [data, setData] = useState<LinkPreviewData | null>(() =>
    linkPreviewCache.has(url) ? linkPreviewCache.get(url) || null : null
  );

  useEffect(() => {
    if (!token || linkPreviewCache.has(url)) return;
    let alive = true;
    fetch(`${API_BASE}/api/chats/link-preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, url }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        const valid = d && d.title && !d.error ? (d as LinkPreviewData) : null;
        linkPreviewCache.set(url, valid);
        setData(valid);
      })
      .catch(() => {
        linkPreviewCache.set(url, null);
      });
    return () => {
      alive = false;
    };
  }, [url, token]);

  if (!data || !data.title) return null;
  const href = safeExternalUrl(data.url || url);
  if (!href) return null;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`mt-2 flex items-start gap-2.5 rounded-xl border-l-2 p-2 text-left transition-colors ${
        mine
          ? 'border-white/70 bg-black/20 hover:bg-black/30'
          : 'border-[#4F9EFF] bg-white/[0.04] hover:bg-white/[0.07]'
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide opacity-75">
          <ExternalLink className="h-2.5 w-2.5 shrink-0" />
          <span className="truncate">{data.domain}</span>
        </div>
        <div className="mt-0.5 line-clamp-2 text-xs font-semibold leading-snug">{data.title}</div>
        {data.description && <div className="mt-0.5 line-clamp-2 text-[11px] opacity-80">{data.description}</div>}
      </div>
      {data.image && (
        <img
          src={data.image}
          alt=""
          className="h-12 w-12 shrink-0 rounded-lg object-cover bg-black/30"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
      )}
    </a>
  );
}

function renderInlineMarkdown(
  segment: string,
  highlightQuery: string,
  onMentionClick?: (username: string) => void
): ReactNode[] {
  const tokenRegex =
    /(\*\*[^*\n]+\*\*|\|\|[^|\n]+\|\||~~[^~\n]+~~|`[^`\n]+`|\*[^*\n]+\*|https?:\/\/[^\s<>()]+|@[a-zA-Z0-9_]{2,32})/g;
  const parts: ReactNode[] = [];
  let lastIdx = 0;
  let m: RegExpExecArray | null;
  let key = 0;

  const pushPlain = (txt: string) => {
    if (!txt) return;
    if (!highlightQuery.trim()) {
      parts.push(<span key={`t${key++}`}>{txt}</span>);
      return;
    }
    const q = highlightQuery.trim();
    const low = txt.toLowerCase();
    const qLow = q.toLowerCase();
    let idx = 0;
    while (idx < txt.length) {
      const found = low.indexOf(qLow, idx);
      if (found === -1) {
        parts.push(<span key={`t${key++}`}>{txt.slice(idx)}</span>);
        break;
      }
      if (found > idx) {
        parts.push(<span key={`t${key++}`}>{txt.slice(idx, found)}</span>);
      }
      parts.push(
        <mark key={`h${key++}`} className="rounded bg-[#F59E0B]/40 px-0.5 text-white">
          {txt.slice(found, found + q.length)}
        </mark>
      );
      idx = found + q.length;
    }
  };

  while ((m = tokenRegex.exec(segment)) !== null) {
    if (m.index > lastIdx) {
      pushPlain(segment.slice(lastIdx, m.index));
    }
    const tok = m[0];
    if (tok.startsWith('**') && tok.endsWith('**')) {
      parts.push(
        <strong key={`b${key++}`} className="font-semibold">
          {tok.slice(2, -2)}
        </strong>
      );
    } else if (tok.startsWith('||') && tok.endsWith('||')) {
      parts.push(<SpoilerSpan key={`sp${key++}`}>{tok.slice(2, -2)}</SpoilerSpan>);
    } else if (tok.startsWith('~~') && tok.endsWith('~~')) {
      parts.push(
        <del key={`d${key++}`} className="opacity-75">
          {tok.slice(2, -2)}
        </del>
      );
    } else if (tok.startsWith('`') && tok.endsWith('`')) {
      parts.push(
        <code key={`c${key++}`} className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[0.9em]">
          {tok.slice(1, -1)}
        </code>
      );
    } else if (tok.startsWith('*') && tok.endsWith('*')) {
      parts.push(
        <em key={`i${key++}`} className="italic">
          {tok.slice(1, -1)}
        </em>
      );
    } else if (tok.startsWith('http://') || tok.startsWith('https://')) {
      const safe = safeExternalUrl(tok);
      if (safe) {
        parts.push(
          <a
            key={`u${key++}`}
            href={safe}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-white/40 underline-offset-2 hover:decoration-white"
          >
            {tok}
          </a>
        );
      } else {
        pushPlain(tok);
      }
    } else if (tok.startsWith('@')) {
      const uname = tok.slice(1);
      parts.push(
        <button
          key={`m${key++}`}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onMentionClick?.(uname);
          }}
          className="font-medium text-[#7CC0FF] hover:underline"
        >
          {tok}
        </button>
      );
    } else {
      pushPlain(tok);
    }
    lastIdx = m.index + tok.length;
  }
  if (lastIdx < segment.length) {
    pushPlain(segment.slice(lastIdx));
  }
  return parts;
}

export function isStickerMessage(raw: string): boolean {
  const t = raw.trim();
  return (t.startsWith('[sticker:') || t.startsWith('[sticker_webp:')) && t.endsWith(']');
}

export function getMessagePreviewText(raw: string): string {
  const t = (raw || '').trim();
  if (t.startsWith('[image:')) return '📷 Фотография';
  if (t.startsWith('[image_spoiler:')) return '✨ Скрытое фото (спойлер)';
  if (t.startsWith('[video_spoiler:')) return '✨ Скрытое видео (спойлер)';
  if (t.startsWith('[checklist:')) {
    const title = t.slice(11, -1).split('|')[0] || 'Чеклист';
    return `☑️ ${title}`;
  }
  if (t.startsWith('[contact:')) {
    const parts = t.slice(9, -1).split('|');
    return `👤 Контакт: @${parts[0] || ''}`;
  }
  if (t.startsWith('[album:')) return '🖼 Альбом фотографий';
  if (t.startsWith('[video:')) return '🎬 Видео';
  if (t.startsWith('[videonote:')) return '⚪ Видеосообщение';
  if (t.startsWith('[audio:')) return '🎤 Голосовое сообщение';
  if (t.startsWith('[file:')) {
    const inner = t.slice(6, -1).split('|');
    return `📎 ${inner[1] || 'Документ'}`;
  }
  if (t.startsWith('[call:')) {
    const [, status, dur] = t.slice(1, -1).split(/[:|]/);
    return status === 'missed' ? '📞 Пропущенный звонок' : `📞 Звонок · ${dur || '0:00'}`;
  }
  if (t.startsWith('[call_log:')) {
    const [status, durStr] = t.slice(10, -1).split('|');
    const sec = Number(durStr || 0);
    const mm = Math.floor(sec / 60);
    const ss = String(sec % 60).padStart(2, '0');
    return status === 'missed' ? '📞 Пропущенный звонок' : `📞 Звонок · ${mm}:${ss}`;
  }
  if (t.startsWith('[e2ee_file:')) {
    const parts = t.slice(11, -1).split('|');
    return `🔐 ${parts[4] || 'Зашифрованный файл (E2EE)'}`;
  }
  if (t.startsWith('[img:')) return '📷 Фотография';
  if (t.startsWith('[voice:')) return '🎤 Голосовое сообщение';
  if (t.startsWith('[sticker_webp:')) {
    const inner = t.slice(14, -1).split('|');
    return `✨ Стикер${inner[1] ? `: ${inner[1]}` : ''}`;
  }
  if (t.startsWith('[sticker:')) {
    const inner = t.slice(9, -1).split('|');
    return `${inner[0] || '✨'} Стикер`;
  }
  return t.length > 90 ? `${t.slice(0, 90)}…` : t;
}

interface RichMessageTextProps {
  text: string;
  mine: boolean;
  token?: string;
  highlightQuery?: string;
  onOpenLightbox: (item: LightboxItem) => void;
  onMentionClick?: (username: string) => void;
  onCallBack?: () => void;
  onToggleChecklist?: (itemIndex: number) => void;
  onPlayGlobalAudio?: (blobUrl: string, title: string) => void;
}

function SecureImageTile({
  rawUrl,
  className,
  onClick,
  showExpand,
}: {
  rawUrl: string;
  className: string;
  onClick?: () => void;
  showExpand?: boolean;
}) {
  const src = useSecureMedia(rawUrl);
  return (
    <button type="button" onClick={onClick} className="group relative block overflow-hidden rounded-xl bg-black/25">
      {src ? (
        <img src={src} alt="Фото" className={className} />
      ) : (
        <div className="flex h-36 w-48 items-center justify-center text-[11px] text-white/60">Загрузка фото…</div>
      )}
      {showExpand && (
        <span className="absolute right-2 top-2 rounded-lg bg-black/60 p-1.5 text-white opacity-0 transition-opacity group-hover:opacity-100">
          <Maximize2 className="h-3.5 w-3.5" />
        </span>
      )}
    </button>
  );
}

function SecureVideoTile({ rawUrl, onExpand }: { rawUrl: string; onExpand: () => void }) {
  const src = useSecureMedia(rawUrl);
  return (
    <div className="relative overflow-hidden rounded-xl bg-black">
      {src ? (
        <video src={src} controls className="max-h-72 w-full rounded-xl" />
      ) : (
        <div className="flex h-40 w-64 items-center justify-center text-xs text-white/60">Загрузка видео…</div>
      )}
      <button
        type="button"
        onClick={onExpand}
        title="На весь экран"
        className="absolute right-2 top-2 rounded-lg bg-black/65 p-1.5 text-white hover:bg-black"
      >
        <Maximize2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function SecureAudioPlayer({
  rawUrl,
  onPlayGlobal,
}: {
  rawUrl: string;
  onPlayGlobal?: (blobUrl: string, title: string) => void;
}) {
  const src = useSecureMedia(rawUrl);
  if (!src) {
    return <div className="px-2 py-1 text-xs opacity-70">Загрузка голосового…</div>;
  }
  return (
    <div className="flex items-center gap-1.5">
      <audio src={src} controls className="h-9 max-w-[230px]" />
      {onPlayGlobal && (
        <button
          type="button"
          onClick={() => onPlayGlobal(src, 'Голосовое сообщение')}
          title="Открыть в верхнем плеере (1x / 1.5x / 2x)"
          className="rounded-lg bg-white/15 px-1.5 py-1 text-[10px] font-semibold text-white hover:bg-white/25"
        >
          2x
        </button>
      )}
    </div>
  );
}

function SpoilerMediaTile({
  rawUrl,
  kind,
  caption,
  onOpenLightbox,
}: {
  rawUrl: string;
  kind: 'image' | 'video';
  caption: string;
  onOpenLightbox: (item: LightboxItem) => void;
}) {
  const [revealed, setRevealed] = useState(false);
  const src = useSecureMedia(rawUrl);

  return (
    <div className="space-y-1">
      <div
        onClick={() => {
          if (!revealed) setRevealed(true);
          else onOpenLightbox({ url: rawUrl, kind });
        }}
        className="relative cursor-pointer overflow-hidden rounded-xl bg-black/40"
      >
        {src ? (
          kind === 'image' ? (
            <img
              src={src}
              alt="Спойлер"
              className={`max-h-72 rounded-xl object-cover transition-all duration-300 ${
                revealed ? '' : 'scale-105 blur-2xl brightness-75'
              }`}
            />
          ) : (
            <video
              src={src}
              controls={revealed}
              className={`max-h-72 w-full rounded-xl transition-all duration-300 ${
                revealed ? '' : 'blur-2xl brightness-75'
              }`}
            />
          )
        ) : (
          <div className="flex h-36 w-52 items-center justify-center text-xs text-white/60">Загрузка…</div>
        )}
        {!revealed && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/25 backdrop-blur-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1.5 text-xs font-semibold text-white shadow">
              <EyeOff className="h-3.5 w-3.5" />
              <span>Нажмите, чтобы открыть</span>
            </span>
          </div>
        )}
      </div>
      {caption && <div className="text-xs whitespace-pre-wrap">{caption}</div>}
    </div>
  );
}

function SecureStickerImage({ rawSrc, label }: { rawSrc: string; label: string }) {
  const isMedia = rawSrc.startsWith('/media/');
  const secureSrc = useSecureMedia(isMedia ? resolveMediaUrl(rawSrc) : '');
  const src = isMedia ? secureSrc : rawSrc.startsWith('/stickers/') || rawSrc.startsWith('https://') ? rawSrc : '/stickers/rocket.webp';
  if (!src) return <div className="h-[148px] w-[148px] animate-pulse rounded-2xl bg-white/10" />;
  return (
    <img
      src={src}
      alt={label}
      width={148}
      height={148}
      loading="lazy"
      decoding="async"
      className="h-[148px] w-[148px] rounded-2xl object-contain drop-shadow-md transition-transform duration-150 hover:scale-105"
    />
  );
}

function E2eeFileTile({
  url,
  keyB64,
  ivB64,
  mime,
  filename,
  mine,
}: {
  url: string;
  keyB64: string;
  ivB64: string;
  mime: string;
  filename: string;
  mine: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');

  async function decryptAndOpen(download: boolean) {
    setBusy(true);
    try {
      const res = await fetch(resolveMediaUrl(url));
      const encBuf = await res.arrayBuffer();
      const plainBlob = await e2eeDecryptBlob(encBuf, keyB64, ivB64, mime || 'application/octet-stream');
      const objUrl = URL.createObjectURL(plainBlob);
      if (mime.startsWith('image/') && !download) {
        setPreviewUrl(objUrl);
      } else {
        const a = document.createElement('a');
        a.href = objUrl;
        a.download = filename || 'secret_file';
        a.click();
      }
    } finally {
      setBusy(false);
    }
  }

  if (previewUrl) {
    return (
      <div className="space-y-1">
        <img src={previewUrl} alt={filename} className="max-h-72 rounded-xl object-cover" />
        <div className="flex items-center gap-1 text-[10px] text-[#34D399]">
          <Lock className="h-3 w-3" />
          <span>Расшифровано E2EE на устройстве</span>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => decryptAndOpen(!mime.startsWith('image/'))}
      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
        mine ? 'bg-black/20 hover:bg-black/30' : 'bg-white/[0.06] hover:bg-white/[0.1]'
      }`}
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#10B981]/20 text-[#34D399]">
        <Lock className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-xs font-semibold text-white">{filename || 'E2EE-файл'}</div>
        <div className="text-[10px] opacity-75">
          {busy ? 'Расшифровка AES-256-GCM…' : 'Зашифровано E2EE · Нажмите для расшифровки'}
        </div>
      </div>
      <Download className="h-4 w-4 shrink-0 opacity-80" />
    </button>
  );
}

export function RichMessageText({
  text,
  mine,
  token,
  highlightQuery = '',
  onOpenLightbox,
  onMentionClick,
  onCallBack,
  onToggleChecklist,
  onPlayGlobalAudio,
}: RichMessageTextProps) {
  const trimmed = (text || '').trim();

  if (trimmed.startsWith('[checklist:') && trimmed.endsWith(']')) {
    const parts = trimmed.slice(11, -1).split('|');
    const title = parts[0] || 'Чеклист';
    const items = parts.slice(1).map((seg) => ({
      done: seg.startsWith('1:'),
      label: seg.startsWith('1:') || seg.startsWith('0:') ? seg.slice(2) : seg,
    }));
    const doneCount = items.filter((i) => i.done).length;
    return (
      <div className="min-w-[220px] space-y-2 py-0.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold">☑️ {title}</div>
          <span className="text-[10px] opacity-75">
            {doneCount}/{items.length}
          </span>
        </div>
        <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
          <div
            style={{ width: `${items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0}%` }}
            className="h-full bg-[#34D399] transition-all"
          />
        </div>
        <div className="space-y-1">
          {items.map((it, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onToggleChecklist?.(idx)}
              className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left text-xs hover:bg-white/10"
            >
              {it.done ? (
                <CheckSquare className="h-4 w-4 shrink-0 text-[#34D399]" />
              ) : (
                <Square className="h-4 w-4 shrink-0 opacity-70" />
              )}
              <span className={it.done ? 'line-through opacity-65' : ''}>{it.label}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (trimmed.startsWith('[contact:') && trimmed.endsWith(']')) {
    const [uname, display, note] = trimmed.slice(9, -1).split('|');
    return (
      <div className="flex min-w-[210px] items-center gap-3 py-0.5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0088CC]/25 text-[#7CC0FF]">
          <UserCheck className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-semibold">{display || `@${uname}`}</div>
          <div className="truncate text-[11px] opacity-75">{note || `@${uname}`}</div>
        </div>
        {uname && onMentionClick && (
          <button
            type="button"
            onClick={() => onMentionClick(uname)}
            className="rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/25"
          >
            Написать
          </button>
        )}
      </div>
    );
  }

  if (trimmed.startsWith('[image_spoiler:') && trimmed.endsWith(']')) {
    const [rawUrl, ...capParts] = trimmed.slice(15, -1).split('|');
    return (
      <SpoilerMediaTile
        rawUrl={resolveMediaUrl(rawUrl || '')}
        kind="image"
        caption={capParts.join('|')}
        onOpenLightbox={onOpenLightbox}
      />
    );
  }

  if (trimmed.startsWith('[video_spoiler:') && trimmed.endsWith(']')) {
    const [rawUrl, ...capParts] = trimmed.slice(15, -1).split('|');
    return (
      <SpoilerMediaTile
        rawUrl={resolveMediaUrl(rawUrl || '')}
        kind="video"
        caption={capParts.join('|')}
        onOpenLightbox={onOpenLightbox}
      />
    );
  }

  if (trimmed.startsWith('[call_log:') && trimmed.endsWith(']')) {
    const [status, durStr, vidFlag] = trimmed.slice(10, -1).split('|');
    const isMissed = status === 'missed';
    const isVideo = vidFlag === '1';
    const sec = Number(durStr || 0);
    const mm = Math.floor(sec / 60);
    const ss = String(sec % 60).padStart(2, '0');
    return (
      <div className="flex items-center gap-3 py-0.5">
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
            isMissed ? 'bg-red-500/20 text-red-400' : 'bg-[#10B981]/20 text-[#34D399]'
          }`}
        >
          {isMissed ? <PhoneMissed className="h-4 w-4" /> : isVideo ? <Video className="h-4 w-4" /> : <PhoneCall className="h-4 w-4" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-white">
            {isMissed ? 'Пропущенный звонок' : isVideo ? 'Видеозвонок завершён' : 'Аудиозвонок завершён'}
          </div>
          <div className="text-[11px] opacity-80">{isMissed ? 'Без ответа' : `Длительность: ${mm}:${ss}`}</div>
        </div>
        {onCallBack && (
          <button
            type="button"
            onClick={onCallBack}
            className="rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/25"
          >
            Перезвонить
          </button>
        )}
      </div>
    );
  }

  if (trimmed.startsWith('[e2ee_file:') && trimmed.endsWith(']')) {
    const [url, keyB64, ivB64, mime, filename] = trimmed.slice(11, -1).split('|');
    return (
      <E2eeFileTile
        url={url || ''}
        keyB64={keyB64 || ''}
        ivB64={ivB64 || ''}
        mime={mime || ''}
        filename={filename || 'secret_file'}
        mine={mine}
      />
    );
  }

  if (trimmed.startsWith('[img:') && trimmed.includes(']')) {
    const endIdx = trimmed.indexOf(']');
    const src = resolveMediaUrl(trimmed.slice(5, endIdx));
    const caption = trimmed.slice(endIdx + 1).trim();
    return (
      <div className="space-y-1.5">
        <SecureImageTile
          rawUrl={src}
          className="max-h-72 rounded-xl object-cover"
          showExpand
          onClick={() => onOpenLightbox({ url: src, kind: 'image' })}
        />
        {caption && <div className="text-xs whitespace-pre-wrap">{caption}</div>}
      </div>
    );
  }

  if (trimmed.startsWith('[voice:') && trimmed.includes(']')) {
    const endIdx = trimmed.indexOf(']');
    const [rawUrl] = trimmed.slice(7, endIdx).split('|');
    return <SecureAudioPlayer rawUrl={resolveMediaUrl(rawUrl || '')} onPlayGlobal={onPlayGlobalAudio} />;
  }

  if (trimmed.startsWith('[call:') && trimmed.endsWith(']')) {
    const [kind, duration] = trimmed.slice(6, -1).split('|');
    const isMissed = kind === 'missed';
    return (
      <div className="flex items-center gap-3 py-0.5">
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
            isMissed ? 'bg-red-500/20 text-red-400' : 'bg-[#10B981]/20 text-[#34D399]'
          }`}
        >
          {isMissed ? <PhoneMissed className="h-4 w-4" /> : <PhoneCall className="h-4 w-4" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-white">
            {isMissed ? 'Пропущенный звонок' : kind === 'incoming' ? 'Входящий звонок' : 'Исходящий звонок'}
          </div>
          <div className="text-[11px] opacity-80">{isMissed ? 'Без ответа' : `Длительность: ${duration || '0:00'}`}</div>
        </div>
        {onCallBack && (
          <button
            type="button"
            onClick={onCallBack}
            className="rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/25"
          >
            Перезвонить
          </button>
        )}
      </div>
    );
  }

  if (trimmed.startsWith('[sticker_webp:') && trimmed.endsWith(']')) {
    const parts = trimmed.slice(14, -1).split('|');
    const src = parts[0] || '/stickers/rocket.webp';
    const label = parts[1] || 'Стикер';
    return (
      <div className="inline-flex flex-col items-center">
        <SecureStickerImage rawSrc={src} label={label} />
      </div>
    );
  }

  if (trimmed.startsWith('[sticker:') && trimmed.endsWith(']')) {
    const parts = trimmed.slice(9, -1).split('|');
    const emoji = parts[0] || '✨';
    const label = parts[1] || '';
    const legacyMap: Record<string, string> = {
      '🚀': '/stickers/rocket.webp',
      '🔥': '/stickers/fire.webp',
      '🫡': '/stickers/salute.webp',
      '🥳': '/stickers/party.webp',
      '🤯': '/stickers/shock.webp',
      '☕': '/stickers/coffee.webp',
      '💻': '/stickers/deploy.webp',
      '🫶': '/stickers/love.webp',
      '❤️': '/stickers/love.webp',
      '😴': '/stickers/sleep.webp',
      '🎬': '/stickers/gif_popcorn.webp',
      '💃': '/stickers/gif_dance.webp',
      '👏': '/stickers/gif_clap.webp',
      '👀': '/stickers/gif_eyes.webp',
      '🐱': '/stickers/gif_cat.webp',
      '⚡': '/stickers/gif_bolt.webp',
    };
    const webpSrc = legacyMap[emoji];
    if (webpSrc) {
      return (
        <img
          src={webpSrc}
          alt={label || 'Стикер'}
          width={148}
          height={148}
          loading="lazy"
          decoding="async"
          className="h-[148px] w-[148px] rounded-2xl object-contain drop-shadow-md transition-transform duration-150 hover:scale-105"
        />
      );
    }
    const bg = parts[2] || 'from-[#0077FF]/20 to-[#7C3AED]/20';
    return (
      <div className={`inline-flex flex-col items-center rounded-2xl bg-gradient-to-br ${bg} px-5 py-3 text-center`}>
        <span className="text-6xl leading-none drop-shadow-md transition-transform hover:scale-110">{emoji}</span>
        {label && <span className="mt-1.5 text-[11px] font-semibold tracking-wide text-white/90">{label}</span>}
      </div>
    );
  }

  if (trimmed.startsWith('[album:') && trimmed.endsWith(']')) {
    const body = trimmed.slice(7, -1);
    const pipeIdx = body.indexOf('|');
    const urlPart = pipeIdx >= 0 ? body.slice(0, pipeIdx) : body;
    const caption = pipeIdx >= 0 ? body.slice(pipeIdx + 1) : '';
    const urls = urlPart
      .split(',')
      .map((u) => resolveMediaUrl(u))
      .filter(Boolean);
    return (
      <div className="space-y-1.5">
        <div className={`grid gap-1.5 ${urls.length === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'}`}>
          {urls.map((u, idx) => (
            <SecureImageTile
              key={`${u}-${idx}`}
              rawUrl={u}
              className="h-36 w-full object-cover transition-transform duration-200 group-hover:scale-105"
              onClick={() => onOpenLightbox({ url: u, kind: 'image', gallery: urls, index: idx })}
            />
          ))}
        </div>
        {caption && <div className="text-xs whitespace-pre-wrap">{caption}</div>}
      </div>
    );
  }

  if (trimmed.startsWith('[image:') && trimmed.endsWith(']')) {
    const body = trimmed.slice(7, -1);
    const pipeIdx = body.indexOf('|');
    const src = resolveMediaUrl(pipeIdx >= 0 ? body.slice(0, pipeIdx) : body);
    const caption = pipeIdx >= 0 ? body.slice(pipeIdx + 1) : '';
    return (
      <div className="space-y-1.5">
        <SecureImageTile
          rawUrl={src}
          className="max-h-72 rounded-xl object-cover"
          showExpand
          onClick={() => onOpenLightbox({ url: src, kind: 'image' })}
        />
        {caption && <div className="text-xs whitespace-pre-wrap">{caption}</div>}
      </div>
    );
  }

  if (trimmed.startsWith('[videonote:') && trimmed.endsWith(']')) {
    const src = resolveMediaUrl(trimmed.slice(11, -1));
    return <VideoNoteCircle src={src} />;
  }

  if (trimmed.startsWith('[video:') && trimmed.endsWith(']')) {
    const src = resolveMediaUrl(trimmed.slice(7, -1));
    return <SecureVideoTile rawUrl={src} onExpand={() => onOpenLightbox({ url: src, kind: 'video' })} />;
  }

  if (trimmed.startsWith('[audio:') && trimmed.endsWith(']')) {
    const src = resolveMediaUrl(trimmed.slice(7, -1));
    return <SecureAudioPlayer rawUrl={src} onPlayGlobal={onPlayGlobalAudio} />;
  }

  if (trimmed.startsWith('[file:') && trimmed.endsWith(']')) {
    const [rawUrl, rawName, rawSize] = trimmed.slice(6, -1).split('|');
    const href = resolveMediaUrl(rawUrl || '');
    const fileName = rawName || 'document';
    const ext = fileName.includes('.') ? fileName.split('.').pop()?.toUpperCase() : 'FILE';
    const sizeText = formatBytes(rawSize || '');
    return (
      <button
        type="button"
        onClick={() => downloadSecureMedia(href, fileName)}
        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
          mine ? 'bg-black/20 hover:bg-black/30' : 'bg-white/[0.06] hover:bg-white/[0.1]'
        }`}
      >
        <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl bg-[#0077FF]/25 text-[#7CC0FF]">
          <FileText className="h-4 w-4" />
          <span className="text-[8px] font-bold">{(ext || 'FILE').slice(0, 4)}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-semibold text-white">{fileName}</div>
          <div className="text-[10px] opacity-75">{sizeText || 'Документ'} · Нажмите, чтобы скачать</div>
        </div>
        <Download className="h-4 w-4 shrink-0 opacity-80" />
      </button>
    );
  }

  // Parse fenced code blocks ```lang\n...\n```
  const codeBlockRegex = /```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g;
  const nodes: ReactNode[] = [];
  let last = 0;
  let cm: RegExpExecArray | null;
  let blkIdx = 0;
  while ((cm = codeBlockRegex.exec(text)) !== null) {
    if (cm.index > last) {
      nodes.push(
        <span key={`p${blkIdx++}`} className="whitespace-pre-wrap break-words">
          {renderInlineMarkdown(text.slice(last, cm.index), highlightQuery, onMentionClick)}
        </span>
      );
    }
    nodes.push(<CodeBlock key={`cb${blkIdx++}`} lang={cm[1] || ''} code={(cm[2] || '').trim()} />);
    last = cm.index + cm[0].length;
  }
  if (last < text.length) {
    nodes.push(
      <span key={`p${blkIdx++}`} className="whitespace-pre-wrap break-words">
        {renderInlineMarkdown(text.slice(last), highlightQuery, onMentionClick)}
      </span>
    );
  }

  const firstUrlMatch = text.match(/https?:\/\/[^\s<>()]+/);
  const previewUrl = firstUrlMatch ? safeExternalUrl(firstUrlMatch[0]) : null;

  return (
    <div>
      <div>{nodes}</div>
      {previewUrl && <LinkPreviewCard url={previewUrl} token={token} mine={mine} />}
    </div>
  );
}
