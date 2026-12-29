import { useEffect, useRef, useState, FormEvent, ChangeEvent } from 'react';
import {
  Plus,
  X,
  Eye,
  Trash2,
  Clock,
  Sparkles,
  ExternalLink,
  ImagePlus,
  Film,
  Loader2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE } from '../lib/config';
import { safeExternalUrl } from '../lib/security';
import { useSecureMedia } from '../lib/mediaLoader';
import { compressImageToWebp, compressVideoToWebm, isImageFileName, isVideoFileName } from '../lib/mediaCompress';

function SecureStoryImg({ url, alt, className }: { url: string; alt: string; className: string }) {
  const src = useSecureMedia(url);
  if (!src) return null;
  return <img src={src} alt={alt} className={className} />;
}

function SecureStoryVideo({
  url,
  muted,
  loop,
  onEnded,
  className,
}: {
  url: string;
  muted: boolean;
  loop?: boolean;
  onEnded?: () => void;
  className: string;
}) {
  const src = useSecureMedia(url);
  if (!src) return null;
  return <video src={src} autoPlay playsInline muted={muted} loop={loop} onEnded={onEnded} className={className} />;
}

const MAX_STORY_BYTES = 10 * 1024 * 1024;

function isVideoMediaUrl(raw?: string): boolean {
  if (!raw) return false;
  const clean = raw.split('?')[0].toLowerCase();
  return clean.endsWith('.mp4') || clean.endsWith('.webm') || clean.endsWith('.mov');
}

export interface StoryItem {
  id: string;
  author: string;
  media_url: string;
  caption: string;
  bg_color: string;
  views: string;
  created_at: string;
  expires_at: string;
}

const STORY_COLORS = [
  'linear-gradient(135deg, #0077FF 0%, #7C3AED 100%)',
  'linear-gradient(135deg, #EC4899 0%, #F97316 100%)',
  'linear-gradient(135deg, #10B981 0%, #0EA5E9 100%)',
  'linear-gradient(135deg, #1E293B 0%, #0F172A 100%)',
];

export function StoriesStrip({
  stories,
  onAddStory,
  onOpenStory,
  dark = false,
}: {
  stories: StoryItem[];
  onAddStory: () => void;
  onOpenStory: (story: StoryItem) => void;
  dark?: boolean;
}) {
  return (
    <div className="flex items-center gap-2.5 overflow-x-auto px-3 pb-2.5 pt-1 scrollbar-none">
      <button
        type="button"
        onClick={onAddStory}
        className="flex shrink-0 flex-col items-center gap-1 text-center"
      >
        <div
          className={`flex h-11 w-11 items-center justify-center rounded-full border border-dashed transition-colors ${
            dark
              ? 'border-[#2AABEE]/50 bg-[#2AABEE]/10 text-[#2AABEE] hover:bg-[#2AABEE]/20'
              : 'border-[#0088CC]/45 bg-[#E8F6FE] text-[#0088CC] hover:bg-[#D8EFFC]'
          }`}
        >
          <Plus className="h-4 w-4" />
        </div>
        <span className={`max-w-[54px] truncate text-[10px] ${dark ? 'text-[#7F91A4]' : 'text-[#8C95A2]'}`}>
          История
        </span>
      </button>

      {stories.map((st) => (
        <button
          key={st.id}
          type="button"
          onClick={() => onOpenStory(st)}
          className="flex shrink-0 flex-col items-center gap-1 text-center"
        >
          <div className="rounded-full bg-gradient-to-tr from-[#0088CC] via-[#2AABEE] to-[#22A06B] p-[2px]">
            <div
              style={{ background: st.bg_color || STORY_COLORS[0] }}
              className={`flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border-2 text-xs font-bold text-white ${
                dark ? 'border-[#17212B]' : 'border-white'
              }`}
            >
              {st.media_url && !isVideoMediaUrl(st.media_url) ? (
                <SecureStoryImg url={st.media_url} alt={st.author} className="h-full w-full object-cover" />
              ) : st.media_url && isVideoMediaUrl(st.media_url) ? (
                <Film className="h-4 w-4 text-white" />
              ) : (
                st.author[0]?.toUpperCase()
              )}
            </div>
          </div>
          <span className={`max-w-[54px] truncate text-[10px] ${dark ? 'text-[#DCE3EB]' : 'text-[#555555]'}`}>
            @{st.author}
          </span>
        </button>
      ))}
    </div>
  );
}

