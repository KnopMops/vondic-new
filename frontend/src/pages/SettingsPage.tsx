import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  User,
  Palette,
  ShieldCheck,
  Users,
  KeyRound,
  Copy,
  Check,
  Mail,
  LogOut,
  Plus,
  Loader2,
  Monitor,
  Globe,
  Trash2,
  RefreshCw,
  Bell,
  Ban,
  LifeBuoy,
  Lock,
  SlidersHorizontal,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { playNotificationSound } from '../lib/notifications';
import {
  subscribeToWebPush,
  unsubscribeWebPush,
  sendTestWebPush,
  isIosSafariNotInstalled,
} from '../lib/push';
import {
  getAccounts,
  getActiveAccount,
  switchAccount,
  removeAccount,
  MAX_ACCOUNTS,
} from '../lib/accounts';
import { trpc } from '../lib/apiClient';
import { API_BASE } from '../lib/config';
import { SecurityV2Panel, EmojiStatusCard, PrivacyAdvancedCard } from '../components/SecurityV2Panel';
import {
  GLOBAL_WALLPAPERS,
  loadAppearancePrefs,
  saveAppearancePrefs,
} from '../lib/appearance';
import { compressImageToWebp } from '../lib/mediaCompress';

interface TrackedSession {
  token: string;
  ip: string;
  country: string;
  country_code: string;
  city: string;
  device: string;
  browser: string;
  created_at: string;
  last_active: string;
}

interface OAuthAppItem {
  client_id: string;
  client_secret: string;
  api_key: string;
  name: string;
  redirect_uri: string;
  created_at?: string;
}

interface SettingsPageProps {
  onNavigate: (path: string) => void;
}

const ACCENTS = ['#0077FF', '#7C3AED', '#EC4899', '#10B981', '#F59E0B', '#06B6D4'];

