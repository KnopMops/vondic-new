import { useEffect, useState } from 'react';
import { X, Download, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Forward, Search } from 'lucide-react';
import type { LightboxItem } from './RichMessageText';
import { useSecureMedia, downloadSecureMedia } from '../lib/mediaLoader';

export function MediaLightbox({ item, onClose }: { item: LightboxItem; onClose: () => void }) {
  const gallery = item.gallery && item.gallery.length > 0 ? item.gallery : [item.url];
  const [idx, setIdx] = useState(item.index ?? 0);
  const [zoom, setZoom] = useState(1);

  const currentUrl = gallery[idx] || item.url;
  const resolvedSrc = useSecureMedia(currentUrl);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && gallery.length > 1) setIdx((i) => (i + 1) % gallery.length);
      if (e.key === 'ArrowLeft' && gallery.length > 1) setIdx((i) => (i - 1 + gallery.length) % gallery.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [gallery.length, onClose]);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="absolute right-4 top-4 flex items-center gap-2 rounded-xl border border-white/10 bg-[#141821]/90 px-2.5 py-1.5"
      >
        {item.kind === 'image' && (
          <>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
              className="rounded-lg p-1.5 text-[#A3ACBC] hover:bg-white/10 hover:text-white"
              title="Уменьшить"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <span className="text-[11px] text-[#A3ACBC]">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
              className="rounded-lg p-1.5 text-[#A3ACBC] hover:bg-white/10 hover:text-white"
              title="Увеличить"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => downloadSecureMedia(currentUrl)}
          className="rounded-lg p-1.5 text-[#A3ACBC] hover:bg-white/10 hover:text-white"
          title="Скачать"
        >
          <Download className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-[#A3ACBC] hover:bg-white/10 hover:text-white"
          title="Закрыть (Esc)"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {gallery.length > 1 && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIdx((i) => (i - 1 + gallery.length) % gallery.length);
            }}
            className="absolute left-4 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-2.5 text-white hover:bg-white/20"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIdx((i) => (i + 1) % gallery.length);
            }}
            className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-2.5 text-white hover:bg-white/20"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </>
      )}

      <div onClick={(e) => e.stopPropagation()} className="max-h-[85vh] max-w-[90vw] overflow-auto">
        {!resolvedSrc ? (
          <div className="px-8 py-12 text-xs text-white/70">Загрузка защищённого медиа…</div>
        ) : item.kind === 'video' ? (
          <video src={resolvedSrc} controls autoPlay className="max-h-[82vh] max-w-[88vw] rounded-xl shadow-2xl" />
        ) : (
          <img
            src={resolvedSrc}
            alt="Просмотр"
            style={{ transform: `scale(${zoom})` }}
            className="max-h-[82vh] max-w-[88vw] rounded-xl object-contain transition-transform duration-150"
          />
        )}
      </div>

      {gallery.length > 1 && (
        <div className="mt-3 rounded-full bg-white/10 px-3 py-1 text-xs text-white/80">
          {idx + 1} / {gallery.length}
        </div>
      )}
    </div>
  );
}

export interface ForwardChatTarget {
  id: string;
  title: string;
  subtitle?: string;
}

export function ForwardMessageModal({
  chats,
  preview,
  onForward,
  onClose,
}: {
  chats: ForwardChatTarget[];
  preview: string;
  onForward: (targetChatId: string) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const filtered = chats.filter((c) => c.title.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-[#151922] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Forward className="h-4 w-4 text-[#4F9EFF]" />
            <span>Переслать сообщение</span>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-[#8A94A6] hover:bg-white/10 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-white/[0.06] bg-white/[0.02] px-4 py-2 text-xs text-[#A3ACBC] truncate">
          {preview}
        </div>

        <div className="p-3">
          <div className="relative mb-2.5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6D7686]" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Найти чат..."
              className="w-full rounded-xl border border-white/10 bg-[#0D1017] py-2 pl-9 pr-3 text-xs text-white placeholder-[#6D7686] focus:border-[#0077FF] focus:outline-none"
            />
          </div>
          <div className="max-h-64 space-y-1 overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#6D7686]">Чаты не найдены</div>
            ) : (
              filtered.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onForward(c.id)}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition-colors hover:bg-white/[0.06]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-white">{c.title}</div>
                    {c.subtitle && <div className="truncate text-[10px] text-[#8A94A6]">{c.subtitle}</div>}
                  </div>
                  <span className="rounded-lg bg-[#0077FF]/20 px-2.5 py-1 text-[11px] font-medium text-[#4F9EFF]">
                    Отправить
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