export function StoryViewerModal({
  story,
  myUsername,
  token,
  onDelete,
  onClose,
}: {
  story: StoryItem;
  myUsername: string;
  token: string;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const [progress, setProgress] = useState(0);
  const [muted, setMuted] = useState(false);
  const isVideo = isVideoMediaUrl(story.media_url);

  useEffect(() => {
    fetch(`${API_BASE}/api/stories/view`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, story_id: story.id }),
    }).catch(() => {});

    const durationMs = isVideo ? 15000 : 6000;
    const started = Date.now();
    const id = window.setInterval(() => {
      const pct = Math.min(100, ((Date.now() - started) / durationMs) * 100);
      setProgress(pct);
      if (pct >= 100) {
        window.clearInterval(id);
        onClose();
      }
    }, 60);
    return () => window.clearInterval(id);
  }, [story.id, token, onClose, isVideo]);

  return (
    <div onClick={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-md">
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ background: story.bg_color || STORY_COLORS[0] }}
        className="relative flex h-[540px] w-full max-w-[340px] flex-col justify-between overflow-hidden rounded-3xl border border-white/15 p-4 shadow-2xl"
      >
        {story.media_url && isVideo ? (
          <SecureStoryVideo
            url={story.media_url}
            muted={muted}
            onEnded={onClose}
            className="absolute inset-0 h-full w-full bg-black object-cover"
          />
        ) : story.media_url ? (
          <SecureStoryImg
            url={story.media_url}
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          />
        ) : null}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/75" />

        <div className="relative z-10 space-y-2.5">
          <div className="h-1 w-full overflow-hidden rounded-full bg-white/25">
            <div style={{ width: `${progress}%` }} className="h-full bg-white transition-all duration-75" />
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20 text-[11px] font-bold">
                {story.author[0]?.toUpperCase()}
              </div>
              <span>@{story.author}</span>
            </div>
            <div className="flex items-center gap-1">
              {isVideo && (
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  className="rounded-lg bg-black/40 p-1.5 text-white hover:bg-black/60"
                  title={muted ? 'Включить звук' : 'Без звука'}
                >
                  {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                </button>
              )}
              {story.author === myUsername && (
                <button
                  type="button"
                  onClick={() => onDelete(story.id)}
                  className="rounded-lg bg-black/40 p-1.5 text-red-300 hover:bg-black/60"
                  title="Удалить историю"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
              <button type="button" onClick={onClose} className="rounded-lg bg-black/40 p-1.5 text-white hover:bg-black/60">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="relative z-10 space-y-2">
          {story.caption && (
            <div className="rounded-2xl bg-black/45 p-3 text-center text-sm font-medium text-white backdrop-blur-md">
              {story.caption}
            </div>
          )}
          <div className="flex items-center justify-center gap-1.5 text-[11px] text-white/80">
            <Eye className="h-3.5 w-3.5" />
            <span>{story.views || '1'} просмотров · 24ч</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CreateStoryModal({
  token,
  onCreated,
  onClose,
}: {
  token: string;
  onCreated: (story: StoryItem) => void;
  onClose: () => void;
}) {
  const [caption, setCaption] = useState('');
  const [bg, setBg] = useState(STORY_COLORS[0]);
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaKind, setMediaKind] = useState<'image' | 'video' | ''>('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_STORY_BYTES) {
      toast.error('Максимальный размер файла для истории — 10 МБ');
      return;
    }
    const isImg = isImageFileName(file.name);
    const isVid = isVideoFileName(file.name);
    if (!isImg && !isVid) {
      toast.error('Поддерживаются фото (авто-конвертация в WebP) и видео (сжатый WebM)');
      return;
    }
    setUploading(true);
    try {
      const prepared = isImg
        ? await compressImageToWebp(file, 1440, 0.82)
        : await compressVideoToWebm(file, 1080, 800_000);
      const res = await fetch(`${API_BASE}/api/media/upload?ext=${encodeURIComponent(prepared.ext)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: prepared.blob,
      });
      const data = await res.json();
      if (data.error || !data.url) {
        toast.error(data.message || 'Не удалось загрузить файл');
      } else {
        setMediaUrl(data.url);
        setMediaKind(data.type === 'video' ? 'video' : 'image');
        toast.success(data.type === 'video' ? 'Видео загружено в историю' : 'Фото загружено в историю');
      }
    } catch {
      toast.error('Ошибка загрузки медиа');
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!caption.trim() && !mediaUrl) {
      toast.error('Добавьте текст, фото или видео для истории');
      return;
    }
    const res = await fetch(`${API_BASE}/api/stories/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, caption: caption.trim(), media_url: mediaUrl, bg_color: bg }),
    });
    const data = await res.json();
    if (data.error) {
      toast.error(data.message || 'Ошибка');
      return;
    }
    onCreated(data);
    toast.success('История опубликована на 24 часа');
    onClose();
  }

  return (
    <div onClick={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm space-y-3 rounded-2xl border border-white/10 bg-[#151923] p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Sparkles className="h-4 w-4 text-[#4F9EFF]" />
            <span>Новая история (24 часа)</span>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-[#8A94A6] hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          style={{ background: bg }}
          className="relative flex h-48 items-center justify-center overflow-hidden rounded-2xl p-4 text-center text-sm font-semibold text-white"
        >
          {mediaUrl && mediaKind === 'video' ? (
            <SecureStoryVideo
              url={mediaUrl}
              muted
              loop
              className="absolute inset-0 h-full w-full bg-black object-cover"
            />
          ) : mediaUrl ? (
            <SecureStoryImg
              url={mediaUrl}
              alt="Превью истории"
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : null}
          {mediaUrl && (
            <button
              type="button"
              onClick={() => {
                setMediaUrl('');
                setMediaKind('');
              }}
              title="Удалить фото/видео"
              className="absolute right-2 top-2 z-20 rounded-full bg-black/65 p-1.5 text-white hover:bg-black"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <span className={`relative z-10 ${mediaUrl && caption ? 'rounded-xl bg-black/50 px-3 py-1.5 backdrop-blur-sm' : ''}`}>
            {caption || (mediaUrl ? '' : 'Ваш текст, фото или видео...')}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/*,video/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="btn-tactile inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#0D1017] py-2 text-xs font-medium text-white hover:border-[#0077FF]"
          >
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4F9EFF]" /> : <ImagePlus className="h-3.5 w-3.5 text-[#4F9EFF]" />}
            <span>{uploading ? 'Загрузка…' : mediaUrl ? 'Заменить фото / видео' : 'Загрузить фото / видео'}</span>
          </button>
        </div>

        {!mediaUrl && (
          <div className="flex gap-2">
            {STORY_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setBg(c)}
                style={{ background: c }}
                className={`h-7 flex-1 rounded-lg border-2 ${bg === c ? 'border-white' : 'border-transparent'}`}
              />
            ))}
          </div>
        )}

        <textarea
          rows={2}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="Подпись к истории (необязательно для фото/видео)..."
          className="w-full rounded-xl border border-white/10 bg-[#0D1017] px-3 py-2 text-xs text-white focus:border-[#0077FF] focus:outline-none"
        />

        <button
          type="submit"
          disabled={uploading}
          className="btn-tactile w-full rounded-xl bg-[#0077FF] py-2.5 text-xs font-semibold text-white disabled:opacity-50"
        >
          Опубликовать историю
        </button>
      </form>
    </div>
  );
}

export function ScheduleMessageModal({
  text,
  onSchedule,
  onClose,
}: {
  text: string;
  onSchedule: (scheduledAtMs: number) => void;
  onClose: () => void;
}) {
  const [dateTime, setDateTime] = useState(() => {
    const d = new Date(Date.now() + 10 * 60 * 1000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });

  return (
    <div onClick={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm space-y-3 rounded-2xl border border-white/10 bg-[#151923] p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Clock className="h-4 w-4 text-[#4F9EFF]" />
            <span>Отложенное сообщение</span>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-[#8A94A6] hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="truncate rounded-xl bg-[#0D1017] px-3 py-2 text-xs text-[#A3ACBC]">{text}</div>

        <div className="grid grid-cols-3 gap-1.5">
          {[
            ['+5 мин', 5 * 60 * 1000],
            ['+1 час', 60 * 60 * 1000],
            ['Завтра 9:00', (() => {
              const t = new Date();
              t.setDate(t.getDate() + 1);
              t.setHours(9, 0, 0, 0);
              return t.getTime() - Date.now();
            })()],
          ].map(([label, delta]) => (
            <button
              key={String(label)}
              type="button"
              onClick={() => onSchedule(Date.now() + Number(delta))}
              className="rounded-xl border border-white/10 bg-[#0D1017] py-2 text-[11px] font-medium text-white hover:border-[#0077FF]"
            >
              {label}
            </button>
          ))}
        </div>

        <input
          type="datetime-local"
          value={dateTime}
          onChange={(e) => setDateTime(e.target.value)}
          className="w-full rounded-xl border border-white/10 bg-[#0D1017] px-3 py-2 text-xs text-white focus:border-[#0077FF] focus:outline-none"
        />

        <button
          type="button"
          onClick={() => {
            const ts = new Date(dateTime).getTime();
            if (!Number.isFinite(ts) || ts <= Date.now()) {
              toast.error('Выберите время в будущем');
              return;
            }
            onSchedule(ts);
          }}
          className="btn-tactile w-full rounded-xl bg-[#0077FF] py-2.5 text-xs font-semibold text-white"
        >
          Запланировать отправку
        </button>
      </div>
    </div>
  );
}

export function MiniAppModal({
  title,
  url,
  botUsername,
  token,
  onClose,
}: {
  title: string;
  url: string;
  botUsername: string;
  token: string;
  onClose: () => void;
}) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const safeBase = safeExternalUrl(url);

  useEffect(() => {
    if (!safeBase) return;
    fetch(`${API_BASE}/api/bots/webapp-init`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, bot_username: botUsername }),
    })
      .then((r) => r.json())
      .then((d) => {
        const sep = safeBase.includes('?') ? '&' : '?';
        setSignedUrl(d?.init_data ? `${safeBase}${sep}vondic_init_data=${encodeURIComponent(d.init_data)}` : safeBase);
      })
      .catch(() => setSignedUrl(safeBase));
  }, [safeBase, botUsername, token]);

  if (!safeBase) return null;

  return (
    <div onClick={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#0D1017] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#151923] px-4 py-3">
          <div>
            <div className="text-sm font-semibold text-white">{title}</div>
            <div className="text-[10px] text-[#4F9EFF]">Vondic Mini App · @{botUsername}</div>
          </div>
          <div className="flex items-center gap-1.5">
            <a
              href={signedUrl || safeBase}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg p-1.5 text-[#8A94A6] hover:bg-white/10 hover:text-white"
              title="Открыть в новой вкладке"
            >
              <ExternalLink className="h-4 w-4" />
            </a>
            <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-[#8A94A6] hover:bg-white/10 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        {signedUrl ? (
          <iframe
            src={signedUrl}
            title={title}
            sandbox="allow-scripts allow-forms allow-same-origin"
            className="h-full w-full flex-1 bg-white"
          />
        ) : (
          <div className="flex flex-1 items-center justify-center text-xs text-[#8A94A6]">Подпись initData…</div>
        )}
      </div>
    </div>
  );
}

export function exportChatHistory(
  chatTitle: string,
  messages: Array<{ id: string; author: string; text: string; ts: string }>,
  format: 'json' | 'html'
) {
  const safeName = chatTitle.replace(/[^a-zA-Zа-яА-Я0-9_-]/g, '_') || 'chat';
  let content = '';
  let mime = 'application/json;charset=utf-8';
  let ext = 'json';
  if (format === 'json') {
    content = JSON.stringify({ chat: chatTitle, exported_at: new Date().toISOString(), messages }, null, 2);
  } else {
    mime = 'text/html;charset=utf-8';
    ext = 'html';
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const rows = messages
      .map(
        (m) =>
          `<div style="margin:8px 0;padding:10px 14px;background:#171A23;border-radius:12px;"><b>@${esc(m.author)}</b> <small style="color:#8A94A6">${new Date(Number(m.ts)).toLocaleString('ru-RU')}</small><div style="margin-top:4px;white-space:pre-wrap">${esc(m.text)}</div></div>`
      )
      .join('\n');
    content = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Экспорт ${esc(chatTitle)}</title></head><body style="background:#0D1017;color:#F3F5F8;font-family:system-ui,sans-serif;max-width:760px;margin:24px auto;padding:0 16px;"><h2>Экспорт чата: ${esc(chatTitle)}</h2>${rows}</body></html>`;
  }
  const blob = new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `vondic_${safeName}.${ext}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
