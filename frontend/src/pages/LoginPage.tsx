import { useState, FormEvent } from 'react';
import {
  Loader2,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Globe,
  Sun,
  Moon,
  LifeBuoy,
  Fingerprint,
  QrCode,
  RefreshCw,
} from 'lucide-react';
import { VondicLogo } from '../components/VondicLogo';
import { addAccount } from '../lib/accounts';
import { API_BASE } from '../lib/config';
import { isPasskeySupported, loginWithPasskey } from '../lib/passkeys';
import { qrToSvgDataUrl } from '../lib/qrCode';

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
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    localStorage.getItem('vondic_theme') === 'dark' || localStorage.getItem('vondic_theme') === 'midnight'
      ? 'dark'
      : 'light'
  );
  const dark = theme === 'dark';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [twoFaRequired, setTwoFaRequired] = useState(false);
  const [twoFaEmail, setTwoFaEmail] = useState('');
  const [twoFaMode, setTwoFaMode] = useState<'email' | 'system' | 'totp'>('email');
  const [twoFaCode, setTwoFaCode] = useState('');
  const [qrMode, setQrMode] = useState(false);
  const [qrData, setQrData] = useState<{ qr_id: string; secret: string; qr_payload: string; svg: string } | null>(null);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [cloudRequired, setCloudRequired] = useState(false);
  const [cloudPassword, setCloudPassword] = useState('');
  const [cloudMessage, setCloudMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [doneUser, setDoneUser] = useState('');
  const [tracker, setTracker] = useState<LoginTrackerInfo | null>(null);

  function toggleTheme() {
    const next: 'light' | 'dark' = dark ? 'light' : 'dark';
    setTheme(next);
    localStorage.setItem('vondic_theme', next);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const payload: Record<string, string> = { username, password };
      if (twoFaRequired && twoFaCode.trim()) {
        payload.code = twoFaCode.trim();
      }
      if (cloudRequired && cloudPassword.trim()) {
        payload.cloud_password = cloudPassword.trim();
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
        setTwoFaMode(
          data.two_fa_mode === 'totp' ? 'totp' : data.two_fa_mode === 'system' ? 'system' : 'email'
        );
        setTwoFaEmail(data.email || '');
        setTwoFaCode('');
      } else if (data.requires_cloud_password === 'true') {
        setCloudRequired(true);
        setCloudMessage(
          data.message || 'Обнаружен подозрительный вход с нового IP/страны. Введите облачный пароль.'
        );
        setCloudPassword('');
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
      setError('Не удалось подключиться к серверу Vondic');
    } finally {
      setLoading(false);
    }
  }

  async function handlePasskeyLogin() {
    setError('');
    setPasskeyBusy(true);
    try {
      const res = await loginWithPasskey(username.trim());
      if (!res.ok || !res.token || !res.username) {
        setError(res.error || 'Вход по Passkey не удался');
        return;
      }
      const saved = addAccount({
        id: '',
        username: res.username,
        token: res.token,
        addedAt: Date.now(),
      });
      if (!saved.ok) {
        setError(saved.error || 'Лимит аккаунтов');
      } else if (res.setup_complete !== 'true') {
        onNavigate('/setup');
      } else {
        setDoneUser(res.username);
      }
    } finally {
      setPasskeyBusy(false);
    }
  }

  async function startQrLogin() {
    setError('');
    setQrMode(true);
    setQrData(null);
    try {
      const res = await fetch(`${API_BASE}/api/auth/qr/create`, { method: 'POST' });
      const d = await res.json();
      if (!d.qr_id || !d.secret || !d.qr_payload) {
        setError('Не удалось создать QR-сессию');
        return;
      }
      const payload = {
        qr_id: d.qr_id as string,
        secret: d.secret as string,
        qr_payload: d.qr_payload as string,
        svg: qrToSvgDataUrl(d.qr_payload as string),
      };
      setQrData(payload);

      const poll = async () => {
        for (let i = 0; i < 90; i++) {
          await new Promise((r) => setTimeout(r, 2000));
          try {
            const sr = await fetch(`${API_BASE}/api/auth/qr/status`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ qr_id: payload.qr_id, secret: payload.secret }),
            });
            const sd = await sr.json();
            if (sd.status === 'approved' && sd.token && sd.username) {
              const saved = addAccount({
                id: '',
                username: sd.username,
                token: sd.token,
                addedAt: Date.now(),
              });
              if (saved.ok) {
                setQrMode(false);
                setDoneUser(sd.username);
              }
              return;
            }
            if (sd.status === 'expired') {
              return;
            }
          } catch {
            // retry
          }
        }
      };
      void poll();
    } catch {
      setError('Ошибка сети при создании QR-кода');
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
              onClick={() => onNavigate('/register')}
              className={dark ? 'text-[#8B9EB0] hover:text-[#2AABEE]' : 'text-[#555555] hover:text-[#0088CC]'}
            >
              Регистрация
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-5 py-12">
        <div className="flex flex-col items-center text-center">
          <VondicLogo size={68} />
          <h1 className="mt-4 text-[26px] font-semibold tracking-tight">Вход в Vondic</h1>
          <p className={`mt-1 text-[14px] ${muted}`}>
            Введите логин и пароль вашего аккаунта
          </p>
        </div>

        <div className="mt-8">
          {doneUser ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#22A06B]/15 text-[#22A06B]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <p className="text-base font-semibold">Вы вошли как @{doneUser}</p>

              {tracker && (
                <div
                  className={`rounded-2xl border px-4 py-3 text-left text-xs space-y-1 ${
                    dark ? 'border-[#232E3C] bg-[#1F2C39]' : 'border-[#EAECEF] bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-medium">
                    <Globe className={`h-3.5 w-3.5 ${brand}`} />
                    <span>
                      {tracker.country || 'Не определено'}
                      {tracker.city ? `, ${tracker.city}` : ''} · {tracker.ip || '—'}
                    </span>
                  </div>
                  <div className={muted}>
                    {tracker.device} · {tracker.browser}
                  </div>
                </div>
              )}

              {tracker?.vpnWarning && (
                <div
                  className={`flex items-center gap-2.5 rounded-2xl border px-4 py-2.5 text-left text-xs font-medium ${
                    dark
                      ? 'border-amber-500/30 bg-amber-500/12 text-amber-300'
                      : 'border-amber-200 bg-amber-50 text-amber-800'
                  }`}
                >
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                  <span>Отключите VPN для корректной работы Vondic</span>
                </div>
              )}

              {tracker?.securityAlert && (
                <div
                  className={`flex items-start gap-2.5 rounded-2xl border px-4 py-2.5 text-left text-xs ${
                    dark
                      ? 'border-red-500/30 bg-red-500/12 text-red-300'
                      : 'border-red-200 bg-red-50 text-red-700'
                  }`}
                >
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                  <div>
                    <div className="font-semibold">Новый IP-адрес или страна</div>
                    <div className="mt-0.5 text-[11px] opacity-85">
                      Уведомление отправлено на привязанную почту.
                    </div>
                  </div>
                </div>
              )}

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
              {!twoFaRequired && !cloudRequired ? (
                <>
                  <div>
                    <label className={`mb-1.5 block text-xs font-medium ${muted}`}>
                      Имя пользователя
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
                </>
              ) : cloudRequired ? (
                <div className="space-y-3">
                  <div
                    className={`rounded-2xl border px-4 py-3 text-xs leading-relaxed ${
                      dark
                        ? 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                        : 'border-amber-300 bg-amber-50 text-amber-800'
                    }`}
                  >
                    {cloudMessage}
                  </div>
                  <div>
                    <label className={`mb-1.5 block text-xs font-medium ${muted}`}>
                      Облачный пароль
                    </label>
                    <input
                      type="password"
                      required
                      autoFocus
                      value={cloudPassword}
                      onChange={(e) => setCloudPassword(e.target.value)}
                      placeholder="Введите облачный пароль"
                      className={`w-full rounded-xl border px-4 py-2.5 text-sm transition-colors focus:outline-none ${inputCls}`}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setCloudRequired(false);
                        setCloudPassword('');
                        setError('');
                      }}
                      className={`${muted} hover:underline`}
                    >
                      ← Назад
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/recovery')}
                      className={`${brand} hover:underline`}
                    >
                      Восстановление аккаунта
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div
                    className={`rounded-2xl border px-4 py-3 text-xs leading-relaxed ${
                      dark
                        ? 'border-[#2AABEE]/30 bg-[#2AABEE]/10 text-[#A9DCFF]'
                        : 'border-[#0088CC]/25 bg-[#E8F6FE] text-[#006699]'
                    }`}
                  >
                    {twoFaMode === 'totp' ? (
                      <>
                        Активен <span className="font-semibold">TOTP-аутентификатор</span>. Введите 6-значный код из{' '}
                        <span className="font-semibold">Google Authenticator / 1Password</span>.
                      </>
                    ) : twoFaMode === 'system' ? (
                      <>
                        Активна <span className="font-semibold">системная 2FA</span>. Введите 6-значный код из системного чата{' '}
                        <span className="font-semibold">Вондик</span>.
                      </>
                    ) : (
                      <>
                        Двухфакторная защита (2FA) активна. Введите 6-значный код, отправленный на{' '}
                        <span className="font-semibold">{twoFaEmail || 'привязанную почту'}</span> и в системный чат{' '}
                        <span className="font-semibold">Вондик</span>.
                      </>
                    )}
                  </div>
                  <div>
                    <label className={`mb-1.5 block text-xs font-medium ${muted}`}>
                      Код подтверждения 2FA
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      autoFocus
                      value={twoFaCode}
                      onChange={(e) => setTwoFaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="123456"
                      className={`w-full rounded-xl border px-4 py-3 text-center font-mono text-lg tracking-[0.4em] transition-colors focus:outline-none ${inputCls}`}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setTwoFaRequired(false);
                        setTwoFaCode('');
                        setError('');
                      }}
                      className={`${muted} hover:underline`}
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
                      className={`${brand} hover:underline`}
                    >
                      Отправить код снова
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div
                  className={`space-y-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                    dark
                      ? 'border-red-500/25 bg-red-500/10 text-red-400'
                      : 'border-red-200 bg-red-50 text-red-600'
                  }`}
                >
                  <div>{error}</div>
                  <button
                    type="button"
                    onClick={() => onNavigate('/support')}
                    className={`inline-flex items-center gap-1.5 font-medium hover:underline ${brand}`}
                  >
                    <LifeBuoy className="h-3.5 w-3.5" />
                    <span>Нужна помощь? Написать в техподдержку</span>
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn-tactile flex w-full items-center justify-center gap-2 rounded-full bg-[#0088CC] py-2.5 text-sm font-medium text-white hover:bg-[#0077B5] disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {cloudRequired ? 'Подтвердить облачный пароль' : twoFaRequired ? 'Подтвердить и войти' : 'Войти'}
              </button>

              {!twoFaRequired && !cloudRequired && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  {isPasskeySupported() && (
                    <button
                      type="button"
                      disabled={passkeyBusy}
                      onClick={handlePasskeyLogin}
                      className={`btn-tactile flex items-center justify-center gap-1.5 rounded-full border py-2 text-xs font-medium ${
                        dark
                          ? 'border-[#2E3C4E] bg-[#1F2C39] text-[#F5F7FA] hover:border-[#2AABEE]'
                          : 'border-[#DCE1E8] bg-[#F8FAFC] text-[#222222] hover:border-[#0088CC]'
                      }`}
                    >
                      {passkeyBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Fingerprint className="h-3.5 w-3.5 text-[#2AABEE]" />}
                      <span>Passkey</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={startQrLogin}
                    className={`btn-tactile flex items-center justify-center gap-1.5 rounded-full border py-2 text-xs font-medium ${
                      dark
                        ? 'border-[#2E3C4E] bg-[#1F2C39] text-[#F5F7FA] hover:border-[#2AABEE]'
                        : 'border-[#DCE1E8] bg-[#F8FAFC] text-[#222222] hover:border-[#0088CC]'
                    }`}
                  >
                    <QrCode className="h-3.5 w-3.5 text-[#2AABEE]" />
                    <span>Вход по QR</span>
                  </button>
                </div>
              )}

              {qrMode && (
                <div
                  className={`mt-3 rounded-2xl border p-4 text-center ${
                    dark ? 'border-[#2E3C4E] bg-[#1F2C39]' : 'border-[#DCE1E8] bg-[#F8FAFC]'
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between text-xs font-semibold">
                    <span>Вход по QR-коду</span>
                    <button type="button" onClick={() => setQrMode(false)} className={muted}>
                      Закрыть
                    </button>
                  </div>
                  {qrData ? (
                    <>
                      <img
                        src={qrData.svg}
                        alt="Vondic QR Login"
                        className="mx-auto h-44 w-44 rounded-xl bg-white p-2 shadow"
                      />
                      <p className={`mt-2.5 text-[11px] leading-relaxed ${muted}`}>
                        Откройте Настройки → Безопасность на авторизованном устройстве и вставьте код или отсканируйте QR:
                      </p>
                      <button
                        type="button"
                        onClick={() => navigator.clipboard?.writeText(qrData.qr_payload)}
                        className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-black/20 px-2.5 py-1 font-mono text-[10px] hover:bg-black/30"
                      >
                        <span>{qrData.qr_payload.slice(0, 28)}…</span>
                      </button>
                      <div className="mt-2">
                        <button
                          type="button"
                          onClick={startQrLogin}
                          className={`inline-flex items-center gap-1 text-[11px] ${brand} hover:underline`}
                        >
                          <RefreshCw className="h-3 w-3" />
                          <span>Обновить QR</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="py-6">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#2AABEE]" />
                    </div>
                  )}
                </div>
              )}
            </form>
          )}

          <div className={`mt-5 flex flex-col items-center gap-2 text-center text-[13px] ${muted}`}>
            <button
              type="button"
              onClick={() => onNavigate('/recovery')}
              className={`text-xs font-medium hover:underline ${brand}`}
            >
              Забыли пароль? Восстановление аккаунта
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/support')}
              className={`inline-flex items-center gap-1.5 text-xs font-medium hover:underline ${brand}`}
            >
              <LifeBuoy className="h-3.5 w-3.5" />
              <span>Техподдержка</span>
            </button>
            <div>
              Нет аккаунта?{' '}
              <button
                type="button"
                onClick={() => onNavigate('/register')}
                className={`font-medium hover:underline ${brand}`}
              >
                Создать аккаунт
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
