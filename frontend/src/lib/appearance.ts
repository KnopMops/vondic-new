// Global Appearance Preferences (Accent Color, Chat Wallpaper, Font Size, Bubble Density)

export interface AppearancePrefs {
  accentColor: string;
  wallpaper: string; // preset id ('default' | 'aurora' | 'midnight' | 'ocean' | 'sunset' | 'emerald' | 'dots' | 'grid') or data:/https: URL
  fontSize: 'sm' | 'md' | 'lg';
  bubbleDensity: 'compact' | 'normal';
}

const STORAGE_KEY = 'vondic_appearance_v1';

export const GLOBAL_WALLPAPERS: Array<{ id: string; label: string; css: string }> = [
  { id: 'default', label: 'Стандарт', css: '' },
  {
    id: 'aurora',
    label: 'Сияние',
    css: 'radial-gradient(circle at 18% 15%, rgba(0, 119, 255, 0.24), transparent 48%), radial-gradient(circle at 82% 80%, rgba(16, 185, 129, 0.22), transparent 52%), #0B1018',
  },
  {
    id: 'midnight',
    label: 'Полночь',
    css: 'radial-gradient(circle at 25% 20%, rgba(124, 58, 237, 0.26), transparent 46%), radial-gradient(circle at 80% 75%, rgba(99, 102, 241, 0.22), transparent 50%), #090A14',
  },
  {
    id: 'ocean',
    label: 'Океан',
    css: 'radial-gradient(circle at 15% 85%, rgba(6, 182, 212, 0.25), transparent 50%), radial-gradient(circle at 85% 20%, rgba(37, 99, 235, 0.24), transparent 50%), #08121C',
  },
  {
    id: 'sunset',
    label: 'Закат',
    css: 'radial-gradient(circle at 20% 25%, rgba(236, 72, 153, 0.22), transparent 48%), radial-gradient(circle at 80% 80%, rgba(245, 158, 11, 0.2), transparent 52%), #140B12',
  },
  {
    id: 'emerald',
    label: 'Изумруд',
    css: 'radial-gradient(circle at 30% 20%, rgba(16, 185, 129, 0.22), transparent 50%), radial-gradient(circle at 80% 85%, rgba(6, 95, 70, 0.28), transparent 55%), #081410',
  },
  {
    id: 'dots',
    label: 'Точки',
    css: 'radial-gradient(rgba(255,255,255,0.08) 1px, transparent 1px) 0 0 / 20px 20px, #0D1117',
  },
  {
    id: 'grid',
    label: 'Сетка',
    css: 'linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px) 0 0 / 28px 28px, linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px) 0 0 / 28px 28px, #0B0F16',
  },
];

export function loadAppearancePrefs(): AppearancePrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        accentColor: typeof p.accentColor === 'string' && p.accentColor ? p.accentColor : localStorage.getItem('vondic_accent') || '#0077FF',
        wallpaper: typeof p.wallpaper === 'string' ? p.wallpaper : 'default',
        fontSize: p.fontSize === 'sm' || p.fontSize === 'lg' ? p.fontSize : 'md',
        bubbleDensity: p.bubbleDensity === 'compact' ? 'compact' : 'normal',
      };
    }
  } catch {
    // ignore
  }
  const legacyFs = Number(localStorage.getItem('vondic_font_size') || '14');
  return {
    accentColor: localStorage.getItem('vondic_accent') || '#0077FF',
    wallpaper: 'default',
    fontSize: legacyFs <= 13 ? 'sm' : legacyFs >= 16 ? 'lg' : 'md',
    bubbleDensity: 'normal',
  };
}

export function saveAppearancePrefs(next: AppearancePrefs): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  localStorage.setItem('vondic_accent', next.accentColor);
  localStorage.setItem('vondic_font_size', next.fontSize === 'sm' ? '13' : next.fontSize === 'lg' ? '16' : '14');
  applyGlobalAppearance(next);
  window.dispatchEvent(new CustomEvent('vondic:appearance-changed', { detail: next }));
}

export function applyGlobalAppearance(prefs: AppearancePrefs = loadAppearancePrefs()): void {
  const root = document.documentElement;
  root.style.setProperty('--vondic-accent', prefs.accentColor);
  root.style.setProperty(
    '--vondic-msg-font-size',
    prefs.fontSize === 'sm' ? '13px' : prefs.fontSize === 'lg' ? '16px' : '14px'
  );
  root.dataset.vondicDensity = prefs.bubbleDensity;
}

export function resolveGlobalWallpaperCss(wallpaper?: string): string | undefined {
  if (!wallpaper || wallpaper === 'default') return undefined;
  const preset = GLOBAL_WALLPAPERS.find((w) => w.id === wallpaper);
  if (preset && preset.css) return preset.css;
  if (wallpaper.startsWith('data:image/') || wallpaper.startsWith('http://') || wallpaper.startsWith('https://')) {
    return `linear-gradient(rgba(10,12,18,0.58), rgba(10,12,18,0.58)), url("${wallpaper}") center/cover no-repeat`;
  }
  return undefined;
}
