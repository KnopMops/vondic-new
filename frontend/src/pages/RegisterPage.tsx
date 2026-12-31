import { useState, FormEvent } from 'react';
import { Loader2, CheckCircle2, Sun, Moon, LifeBuoy } from 'lucide-react';
import { VondicLogo } from '../components/VondicLogo';
import { addAccount } from '../lib/accounts';
import { API_BASE } from '../lib/config';

interface RegisterPageProps {
  onNavigate: (path: string) => void;
}

export function RegisterPage({ onNavigate }: RegisterPageProps) {
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    localStorage.getItem('vondic_theme') === 'dark' || localStorage.getItem('vondic_theme') === 'midnight'
      ? 'dark'
      : 'light'
  );
  const dark = theme === 'dark';

  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [doneUser, setDoneUser] = useState('');

  function toggleTheme() {
    const next: 'light' | 'dark' = dark ? 'light' : 'dark';
    setTheme(next);
    localStorage.setItem('vondic_theme', next);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!acceptedTerms) {
      setError('Подтвердите согласие с Пользовательским соглашением и Политикой обработки ПДн');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username,
          password,
          display_name: displayName || username,
        }),
      });
      const data = await res.json();
      if (data.error) {
        setError(data.message || 'Ошибка регистрации');
      } else if (data.token) {
        const saved = addAccount({
          id: data.id || '',
          username: data.username,
          token: data.token,
          addedAt: Date.now(),
        });
        if (!saved.ok) {
          setError(saved.error || 'Лимит аккаунтов');
        } else if (data.setup_complete !== 'true') {
          onNavigate('/setup');
        } else {
          setDoneUser(data.username);
        }
      }
    } catch {
      setError('Не удалось подключиться к серверу Vondic');
    } finally {
      setLoading(false);
    }
  }

  const inputCls = dark
    ? 'border-[#2E3C4E] bg-[#1F2C39] text-[#F5F7FA] placeholder-[#7F91A4] focus:border-[#2AABEE]'
    : 'border-[#DCE1E8] bg-[#F8FAFC] text-[#222222] placeholder-[#8C95A2] focus:border-[#0088CC] focus:bg-white';
  const muted = dark ? 'text-[#8B9EB0]' : 'text-[#8C8C8C]';
  const brand = dark ? 'text-[#2AABEE]' : 'text-[#0088CC]';

  return (
    <div
      className={`flex min-h-screen flex-col transition-colors duration-200 selection:bg-[#0088CC]/20 ${
        dark ? 'bg-[#17212B] text-[#F5F7FA]' : 'bg-[#FFFFFF] text-[#222222]'
      }`}
    >
      {/* Minimal Top Navigation (matching LandingPage) */}
      <header className={`border-b ${dark ? 'border-[#232E3C]' : 'border-[#EAECEF]'}`}>
        <div className="mx-auto flex h-12 max-w-4xl items-center justify-between px-5 text-[14px]">
          <nav className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className={`transition-colors ${
                dark ? 'text-[#8B9EB0] hover:text-[#2AABEE]' : 'text-[#555555] hover:text-[#0088CC]'
              }`}
            >
              Главная
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/web')}
              className={`transition-colors ${
                dark ? 'text-[#8B9EB0] hover:text-[#2AABEE]' : 'text-[#555555] hover:text-[#0088CC]'
              }`}
            >
              Web-версия
            </button>
          </nav>

          <div className="flex items-center gap-3.5 text-[13px]">
            <button
              type="button"
              onClick={toggleTheme}
              title={dark ? 'Светлая тема' : 'Тёмная тема'}
              className={`btn-tactile flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                dark
                  ? 'text-[#8B9EB0] hover:bg-[#232E3C] hover:text-[#F5F7FA]'
                  : 'text-[#6B7685] hover:bg-[#F2F4F7] hover:text-[#222222]'
              }`}
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className={`hover:underline ${brand}`}
            >
              Войти
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-5 py-12">
        <div className="flex flex-col items-center text-center">
          <VondicLogo size={68} />
          <h1 className="mt-4 text-[26px] font-semibold tracking-tight">Регистрация</h1>
          <p className={`mt-1 text-[14px] ${muted}`}>Создайте аккаунт Vondic за пару секунд</p>
        </div>

        <div className="mt-8">
          {doneUser ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#22A06B]/15 text-[#22A06B]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <p className="text-base font-semibold">Аккаунт @{doneUser} создан!</p>
              <button
                type="button"
                onClick={() => onNavigate('/web')}
                className="btn-tactile w-full rounded-full bg-[#0088CC] py-2.5 text-sm font-medium text-white hover:bg-[#0077B5]"
              >
                Открыть Vondic Web
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className={`mb-1.5 block text-xs font-medium ${muted}`}>
                  Имя пользователя (@username)
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="username"
                  className={`w-full rounded-xl border px-4 py-2.5 text-sm transition-colors focus:outline-none ${inputCls}`}
                />
              </div>

              <div>
                <label className={`mb-1.5 block text-xs font-medium ${muted}`}>
                  Отображаемое имя
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Андрей"
                  className={`w-full rounded-xl border px-4 py-2.5 text-sm transition-colors focus:outline-none ${inputCls}`}
                />
              </div>

              <div>
                <label className={`mb-1.5 block text-xs font-medium ${muted}`}>Пароль</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`w-full rounded-xl border px-4 py-2.5 text-sm transition-colors focus:outline-none ${inputCls}`}
                />
              </div>

              <label className={`flex cursor-pointer items-start gap-2.5 text-[11.5px] leading-snug ${muted}`}>
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#94A3B8] accent-[#0088CC]"
                />
                <span>
                  Я принимаю{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('/documents/terms-of-use')}
                    className={`underline underline-offset-2 ${brand}`}
                  >
                    Пользовательское соглашение
                  </button>
                  ,{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('/documents/privacy-policy')}
                    className={`underline underline-offset-2 ${brand}`}
                  >
                    Политику конфиденциальности
                  </button>{' '}
                  и даю{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('/documents/personal-data-consent')}
                    className={`underline underline-offset-2 ${brand}`}
                  >
                    Согласие на обработку ПДн
                  </button>
                  .
                </span>
              </label>

              {error && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                    dark
                      ? 'border-red-500/25 bg-red-500/10 text-red-400'
                      : 'border-red-200 bg-red-50 text-red-600'
                  }`}
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn-tactile flex w-full items-center justify-center gap-2 rounded-full bg-[#0088CC] py-2.5 text-sm font-medium text-white hover:bg-[#0077B5] disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Создать аккаунт
              </button>
            </form>
          )}

          <div className={`mt-6 flex flex-col items-center gap-2 text-center text-[13px] ${muted}`}>
            <div>
              Уже есть аккаунт?{' '}
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className={`font-medium hover:underline ${brand}`}
              >
                Войти
              </button>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/support')}
              className={`inline-flex items-center gap-1.5 text-xs font-medium hover:underline ${brand}`}
            >
              <LifeBuoy className="h-3.5 w-3.5" />
              <span>Техподдержка</span>
            </button>
          </div>

          <p className={`mt-5 text-center text-[11px] leading-relaxed ${muted}`}>
            Создавая аккаунт, вы принимаете{' '}
            <button
              type="button"
              onClick={() => onNavigate('/documents/terms-of-use')}
              className={`underline underline-offset-2 ${brand}`}
            >
              Пользовательское соглашение
            </button>
            ,{' '}
            <button
              type="button"
              onClick={() => onNavigate('/documents/privacy-policy')}
              className={`underline underline-offset-2 ${brand}`}
            >
              Политику конфиденциальности
            </button>{' '}
            и даёте{' '}
            <button
              type="button"
              onClick={() => onNavigate('/documents/personal-data-consent')}
              className={`underline underline-offset-2 ${brand}`}
            >
              Согласие на обработку ПДн
            </button>
            .
          </p>
        </div>
      </main>
    </div>
  );
}
