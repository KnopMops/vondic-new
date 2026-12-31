import { useSeason, type Season } from '../lib/season';

interface VondicLogoProps {
  size?: number;
}

const SEASON_STYLE: Record<
  Season,
  { ring: string; badge: string; badgeBg: string; title: string }
> = {
  winter: {
    ring: '0 0 0 2px rgba(56, 189, 248, 0.45), 0 4px 14px rgba(56, 189, 248, 0.28)',
    badge: '❄',
    badgeBg: 'linear-gradient(135deg, #38BDF8, #0284C7)',
    title: 'Vondic — Зимний сезон',
  },
  spring: {
    ring: '0 0 0 2px rgba(244, 114, 182, 0.45), 0 4px 14px rgba(244, 114, 182, 0.25)',
    badge: '🌸',
    badgeBg: 'linear-gradient(135deg, #F472B6, #EC4899)',
    title: 'Vondic — Весенний сезон',
  },
  summer: {
    ring: '0 0 0 2px rgba(251, 191, 36, 0.5), 0 4px 14px rgba(245, 158, 11, 0.28)',
    badge: '☀',
    badgeBg: 'linear-gradient(135deg, #FBBF24, #F59E0B)',
    title: 'Vondic — Летний сезон',
  },
  autumn: {
    ring: '0 0 0 2px rgba(249, 115, 22, 0.45), 0 4px 14px rgba(234, 88, 12, 0.26)',
    badge: '🍁',
    badgeBg: 'linear-gradient(135deg, #FB923C, #EA580C)',
    title: 'Vondic — Осенний сезон',
  },
};

export function VondicLogo({ size = 34 }: VondicLogoProps) {
  const season = useSeason();
  const st = SEASON_STYLE[season];
  const badgeSize = Math.max(14, Math.round(size * 0.36));

  return (
    <span
      className="relative inline-flex shrink-0 select-none"
      style={{ width: size, height: size }}
      title={st.title}
    >
      <img
        src="/logo.png"
        alt="Vondic"
        width={size}
        height={size}
        className="rounded-xl object-cover"
        style={{ width: size, height: size, boxShadow: st.ring }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-1 -top-1 flex items-center justify-center rounded-full text-white shadow-sm"
        style={{
          width: badgeSize,
          height: badgeSize,
          fontSize: Math.max(9, Math.round(badgeSize * 0.62)),
          background: st.badgeBg,
          lineHeight: 1,
        }}
      >
        {st.badge}
      </span>
    </span>
  );
}
