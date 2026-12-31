import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Smile, Sparkles, Film, Search, Plus, Upload, Check, Copy, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE } from '../lib/config';
import { useSecureMedia } from '../lib/mediaLoader';
import { compressImageToWebp } from '../lib/mediaCompress';

interface EmojiStickerPickerProps {
  token?: string;
  onSelectEmoji: (emoji: string) => void;
  onSelectSticker: (payload: string) => void;
}

interface CustomPack {
  slug: string;
  title: string;
  author: string;
  cover_url?: string;
  installs?: string;
}

interface CustomSticker {
  id: string;
  pack_slug: string;
  url: string;
  emoji: string;
  label: string;
}

interface GifItem {
  id: string;
  url: string;
  title: string;
}

const EMOJI_GROUPS: Array<{ title: string; items: string[] }> = [
  {
    title: 'Популярные',
    items: ['😀', '😂', '🥰', '😎', '🤩', '🥳', '🤯', '🤔', '😅', '😭', '😡', '👍', '👎', '🔥', '❤️', '💯', '🎉', '🙏', '👀', '🚀'],
  },
  {
    title: 'Жесты и реакции',
    items: ['👏', '🙌', '🤝', '✌️', '🤞', '🫡', '🫶', '💪', '⚡', '💎', '🏆', '🎯', '✅', '❌', '⚠️', '💡', '📌', '💬', '🎧', '💻'],
  },
];

export const WEBP_STICKERS: Array<{ id: string; src: string; label: string }> = [
  { id: 'rocket', src: '/stickers/rocket.webp', label: 'Полетели!' },
  { id: 'fire', src: '/stickers/fire.webp', label: 'Огонь!' },
  { id: 'salute', src: '/stickers/salute.webp', label: 'Принято!' },
  { id: 'party', src: '/stickers/party.webp', label: 'Празднуем!' },
  { id: 'shock', src: '/stickers/shock.webp', label: 'Шок-контент' },
  { id: 'coffee', src: '/stickers/coffee.webp', label: 'Кофе-брейк' },
  { id: 'deploy', src: '/stickers/deploy.webp', label: 'В прод!' },
  { id: 'love', src: '/stickers/love.webp', label: 'Обожаю' },
  { id: 'sleep', src: '/stickers/sleep.webp', label: 'Спать пора' },
];

export const WEBP_GIF_CARDS: Array<{ id: string; src: string; label: string }> = [
  { id: 'gif_popcorn', src: '/stickers/gif_popcorn.webp', label: 'Попкорн' },
  { id: 'gif_dance', src: '/stickers/gif_dance.webp', label: 'Танцы' },
  { id: 'gif_clap', src: '/stickers/gif_clap.webp', label: 'Аплодисменты' },
  { id: 'gif_eyes', src: '/stickers/gif_eyes.webp', label: 'Смотрю...' },
  { id: 'gif_cat', src: '/stickers/gif_cat.webp', label: 'Котик' },
  { id: 'gif_bolt', src: '/stickers/gif_bolt.webp', label: 'Молниеносно' },
];

function CustomStickerThumb({ url, label }: { url: string; label: string }) {
  const isMedia = url.startsWith('/media/');
  const secureSrc = useSecureMedia(isMedia ? `${API_BASE}${url}` : '');
  const src = isMedia ? secureSrc : url;
  if (!src) return <div className="h-[78px] w-[78px] animate-pulse rounded-xl bg-white/10" />;
  return (
    <img
      src={src}
      alt={label}
      width={78}
      height={78}
      loading="lazy"
      decoding="async"
      className="h-[78px] w-[78px] rounded-xl object-contain"
    />
  );
}

