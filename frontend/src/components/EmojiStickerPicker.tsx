import { useState } from 'react';
import { Smile, Sparkles, Film } from 'lucide-react';

interface EmojiStickerPickerProps {
  onSelectEmoji: (emoji: string) => void;
  onSelectSticker: (payload: string) => void;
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

export function EmojiStickerPicker({ onSelectEmoji, onSelectSticker }: EmojiStickerPickerProps) {
  const [tab, setTab] = useState<'emoji' | 'stickers' | 'gif'>('emoji');

  return (
    <div className="w-[min(320px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-white/10 bg-[#151A24] shadow-2xl">
      <div className="flex items-center border-b border-white/[0.08] p-1.5">
        {(
          [
            ['emoji', Smile, 'Эмодзи'],
            ['stickers', Sparkles, 'Стикеры WebP'],
            ['gif', Film, 'GIF WebP'],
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

        {tab === 'stickers' && (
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

        {tab === 'gif' && (
          <div className="grid grid-cols-3 gap-2">
            {WEBP_GIF_CARDS.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onSelectSticker(`[sticker_webp:${g.src}|${g.label}]`)}
                className="btn-tactile flex flex-col items-center justify-center rounded-xl p-1 transition-transform hover:scale-105"
              >
                <img
                  src={g.src}
                  alt={g.label}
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
      </div>
    </div>
  );
}
