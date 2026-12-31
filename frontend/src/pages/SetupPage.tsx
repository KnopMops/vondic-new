import { useEffect, useState } from 'react';
import { User, Palette, ShieldCheck, Check, Loader2, Mail, ArrowRight, KeyRound, LogOut } from 'lucide-react';
import { VondicLogo } from '../components/VondicLogo';
import { getActiveAccount, removeAccount } from '../lib/accounts';
import { API_BASE } from '../lib/config';

interface SetupPageProps {
  onNavigate: (path: string) => void;
}

const THEMES = [
  { id: 'dark', label: 'Тёмный графит', bg: '#141414', card: '#1E1F22' },
  { id: 'midnight', label: 'Полночь', bg: '#0B0D14', card: '#141824' },
  { id: 'light', label: 'Светлая', bg: '#F4F6F9', card: '#FFFFFF' },
];

const ACCENTS = ['#2D81E0', '#4F7CFF', '#4BB34B', '#8B5CF6', '#F59E0B', '#EC4899'];

export function SetupPage({ onNavigate }: SetupPageProps) {
  const active = getActiveAccount();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [initialLoading, setInitialLoading] = useState(true);

  // Step 1: Profile
  const [displayName, setDisplayName] = useState(active?.username || '');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');

  // Step 2: Personalization
  const [theme, setTheme] = useState('dark');
  const [accentColor, setAccentColor] = useState('#2D81E0');

  // Step 3: Mandatory Email 2FA + Mandatory Cloud Password
  const [email, setEmail] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState('');
  const [twoFaDone, setTwoFaDone] = useState(false);

  const [cloudPassword, setCloudPassword] = useState('');
  const [cloudPasswordConfirm, setCloudPasswordConfirm] = useState('');
  const [cloudPassDone, setCloudPassDone] = useState(false);
  const [savingCloudPass, setSavingCloudPass] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (!active) {
      setInitialLoading(false);
      return;
    }
    fetch(`${API_BASE}/api/users/me`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token }),
    })
      .then((r) => r.json())
      .then((u) => {
        if (!u || u.error) {
          setInitialLoading(false);
          return;
        }
        if (u.display_name) setDisplayName(u.display_name);
        if (u.bio) setBio(u.bio);
        if (u.avatar_url) setAvatarUrl(u.avatar_url);
        if (u.theme) setTheme(u.theme);
        if (u.accent_color) setAccentColor(u.accent_color);
        if (u.email) setEmail(u.email);

        const is2fa = (u.two_fa_enabled === 't' || u.two_fa_enabled === 'true' || u.two_fa_enabled === true) && !!u.email;
        const isCloud = u.has_cloud_password === 't' || u.has_cloud_password === 'true' || u.has_cloud_password === true;
        const isSetup = u.setup_complete === 't' || u.setup_complete === 'true' || u.setup_complete === true;
        setTwoFaDone(is2fa);
        setCloudPassDone(isCloud);

        if (isSetup && is2fa && isCloud) {
          onNavigate('/web');
          return;
        }
        // If user already had profile filled (e.g. returning after closing browser), take them straight to Step 3!
        if (u.display_name && (!is2fa || !isCloud)) {
          setStep(3);
        }
        setInitialLoading(false);
      })
      .catch(() => setInitialLoading(false));
  }, [active?.token]);

  if (!active) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#141414] p-5 text-white">
        <div className="text-center">
          <p className="text-sm text-[#8E9299]">Сначала войдите в аккаунт</p>
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="btn-tactile mt-4 rounded-xl bg-[#2D81E0] px-5 py-2.5 text-sm font-medium text-white"
          >
            Войти
          </button>
        </div>
      </div>
    );
  }

  if (initialLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#141414] p-5 text-xs text-[#8E9299]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#2D81E0]" />
        <span>Проверка статуса настройки аккаунта…</span>
      </div>
    );
  }

  async function handleSend2fa() {
    setError('');
    setInfo('');
    if (!email.trim() || !email.includes('@')) {
      setError('Укажите корректную почту для 2FA');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/2fa/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active!.token, email: email.trim() }),
      });
      const data = await res.json();
      if (data.error) {
        setError(data.message || 'Ошибка отправки письма');
      } else {
        setCodeSent(true);
        setInfo('6-значный код отправлен на вашу почту.');
      }
    } catch {
      setError('Не удалось подключиться к серверу');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify2fa() {
    setError('');
    setInfo('');
    if (!code.trim()) {
      setError('Введите 6-значный код из письма');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/2fa/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active!.token, code: code.trim() }),
      });
      const data = await res.json();
      if (data.error) {
        setError(data.message || 'Неверный код');
      } else {
        setTwoFaDone(true);
        setCodeSent(false);
        setCode('');
        setInfo('Двухфакторная защита (2FA) по почте успешно подтверждена!');
      }
    } catch {
      setError('Ошибка проверки кода');
    } finally {
      setLoading(false);
    }
  }

  async function handleSetCloudPassword() {
    setError('');
    setInfo('');
    const p1 = cloudPassword.trim();
    const p2 = cloudPasswordConfirm.trim();
    if (p1.length < 6) {
      setError('Облачный пароль должен содержать минимум 6 символов');
      return;
    }
    if (p1 !== p2) {
      setError('Облачные пароли не совпадают');
      return;
    }
    setSavingCloudPass(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/cloud-password/set`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active!.token, cloud_password: p1 }),
      });
      const data = await res.json();
      if (data.error) {
        setError(data.message || 'Не удалось установить облачный пароль');
      } else {
        setCloudPassDone(true);
        setCloudPassword('');
        setCloudPasswordConfirm('');
        setInfo('Облачный пароль установлен!');
      }
    } catch {
      setError('Не удалось подключиться к серверу');
    } finally {
      setSavingCloudPass(false);
    }
  }

  async function handleFinish() {
    setError('');
    if (!twoFaDone) {
      setError('Для завершения настройки необходимо подтвердить почту (2FA)');
      return;
    }
    if (!cloudPassDone) {
      setError('Для завершения настройки необходимо установить облачный пароль');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/users/setup`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: active!.token,
          display_name: displayName || active!.username,
          bio,
          avatar_url: avatarUrl,
          theme,
          accent_color: accentColor,
        }),
      });
      const data = await res.json();
      if (data.error) {
        setError(data.message || 'Не удалось сохранить настройки');
      } else {
        localStorage.setItem('vondic_theme', theme);
        localStorage.setItem('vondic_accent', accentColor);
        localStorage.setItem(`vondic_setup_ok:${active!.username}`, '1');
        window.dispatchEvent(new Event('vondic:setup-completed'));
        onNavigate('/web');
      }
    } catch {
      setError('Не удалось подключиться к серверу');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#141414] px-5 py-12 text-[#F2F3F5]">
      <div className="w-full max-w-lg rounded-2xl border border-white/[0.08] bg-[#1E1F22] p-7 shadow-2xl">
        <div className="mb-6 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <VondicLogo size={36} />
            <div>
              <h1 className="text-lg font-semibold text-white">Настройка Vondic</h1>
              <p className="text-xs text-[#8E9299]">@{active.username} · Шаг {step} из 3</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5">
              {([1, 2, 3] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStep(s)}
                  className={`h-2 rounded-full transition-all ${
                    step === s ? 'w-6 bg-[#2D81E0]' : 'w-2 bg-white/15'
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              title="Выйти из аккаунта"
              onClick={() => {
                removeAccount(active.username);
                onNavigate('/login');
              }}
              className="rounded-lg p-1.5 text-[#8E9299] hover:bg-white/10 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Step 1: Profile */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-medium text-white">
              <User className="h-4 w-4 text-[#3390EC]" />
              <span>Профиль и аватарка</span>
            </div>

            <div className="flex items-center gap-4">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt="Avatar"
                  className="h-14 w-14 rounded-2xl border border-white/10 object-cover"
                />
              ) : (
                <div
                  className="flex h-14 w-14 items-center justify-center rounded-2xl text-lg font-bold text-white"
                  style={{ backgroundColor: accentColor }}
                >
                  {(displayName || active.username)[0]?.toUpperCase()}
                </div>
              )}
              <div className="flex-1">
                <label className="mb-1 block text-xs text-[#B5BAC1]">URL аватарки (необязательно)</label>
                <input
                  type="url"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="https://example.com/avatar.png"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#141414] px-3 py-2 text-xs text-white placeholder-[#5C616B] focus:border-[#2D81E0] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#B5BAC1]">Отображаемое имя</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Как вас называть"
                className="w-full rounded-xl border border-white/[0.08] bg-[#141414] px-3.5 py-2.5 text-sm text-white focus:border-[#2D81E0] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#B5BAC1]">О себе (Bio)</label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Пара слов о себе..."
                className="w-full rounded-xl border border-white/[0.08] bg-[#141414] px-3.5 py-2.5 text-sm text-white placeholder-[#5C616B] focus:border-[#2D81E0] focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setStep(2)}
              className="btn-tactile flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#2D81E0] py-2.5 text-sm font-medium text-white hover:bg-[#3390EC]"
            >
              <span>Далее: Персонализация</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Step 2: Theme & Accent */}
        {step === 2 && (
          <div className="space-y-5">
            <div className="flex items-center gap-2 text-sm font-medium text-white">
              <Palette className="h-4 w-4 text-[#3390EC]" />
              <span>Персонализация темы</span>
            </div>

            <div className="grid grid-cols-3 gap-3">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTheme(t.id)}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    theme === t.id ? 'border-[#2D81E0] bg-[#2D81E0]/10' : 'border-white/[0.08] bg-[#141414]'
                  }`}
                >
                  <div
                    className="mb-2 h-8 w-full rounded-lg border border-white/10"
                    style={{ backgroundColor: t.bg }}
                  />
                  <div className="text-xs font-medium text-white">{t.label}</div>
                </button>
              ))}
            </div>

            <div>
              <div className="mb-2 text-xs font-medium text-[#B5BAC1]">Акцентный цвет</div>
              <div className="flex items-center gap-2.5">
                {ACCENTS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setAccentColor(c)}
                    className="flex h-8 w-8 items-center justify-center rounded-full border-2 transition-transform active:scale-95"
                    style={{
                      backgroundColor: c,
                      borderColor: accentColor === c ? '#FFFFFF' : 'transparent',
                    }}
                  >
                    {accentColor === c && <Check className="h-4 w-4 text-white" />}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="btn-tactile rounded-xl border border-white/[0.1] bg-[#141414] py-2.5 text-sm text-[#B5BAC1] hover:text-white"
              >
                Назад
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="btn-tactile flex items-center justify-center gap-1.5 rounded-xl bg-[#2D81E0] py-2.5 text-sm font-medium text-white hover:bg-[#3390EC]"
              >
                <span>Далее: Защита</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Mandatory Email 2FA + Mandatory Cloud Password */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-medium text-white">
                <ShieldCheck className="h-4 w-4 text-[#4BB34B]" />
                <span>Обязательная защита аккаунта</span>
              </div>
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                Обязательно
              </span>
            </div>

            <p className="text-xs leading-relaxed text-[#9BA3B0]">
              Чтобы начать пользоваться Vondic, подтвердите почту для двухфакторной защиты (2FA) и установите облачный пароль.
            </p>

            {/* 3.1 Mandatory Email 2FA */}
            <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#141414] p-3.5">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-[#3390EC]" />
                  <span>1. Двухфакторная защита (2FA) на почту</span>
                </span>
                {twoFaDone && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#4BB34B]/15 px-2 py-0.5 text-[10px] text-[#4BB34B]">
                    <Check className="h-3 w-3" /> Готово
                  </span>
                )}
              </div>

              {twoFaDone ? (
                <div className="text-xs text-[#4BB34B]">
                  2FA по почте активна ({email}).
                </div>
              ) : (
                <>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="flex-1 rounded-xl border border-white/[0.08] bg-[#1E1F22] px-3 py-2 text-xs text-white placeholder-[#5C616B] focus:border-[#2D81E0] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={loading || !email.trim()}
                      onClick={handleSend2fa}
                      className="btn-tactile inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#2D81E0] px-3.5 py-2 text-xs font-medium text-white disabled:opacity-50"
                    >
                      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
                      <span>Код</span>
                    </button>
                  </div>
                  {codeSent && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={code}
                        onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="6-значный код из письма"
                        className="flex-1 rounded-xl border border-white/[0.08] bg-[#1E1F22] px-3 py-2 text-xs text-white placeholder-[#5C616B] focus:border-[#4BB34B] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={loading || code.length < 6}
                        onClick={handleVerify2fa}
                        className="btn-tactile shrink-0 rounded-xl bg-[#4BB34B] px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        Подтвердить
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* 3.2 Mandatory Cloud Password */}
            <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#141414] p-3.5">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5 text-[#A78BFA]" />
                  <span>2. Облачный пароль</span>
                </span>
                {cloudPassDone && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#4BB34B]/15 px-2 py-0.5 text-[10px] text-[#4BB34B]">
                    <Check className="h-3 w-3" /> Готово
                  </span>
                )}
              </div>

              {cloudPassDone ? (
                <div className="text-xs text-[#4BB34B]">
                  Облачный пароль установлен.
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      type="password"
                      value={cloudPassword}
                      onChange={(e) => setCloudPassword(e.target.value)}
                      placeholder="Пароль (мин. 6 символов)"
                      className="rounded-xl border border-white/[0.08] bg-[#1E1F22] px-3 py-2 text-xs text-white placeholder-[#5C616B] focus:border-[#2D81E0] focus:outline-none"
                    />
                    <input
                      type="password"
                      value={cloudPasswordConfirm}
                      onChange={(e) => setCloudPasswordConfirm(e.target.value)}
                      placeholder="Повторите пароль"
                      className="rounded-xl border border-white/[0.08] bg-[#1E1F22] px-3 py-2 text-xs text-white placeholder-[#5C616B] focus:border-[#2D81E0] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={savingCloudPass || cloudPassword.trim().length < 6 || cloudPassword !== cloudPasswordConfirm}
                    onClick={handleSetCloudPassword}
                    className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#2D81E0] px-4 py-2 text-xs font-semibold text-white disabled:opacity-45"
                  >
                    {savingCloudPass ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
                    <span>Установить облачный пароль</span>
                  </button>
                </div>
              )}
            </div>

            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-400">
                {error}
              </div>
            )}
            {info && (
              <div className="rounded-xl border border-[#4BB34B]/30 bg-[#4BB34B]/10 px-3.5 py-2 text-xs text-[#4BB34B]">
                {info}
              </div>
            )}

            <div className="grid grid-cols-3 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="btn-tactile rounded-xl border border-white/[0.1] bg-[#141414] py-2.5 text-xs text-[#B5BAC1] hover:text-white"
              >
                Назад
              </button>
              <button
                type="button"
                disabled={loading || !twoFaDone || !cloudPassDone}
                onClick={handleFinish}
                className="btn-tactile col-span-2 flex items-center justify-center gap-1.5 rounded-xl bg-[#4BB34B] py-2.5 text-sm font-semibold text-white hover:bg-[#3fa33f] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Завершить и открыть Vondic</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
