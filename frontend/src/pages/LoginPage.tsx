import { useState, FormEvent } from 'react';
import { Loader2, ArrowLeft, CheckCircle2, AlertTriangle, ShieldAlert, Globe } from 'lucide-react';
import { VondicLogo } from '../components/VondicLogo';
import { addAccount } from '../lib/accounts';
import { API_BASE } from '../lib/config';

interface LoginPageProps {
  onNavigate: (path: string) => void;
}

interface LoginTrackerInfo {
  ip: string;
  country: string;
  city: string;
  device: string;
  browser: string;
  vpnWarning: boolean;
  securityAlert: boolean;
}

export function LoginPage({ onNavigate }: LoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [twoFaRequired, setTwoFaRequired] = useState(false);
  const [twoFaEmail, setTwoFaEmail] = useState('');
  const [twoFaCode, setTwoFaCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [doneUser, setDoneUser] = useState('');
  const [tracker, setTracker] = useState<LoginTrackerInfo | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const payload: Record<string, string> = { username, password };
      if (twoFaRequired && twoFaCode.trim()) {
        payload.code = twoFaCode.trim();
      }
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.error) {
        setError(data.message || 'Ошибка входа');
      } else if (data.requires_2fa === 'true') {
        setTwoFaRequired(true);
        setTwoFaEmail(data.email || '');
        setTwoFaCode('');
      } else if (data.token) {
        const saved = addAccount({
          id: data.id || '',
          username: data.username,
          token: data.token,
          addedAt: Date.now(),
        });
        const info: LoginTrackerInfo = {
          ip: data.ip || '',
          country: data.country || '',
          city: data.city || '',
          device: data.device || '',
          browser: data.browser || '',
          vpnWarning: data.vpn_warning === 'true' || data.is_russia === 'false',
          securityAlert: data.security_alert === 'true',
        };
        setTracker(info);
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
              <h1 className="text-xl font-semibold tracking-tight text-white">Вход в Vondic</h1>
              <p className="text-xs text-[#8E9299]">Единый аккаунт для мессенджера и сервисов</p>
            </div>
          </div>

          {doneUser ? (
            <div className="space-y-3.5 py-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#4BB34B]/15 text-[#4BB34B]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <p className="text-base font-semibold text-white">Вы вошли как @{doneUser}</p>

              {tracker && (
                <div className="rounded-xl border border-white/[0.08] bg-[#141414] px-3.5 py-2.5 text-left text-[11px] text-[#B5BAC1] space-y-1">
                  <div className="flex items-center gap-1.5 font-medium text-white">
                    <Globe className="h-3.5 w-3.5 text-[#3390EC]" />
                    <span>
                      {tracker.country || 'Не определено'}
                      {tracker.city ? `, ${tracker.city}` : ''} · {tracker.ip || '—'}
                    </span>
                  </div>
                  <div className="text-[#8E9299]">
                    {tracker.device} · {tracker.browser}
                  </div>
                </div>
              )}

              {tracker?.vpnWarning && (
                <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/12 px-3.5 py-2.5 text-left text-xs font-semibold text-amber-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>Отключите VPN для корректной работы Vondic</span>
                </div>
              )}

              {tracker?.securityAlert && (
                <div className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/12 px-3.5 py-2.5 text-left text-xs text-red-300">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <div className="font-semibold">Новый IP-адрес или страна</div>
                    <div className="mt-0.5 text-[11px] text-red-200/80">
                      Уведомление о возможном взломе отправлено на привязанную почту.
                    </div>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => onNavigate('/web')}
                className="btn-tactile mt-2 w-full rounded-xl bg-[#2D81E0] py-2.5 text-sm font-medium text-white hover:bg-[#3390EC]"
              >
                Перейти в мессенджер
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {!twoFaRequired ? (
                <>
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
                </>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-xl border border-[#2D81E0]/30 bg-[#2D81E0]/10 px-3.5 py-2.5 text-xs text-[#A9D1FF]">
                    Двухфакторная защита (2FA) активна. Введите 6-значный код, отправленный на{' '}
                    <span className="font-semibold text-white">{twoFaEmail || 'привязанную почту'}</span>.
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#B5BAC1]">Код подтверждения 2FA</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      autoFocus
                      value={twoFaCode}
                      onChange={(e) => setTwoFaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="123456"
                      className="w-full rounded-xl border border-white/[0.08] bg-[#141414] px-3.5 py-3 text-center font-mono text-lg tracking-[0.4em] text-white placeholder-[#5C616B] focus:border-[#2D81E0] focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setTwoFaRequired(false);
                        setTwoFaCode('');
                        setError('');
                      }}
                      className="text-[#8E9299] hover:text-white"
                    >
                      ← Изменить логин
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setError('');
                        await fetch(`${API_BASE}/api/auth/login`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ username, password }),
                        });
                      }}
                      className="text-[#3390EC] hover:underline"
                    >
                      Отправить код повторно
                    </button>
                  </div>
                </div>
              )}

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
                {twoFaRequired ? 'Подтвердить 2FA и войти' : 'Войти'}
              </button>
            </form>
          )}

          <div className="mt-5 text-center text-xs text-[#8E9299]">
            Нет аккаунта?{' '}
            <button
              type="button"
              onClick={() => onNavigate('/register')}
              className="font-medium text-[#3390EC] hover:underline"
            >
              Зарегистрироваться
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
