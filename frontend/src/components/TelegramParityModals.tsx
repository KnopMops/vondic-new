import { useEffect, useRef, useState } from 'react';
import {
  X,
  RotateCw,
  Crop,
  Pencil,
  EyeOff,
  Send,
  FileDown,
  Play,
  Pause,
  Volume2,
  CheckSquare,
  Plus,
  Trash2,
  UserCheck,
  Lock,
  Undo2,
} from 'lucide-react';
import { verifyAppPasscode } from '../lib/appPasscode';

// =============================================================================
// 1. Photo Editor Modal (Rotate, Crop Aspect, Draw, Spoiler, Compressed vs Raw File)
// =============================================================================

export interface PhotoEditResult {
  blob: Blob;
  caption: string;
  asSpoiler: boolean;
  asUncompressedFile: boolean;
  filename: string;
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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [rotation, setRotation] = useState(0);
  const [cropAspect, setCropAspect] = useState<'orig' | '1:1' | '16:9' | '4:3'>('orig');
  const [drawMode, setDrawMode] = useState(false);
  const [drawColor, setDrawColor] = useState('#FF3B30');
  const [strokes, setStrokes] = useState<Array<{ color: string; pts: Array<{ x: number; y: number }> }>>([]);
  const drawingRef = useRef(false);
  const [caption, setCaption] = useState('');
  const [asSpoiler, setAsSpoiler] = useState(false);
  const [asFile, setAsFile] = useState(false);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => setImgEl(img);
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imgEl) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rad = (rotation * Math.PI) / 180;
    const swap = rotation % 180 !== 0;
    const srcW = swap ? imgEl.height : imgEl.width;
    const srcH = swap ? imgEl.width : imgEl.height;

    let targetW = srcW;
    let targetH = srcH;
    if (cropAspect === '1:1') {
      const s = Math.min(srcW, srcH);
      targetW = s;
      targetH = s;
    } else if (cropAspect === '16:9') {
      if (srcW / srcH > 16 / 9) targetW = Math.round((srcH * 16) / 9);
      else targetH = Math.round((srcW * 9) / 16);
    } else if (cropAspect === '4:3') {
      if (srcW / srcH > 4 / 3) targetW = Math.round((srcH * 4) / 3);
      else targetH = Math.round((srcW * 3) / 4);
    }

    const scale = Math.min(1, 960 / Math.max(targetW, targetH));
    canvas.width = Math.max(64, Math.round(targetW * scale));
    canvas.height = Math.max(64, Math.round(targetH * scale));

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(rad);
    const drawW = imgEl.width * scale;
    const drawH = imgEl.height * scale;
    ctx.drawImage(imgEl, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    for (const s of strokes) {
      if (s.pts.length < 2) continue;
      ctx.beginPath();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = Math.max(3, canvas.width * 0.008);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.moveTo(s.pts[0].x * canvas.width, s.pts[0].y * canvas.height);
      for (let i = 1; i < s.pts.length; i++) {
        ctx.lineTo(s.pts[i].x * canvas.width, s.pts[i].y * canvas.height);
      }
      ctx.stroke();
    }
  }, [imgEl, rotation, cropAspect, strokes]);

  function getNormPt(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
  }

  function handleExport() {
    if (asFile && rotation === 0 && cropAspect === 'orig' && strokes.length === 0) {
      onSend({ blob: file, caption: caption.trim(), asSpoiler: false, asUncompressedFile: true, filename: file.name });
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const mime = asFile ? 'image/png' : 'image/webp';
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        onSend({
          blob,
          caption: caption.trim(),
          asSpoiler: !asFile && asSpoiler,
          asUncompressedFile: asFile,
          filename: file.name,
        });
      },
      mime,
      asFile ? 1.0 : 0.86
    );
  }

  const surface = dark ? 'bg-[#17212B] border-[#232E3C] text-[#F5F7FA]' : 'bg-white border-[#EAECEF] text-[#222]';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-xs" onClick={onCancel}>
      <div onClick={(e) => e.stopPropagation()} className={`flex max-h-[92vh] w-full max-w-xl flex-col rounded-2xl border p-4 shadow-2xl ${surface}`}>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Редактор фото</h3>
          <button type="button" onClick={onCancel} className="rounded-full p-1 text-[#8A94A6] hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative flex max-h-[48vh] min-h-[200px] items-center justify-center overflow-hidden rounded-xl bg-black/80">
          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              if (!drawMode) return;
              drawingRef.current = true;
              const pt = getNormPt(e);
              setStrokes((prev) => [...prev, { color: drawColor, pts: [pt] }]);
            }}
            onPointerMove={(e) => {
              if (!drawMode || !drawingRef.current) return;
              const pt = getNormPt(e);
              setStrokes((prev) => {
                if (prev.length === 0) return prev;
                const copy = prev.slice();
                copy[copy.length - 1] = {
                  ...copy[copy.length - 1],
                  pts: [...copy[copy.length - 1].pts, pt],
                };
                return copy;
              });
            }}
            onPointerUp={() => {
              drawingRef.current = false;
            }}
            className={`max-h-[48vh] max-w-full object-contain ${drawMode ? 'cursor-crosshair touch-none' : ''} ${
              asSpoiler ? 'blur-lg' : ''
            }`}
          />
          {asSpoiler && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="rounded-full bg-black/65 px-3 py-1 text-xs font-semibold text-white">
                ✨ Спойлер — скроет фото до клика
              </span>
            </div>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            className="inline-flex items-center gap-1 rounded-xl bg-white/[0.08] px-2.5 py-1.5 hover:bg-white/[0.14]"
          >
            <RotateCw className="h-3.5 w-3.5" />
            <span>Повернуть</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const order: Array<'orig' | '1:1' | '16:9' | '4:3'> = ['orig', '1:1', '16:9', '4:3'];
              setCropAspect(order[(order.indexOf(cropAspect) + 1) % order.length]);
            }}
            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 ${
              cropAspect !== 'orig' ? 'bg-[#0077FF]/25 text-[#4F9EFF]' : 'bg-white/[0.08]'
            }`}
          >
            <Crop className="h-3.5 w-3.5" />
            <span>Обрезка: {cropAspect === 'orig' ? 'Оригинал' : cropAspect}</span>
          </button>
          <button
            type="button"
            onClick={() => setDrawMode((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 ${
              drawMode ? 'bg-[#0077FF] text-white' : 'bg-white/[0.08]'
            }`}
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>Рисовать</span>
          </button>
          {drawMode && (
            <div className="flex items-center gap-1">
              {['#FF3B30', '#FFCC00', '#34C759', '#007AFF', '#FFFFFF'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setDrawColor(c)}
                  style={{ backgroundColor: c }}
                  className={`h-5 w-5 rounded-full border-2 ${drawColor === c ? 'border-white scale-110' : 'border-transparent'}`}
                />
              ))}
              {strokes.length > 0 && (
                <button
                  type="button"
                  onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                  className="rounded-lg bg-white/10 p-1"
                  title="Отменить штрих"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={() => setAsSpoiler((v) => !v)}
            disabled={asFile}
            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 disabled:opacity-40 ${
              asSpoiler ? 'bg-amber-500/25 text-amber-300' : 'bg-white/[0.08]'
            }`}
          >
            <EyeOff className="h-3.5 w-3.5" />
            <span>Спойлер</span>
          </button>
          <button
            type="button"
            onClick={() => setAsFile((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 ${
              asFile ? 'bg-[#10B981]/25 text-[#34D399]' : 'bg-white/[0.08]'
            }`}
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>{asFile ? 'Без сжатия (файл)' : 'Сжато (WebP)'}</span>
          </button>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Добавить подпись…"
            className={`flex-1 rounded-xl border px-3 py-2 text-xs focus:outline-none ${
              dark ? 'border-white/10 bg-[#0D1017] text-white' : 'border-[#DCE1E6] bg-[#F4F6F9]'
            }`}
          />
          <button
            type="button"
            onClick={handleExport}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#0077FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0066DD]"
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
