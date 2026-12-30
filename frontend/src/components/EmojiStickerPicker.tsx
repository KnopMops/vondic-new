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

const STICKERS: Array<{ emoji: string; label: string; bg: string }> = [
  { emoji: '🚀', label: 'Полетели!', bg: 'from-[#0077FF]/30 to-[#06B6D4]/25' },
  { emoji: '🔥', label: 'Огонь!', bg: 'from-[#F97316]/30 to-[#EF4444]/25' },
  { emoji: '🫡', label: 'Принято!', bg: 'from-[#10B981]/30 to-[#059669]/25' },
  { emoji: '🥳', label: 'Празднуем!', bg: 'from-[#EC4899]/30 to-[#8B5CF6]/25' },
  { emoji: '🤯', label: 'Шок-контент', bg: 'from-[#6366F1]/30 to-[#0077FF]/25' },
  { emoji: '☕', label: 'Кофе-брейк', bg: 'from-[#D97706]/30 to-[#78350F]/30' },
  { emoji: '💻', label: 'Деплою в прод', bg: 'from-[#0EA5E9]/30 to-[#1D4ED8]/25' },
  { emoji: '🫶', label: 'Обожаю', bg: 'from-[#F43F5E]/30 to-[#EC4899]/25' },
  { emoji: '😴', label: 'Спать пора', bg: 'from-[#475569]/35 to-[#1E293B]/35' },
];

const GIF_CARDS: Array<{ emoji: string; label: string; bg: string }> = [
  { emoji: '🎬', label: 'GIF · Попкорн', bg: 'from-[#F59E0B]/35 to-[#B45309]/30' },
  { emoji: '💃', label: 'GIF · Танцы', bg: 'from-[#EC4899]/35 to-[#7C3AED]/30' },
  { emoji: '👏', label: 'GIF · Аплодисменты', bg: 'from-[#10B981]/35 to-[#047857]/30' },
  { emoji: '👀', label: 'GIF · Смотрю...', bg: 'from-[#3B82F6]/35 to-[#1D4ED8]/30' },
  { emoji: '🐱', label: 'GIF · Котик', bg: 'from-[#F472B6]/35 to-[#9333EA]/30' },
  { emoji: '⚡', label: 'GIF · Молниеносно', bg: 'from-[#EAB308]/35 to-[#EA580C]/30' },
];

export function EmojiStickerPicker({ onSelectEmoji, onSelectSticker }: EmojiStickerPickerProps) {
  const [tab, setTab] = useState<'emoji' | 'stickers' | 'gif'>('emoji');

  return (
    <div className="w-[min(320px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-white/10 bg-[#151A24] shadow-2xl">
      <div className="flex items-center border-b border-white/[0.08] p-1.5">
        {(
          [
            ['emoji', Smile, 'Эмодзи'],
            ['stickers', Sparkles, 'Стикеры'],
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

      <div className="max-h-[260px] overflow-y-auto p-3">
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
            {STICKERS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => onSelectSticker(`[sticker:${s.emoji}|${s.label}|${s.bg}]`)}
                className={`flex flex-col items-center justify-center rounded-xl bg-gradient-to-br ${s.bg} p-2.5 text-center transition-transform hover:scale-105`}
              >
                <span className="text-3xl leading-none">{s.emoji}</span>
                <span className="mt-1 text-[10px] font-medium text-white/90">{s.label}</span>
              </button>
            ))}
          </div>
        )}

        {tab === 'gif' && (
          <div className="grid grid-cols-2 gap-2">
            {GIF_CARDS.map((g) => (
              <button
                key={g.label}
                type="button"
                onClick={() => onSelectSticker(`[sticker:${g.emoji}|${g.label}|${g.bg}]`)}
                className={`flex flex-col items-center justify-center rounded-xl bg-gradient-to-br ${g.bg} p-3 text-center transition-transform hover:scale-[1.03]`}
              >
                <span className="animate-bounce text-3xl leading-none">{g.emoji}</span>
                <span className="mt-1.5 text-[10px] font-semibold text-white">{g.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