export function SettingsPage({ onNavigate }: SettingsPageProps) {
  const [, setTick] = useState(0);
  const accounts = getAccounts();
  const active = getActiveAccount();

  const [tab, setTab] = useState<'profile' | 'appearance' | 'privacy' | 'security' | 'accounts' | 'oauth'>('profile');
  const [displayName, setDisplayName] = useState(active?.username || '');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [userRole, setUserRole] = useState<'admin' | 'user'>('user');

  const [theme, setTheme] = useState(() => localStorage.getItem('vondic_theme') || 'dark');
  const [accent, setAccent] = useState(() => loadAppearancePrefs().accentColor);
  const [fontSize, setFontSize] = useState(() => localStorage.getItem('vondic_font_size') || '14');
  const [globalWallpaper, setGlobalWallpaper] = useState(() => loadAppearancePrefs().wallpaper);
  const [bubbleDensity, setBubbleDensity] = useState<'compact' | 'normal'>(() => loadAppearancePrefs().bubbleDensity);

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [twoFaEnabled, setTwoFaEnabled] = useState(false);
  const [hasCloudPassword, setHasCloudPassword] = useState(false);
  const [cloudPassInput, setCloudPassInput] = useState('');
  const [cloudPassConfirm, setCloudPassConfirm] = useState('');
  const [savingCloudPass, setSavingCloudPass] = useState(false);
  const [grpcPref, setGrpcPref] = useState<string>(() => localStorage.getItem('vondic_grpc_mobile') || 'auto');
  const [sessions, setSessions] = useState<TrackedSession[]>([]);
  const [currentSessionHash, setCurrentSessionHash] = useState('');

  // Step 4: Privacy, Notifications & Blacklist
  const [privLastSeen, setPrivLastSeen] = useState('everyone');
  const [privMessages, setPrivMessages] = useState('everyone');
  const [privCalls, setPrivCalls] = useState('everyone');
  const [privAvatar, setPrivAvatar] = useState('everyone');
  const [notifSound, setNotifSound] = useState(true);
  const [notifMuteUntil, setNotifMuteUntil] = useState(0);
  const [blockedUsers, setBlockedUsers] = useState<Array<{ id: string; blocked: string }>>([]);
  const [blockInput, setBlockInput] = useState('');
  const [pushPerm, setPushPerm] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  const [oauthApps, setOauthApps] = useState<OAuthAppItem[]>([]);
  const [personalApiKey, setPersonalApiKey] = useState('');
  const [regeneratingKey, setRegeneratingKey] = useState(false);
  const [newAppName, setNewAppName] = useState('');
  const [newAppRedirect, setNewAppRedirect] = useState('');
  const [creatingApp, setCreatingApp] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!active) return;
    trpc.users.me
      .query(active.token)
      .then((u) => {
        if (u && !u.error) {
          if (u.display_name) setDisplayName(u.display_name);
          if (u.bio) setBio(u.bio);
          if (u.avatar_url) setAvatarUrl(u.avatar_url);
          if (u.role === 'admin') setUserRole('admin');
          if (u.email) setEmail(u.email);
          if (u.two_fa_enabled === 't' || u.two_fa_enabled === 'true' || u.two_fa_enabled === true) {
            setTwoFaEnabled(true);
          }
          if (u.has_cloud_password === 't' || u.has_cloud_password === 'true' || u.has_cloud_password === true) {
            setHasCloudPassword(true);
          }
          if (u.theme) {
            setTheme(u.theme);
            localStorage.setItem('vondic_theme', u.theme);
          }
          if (u.accent_color) {
            setAccent(u.accent_color);
            localStorage.setItem('vondic_accent', u.accent_color);
          }
        }
      })
      .catch(() => {});

    fetch(`${API_BASE}/api/auth/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (d && Array.isArray(d.sessions)) {
          setSessions(d.sessions);
          setCurrentSessionHash(d.current_hash || '');
        } else if (Array.isArray(d)) {
          setSessions(d);
        }
      })
      .catch(() => {});

    fetch(`${API_BASE}/api/oauth/apps/list`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d)) setOauthApps(d);
      })
      .catch(() => {});

    fetch(`${API_BASE}/api/oauth/api-key`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (d && typeof d.api_key === 'string') setPersonalApiKey(d.api_key);
      })
      .catch(() => {});

    fetch(`${API_BASE}/api/privacy/get`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (d?.settings) {
          setPrivLastSeen(d.settings.privacy_last_seen || 'everyone');
          setPrivMessages(d.settings.privacy_messages || 'everyone');
          setPrivCalls(d.settings.privacy_calls || 'everyone');
          setPrivAvatar(d.settings.privacy_avatar || 'everyone');
          const snd = d.settings.notif_sound !== 'false';
          setNotifSound(snd);
          localStorage.setItem('vondic_notif_sound', snd ? 'true' : 'false');
          const mu = Number(d.settings.notif_mute_until || '0');
          setNotifMuteUntil(mu);
          localStorage.setItem('vondic_notif_mute_until', String(mu));
        }
        if (Array.isArray(d?.blocked)) setBlockedUsers(d.blocked);
      })
      .catch(() => {});
  }, [active?.token]);

  if (!active) {
    onNavigate('/login');
    return null;
  }

  async function handleSaveProfile() {
    setSaving(true);
    try {
      const res = await trpc.users.setup.mutate({
        token: active!.token,
        display_name: displayName || active!.username,
        bio,
        avatar_url: avatarUrl,
        theme,
        accent_color: accent,
      });
      if (res.error) toast.error(res.message);
      else {
        localStorage.setItem('vondic_theme', theme);
        localStorage.setItem('vondic_accent', accent);
        localStorage.setItem('vondic_font_size', fontSize);
        toast.success('Настройки сохранены');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleSend2fa() {
    const res = await trpc.auth.send2fa.mutate({ token: active!.token, email });
    if (res.error) toast.error(res.message);
    else {
      setCodeSent(true);
      toast.success('6-значный код отправлен на почту');
    }
  }

  async function handleVerify2fa() {
    const res = await trpc.auth.verify2fa.mutate({ token: active!.token, code });
    if (res.error) toast.error(res.message);
    else {
      setTwoFaEnabled(true);
      setCodeSent(false);
      setCode('');
      toast.success('2FA включена и сохранена — теперь при входе потребуется 6-значный код!');
    }
  }


  const isLight = theme === 'light';
  const pageBg =
    theme === 'midnight'
      ? 'bg-[#090B14] text-[#F3F5F8]'
      : isLight
        ? 'bg-[#EDEEF0] text-[#000000]'
        : 'bg-[#0D1017] text-[#F3F5F8]';
  const cardBg =
    theme === 'midnight'
      ? 'bg-[#111524] border-[#1E243B]'
      : isLight
        ? 'bg-[#FFFFFF] border-[#DCE1E6]'
        : 'bg-[#151821] border-white/[0.08]';

  const inputCls = isLight
    ? 'w-full rounded-xl border border-[#D8DDE3] bg-[#F4F6F9] px-3.5 py-2.5 text-sm text-[#111317] placeholder-[#8C95A2] focus:border-[#0088CC] focus:outline-none'
    : 'w-full rounded-xl border border-white/10 bg-[#0D1017] px-3.5 py-2.5 text-sm text-white placeholder-[#7F91A4] focus:border-[#0077FF] focus:outline-none';

  return (
    <div className={`min-h-svh-safe safe-top safe-bottom-pad transition-colors ${pageBg}`}>
      <Toaster theme={isLight ? 'light' : 'dark'} position="top-center" />

      <div className="mx-auto max-w-5xl px-3.5 py-4 sm:px-4 sm:py-8">
        <div className="mb-4 flex items-center justify-between gap-2 sm:mb-6">
          <button
            type="button"
            onClick={() => onNavigate('/web')}
            className={`btn-tactile inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
              isLight
                ? 'border-[#D8DDE3] bg-white text-[#111317] hover:bg-[#F2F4F7]'
                : 'border-white/10 bg-[#171A23] text-white hover:bg-white/10'
            }`}
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Чаты</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('/support')}
              className={`btn-tactile inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium ${
                userRole === 'admin'
                  ? 'border-[#0088CC]/40 bg-[#0088CC]/15 text-[#2AABEE] hover:bg-[#0088CC]/25'
                  : isLight
                    ? 'border-[#D8DDE3] bg-white text-[#111317] hover:bg-[#F2F4F7]'
                    : 'border-white/10 bg-[#171A23] text-white hover:bg-white/10'
              }`}
            >
              <LifeBuoy className="h-3.5 w-3.5" />
              <span>{userRole === 'admin' ? 'Поддержка (Админ)' : 'Поддержка'}</span>
            </button>
            <span className="hidden truncate text-xs text-[#8A94A6] sm:inline">
              Настройки · @{active.username}
            </span>
          </div>
        </div>

        {/* Mobile horizontal tab strip */}
        <div className="scrollbar-none mb-4 flex gap-1.5 overflow-x-auto pb-1 md:hidden">
          {(
            [
              ['profile', User, 'Профиль'],
              ['appearance', Palette, 'Тема'],
              ['privacy', Lock, 'Приватность'],
              ['security', SlidersHorizontal, 'Системные'],
              ['accounts', Users, `Аккаунты (${accounts.length})`],
              ['oauth', KeyRound, 'API'],
            ] as const
          ).map(([k, Icon, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              style={tab === k ? { backgroundColor: accent } : undefined}
              className={`btn-tactile inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors ${
                tab === k
                  ? 'border-transparent text-white'
                  : isLight
                    ? 'border-[#DCE1E6] bg-white text-[#555555]'
                    : 'border-white/[0.08] bg-[#151821] text-[#A3ACBC]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="grid gap-5 md:grid-cols-[240px_1fr]">
          {/* Desktop Sidebar */}
          <aside className={`hidden h-fit space-y-1 rounded-2xl border p-2.5 md:block ${cardBg}`}>
            {(
              [
                ['profile', User, 'Профиль'],
                ['appearance', Palette, 'Оформление'],
                ['privacy', Lock, 'Приватность'],
                ['security', SlidersHorizontal, 'Системные'],
                ['accounts', Users, `Аккаунты (${accounts.length}/${MAX_ACCOUNTS})`],
                ['oauth', KeyRound, 'OAuth и Public API'],
              ] as const
            ).map(([k, Icon, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                style={tab === k ? { backgroundColor: accent } : undefined}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                  tab === k
                    ? 'text-white'
                    : isLight
                      ? 'text-[#626D7A] hover:bg-[#F2F3F5] hover:text-black'
                      : 'text-[#A3ACBC] hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </button>
            ))}
          </aside>

          {/* Content */}
          <section className={`rounded-2xl border p-4 sm:p-6 ${cardBg}`}>
            {tab === 'profile' && (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold">Профиль</h2>
                <div>
                  <label className="mb-1.5 block text-xs text-[#8A94A6]">Отображаемое имя</label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs text-[#8A94A6]">О себе (Bio)</label>
                  <textarea
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs text-[#8A94A6]">URL аватарки</label>
                  <input
                    type="url"
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                    placeholder="https://..."
                    className={inputCls}
                  />
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveProfile}
                  className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[#0077FF] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#1985FF]"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Сохранить профиль
                </button>

                <div className="pt-2">
                  <EmojiStatusCard token={active.token} isLight={isLight} />
                </div>
              </div>
            )}

            {tab === 'appearance' && (
              <div className="space-y-5">
                <h2 className="text-lg font-semibold">Оформление и цвета</h2>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    ['dark', 'Тёмная'],
                    ['midnight', 'Полночь'],
                    ['light', 'Светлая'],
                  ].map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTheme(id)}
                      className={`rounded-xl border p-3 text-xs font-medium ${
                        theme === id ? 'border-[#0077FF] bg-[#0077FF]/15 text-white' : 'border-white/10 bg-[#0D1017] text-[#8A94A6]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div>
                  <div className="mb-2 text-xs text-[#8A94A6]">Акцентный цвет</div>
                  <div className="flex gap-2.5">
                    {ACCENTS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setAccent(c)}
                        className="flex h-9 w-9 items-center justify-center rounded-full border-2"
                        style={{ backgroundColor: c, borderColor: accent === c ? '#fff' : 'transparent' }}
                      >
                        {accent === c && <Check className="h-4 w-4 text-white" />}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-2 text-xs text-[#8A94A6]">Обои чатов по умолчанию</div>
                  <div className="grid grid-cols-4 gap-2">
                    {GLOBAL_WALLPAPERS.map((wp) => (
                      <button
                        key={wp.id}
                        type="button"
                        onClick={() => {
                          setGlobalWallpaper(wp.id);
                          saveAppearancePrefs({
                            accentColor: accent,
                            wallpaper: wp.id,
                            fontSize: Number(fontSize) <= 13 ? 'sm' : Number(fontSize) >= 16 ? 'lg' : 'md',
                            bubbleDensity,
                          });
                        }}
                        style={{ background: wp.css || '#0D1017' }}
                        className={`flex h-14 items-end rounded-xl border p-1.5 text-[10px] font-medium text-white ${
                          globalWallpaper === wp.id ? 'border-[#0077FF] ring-2 ring-[#0077FF]/40' : 'border-white/10'
                        }`}
                      >
                        <span className="rounded bg-black/55 px-1.5 py-0.5">{wp.label}</span>
                      </button>
                    ))}
                  </div>
                  <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-[#0D1017] px-3 py-1.5 text-xs text-[#A3ACBC] hover:text-white">
                    <span>Загрузить своё фото обоев</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        try {
                          const { blob } = await compressImageToWebp(f, 1280, 0.72);
                          const reader = new FileReader();
                          reader.onload = () => {
                            const dataUrl = String(reader.result || '');
                            if (dataUrl) {
                              setGlobalWallpaper(dataUrl);
                              saveAppearancePrefs({
                                accentColor: accent,
                                wallpaper: dataUrl,
                                fontSize: Number(fontSize) <= 13 ? 'sm' : Number(fontSize) >= 16 ? 'lg' : 'md',
                                bubbleDensity,
                              });
                              toast.success('Свои обои чата установлены');
                            }
                          };
                          reader.readAsDataURL(blob);
                        } catch {
                          toast.error('Не удалось загрузить обои');
                        }
                      }}
                    />
                  </label>
                </div>

                <div>
                  <div className="mb-2 text-xs text-[#8A94A6]">Плотность пузырей сообщений</div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        ['normal', 'Стандартная'],
                        ['compact', 'Компактная'],
                      ] as const
                    ).map(([id, lbl]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setBubbleDensity(id);
                          saveAppearancePrefs({
                            accentColor: accent,
                            wallpaper: globalWallpaper,
                            fontSize: Number(fontSize) <= 13 ? 'sm' : Number(fontSize) >= 16 ? 'lg' : 'md',
                            bubbleDensity: id,
                          });
                        }}
                        className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                          bubbleDensity === id ? 'border-[#0077FF] bg-[#0077FF]/15 text-white' : 'border-white/10 bg-[#0D1017] text-[#8A94A6]'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-2 text-xs text-[#8A94A6]">Размер шрифта сообщений ({fontSize}px)</div>
                  <input
                    type="range"
                    min="12"
                    max="18"
                    value={fontSize}
                    onChange={(e) => {
                      const v = e.target.value;
                      setFontSize(v);
                      saveAppearancePrefs({
                        accentColor: accent,
                        wallpaper: globalWallpaper,
                        fontSize: Number(v) <= 13 ? 'sm' : Number(v) >= 16 ? 'lg' : 'md',
                        bubbleDensity,
                      });
                    }}
                    className="w-full accent-[#0077FF]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    saveAppearancePrefs({
                      accentColor: accent,
                      wallpaper: globalWallpaper,
                      fontSize: Number(fontSize) <= 13 ? 'sm' : Number(fontSize) >= 16 ? 'lg' : 'md',
                      bubbleDensity,
                    });
                    void handleSaveProfile();
                  }}
                  className="btn-tactile rounded-xl bg-[#0077FF] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#1985FF]"
                >
                  Применить оформление
                </button>
              </div>
            )}

            {tab === 'privacy' && (
              <div className="space-y-5">
                <h2 className="text-lg font-semibold">Приватность</h2>

                <div className="space-y-3">
                  <h3 className="text-sm font-semibold">Приватность и уведомления</h3>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {[
                      ['Кто видит мой онлайн', privLastSeen, setPrivLastSeen],
                      ['Кто может мне писать', privMessages, setPrivMessages],
                      ['Кто может мне звонить', privCalls, setPrivCalls],
                      ['Кто видит аватарку', privAvatar, setPrivAvatar],
                    ].map(([label, val, setter]) => (
                      <div key={String(label)} className="rounded-xl border border-white/[0.07] bg-[#0D1017] p-3">
                        <div className="mb-1.5 text-[11px] text-[#8A94A6]">{String(label)}</div>
                        <select
                          value={String(val)}
                          onChange={(e) => (setter as (v: string) => void)(e.target.value)}
                          className="w-full rounded-lg border border-white/10 bg-[#151821] px-2.5 py-1.5 text-xs text-white focus:border-[#0077FF] focus:outline-none"
                        >
                          <option value="everyone">Все</option>
                          <option value="contacts">Только контакты</option>
                          <option value="nobody">Никто</option>
                        </select>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#0D1017] p-3">
                    <label className="flex items-center gap-2 text-xs text-white">
                      <input
                        type="checkbox"
                        checked={notifSound}
                        onChange={(e) => {
                          setNotifSound(e.target.checked);
                          localStorage.setItem('vondic_notif_sound', e.target.checked ? 'true' : 'false');
                          if (e.target.checked) playNotificationSound();
                        }}
                        className="accent-[#0077FF]"
                      />
                      <span>Звук входящих уведомлений</span>
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        ['Вкл', 0],
                        ['Мут 1ч', Date.now() + 3600000],
                        ['Мут 8ч', Date.now() + 8 * 3600000],
                        ['Навсегда', Date.now() + 10 * 365 * 86400000],
                      ].map(([lbl, until]) => (
                        <button
                          key={String(lbl)}
                          type="button"
                          onClick={() => {
                            setNotifMuteUntil(Number(until));
                            localStorage.setItem('vondic_notif_mute_until', String(until));
                            toast.success(Number(until) === 0 ? 'Уведомления включены' : `Уведомления отключены (${lbl})`);
                          }}
                          className="rounded-lg border border-white/10 bg-[#151821] px-2 py-1 text-[11px] text-[#A3ACBC] hover:text-white"
                        >
                          {String(lbl)}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={async () => {
                          if (pushPerm === 'granted') {
                            await unsubscribeWebPush(active.token);
                            setPushPerm('default');
                            toast.info('VAPID Push-уведомления на этом устройстве отключены');
                            return;
                          }
                          const res = await subscribeToWebPush(active.token);
                          if (res.ok) {
                            setPushPerm('granted');
                            toast.success('VAPID Push-уведомления подключены (iPhone PWA / браузер)!');
                          } else {
                            toast.error(res.error || 'Не удалось включить Push');
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0077FF]/20 px-2.5 py-1 text-[11px] font-medium text-[#4F9EFF]"
                      >
                        <Bell className="h-3 w-3" />
                        <span>{pushPerm === 'granted' ? 'VAPID Push активен (выкл.)' : 'Включить VAPID Push'}</span>
                      </button>
                      {pushPerm === 'granted' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await sendTestWebPush(active.token);
                            if (r.ok) toast.success('Тестовый VAPID Push отправлен через Kafka!');
                            else toast.error(r.error || 'Не удалось отправить тест');
                          }}
                          className="rounded-lg border border-white/10 bg-[#151821] px-2.5 py-1 text-[11px] text-[#C8D0DC] hover:text-white"
                        >
                          Тест Push
                        </button>
                      )}
                    </div>
                    {isIosSafariNotInstalled() && (
                      <p className="mt-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                        На iPhone (iOS 16.4+) Push работают только после установки PWA: нажмите в Safari «Поделиться» → «На экран „Домой“», затем откройте иконку Vondic.
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`${API_BASE}/api/privacy/update`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          token: active.token,
                          privacy_last_seen: privLastSeen,
                          privacy_messages: privMessages,
                          privacy_calls: privCalls,
                          privacy_avatar: privAvatar,
                          notif_sound: notifSound ? 'true' : 'false',
                          notif_mute_until: String(notifMuteUntil),
                        }),
                      });
                      toast.success('Настройки приватности сохранены');
                    }}
                    className="btn-tactile rounded-xl bg-[#0077FF] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Сохранить приватность
                  </button>
                </div>

                <div className="pt-4 border-t border-white/[0.07] space-y-2.5">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Ban className="h-4 w-4 text-red-400" />
                    <span>Чёрный список ({blockedUsers.length})</span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={blockInput}
                      onChange={(e) => setBlockInput(e.target.value)}
                      placeholder="@username для блокировки"
                      className="flex-1 rounded-xl border border-white/10 bg-[#0D1017] px-3 py-2 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const target = blockInput.replace('@', '').trim();
                        if (!target) return;
                        const res = await fetch(`${API_BASE}/api/privacy/block`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ token: active.token, username: target }),
                        });
                        const d = await res.json();
                        if (d.error) toast.error(d.message);
                        else {
                          setBlockedUsers((prev) =>
                            prev.some((x) => x.blocked === target) ? prev : [{ id: target, blocked: target }, ...prev]
                          );
                          setBlockInput('');
                          toast.success(`@${target} добавлен в чёрный список`);
                        }
                      }}
                      className="rounded-xl bg-red-500/20 px-3.5 py-2 text-xs font-medium text-red-400 hover:bg-red-500/30"
                    >
                      Заблокировать
                    </button>
                  </div>
                  {blockedUsers.map((b) => (
                    <div key={b.blocked} className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#0D1017] px-3 py-2 text-xs">
                      <span>@{b.blocked}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`${API_BASE}/api/privacy/unblock`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ token: active.token, username: b.blocked }),
                          });
                          setBlockedUsers((prev) => prev.filter((x) => x.blocked !== b.blocked));
                          toast.success(`@${b.blocked} разблокирован`);
                        }}
                        className="text-[#4F9EFF] hover:underline"
                      >
                        Разблокировать
                      </button>
                    </div>
                  ))}
                </div>

                <div className="pt-4 border-t border-white/[0.07]">
                  <PrivacyAdvancedCard token={active.token} isLight={isLight} />
                </div>
              </div>
            )}

            {tab === 'security' && (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold">Системные</h2>

                {/* Traffic Saver */}
                <div className="rounded-xl border border-white/[0.07] bg-[#0D1017] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">Экономия трафика</h3>
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          ['auto', 'Авто (мобильные)'],
                          ['on', 'Всегда вкл'],
                          ['off', 'Выкл'],
                        ] as const
                      ).map(([val, lbl]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => {
                            setGrpcPref(val);
                            localStorage.setItem('vondic_grpc_mobile', val);
                            toast.success(`Экономия трафика: ${lbl}`);
                          }}
                          className={`btn-tactile rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                            grpcPref === val
                              ? 'border-[#0077FF] bg-[#0077FF]/20 text-[#4F9EFF]'
                              : 'border-white/10 bg-[#151821] text-[#8A94A6]'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="pt-2 space-y-3">
                  <h3 className="text-sm font-semibold">Двухфакторная защита (2FA)</h3>
                  {twoFaEnabled && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#10B981]/35 bg-[#10B981]/12 px-4 py-3">
                      <div className="text-xs">
                        <div className="font-semibold text-[#34D399]">Двухфакторная защита (2FA) активна</div>
                        <div className="mt-0.5 text-[11px] text-[#A3ACBC]">
                          Обязательная защита: при каждом входе на {email || 'почту'} отправляется одноразовый 6-значный код.
                        </div>
                      </div>
                      <span className="rounded-full bg-[#10B981]/20 px-2.5 py-1 text-[10px] font-semibold text-[#34D399]">
                        Обязательная
                      </span>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Почта для 2FA (mail.ru / yandex.ru)"
                      className="flex-1 rounded-xl border border-white/10 bg-[#0D1017] px-3.5 py-2.5 text-sm text-white"
                    />
                    <button
                      type="button"
                      onClick={handleSend2fa}
                      className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#0077FF] px-4 py-2.5 text-xs font-medium text-white"
                    >
                      <Mail className="h-4 w-4" />
                      Отправить код
                    </button>
                  </div>
                  {codeSent && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        placeholder="6-значный код"
                        className="flex-1 rounded-xl border border-white/10 bg-[#0D1017] px-3.5 py-2.5 text-sm text-white"
                      />
                      <button
                        type="button"
                        onClick={handleVerify2fa}
                        className="btn-tactile rounded-xl bg-[#10B981] px-4 py-2.5 text-xs font-semibold text-white"
                      >
                        Подтвердить
                      </button>
                    </div>
                  )}
                </div>

                {/* Cloud Password (anti-hijack, changeable only via Account Recovery) */}
                <div className="pt-4 border-t border-white/[0.07] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">Облачный пароль</h3>
                    {hasCloudPassword && (
                      <span className="rounded-full bg-[#10B981]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#34D399]">
                        Установлен
                      </span>
                    )}
                  </div>
                  {hasCloudPassword ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#0D1017] px-3.5 py-3">
                      <span className="text-xs text-[#A3ACBC]">
                        Запрашивается при подозрительном входе. Смена доступна только через восстановление аккаунта.
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate('/recovery')}
                        className="btn-tactile rounded-lg bg-[#0077FF]/15 px-3 py-1.5 text-xs font-medium text-[#4F9EFF] hover:bg-[#0077FF]/25"
                      >
                        Восстановление аккаунта
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          type="password"
                          value={cloudPassInput}
                          onChange={(e) => setCloudPassInput(e.target.value)}
                          placeholder="Облачный пароль (мин. 6 символов)"
                          className="rounded-xl border border-white/10 bg-[#0D1017] px-3.5 py-2.5 text-xs text-white focus:border-[#0077FF] focus:outline-none"
                        />
                        <input
                          type="password"
                          value={cloudPassConfirm}
                          onChange={(e) => setCloudPassConfirm(e.target.value)}
                          placeholder="Повторите облачный пароль"
                          className="rounded-xl border border-white/10 bg-[#0D1017] px-3.5 py-2.5 text-xs text-white focus:border-[#0077FF] focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={savingCloudPass}
                        onClick={async () => {
                          if (cloudPassInput.trim().length < 6) {
                            toast.error('Облачный пароль должен быть не короче 6 символов');
                            return;
                          }
                          if (cloudPassInput !== cloudPassConfirm) {
                            toast.error('Пароли не совпадают');
                            return;
                          }
                          setSavingCloudPass(true);
                          try {
                            const res = await fetch(`${API_BASE}/api/auth/cloud-password/set`, {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                token: active.token,
                                cloud_password: cloudPassInput.trim(),
                              }),
                            });
                            const d = await res.json();
                            if (d.error) {
                              toast.error(d.message || 'Не удалось установить облачный пароль');
                            } else {
                              setHasCloudPassword(true);
                              setCloudPassInput('');
                              setCloudPassConfirm('');
                              toast.success('Облачный пароль установлен');
                            }
                          } finally {
                            setSavingCloudPass(false);
                          }
                        }}
                        className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#0077FF] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        <span>Установить облачный пароль</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-white/[0.07] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">Активные сессии и устройства ({sessions.length})</h3>
                  </div>
                  {sessions.length === 0 ? (
                    <div className="rounded-xl border border-white/[0.06] bg-[#0D1017] p-3 text-xs text-[#8A94A6]">
                      Нет сохранённых данных о сессиях
                    </div>
                  ) : (
                    sessions.map((s) => {
                      const isCurrent = s.token === currentSessionHash;
                      return (
                        <div
                          key={s.token}
                          className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#0D1017] px-3.5 py-2.5"
                        >
                          <div className="min-w-0 flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0077FF]/15 text-[#4F9EFF]">
                              <Monitor className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                                <span className="truncate">
                                  {s.device || 'Vondic Web'} · {s.browser || 'Браузер'}
                                </span>
                                {isCurrent && (
                                  <span className="rounded bg-[#10B981]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#34D399]">
                                    Текущая
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#8A94A6]">
                                <Globe className="h-3 w-3 shrink-0" />
                                <span className="truncate">
                                  {s.ip || 'IP не записан'}
                                  {s.country ? ` · ${s.country}${s.city ? `, ${s.city}` : ''}` : ''}
                                </span>
                              </div>
                            </div>
                          </div>
                          {!isCurrent && (
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(`${API_BASE}/api/auth/sessions/revoke`, {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ token: active.token, session_hash: s.token }),
                                }).catch(() => {});
                                setSessions((prev) => prev.filter((x) => x.token !== s.token));
                                toast.success('Сессия завершена');
                              }}
                              className="btn-tactile inline-flex shrink-0 items-center gap-1 rounded-lg bg-red-500/15 px-2.5 py-1.5 text-[11px] font-medium text-red-400 hover:bg-red-500/25"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Завершить
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <SecurityV2Panel token={active.token} isLight={isLight} />
              </div>
            )}

            {tab === 'accounts' && (
              <div className="space-y-3">
                <h2 className="text-lg font-semibold">Аккаунты и постоянные сессии</h2>
                {accounts.map((acc) => (
                  <div
                    key={acc.username}
                    className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#0D1017] px-4 py-3"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        switchAccount(acc.username);
                        setTick((t) => t + 1);
                        toast.success(`Выбран @${acc.username}`);
                      }}
                      className="flex items-center gap-3 text-left"
                    >
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#0077FF] to-[#7C3AED] text-xs font-bold text-white">
                        {acc.username[0]?.toUpperCase()}
                      </div>
                      <div>
                        <div className="text-sm font-semibold">@{acc.username}</div>
                        <div className="text-[11px] text-[#34D399]">
                          {acc.username === active.username ? 'Активная сессия' : 'Нажмите для переключения'}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const remaining = getAccounts().filter((a) => a.username !== acc.username).map((a) => a.username);
                        await unsubscribeWebPush(acc.token, remaining);
                        trpc.auth.logout.mutate({ token: acc.token }).catch(() => {});
                        removeAccount(acc.username);
                        setTick((t) => t + 1);
                      }}
                      className="rounded-lg p-2 text-[#8A94A6] hover:text-red-400"
                    >
                      <LogOut className="h-4 w-4" />
                    </button>
                  </div>
                ))}
                {accounts.length < MAX_ACCOUNTS && (
                  <button
                    type="button"
                    onClick={() => onNavigate('/login')}
                    className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-dashed border-white/15 px-4 py-2.5 text-xs font-medium text-[#4F9EFF]"
                  >
                    <Plus className="h-4 w-4" />
                    Добавить аккаунт ({accounts.length}/{MAX_ACCOUNTS})
                  </button>
                )}
              </div>
            )}

            {tab === 'oauth' && (
              <div className="space-y-5">
                <h2 className="text-lg font-semibold">OAuth и Public API</h2>

                {/* Personal Public API Key */}
                <div className="rounded-2xl border border-[#0077FF]/30 bg-[#0D1017] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <KeyRound className="h-4 w-4 text-[#4F9EFF]" />
                      <span className="text-xs font-semibold text-white">Public API-ключ (X-API-Key)</span>
                    </div>
                    <button
                      type="button"
                      disabled={regeneratingKey}
                      onClick={async () => {
                        setRegeneratingKey(true);
                        try {
                          const res = await fetch(`${API_BASE}/api/oauth/api-key/regenerate`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ token: active.token }),
                          });
                          const data = await res.json();
                          if (data.api_key) {
                            setPersonalApiKey(data.api_key);
                            toast.success('Новый API-ключ сгенерирован');
                          } else {
                            toast.error(data.message || 'Не удалось перевыпустить ключ');
                          }
                        } catch {
                          toast.error('Ошибка сети');
                        } finally {
                          setRegeneratingKey(false);
                        }
                      }}
                      className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#151821] px-2.5 py-1.5 text-[11px] font-medium text-[#A3ACBC] hover:text-white"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${regeneratingKey ? 'animate-spin' : ''}`} />
                      <span>Перевыпустить</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={personalApiKey || 'Загрузка...'}
                      onFocus={(e) => e.currentTarget.select()}
                      className="flex-1 rounded-xl border border-white/10 bg-[#151821] px-3.5 py-2.5 font-mono text-xs text-[#34D399] focus:border-[#0077FF] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={!personalApiKey}
                      onClick={() => {
                        navigator.clipboard?.writeText(personalApiKey);
                        toast.success('API-ключ скопирован');
                      }}
                      style={{ backgroundColor: accent }}
                      className="btn-tactile inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>Копировать</span>
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/[0.08] bg-[#0D1017] p-4 space-y-3">
                  <div className="text-xs font-semibold text-white">Новое OAuth-приложение</div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      value={newAppName}
                      onChange={(e) => setNewAppName(e.target.value)}
                      placeholder="Название сайта / приложения"
                      className="rounded-xl border border-white/10 bg-[#151821] px-3.5 py-2.5 text-xs text-white placeholder-[#6D7686] focus:border-[#0077FF] focus:outline-none"
                    />
                    <input
                      type="url"
                      value={newAppRedirect}
                      onChange={(e) => setNewAppRedirect(e.target.value)}
                      placeholder="https://mysite.ru/auth/vondic/callback"
                      className="rounded-xl border border-white/10 bg-[#151821] px-3.5 py-2.5 text-xs text-white placeholder-[#6D7686] focus:border-[#0077FF] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={creatingApp}
                    onClick={async () => {
                      if (!newAppName.trim() || !newAppRedirect.trim()) {
                        toast.error('Укажите название и Redirect URI');
                        return;
                      }
                      const rawUri = newAppRedirect.trim();
                      const normalizedUri = /^https?:\/\//i.test(rawUri) ? rawUri : `https://${rawUri}`;
                      setCreatingApp(true);
                      try {
                        const res = await fetch(`${API_BASE}/api/oauth/apps/create`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            token: active.token,
                            name: newAppName.trim(),
                            redirect_uri: normalizedUri,
                          }),
                        });
                        const data = await res.json();
                        if (data.error) {
                          toast.error(data.message || 'Ошибка создания');
                        } else if (data.client_id) {
                          setOauthApps((prev) => [data, ...prev]);
                          setNewAppName('');
                          setNewAppRedirect('');
                          toast.success(`OAuth-приложение «${data.name}» создано`);
                        }
                      } catch {
                        toast.error('Не удалось создать приложение');
                      } finally {
                        setCreatingApp(false);
                      }
                    }}
                    style={{ backgroundColor: accent }}
                    className="btn-tactile inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white"
                  >
                    {creatingApp ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                    <span>Создать OAuth-приложение</span>
                  </button>
                </div>

                <div className="space-y-3">
                  <div className="text-xs font-semibold text-[#8A94A6]">
                    Ваши приложения ({oauthApps.length})
                  </div>
                  {oauthApps.length === 0 ? (
                    <div className="rounded-xl border border-white/[0.06] bg-[#0D1017] p-4 text-xs text-[#8A94A6]">
                      Нет приложений
                    </div>
                  ) : (
                    oauthApps.map((app) => {
                      const authLink = `${window.location.origin}/oauth/authorize?client_id=${encodeURIComponent(app.client_id)}&app_name=${encodeURIComponent(app.name)}`;
                      return (
                        <div
                          key={app.client_id}
                          className="rounded-2xl border border-white/[0.08] bg-[#0D1017] p-4 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <div className="text-sm font-semibold text-white">{app.name}</div>
                              <div className="text-[11px] text-[#8A94A6]">{app.redirect_uri}</div>
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(`${API_BASE}/api/oauth/apps`, {
                                  method: 'DELETE',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ token: active.token, client_id: app.client_id }),
                                }).catch(() => {});
                                setOauthApps((prev) => prev.filter((x) => x.client_id !== app.client_id));
                                toast.success('OAuth-приложение удалено');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-red-500/15 px-2.5 py-1.5 text-[11px] font-medium text-red-400 hover:bg-red-500/25"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Удалить
                            </button>
                          </div>

                          <div className="grid gap-1.5 text-[11px]">
                            {[
                              ['Client ID', app.client_id],
                              ['Client Secret', app.client_secret],
                              ['Public API Key (X-API-Key)', app.api_key],
                              ['Ссылка входа OAuth', authLink],
                            ].map(([label, val]) => (
                              <div
                                key={label}
                                className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#151821] px-3 py-1.5"
                              >
                                <div className="min-w-0">
                                  <span className="text-[#8A94A6]">{label}: </span>
                                  <code className="break-all text-white">{val}</code>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(val);
                                    toast.success(`${label} скопирован`);
                                  }}
                                  className="shrink-0 rounded-md p-1 text-[#8A94A6] hover:text-white"
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
