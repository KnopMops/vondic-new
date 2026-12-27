import { useState, FormEvent } from 'react';
import { X, Loader2, CheckCircle2 } from 'lucide-react';

interface AuthModalProps {
  mode: 'login' | 'register';
  onClose: () => void;
  onSwitchMode: (mode: 'login' | 'register') => void;
}

const API_BASE = 'http://127.0.0.1:8080';

export function AuthModal({ mode, onClose, onSwitchMode }: AuthModalProps) {
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successUser, setSuccessUser] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        mode === 'login'
          ? { username, password }
          : { username, password, display_name: displayName || username };

      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.error) {
        setError(data.message || 'Ошибка авторизации');
      } else if (data.token) {
        localStorage.setItem('vondic_token', data.token);
        localStorage.setItem('vondic_user', data.username);
        setSuccessUser(data.username);
      }
    } catch {
      setError('Не удалось подключиться к серверу Vondic (127.0.0.1:8080)');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="modal-enter relative w-full max-w-md rounded-2xl bg-[#1E1F22] border border-white/[0.08] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть"
          className="btn-tactile absolute right-4 top-4 rounded-lg p-1.5 text-[#8E9299] hover:bg-white/[0.06] hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        {successUser ? (
          <div className="py-6 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#4BB34B]/15 text-[#4BB34B]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h3 className="text-xl font-semibold text-white">Добро пожаловать, {successUser}!</h3>
            <p className="mt-2 text-sm text-[#8E9299]">
              Сессия JWT (Argon2id + OAuth 2.0) активна и сохранена.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="btn-tactile mt-6 w-full rounded-xl bg-[#2D81E0] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#3390EC]"
            >
              Перейти в Web-версию
            </button>
          </div>
        ) : (
          <>
            <h3 className="text-xl font-semibold tracking-tight text-white">
              {mode === 'login' ? 'Вход в Vondic' : 'Создать аккаунт Vondic'}
            </h3>
            <p className="mt-1 text-sm text-[#8E9299]">
              {mode === 'login'
                ? 'Единый аккаунт для Web, Desktop и сторонних сервисов (OAuth 2.0)'
                : 'Быстрая регистрация с защитой паролей Argon2id'}
            </p>

            <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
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
                  className="w-full rounded-xl bg-[#141414] border border-white/[0.08] px-3.5 py-2.5 text-sm text-white placeholder-[#5C616B] focus:border-[#2D81E0] focus:outline-none"
                />
              </div>

              {mode === 'register' && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#B5BAC1]">
                    Отображаемое имя
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Андрей"
                    className="w-full rounded-xl bg-[#141414] border border-white/[0.08] px-3.5 py-2.5 text-sm text-white placeholder-[#5C616B] focus:border-[#2D81E0] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#B5BAC1]">Пароль</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl bg-[#141414] border border-white/[0.08] px-3.5 py-2.5 text-sm text-white placeholder-[#5C616B] focus:border-[#2D81E0] focus:outline-none"
                />
              </div>

              {error && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/20 px-3.5 py-2.5 text-xs text-red-400">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn-tactile flex w-full items-center justify-center gap-2 rounded-xl bg-[#2D81E0] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#3390EC] disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {mode === 'login' ? 'Войти' : 'Зарегистрироваться'}
              </button>
            </form>

            <div className="mt-4 text-center text-xs text-[#8E9299]">
              {mode === 'login' ? (
                <>
                  Нет аккаунта?{' '}
                  <button
                    type="button"
                    onClick={() => onSwitchMode('register')}
                    className="font-medium text-[#3390EC] hover:underline"
                  >
                    Зарегистрироваться
                  </button>
                </>
              ) : (
                <>
                  Уже есть аккаунт?{' '}
                  <button
                    type="button"
                    onClick={() => onSwitchMode('login')}
                    className="font-medium text-[#3390EC] hover:underline"
                  >
                    Войти
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
