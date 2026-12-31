import { useEffect, useRef, useState } from 'react';
import {
  X,
  Crop,
  RotateCcw,
  Send,
  Play,
  Pause,
  Volume2,
  CheckSquare,
  Plus,
  Trash2,
  UserCheck,
  Lock,
} from 'lucide-react';
import { verifyAppPasscode } from '../lib/appPasscode';

// =============================================================================
// 1. Photo Editor Modal (Manual Freehand Crop Only)
// =============================================================================

export interface PhotoEditResult {
  blob: Blob;
  caption: string;
  asSpoiler: boolean;
  asUncompressedFile: boolean;
  filename: string;
}

type CropHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'w' | 'e';

interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const FULL_CROP: CropRect = { x: 0, y: 0, w: 1, h: 1 };
const MIN_CROP_NORM = 0.06;

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

export function PhotoEditorModal({
  file,
  dark,
  onCancel,
  onSend,
}: {
  file: File;
  dark: boolean;
  onCancel: () => void;
  onSend: (res: PhotoEditResult) => void;
}) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [imgUrl, setImgUrl] = useState<string>('');
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [crop, setCrop] = useState<CropRect>(FULL_CROP);
  const [activeHandle, setActiveHandle] = useState<CropHandle | null>(null);
  const dragRef = useRef<{
    handle: CropHandle;
    startClientX: number;
    startClientY: number;
    startCrop: CropRect;
    stageW: number;
    stageH: number;
  } | null>(null);
  const [caption, setCaption] = useState('');

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setImgUrl(url);
    setCrop(FULL_CROP);
    const img = new Image();
    img.onload = () => setImgEl(img);
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const isCropped =
    crop.x > 0.002 || crop.y > 0.002 || crop.w < 0.998 || crop.h < 0.998;

  const outW = imgEl ? Math.max(1, Math.round(crop.w * imgEl.naturalWidth)) : 0;
  const outH = imgEl ? Math.max(1, Math.round(crop.h * imgEl.naturalHeight)) : 0;

  function beginDrag(handle: CropHandle, e: React.PointerEvent<HTMLElement>) {
    e.preventDefault();
    e.stopPropagation();
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    setActiveHandle(handle);
    dragRef.current = {
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCrop: { ...crop },
      stageW: rect.width,
      stageH: rect.height,
    };
  }

  function handleDragMove(e: React.PointerEvent<HTMLElement>) {
    const d = dragRef.current;
    if (!d) return;
    e.preventDefault();

    const dx = (e.clientX - d.startClientX) / d.stageW;
    const dy = (e.clientY - d.startClientY) / d.stageH;
    const s = d.startCrop;
    const minW = Math.min(0.4, Math.max(MIN_CROP_NORM, 32 / d.stageW));
    const minH = Math.min(0.4, Math.max(MIN_CROP_NORM, 32 / d.stageH));

    let x = s.x;
    let y = s.y;
    let w = s.w;
    let h = s.h;

    if (d.handle === 'move') {
      x = clamp(s.x + dx, 0, 1 - s.w);
      y = clamp(s.y + dy, 0, 1 - s.h);
    } else {
      if (d.handle === 'w' || d.handle === 'nw' || d.handle === 'sw') {
        const right = s.x + s.w;
        x = clamp(s.x + dx, 0, right - minW);
        w = right - x;
      }
      if (d.handle === 'e' || d.handle === 'ne' || d.handle === 'se') {
        w = clamp(s.w + dx, minW, 1 - s.x);
      }
      if (d.handle === 'n' || d.handle === 'nw' || d.handle === 'ne') {
        const bottom = s.y + s.h;
        y = clamp(s.y + dy, 0, bottom - minH);
        h = bottom - y;
      }
      if (d.handle === 's' || d.handle === 'sw' || d.handle === 'se') {
        h = clamp(s.h + dy, minH, 1 - s.y);
      }
    }

    setCrop({ x, y, w, h });
  }

  function endDrag(e: React.PointerEvent<HTMLElement>) {
    if (!dragRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
    setActiveHandle(null);
  }

  function handleExport() {
    if (!imgEl) return;
    const sx = clamp(Math.round(crop.x * imgEl.naturalWidth), 0, imgEl.naturalWidth - 1);
    const sy = clamp(Math.round(crop.y * imgEl.naturalHeight), 0, imgEl.naturalHeight - 1);
    const sw = clamp(Math.round(crop.w * imgEl.naturalWidth), 1, imgEl.naturalWidth - sx);
    const sh = clamp(Math.round(crop.h * imgEl.naturalHeight), 1, imgEl.naturalHeight - sy);

    const scale = Math.min(1, 1920 / Math.max(sw, sh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(sw * scale));
    canvas.height = Math.max(1, Math.round(sh * scale));

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(imgEl, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        onSend({
          blob,
          caption: caption.trim(),
          asSpoiler: false,
          asUncompressedFile: false,
          filename: file.name,
        });
      },
      'image/webp',
      0.9
    );
  }

  const surface = dark ? 'bg-[#17212B] border-[#232E3C] text-[#F5F7FA]' : 'bg-white border-[#EAECEF] text-[#222]';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-xs" onClick={onCancel}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[92vh] w-full max-w-xl flex-col rounded-2xl border p-4 shadow-2xl ${surface}`}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Crop className="h-4 w-4 text-[#2AABEE]" />
            <h3 className="text-sm font-semibold">Обрезка фото</h3>
            {outW > 0 && outH > 0 && (
              <span
                className={`rounded-lg px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                  dark ? 'bg-white/[0.07] text-[#8B9EB0]' : 'bg-[#F0F2F5] text-[#667085]'
                }`}
              >
                {outW} × {outH}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {isCropped && (
              <button
                type="button"
                onClick={() => setCrop(FULL_CROP)}
                className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-medium transition-colors ${
                  dark ? 'bg-white/[0.08] text-[#D7E3F0] hover:bg-white/[0.14]' : 'bg-[#F0F2F5] text-[#333] hover:bg-[#E4E7EC]'
                }`}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Сбросить</span>
              </button>
            )}
            <button
              type="button"
              onClick={onCancel}
              className="rounded-full p-1 text-[#8A94A6] hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="relative flex max-h-[54vh] min-h-[220px] items-center justify-center overflow-hidden rounded-xl bg-[#090D12] p-3 select-none">
          {imgUrl && (
            <div ref={stageRef} className="relative inline-block max-h-[50vh] max-w-full leading-none">
              <img
                src={imgUrl}
                alt="Предпросмотр фото"
                draggable={false}
                className="block max-h-[50vh] max-w-full object-contain pointer-events-none select-none"
              />

              {/* Interactive manual crop overlay */}
              <div className="absolute inset-0 overflow-hidden">
                <div
                  onPointerDown={(e) => beginDrag('move', e)}
                  onPointerMove={handleDragMove}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  style={{
                    left: `${crop.x * 100}%`,
                    top: `${crop.y * 100}%`,
                    width: `${crop.w * 100}%`,
                    height: `${crop.h * 100}%`,
                    boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.62)',
                  }}
                  className="absolute cursor-move touch-none border-[1.5px] border-white/95"
                >
                  {/* Rule-of-thirds gridlines */}
                  <div
                    className={`pointer-events-none absolute inset-0 transition-opacity duration-150 ${
                      activeHandle ? 'opacity-70' : 'opacity-30'
                    }`}
                  >
                    <div className="absolute left-1/3 top-0 h-full w-px bg-white/75" />
                    <div className="absolute left-2/3 top-0 h-full w-px bg-white/75" />
                    <div className="absolute left-0 top-1/3 h-px w-full bg-white/75" />
                    <div className="absolute left-0 top-2/3 h-px w-full bg-white/75" />
                  </div>

                  {/* Corner handles (NW, NE, SW, SE) */}
                  <div
                    onPointerDown={(e) => beginDrag('nw', e)}
                    onPointerMove={handleDragMove}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    className="absolute -left-2.5 -top-2.5 h-6 w-6 cursor-nwse-resize touch-none"
                  >
                    <div className="absolute left-2 top-2 h-3.5 w-3.5 border-l-[3px] border-t-[3px] border-white drop-shadow" />
                  </div>
                  <div
                    onPointerDown={(e) => beginDrag('ne', e)}
                    onPointerMove={handleDragMove}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    className="absolute -right-2.5 -top-2.5 h-6 w-6 cursor-nesw-resize touch-none"
                  >
                    <div className="absolute right-2 top-2 h-3.5 w-3.5 border-r-[3px] border-t-[3px] border-white drop-shadow" />
                  </div>
                  <div
                    onPointerDown={(e) => beginDrag('sw', e)}
                    onPointerMove={handleDragMove}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    className="absolute -bottom-2.5 -left-2.5 h-6 w-6 cursor-nesw-resize touch-none"
                  >
                    <div className="absolute bottom-2 left-2 h-3.5 w-3.5 border-b-[3px] border-l-[3px] border-white drop-shadow" />
                  </div>
                  <div
                    onPointerDown={(e) => beginDrag('se', e)}
                    onPointerMove={handleDragMove}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    className="absolute -bottom-2.5 -right-2.5 h-6 w-6 cursor-nwse-resize touch-none"
                  >
                    <div className="absolute bottom-2 right-2 h-3.5 w-3.5 border-b-[3px] border-r-[3px] border-white drop-shadow" />
                  </div>

                  {/* Edge handles (N, S, W, E) */}
                  <div
                    onPointerDown={(e) => beginDrag('n', e)}
                    onPointerMove={handleDragMove}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    className="absolute -top-2 left-1/2 flex h-4 w-10 -translate-x-1/2 cursor-ns-resize items-center justify-center touch-none"
                  >
                    <div className="h-[3px] w-6 rounded-full bg-white shadow" />
                  </div>
                  <div
                    onPointerDown={(e) => beginDrag('s', e)}
                    onPointerMove={handleDragMove}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    className="absolute -bottom-2 left-1/2 flex h-4 w-10 -translate-x-1/2 cursor-ns-resize items-center justify-center touch-none"
                  >
                    <div className="h-[3px] w-6 rounded-full bg-white shadow" />
                  </div>
                  <div
                    onPointerDown={(e) => beginDrag('w', e)}
                    onPointerMove={handleDragMove}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    className="absolute -left-2 top-1/2 flex h-10 w-4 -translate-y-1/2 cursor-ew-resize items-center justify-center touch-none"
                  >
                    <div className="h-6 w-[3px] rounded-full bg-white shadow" />
                  </div>
                  <div
                    onPointerDown={(e) => beginDrag('e', e)}
                    onPointerMove={handleDragMove}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    className="absolute -right-2 top-1/2 flex h-10 w-4 -translate-y-1/2 cursor-ew-resize items-center justify-center touch-none"
                  >
                    <div className="h-6 w-[3px] rounded-full bg-white shadow" />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <p className="mt-2 text-center text-[11px] text-[#8A94A6]">
          Потяните углы или края рамки для ручной обрезки
        </p>

        <div className="mt-3 flex items-center gap-2">
          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleExport();
              }
            }}
            placeholder="Добавить подпись…"
            className={`flex-1 rounded-xl border px-3 py-2 text-xs focus:outline-none ${
              dark ? 'border-white/10 bg-[#0D1017] text-white' : 'border-[#DCE1E6] bg-[#F4F6F9]'
            }`}
          />
          <button
            type="button"
            onClick={handleExport}
            disabled={!imgEl}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#0077FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0066DD] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Отправить</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// 2. Global Persistent Audio Player Bar (1x / 1.5x / 2x across chats!)
// =============================================================================

export interface GlobalAudioTrack {
  src: string;
  title: string;
  author?: string;
}

export function GlobalAudioPlayerBar({
  track,
  dark,
  onClose,
}: {
  track: GlobalAudioTrack;
  dark: boolean;
  onClose: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(true);
  const [rate, setRate] = useState<1 | 1.5 | 2>(1);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.src = track.src;
    a.playbackRate = rate;
    a.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  }, [track.src]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = rate;
  }, [rate]);

  function fmt(sec: number) {
    if (!Number.isFinite(sec) || sec <= 0) return '0:00';
    return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
  }

  return (
    <div
      className={`flex shrink-0 items-center gap-3 border-b px-3 py-1.5 text-xs ${
        dark ? 'border-[#232E3C] bg-[#141D26] text-white' : 'border-[#EAECEF] bg-[#F2F7FC] text-[#111]'
      }`}
    >
      <audio
        ref={audioRef}
        onTimeUpdate={(e) => setCur(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDur(e.currentTarget.duration)}
        onEnded={() => setPlaying(false)}
      />
      <button
        type="button"
        onClick={() => {
          const a = audioRef.current;
          if (!a) return;
          if (a.paused) a.play().then(() => setPlaying(true)).catch(() => {});
          else {
            a.pause();
            setPlaying(false);
          }
        }}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0088CC] text-white"
      >
        {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="ml-0.5 h-3.5 w-3.5" />}
      </button>
      <Volume2 className="hidden h-3.5 w-3.5 shrink-0 text-[#2AABEE] sm:block" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="truncate font-semibold">{track.title}</span>
          <span className="shrink-0 font-mono text-[10px] opacity-70">
            {fmt(cur)} / {fmt(dur)}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={dur || 1}
          step={0.1}
          value={cur}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (audioRef.current) audioRef.current.currentTime = v;
            setCur(v);
          }}
          className="h-1 w-full accent-[#0088CC]"
        />
      </div>
      <button
        type="button"
        onClick={() => setRate((r) => (r === 1 ? 1.5 : r === 1.5 ? 2 : 1))}
        className="rounded-lg bg-[#0088CC]/20 px-2 py-1 text-[11px] font-bold text-[#2AABEE]"
        title="Скорость воспроизведения"
      >
        {rate}x
      </button>
      <button type="button" onClick={onClose} className="rounded-lg p-1 opacity-70 hover:opacity-100">
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

// =============================================================================
// 3. Create Checklist Modal & Share Contact Modal
// =============================================================================

export function CreateChecklistModal({
  dark,
  onClose,
  onCreate,
}: {
  dark: boolean;
  onClose: () => void;
  onCreate: (encodedChecklist: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [items, setItems] = useState<string[]>(['', '']);
  const surface = dark ? 'bg-[#17212B] border-[#232E3C] text-[#F5F7FA]' : 'bg-white border-[#EAECEF] text-[#222]';
  const inputCls = dark
    ? 'w-full rounded-xl border border-white/10 bg-[#0D1017] px-3 py-2 text-xs text-white'
    : 'w-full rounded-xl border border-[#DCE1E6] bg-[#F4F6F9] px-3 py-2 text-xs text-[#111]';

  function handleSubmit() {
    const cleanItems = items.map((s) => s.replace(/[|\]]/g, '').trim()).filter(Boolean);
    if (!title.trim() || cleanItems.length === 0) return;
    const cleanTitle = title.replace(/[|\]]/g, '').trim();
    const payload = `[checklist:${cleanTitle}|${cleanItems.map((it) => `0:${it}`).join('|')}]`;
    onCreate(payload);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className={`w-full max-w-md rounded-2xl border p-5 shadow-2xl ${surface}`}>
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckSquare className="h-4 w-4 text-[#2AABEE]" />
            <h3 className="text-sm font-semibold">Создать чеклист / задачи</h3>
          </div>
          <button type="button" onClick={onClose} className="text-[#8A94A6]">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Название списка (например, Релиз Vondic)"
            className={inputCls}
          />
          <div className="max-h-52 space-y-1.5 overflow-y-auto">
            {items.map((val, idx) => (
              <div key={idx} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={val}
                  onChange={(e) =>
                    setItems((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                  }
                  placeholder={`Задача #${idx + 1}`}
                  className={inputCls}
                />
                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded-lg p-1.5 text-red-400 hover:bg-red-500/15"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
          {items.length < 12 && (
            <button
              type="button"
              onClick={() => setItems((prev) => [...prev, ''])}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#2AABEE] hover:underline"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Добавить пункт</span>
            </button>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="rounded-xl px-3 py-1.5 text-xs text-[#8A94A6]">
              Отмена
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              className="rounded-xl bg-[#0077FF] px-4 py-1.5 text-xs font-semibold text-white"
            >
              Отправить чеклист
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ShareContactModal({
  friends,
  dark,
  onClose,
  onSelect,
}: {
  friends: string[];
  dark: boolean;
  onClose: () => void;
  onSelect: (contactPayload: string) => void;
}) {
  const [customUser, setCustomUser] = useState('');
  const [customNote, setCustomNote] = useState('');
  const surface = dark ? 'bg-[#17212B] border-[#232E3C] text-[#F5F7FA]' : 'bg-white border-[#EAECEF] text-[#222]';
  const inputCls = dark
    ? 'w-full rounded-xl border border-white/10 bg-[#0D1017] px-3 py-2 text-xs text-white'
    : 'w-full rounded-xl border border-[#DCE1E6] bg-[#F4F6F9] px-3 py-2 text-xs text-[#111]';

  function sendContact(uname: string, note = '') {
    const clean = uname.replace(/^@/, '').replace(/[|\]]/g, '').trim();
    if (!clean) return;
    const cleanNote = note.replace(/[|\]]/g, '').trim();
    onSelect(`[contact:${clean}|@${clean}|${cleanNote}]`);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className={`w-full max-w-sm rounded-2xl border p-5 shadow-2xl ${surface}`}>
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-[#2AABEE]" />
            <h3 className="text-sm font-semibold">Отправить контакт</h3>
          </div>
          <button type="button" onClick={onClose} className="text-[#8A94A6]">
            <X className="h-4 w-4" />
          </button>
        </div>

        {friends.length > 0 && (
          <div className="mb-3 max-h-40 space-y-1 overflow-y-auto">
            {friends.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => sendContact(f, 'Контакт Vondic')}
                className="flex w-full items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2 text-xs hover:bg-white/[0.08]"
              >
                <span className="font-semibold">@{f}</span>
                <span className="text-[10px] text-[#2AABEE]">Отправить</span>
              </button>
            ))}
          </div>
        )}

        <div className="space-y-2 border-t border-white/10 pt-3">
          <input
            type="text"
            value={customUser}
            onChange={(e) => setCustomUser(e.target.value)}
            placeholder="@username"
            className={inputCls}
          />
          <input
            type="text"
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            placeholder="Подпись (необязательно)"
            className={inputCls}
          />
          <button
            type="button"
            onClick={() => sendContact(customUser, customNote)}
            className="w-full rounded-xl bg-[#0077FF] py-2 text-xs font-semibold text-white"
          >
            Отправить карточку контакта
          </button>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// 4. App Passcode Lock Overlay (4-digit PIN screen)
// =============================================================================

export function AppPasscodeLockOverlay({ onUnlocked }: { onUnlocked: () => void }) {
  const [pin, setPin] = useState('');
  const [err, setErr] = useState(false);

  async function tryDigit(d: string) {
    const next = (pin + d).slice(0, 4);
    setPin(next);
    setErr(false);
    if (next.length === 4) {
      const ok = await verifyAppPasscode(next);
      if (ok) {
        onUnlocked();
      } else {
        setErr(true);
        setTimeout(() => setPin(''), 300);
      }
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0D1117]/98 p-6 text-white backdrop-blur-xl">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0088CC]/20 text-[#2AABEE]">
        <Lock className="h-7 w-7" />
      </div>
      <h2 className="mt-4 text-lg font-semibold">Vondic заблокирован</h2>
      <p className="mt-1 text-xs text-[#8B9EB0]">Введите 4-значный код-пароль приложения</p>

      <div className="mt-5 flex gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={`h-3.5 w-3.5 rounded-full border-2 transition-all ${
              err
                ? 'border-red-500 bg-red-500'
                : i < pin.length
                  ? 'border-[#2AABEE] bg-[#2AABEE]'
                  : 'border-white/30'
            }`}
          />
        ))}
      </div>
      {err && <div className="mt-2 text-xs text-red-400">Неверный код-пароль</div>}

      <div className="mt-6 grid grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k, idx) =>
          k === '' ? (
            <div key={idx} />
          ) : (
            <button
              key={idx}
              type="button"
              onClick={() => (k === '⌫' ? setPin((p) => p.slice(0, -1)) : void tryDigit(k))}
              className="btn-tactile flex h-14 w-14 items-center justify-center rounded-full bg-white/10 text-lg font-semibold hover:bg-white/20"
            >
              {k}
            </button>
          )
        )}
      </div>
    </div>
  );
}
