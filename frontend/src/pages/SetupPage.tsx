import { useState } from 'react';
import { User, Palette, ShieldCheck, Check, Loader2, Mail, ArrowRight } from 'lucide-react';
import { VondicLogo } from '../components/VondicLogo';
import { getActiveAccount } from '../lib/accounts';

const API_BASE = 'http://127.0.0.1:8080';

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

  // Step 1: Profile
  const [displayName, setDisplayName] = useState(active?.username || '');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');

  // Step 2: Personalization
  const [theme, setTheme] = useState('dark');
  const [accentColor, setAccentColor] = useState('#2D81E0');

  // Step 3: 2FA & Email
  const [email, setEmail] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState('');
  const [twoFaDone, setTwoFaDone] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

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

  async function handleSend2fa() {
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/2fa/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active!.token, email }),
      });
      const data = await res.json();
      if (data.error) {
        setError(data.message || 'Ошибка отправки письма');
      } else {
        setCodeSent(true);
        setInfo('6-значный код отправлен на почту (локально также выведен в консоль сервера)');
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
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/2fa/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active!.token, code }),
      });
      const data = await res.json();
      if (data.error) {
        setError(data.message || 'Неверный код');
      } else {
        setTwoFaDone(true);
        setInfo('Двухфакторная защита (2FA) успешно включена!');
      }
    } catch {
      setError('Ошибка проверки кода');
    } finally {
      setLoading(false);
    }
  }

  async function handleFinish() {
    setError('');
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
        onNavigate('/');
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
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <VondicLogo size={36} />
            <div>
              <h1 className="text-lg font-semibold text-white">Настройка Vondic</h1>
              <p className="text-xs text-[#8E9299]">@{active.username} · Шаг {step} из 3</p>
            </div>
          </div>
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
                <span>Далее: Защита 2FA</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Step 3: 2FA + Email */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-medium text-white">
              <ShieldCheck className="h-4 w-4 text-[#4BB34B]" />
              <span>Двухфакторная защита (2FA) и почта</span>
            </div>

            {twoFaDone ? (
              <div className="rounded-xl border border-[#4BB34B]/30 bg-[#4BB34B]/10 p-4 text-xs text-[#4BB34B]">
                2FA активна для {email}.
              </div>
            ) : (
              <>
                <div className="flex gap-2">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="flex-1 rounded-xl border border-white/[0.08] bg-[#141414] px-3.5 py-2.5 text-sm text-white placeholder-[#5C616B] focus:border-[#2D81E0] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={loading || !email}
                    onClick={handleSend2fa}
                    className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-white/[0.08] px-3.5 py-2.5 text-xs font-medium text-white hover:bg-white/[0.14] disabled:opacity-50"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>Код</span>
                  </button>
                </div>

                {codeSent && (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="6-значный код из письма"
                      className="flex-1 rounded-xl border border-white/[0.08] bg-[#141414] px-3.5 py-2.5 text-sm text-white placeholder-[#5C616B] focus:border-[#2D81E0] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={loading || !code}
                      onClick={handleVerify2fa}
                      className="btn-tactile rounded-xl bg-[#4BB34B] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#52C452] disabled:opacity-50"
                    >
                      Включить 2FA
                    </button>
                  </div>
                )}
              </>
            )}

            {info && (
              <div className="rounded-xl border border-[#2D81E0]/30 bg-[#2D81E0]/10 px-3.5 py-2.5 text-xs text-[#93C5FD]">
                {info}
              </div>
            )}
            {error && (
              <div className="rounded-xl border border-red-500/20 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400">
                {error}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="btn-tactile rounded-xl border border-white/[0.1] bg-[#141414] py-2.5 text-sm text-[#B5BAC1] hover:text-white"
              >
                Назад
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleFinish}
                className="btn-tactile flex items-center justify-center gap-1.5 rounded-xl bg-[#2D81E0] py-2.5 text-sm font-semibold text-white hover:bg-[#3390EC] disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Завершить настройку</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