export function EmojiStickerPicker({ token = '', onSelectEmoji, onSelectSticker }: EmojiStickerPickerProps) {
  const [tab, setTab] = useState<'emoji' | 'stickers' | 'gif'>('emoji');
  const [packs, setPacks] = useState<CustomPack[]>([]);
  const [customStickers, setCustomStickers] = useState<CustomSticker[]>([]);
  const [installedSlugs, setInstalledSlugs] = useState<string[]>([]);
  const [activePack, setActivePack] = useState<string>('builtin');
  const [creatingPack, setCreatingPack] = useState(false);
  const [newPackSlug, setNewPackSlug] = useState('');
  const [newPackTitle, setNewPackTitle] = useState('');
  const [uploadingStk, setUploadingStk] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [gifQuery, setGifQuery] = useState('');
  const [gifResults, setGifResults] = useState<GifItem[]>(
    WEBP_GIF_CARDS.map((g) => ({ id: g.id, url: g.src, title: g.label }))
  );
  const [gifLoading, setGifLoading] = useState(false);

  async function loadPacks() {
    try {
      const res = await fetch(`${API_BASE}/api/stickers/packs/list`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const d = await res.json();
      if (Array.isArray(d.packs)) setPacks(d.packs);
      if (Array.isArray(d.stickers)) setCustomStickers(d.stickers);
      if (Array.isArray(d.installed)) {
        setInstalledSlugs(d.installed.map((x: { pack_slug: string }) => x.pack_slug));
      }
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    if (tab === 'stickers') {
      void loadPacks();
    }
  }, [tab]);

  useEffect(() => {
    if (tab !== 'gif') return;
    const t = window.setTimeout(async () => {
      setGifLoading(true);
      try {
        const res = await fetch(`${API_BASE}/api/gifs/search?q=${encodeURIComponent(gifQuery.trim())}`);
        const d = await res.json();
        if (Array.isArray(d.items)) {
          setGifResults(d.items);
        } else if (Array.isArray(d.results)) {
          // Tenor v2 format
          const mapped: GifItem[] = d.results
            .map((r: { id: string; content_description?: string; media_formats?: { tinygif?: { url: string }; webp?: { url: string } } }) => ({
              id: r.id,
              url: r.media_formats?.webp?.url || r.media_formats?.tinygif?.url || '',
              title: r.content_description || 'GIF',
            }))
            .filter((x: GifItem) => x.url);
          setGifResults(mapped);
        }
      } catch {
        // fallback to local list
      } finally {
        setGifLoading(false);
      }
    }, 250);
    return () => window.clearTimeout(t);
  }, [gifQuery, tab]);

  async function handleCreatePack() {
    if (!token || !newPackSlug.trim() || !newPackTitle.trim()) return;
    const res = await fetch(`${API_BASE}/api/stickers/packs/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, slug: newPackSlug.trim(), title: newPackTitle.trim() }),
    });
    const d = await res.json();
    if (d.error) {
      toast.error(d.message || 'Не удалось создать пак');
      return;
    }
    toast.success(`Стикерпак «${d.title}» создан!`);
    setCreatingPack(false);
    setNewPackSlug('');
    setNewPackTitle('');
    await loadPacks();
    setActivePack(d.slug);
  }

  async function handleUploadSticker(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !token || activePack === 'builtin') return;
    setUploadingStk(true);
    try {
      const { blob } = await compressImageToWebp(file, 512, 0.85);
      const upRes = await fetch(`${API_BASE}/api/media/upload?ext=webp`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/webp' },
        body: blob,
      });
      const upData = await upRes.json();
      if (!upData.url) {
        toast.error('Ошибка загрузки файла');
        return;
      }
      const addRes = await fetch(`${API_BASE}/api/stickers/packs/add-sticker`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          pack_slug: activePack,
          url: upData.url,
          emoji: '✨',
          label: file.name.replace(/\.[^.]+$/, ''),
        }),
      });
      const addData = await addRes.json();
      if (addData.error) toast.error(addData.message);
      else {
        toast.success('Стикер добавлен в пак!');
        await loadPacks();
      }
    } finally {
      setUploadingStk(false);
    }
  }

  async function toggleInstallPack(slug: string) {
    if (!token) return;
    const isInst = installedSlugs.includes(slug);
    await fetch(`${API_BASE}/api/stickers/packs/${isInst ? 'uninstall' : 'install'}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, slug }),
    });
    await loadPacks();
  }

  const activePackStickers = customStickers.filter((s) => s.pack_slug === activePack);

  return (
    <div className="w-[min(340px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-white/10 bg-[#151A24] shadow-2xl">
      <div className="flex items-center border-b border-white/[0.08] p-1.5">
        {(
          [
            ['emoji', Smile, 'Эмодзи'],
            ['stickers', Sparkles, 'Стикерпаки'],
            ['gif', Film, 'GIF'],
          ] as const
        ).map(([k, Icon, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-medium transition-colors ${
              tab === k ? 'bg-[#0077FF]/20 text-[#4F9EFF]' : 'text-[#8A94A6] hover:bg-white/[0.05] hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {tab === 'stickers' && (
        <div className="flex items-center gap-1 overflow-x-auto border-b border-white/[0.06] px-2 py-1.5 text-[11px]">
          <button
            type="button"
            onClick={() => setActivePack('builtin')}
            className={`shrink-0 rounded-lg px-2 py-1 font-medium ${
              activePack === 'builtin' ? 'bg-[#0077FF] text-white' : 'bg-white/[0.05] text-[#A3ACBC]'
            }`}
          >
            Базовый
          </button>
          {packs.map((p) => (
            <button
              key={p.slug}
              type="button"
              onClick={() => setActivePack(p.slug)}
              className={`shrink-0 rounded-lg px-2 py-1 font-medium ${
                activePack === p.slug ? 'bg-[#0077FF] text-white' : 'bg-white/[0.05] text-[#A3ACBC]'
              }`}
            >
              {p.title}
            </button>
          ))}
          {token && (
            <button
              type="button"
              onClick={() => setCreatingPack((v) => !v)}
              title="Создать свой стикерпак"
              className="ml-auto flex shrink-0 items-center gap-1 rounded-lg bg-[#10B981]/20 px-2 py-1 font-medium text-[#34D399] hover:bg-[#10B981]/30"
            >
              <Plus className="h-3 w-3" />
              <span>Пак</span>
            </button>
          )}
        </div>
      )}

      {tab === 'gif' && (
        <div className="border-b border-white/[0.06] p-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#6D7686]" />
            <input
              type="text"
              value={gifQuery}
              onChange={(e) => setGifQuery(e.target.value)}
              placeholder="Поиск GIF (кот, огонь, танцы, party)…"
              className="w-full rounded-xl border border-white/10 bg-[#0D1017] py-1.5 pl-8 pr-3 text-xs text-white placeholder-[#6D7686] focus:border-[#0077FF] focus:outline-none"
            />
          </div>
        </div>
      )}

      <div className="scroll-contain max-h-[260px] overflow-y-auto p-3">
        {tab === 'emoji' && (
          <div className="space-y-3">
            {EMOJI_GROUPS.map((g) => (
              <div key={g.title}>
                <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#6D7686]">{g.title}</div>
                <div className="grid grid-cols-8 gap-1">
                  {g.items.map((e) => (
                    <button
                      key={e}
                      type="button"
                      onClick={() => onSelectEmoji(e)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-lg transition-transform hover:scale-125 hover:bg-white/10"
                    >
                      {e}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'stickers' && creatingPack && (
          <div className="mb-3 space-y-2 rounded-xl border border-white/10 bg-black/25 p-2.5">
            <div className="text-[11px] font-semibold text-white">Новый стикерпак WebP</div>
            <input
              type="text"
              value={newPackTitle}
              onChange={(e) => setNewPackTitle(e.target.value)}
              placeholder="Название (например, Коты)"
              className="w-full rounded-lg border border-white/10 bg-[#0D1017] px-2.5 py-1.5 text-xs text-white"
            />
            <input
              type="text"
              value={newPackSlug}
              onChange={(e) => setNewPackSlug(e.target.value.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase())}
              placeholder="slug (например, cats_pack)"
              className="w-full rounded-lg border border-white/10 bg-[#0D1017] px-2.5 py-1.5 text-xs text-white"
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setCreatingPack(false)}
                className="rounded-lg px-2.5 py-1 text-[11px] text-[#8A94A6]"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={handleCreatePack}
                className="rounded-lg bg-[#0077FF] px-3 py-1 text-[11px] font-medium text-white"
              >
                Создать
              </button>
            </div>
          </div>
        )}

        {tab === 'stickers' && activePack === 'builtin' && (
          <div className="grid grid-cols-3 gap-2">
            {WEBP_STICKERS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectSticker(`[sticker_webp:${s.src}|${s.label}]`)}
                className="btn-tactile flex flex-col items-center justify-center rounded-xl p-1 transition-transform hover:scale-105"
              >
                <img
                  src={s.src}
                  alt={s.label}
                  width={84}
                  height={84}
                  loading="lazy"
                  decoding="async"
                  className="h-[84px] w-[84px] rounded-xl object-contain"
                />
              </button>
            ))}
          </div>
        )}

        {tab === 'stickers' && activePack !== 'builtin' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1.5">
                <input ref={fileRef} type="file" accept="image/*" onChange={handleUploadSticker} className="hidden" />
                {token && (
                  <button
                    type="button"
                    disabled={uploadingStk}
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0077FF]/20 px-2 py-1 font-medium text-[#4F9EFF] hover:bg-[#0077FF]/30"
                  >
                    {uploadingStk ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
                    <span>+ WebP</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(`vondic://sticker/${activePack}`);
                    toast.success(`Ссылка vondic://sticker/${activePack} скопирована`);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/[0.06] px-2 py-1 text-[#A3ACBC] hover:text-white"
                >
                  <Copy className="h-3 w-3" />
                  <span>Ссылка</span>
                </button>
              </div>
              {token && (
                <button
                  type="button"
                  onClick={() => toggleInstallPack(activePack)}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/[0.08] px-2 py-1 text-[10px] text-white"
                >
                  {installedSlugs.includes(activePack) ? <Check className="h-3 w-3 text-[#34D399]" /> : <Plus className="h-3 w-3" />}
                  <span>{installedSlugs.includes(activePack) ? 'Добавлен' : 'Добавить'}</span>
                </button>
              )}
            </div>
            {activePackStickers.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#6D7686]">
                В этом паке пока нет стикеров — загрузите первый WebP!
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {activePackStickers.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onSelectSticker(`[sticker_webp:${s.url}|${s.label || s.emoji}]`)}
                    className="btn-tactile flex flex-col items-center justify-center rounded-xl p-1 transition-transform hover:scale-105"
                  >
                    <CustomStickerThumb url={s.url} label={s.label || 'Стикер'} />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'gif' && (
          <>
            {gifLoading ? (
              <div className="py-8 text-center">
                <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#4F9EFF]" />
              </div>
            ) : gifResults.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#6D7686]">Ничего не найдено по запросу «{gifQuery}»</div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {gifResults.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onSelectSticker(`[sticker_webp:${g.url}|${g.title}]`)}
                    className="btn-tactile flex flex-col items-center justify-center rounded-xl p-1 transition-transform hover:scale-105"
                  >
                    <img
                      src={g.url}
                      alt={g.title}
                      width={84}
                      height={84}
                      loading="lazy"
                      decoding="async"
                      className="h-[84px] w-[84px] rounded-xl object-contain"
                    />
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
