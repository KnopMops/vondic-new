import { FormEvent, useState } from 'react';
import { ArrowLeft, ShieldAlert, Mail, KeyRound, CheckCircle2, Loader2, Sun, Moon, LifeBuoy } from 'lucide-react';
import { VondicLogo } from '../components/VondicLogo';
import { API_BASE } from '../lib/config';

interface RecoveryPageProps {
  onNavigate: (path: string) => void;
}

export function RecoveryPage({ onNavigate }: RecoveryPageProps) {
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    localStorage.getItem('vondic_theme') === 'dark' || localStorage.getItem('vondic_theme') === 'midnight'
      ? 'dark'
      : 'light'
  );
  const dark = theme === 'dark';

  const [step, setStep] = useState<'identify' | 'reset' | 'done'>('identify');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [verifiedEmail, setVerifiedEmail] = useState('');
  const [verifiedIp, setVerifiedIp] = useState('');
  const [startMessage, setStartMessage] = useState('');
  const [code, setCode] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newCloudPassword, setNewCloudPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function toggleTheme() {
    const next = dark ? 'light' : 'dark';
    setTheme(next);
    localStorage.setItem('vondic_theme', next);
  }

  async function handleStart(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/recovery/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.replace('@', '').trim(),
          email: email.trim(),
        }),
      });
      const d = await res.json();
      if (d.error) {
        setError(d.message || 'Восстановление отклонено');
      } else {
        setVerifiedEmail(d.email || email);
        setVerifiedIp(d.ip || '');
        setStartMessage(d.message || '');
        setStep('reset');
      }
    } catch {
      setError('Не удалось подключиться к серверу');
    } finally {
      setLoading(false);
    }
  }

  async function handleComplete(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!newPassword.trim() && !newCloudPassword.trim() && !newEmail.trim()) {
      setError('Заполните хотя бы одно поле: новая почта, пароль или облачный пароль');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/recovery/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.replace('@', '').trim(),
          code: code.trim(),
          new_email: newEmail.trim(),
          new_password: newPassword.trim(),
          new_cloud_password: newCloudPassword.trim(),
        }),
      });
      const d = await res.json();
      if (d.error) {
        setError(d.message || 'Не удалось выполнить восстановление');
      } else {
        setStep('done');
      }
    } catch {
      setError('Ошибка сети');
    } finally {
      setLoading(false);
    }
  }

  const bg = dark ? 'bg-[#17212B] text-[#F5F7FA]' : 'bg-[#FFFFFF] text-[#222222]';
  const border = dark ? 'border-[#232E3C]' : 'border-[#EAECEF]';
  const muted = dark ? 'text-[#8B9EB0]' : 'text-[#6B7685]';
  const brand = dark ? 'text-[#2AABEE]' : 'text-[#0088CC]';
  const inputCls = dark
    ? 'border-[#2E3C4E] bg-[#1F2C39] text-[#F5F7FA] placeholder-[#7F91A4] focus:border-[#2AABEE]'
    : 'border-[#D8DDE3] bg-white text-[#222222] placeholder-[#9CA6B2] focus:border-[#0088CC]';

  return (
    <div className={`min-h-svh-safe safe-top safe-bottom-pad flex flex-col transition-colors ${bg}`}>
      <header className={`border-b ${border}`}>
        <div className="mx-auto flex h-12 max-w-4xl items-center justify-between px-4 sm:px-5 text-[14px]">
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className={`inline-flex items-center gap-1.5 font-medium ${muted} hover:underline`}
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Ко входу</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className={`btn-tactile flex h-8 w-8 items-center justify-center rounded-full ${muted}`}
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center px-5 py-10">
        <VondicLogo size={64} />
        <h1 className="mt-4 text-center text-[24px] font-semibold tracking-tight">
          Восстановление аккаунта
        </h1>
        <p className={`mt-1 text-center text-[13px] ${muted}`}>
          Подтвердите IP регистрации и код, чтобы сменить почту, пароль или облачный пароль
        </p>

        {error && (
          <div className="mt-5 w-full space-y-2.5 rounded-2xl border border-red-500/30 bg-red-500/10 px-3.5 py-3 text-xs text-red-400">
            <div className="flex items-start gap-2">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/support')}
              className="btn-tactile flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0088CC] px-3 py-2 text-xs font-medium text-white hover:bg-[#0077B5]"
            >
              <LifeBuoy className="h-3.5 w-3.5" />
              <span>Обратиться в техподдержку (сменить IP / восстановить)</span>
            </button>
          </div>
        )}

        {step === 'identify' && (
          <form onSubmit={handleStart} className="mt-6 w-full space-y-3.5">
            <div>
              <label className={`mb-1.5 block text-xs font-medium ${muted}`}>Имя пользователя</label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="@username"
                className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none ${inputCls}`}
              />
            </div>
            <div>
              <label className={`mb-1.5 block text-xs font-medium ${muted}`}>
                Привязанная почта (оставьте пустым при системной 2FA)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none ${inputCls}`}
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="btn-tactile flex w-full items-center justify-center gap-2 rounded-full bg-[#0088CC] py-2.5 text-sm font-medium text-white hover:bg-[#0077B5] disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
              <span>Проверить IP и отправить код</span>
            </button>
          </form>
        )}

        {step === 'reset' && (
          <form onSubmit={handleComplete} className="mt-6 w-full space-y-3.5">
            <div className="rounded-2xl border border-[#22A06B]/30 bg-[#22A06B]/10 px-3.5 py-2.5 text-xs text-[#22A06B]">
              {startMessage || `IP регистрации подтверждён (${verifiedIp}). Код отправлен на ${verifiedEmail || 'чат Вондик'}.`}
            </div>
            <div>
              <label className={`mb-1.5 block text-xs font-medium ${muted}`}>6-значный код подтверждения</label>
              <input
                type="text"
                inputMode="numeric"
                required
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                placeholder="000000"
                className={`w-full rounded-xl border px-3.5 py-2.5 text-center font-mono text-base tracking-[0.35em] focus:outline-none ${inputCls}`}
              />
            </div>
            <div>
              <label className={`mb-1.5 block text-xs font-medium ${muted}`}>
                Новая почта (оставьте пустым, если не меняете)
              </label>
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="new@example.com"
                className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none ${inputCls}`}
              />
            </div>
            <div>
              <label className={`mb-1.5 block text-xs font-medium ${muted}`}>
                Новый пароль аккаунта (оставьте пустым, если не меняете)
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Минимум 6 символов"
                className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none ${inputCls}`}
              />
            </div>
            <div>
              <label className={`mb-1.5 block text-xs font-medium ${muted}`}>
                Новый облачный пароль (оставьте пустым, если не меняете)
              </label>
              <input
                type="password"
                value={newCloudPassword}
                onChange={(e) => setNewCloudPassword(e.target.value)}
                placeholder="Минимум 6 символов"
                className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none ${inputCls}`}
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="btn-tactile flex w-full items-center justify-center gap-2 rounded-full bg-[#0088CC] py-2.5 text-sm font-medium text-white hover:bg-[#0077B5] disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              <span>Сохранить новые пароли</span>
            </button>
          </form>
        )}

        {step === 'done' && (
          <div className="mt-6 w-full space-y-4 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#22A06B]/15 text-[#22A06B]">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <div className="text-sm font-semibold">Аккаунт успешно восстановлен!</div>
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="btn-tactile w-full rounded-full bg-[#0088CC] py-2.5 text-sm font-medium text-white hover:bg-[#0077B5]"
            >
              Войти в аккаунт
            </button>
          </div>
        )}

        <div className={`mt-6 flex flex-col items-center gap-2 text-center text-xs ${muted}`}>
          <div>
            Вспомнили пароль?{' '}
            <button type="button" onClick={() => onNavigate('/login')} className={`font-medium hover:underline ${brand}`}>
              Войти
            </button>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/support')}
            className={`inline-flex items-center gap-1.5 font-medium hover:underline ${brand}`}
          >
            <LifeBuoy className="h-3.5 w-3.5" />
            <span>Не получается восстановить? Техподдержка</span>
          </button>
        </div>
      </main>
    </div>
  );
}
