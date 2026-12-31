import { areSeasonEffectsEnabled, useSeason, type Season } from '../lib/season';

const EDGE_PARTICLES: { side: 'left' | 'right'; offset: string; delay: string; dur: string; size: number }[] = [
  { side: 'left', offset: '8px', delay: '0s', dur: '11s', size: 13 },
  { side: 'left', offset: '26px', delay: '3.5s', dur: '14s', size: 10 },
  { side: 'left', offset: '14px', delay: '7s', dur: '12.5s', size: 12 },
  { side: 'right', offset: '10px', delay: '1.2s', dur: '12s', size: 13 },
  { side: 'right', offset: '28px', delay: '4.8s', dur: '15s', size: 10 },
  { side: 'right', offset: '16px', delay: '8.4s', dur: '13s', size: 12 },
];

const SEASON_VISUAL: Record<
  Season,
  { symbol: string; color: string; topGlow: string; sideGlow: string }
> = {
  winter: {
    symbol: '❄',
    color: 'rgba(186, 230, 253, 0.72)',
    topGlow: 'radial-gradient(ellipse at top, rgba(56, 189, 248, 0.14), transparent 65%)',
    sideGlow: 'rgba(56, 189, 248, 0.08)',
  },
  spring: {
    symbol: '🌸',
    color: 'rgba(244, 114, 182, 0.75)',
    topGlow: 'radial-gradient(ellipse at top, rgba(244, 114, 182, 0.12), transparent 65%)',
    sideGlow: 'rgba(52, 211, 153, 0.07)',
  },
  summer: {
    symbol: '✦',
    color: 'rgba(251, 191, 36, 0.65)',
    topGlow: 'radial-gradient(ellipse at top, rgba(251, 191, 36, 0.14), transparent 65%)',
    sideGlow: 'rgba(251, 191, 36, 0.07)',
  },
  autumn: {
    symbol: '🍁',
    color: 'rgba(251, 146, 60, 0.75)',
    topGlow: 'radial-gradient(ellipse at top, rgba(249, 115, 22, 0.13), transparent 65%)',
    sideGlow: 'rgba(234, 88, 12, 0.08)',
  },
};

export function SeasonalEffects() {
  const season = useSeason();
  if (!areSeasonEffectsEnabled()) return null;

  const vis = SEASON_VISUAL[season];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden select-none"
    >
      <style>{`
        @keyframes vondicSeasonFall {
          0% { transform: translate3d(0, -24px, 0) rotate(0deg); opacity: 0; }
          12% { opacity: 0.85; }
          88% { opacity: 0.75; }
          100% { transform: translate3d(10px, 102vh, 0) rotate(220deg); opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .vondic-season-particle { display: none !important; }
        }
      `}</style>

      {/* Subtle seasonal edge ambient glow (top + left + right edges only) */}
      <div className="absolute inset-x-0 top-0 h-20" style={{ background: vis.topGlow }} />
      <div
        className="absolute inset-y-0 left-0 w-10"
        style={{ background: `linear-gradient(to right, ${vis.sideGlow}, transparent)` }}
      />
      <div
        className="absolute inset-y-0 right-0 w-10"
        style={{ background: `linear-gradient(to left, ${vis.sideGlow}, transparent)` }}
      />

      {/* Lightweight edge-only falling seasonal particles */}
      {EDGE_PARTICLES.map((p, idx) => (
        <span
          key={idx}
          className="vondic-season-particle absolute top-0"
          style={{
            [p.side]: p.offset,
            fontSize: `${p.size}px`,
            color: vis.color,
            animation: `vondicSeasonFall ${p.dur} linear ${p.delay} infinite`,
          }}
        >
          {vis.symbol}
        </span>
      ))}
    </div>
  );
}
