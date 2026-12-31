import { useEffect, useState } from 'react';
import { API_BASE } from './config';

export type Season = 'winter' | 'spring' | 'summer' | 'autumn';

const CACHE_KEY = 'vondic_season_cache';
const OVERRIDE_KEY = 'vondic_season_override';
const EFFECTS_KEY = 'vondic_season_effects';
const EVENT_NAME = 'vondic:season-changed';

export function detectLocalSeason(): Season {
  const m = new Date().getMonth() + 1;
  if (m === 12 || m === 1 || m === 2) return 'winter';
  if (m >= 3 && m <= 5) return 'spring';
  if (m >= 6 && m <= 8) return 'summer';
  return 'autumn';
}

function parseSeason(val: unknown): Season | null {
  if (val === 'winter' || val === 'spring' || val === 'summer' || val === 'autumn') return val;
  return null;
}

export function getCachedSeason(): Season {
  try {
    const override = parseSeason(localStorage.getItem(OVERRIDE_KEY));
    if (override) return override;
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const s = parseSeason(parsed?.season);
      if (s) return s;
    }
  } catch {}
  return detectLocalSeason();
}

export function areSeasonEffectsEnabled(): boolean {
  try {
    return localStorage.getItem(EFFECTS_KEY) !== 'off';
  } catch {
    return true;
  }
}

export async function syncSeasonFromApi(): Promise<Season> {
  const local = getCachedSeason();
  try {
    const override = parseSeason(localStorage.getItem(OVERRIDE_KEY));
    if (override) return override;
  } catch {}

  try {
    const res = await fetch(`${API_BASE}/public/v1/season`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      const serverSeason = parseSeason(data?.season);
      if (serverSeason) {
        try {
          localStorage.setItem(
            CACHE_KEY,
            JSON.stringify({ season: serverSeason, updatedAt: Date.now() })
          );
        } catch {}
        window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: serverSeason }));
        return serverSeason;
      }
    }
  } catch {}
  return local;
}

export function useSeason(): Season {
  const [season, setSeason] = useState<Season>(() => getCachedSeason());

  useEffect(() => {
    const onChange = (e: Event) => {
      const s = parseSeason((e as CustomEvent).detail);
      if (s) setSeason(s);
    };
    window.addEventListener(EVENT_NAME, onChange);
    return () => window.removeEventListener(EVENT_NAME, onChange);
  }, []);

  return season;
}
