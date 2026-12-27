import { useState, FormEvent } from 'react';
import { Loader2, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { VondicLogo } from '../components/VondicLogo';
import { addAccount } from '../lib/accounts';

const API_BASE = 'http://127.0.0.1:8080';

interface RegisterPageProps {
  onNavigate: (path: string) => void;
}

export function RegisterPage({ onNavigate }: RegisterPageProps) {
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [doneUser, setDoneUser] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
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
      setError('Не удалось подключиться к серверу Vondic (127.0.0.1:8080)');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#141414] px-5 py-12 text-[#F2F3F5]">
      <div className="w-full max-w-md">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="mb-6 inline-flex items-center gap-1.5 text-xs text-[#8E9299] hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          На главную
        </button>

        <div className="rounded-2xl border border-white/[0.08] bg-[#1E1F22] p-7 shadow-2xl">
          <div className="mb-5 flex items-center gap-3">
            <VondicLogo size={36} />
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-white">Регистрация</h1>
              <p className="text-xs text-[#8E9299]">Создайте аккаунт Vondic за пару секунд</p>
            </div>
          </div>

          {doneUser ? (
            <div className="py-5 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#4BB34B]/15 text-[#4BB34B]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <p className="text-base font-semibold text-white">Аккаунт @{doneUser} создан!</p>
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="btn-tactile mt-5 w-full rounded-xl bg-[#2D81E0] py-2.5 text-sm font-medium text-white hover:bg-[#3390EC]"
              >
                Перейти на главную
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#B5BAC1]">
                  Имя пользователя (@username)
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="andrew"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#141414] px-3.5 py-2.5 text-sm text-white placeholder-[#5C616B] focus:border-[#2D81E0] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#B5BAC1]">
                  Отображаемое имя
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Андрей"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#141414] px-3.5 py-2.5 text-sm text-white placeholder-[#5C616B] focus:border-[#2D81E0] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#B5BAC1]">Пароль</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#141414] px-3.5 py-2.5 text-sm text-white placeholder-[#5C616B] focus:border-[#2D81E0] focus:outline-none"
                />
              </div>

              {error && (
                <div className="rounded-xl border border-red-500/20 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn-tactile flex w-full items-center justify-center gap-2 rounded-xl bg-[#2D81E0] py-2.5 text-sm font-medium text-white hover:bg-[#3390EC] disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Создать аккаунт
              </button>
            </form>
          )}

          <div className="mt-5 text-center text-xs text-[#8E9299]">
            Уже есть аккаунт?{' '}
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="font-medium text-[#3390EC] hover:underline"
            >
              Войти
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
