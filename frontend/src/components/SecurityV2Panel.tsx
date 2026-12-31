import { useEffect, useState } from 'react';
import { Fingerprint, QrCode, ShieldCheck, Trash2, Copy, Check, Loader2, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE } from '../lib/config';
import { isPasskeySupported, registerPasskey } from '../lib/passkeys';
import { qrToSvgDataUrl } from '../lib/qrCode';

interface PasskeyItem {
  id: string;
  device_name: string;
  created_at: string;
  last_used: string;
}

export function SecurityV2Panel({
  token,
  isLight,
}: {
  token: string;
  isLight: boolean;
}) {
  const [totpEnabled, setTotpEnabled] = useState(false);
  const [totpSetup, setTotpSetup] = useState<{ secret: string; otpauth_uri: string; svg: string } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [totpBusy, setTotpBusy] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const [passkeys, setPasskeys] = useState<PasskeyItem[]>([]);
  const [pkName, setPkName] = useState('');
  const [pkBusy, setPkBusy] = useState(false);

  const [qrInput, setQrInput] = useState('');
  const [qrBusy, setQrBusy] = useState(false);

  const boxCls = isLight
    ? 'rounded-2xl border border-[#DCE1E6] bg-[#F8FAFC] p-4'
    : 'rounded-2xl border border-white/[0.08] bg-[#0F131C] p-4';
  const inputCls = isLight
    ? 'w-full rounded-xl border border-[#D8DDE3] bg-white px-3 py-2 text-xs text-[#111317]'
    : 'w-full rounded-xl border border-white/10 bg-[#151A24] px-3 py-2 text-xs text-white';

  async function loadAll() {
    try {
      const [tRes, pRes] = await Promise.all([
        fetch(`${API_BASE}/api/auth/totp/status`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        }),
        fetch(`${API_BASE}/api/auth/passkeys/list`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        }),
      ]);
      const td = await tRes.json();
      setTotpEnabled(td.totp_enabled === 'true');
      const pd = await pRes.json();
      if (Array.isArray(pd)) setPasskeys(pd);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    void loadAll();
  }, [token]);

  async function handleStartTotp() {
    setTotpBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/totp/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const d = await res.json();
      if (d.secret && d.otpauth_uri) {
        setTotpSetup({
          secret: d.secret,
          otpauth_uri: d.otpauth_uri,
          svg: qrToSvgDataUrl(d.otpauth_uri),
        });
      }
    } finally {
      setTotpBusy(false);
    }
  }

  async function handleEnableTotp() {
    if (totpCode.trim().length !== 6) return;
    setTotpBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/totp/enable`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, code: totpCode.trim() }),
      });
      const d = await res.json();
      if (d.error) toast.error(d.message);
      else {
        setTotpEnabled(true);
        setTotpSetup(null);
        setTotpCode('');
        toast.success('TOTP-аутентификатор включён!');
      }
    } finally {
      setTotpBusy(false);
    }
  }

  async function handleDisableTotp() {
    setTotpBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/totp/disable`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, code: '' }),
      });
      const d = await res.json();
      if (d.error) toast.error(d.message);
      else {
        setTotpEnabled(false);
        toast.info('TOTP-аутентификатор отключён');
      }
    } finally {
      setTotpBusy(false);
    }
  }

  async function handleRegisterPasskey() {
    setPkBusy(true);
    try {
      const res = await registerPasskey(token, pkName.trim());
      if (!res.ok) {
        toast.error(res.error || 'Ошибка создания Passkey');
      } else {
        toast.success('Passkey успешно добавлен!');
        setPkName('');
        await loadAll();
      }
    } finally {
      setPkBusy(false);
    }
  }

  async function handleDeletePasskey(id: string) {
    await fetch(`${API_BASE}/api/auth/passkeys/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, id }),
    });
    setPasskeys((prev) => prev.filter((p) => p.id !== id));
    toast.info('Passkey удалён');
  }

  async function handleApproveQr() {
    if (!qrInput.trim()) return;
    setQrBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/qr/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, qr_code: qrInput.trim() }),
      });
      const d = await res.json();
      if (d.error) toast.error(d.message);
      else {
        toast.success(`Вход подтверждён (${d.device_info || 'новое устройство'})!`);
        setQrInput('');
      }
    } finally {
      setQrBusy(false);
    }
  }

  return (
    <div className="space-y-4 border-t border-white/10 pt-5">
      <h3 className="text-sm font-semibold">Продвинутая безопасность (TOTP · Passkeys · QR-вход)</h3>

      {/* 1. TOTP Authenticator */}
      <div className={boxCls}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#10B981]" />
            <div>
              <div className="text-xs font-semibold">TOTP-аутентификатор (Google Auth / 1Password)</div>
              <div className="text-[11px] text-[#8A94A6]">
                {totpEnabled ? 'Активен — вход защищён 6-значными кодами RFC 6238' : 'Одноразовые коды без привязки к почте'}
              </div>
            </div>
          </div>
          {totpEnabled ? (
            <button
              type="button"
              disabled={totpBusy}
              onClick={handleDisableTotp}
              className="rounded-xl bg-red-500/15 px-3 py-1.5 text-xs font-medium text-red-400 hover:bg-red-500/25"
            >
              Отключить
            </button>
          ) : (
            <button
              type="button"
              disabled={totpBusy}
              onClick={handleStartTotp}
              className="rounded-xl bg-[#0077FF] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0066DD]"
            >
              {totpBusy ? 'Создание…' : 'Настроить TOTP'}
            </button>
          )}
        </div>

        {totpSetup && (
          <div className="mt-4 flex flex-col items-center gap-3 border-t border-white/10 pt-4 sm:flex-row">
            <img src={totpSetup.svg} alt="TOTP QR" className="h-36 w-36 rounded-xl bg-white p-1.5 shadow" />
            <div className="flex-1 space-y-2.5 text-xs">
              <div className="text-[#8A94A6]">Отсканируйте QR-код в Google Authenticator / 1Password или введите ключ:</div>
              <div className="flex items-center gap-2">
                <code className="rounded-lg bg-black/25 px-2.5 py-1 font-mono text-[11px] tracking-wider">
                  {totpSetup.secret}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(totpSetup.secret);
                    setCopiedSecret(true);
                    setTimeout(() => setCopiedSecret(false), 1500);
                  }}
                  className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20"
                >
                  {copiedSecret ? <Check className="h-3.5 w-3.5 text-[#34D399]" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  inputMode="numeric"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Код из приложения (6 цифр)"
                  className={inputCls}
                />
                <button
                  type="button"
                  disabled={totpBusy || totpCode.length !== 6}
                  onClick={handleEnableTotp}
                  className="shrink-0 rounded-xl bg-[#10B981] px-3.5 py-2 text-xs font-medium text-white disabled:opacity-50"
                >
                  Подтвердить
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 2. Passkeys (WebAuthn) */}
      <div className={boxCls}>
        <div className="flex items-center gap-2">
          <Fingerprint className="h-4 w-4 text-[#4F9EFF]" />
          <div>
            <div className="text-xs font-semibold">Passkeys (Windows Hello / Touch ID / YubiKey)</div>
            <div className="text-[11px] text-[#8A94A6]">Мгновенный беспарольный вход по WebAuthn</div>
          </div>
        </div>
        {isPasskeySupported() ? (
          <div className="mt-3 flex gap-2">
            <input
              type="text"
              value={pkName}
              onChange={(e) => setPkName(e.target.value)}
              placeholder="Название устройства (например, MacBook Touch ID)"
              className={inputCls}
            />
            <button
              type="button"
              disabled={pkBusy}
              onClick={handleRegisterPasskey}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#0077FF] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0066DD]"
            >
              {pkBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Добавить Passkey</span>
            </button>
          </div>
        ) : (
          <p className="mt-2 text-[11px] text-amber-400">WebAuthn недоступен в текущем браузере/контексте (нужен HTTPS или localhost).</p>
        )}
        {passkeys.length > 0 && (
          <div className="mt-3 space-y-1.5">
            {passkeys.map((pk) => (
              <div
                key={pk.id}
                className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-black/15 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  <Smartphone className="h-3.5 w-3.5 text-[#4F9EFF]" />
                  <span>{pk.device_name || 'Passkey'}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeletePasskey(pk.id)}
                  className="rounded-lg p-1 text-red-400 hover:bg-red-500/15"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. QR-Code Login Approval */}
      <div className={boxCls}>
        <div className="flex items-center gap-2">
          <QrCode className="h-4 w-4 text-[#A78BFA]" />
          <div>
            <div className="text-xs font-semibold">Авторизовать новое устройство по QR-коду</div>
            <div className="text-[11px] text-[#8A94A6]">Вставьте строку `vondic://qr/...` со страницы входа другого устройства</div>
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          <input
            type="text"
            value={qrInput}
            onChange={(e) => setQrInput(e.target.value)}
            placeholder="vondic://qr/qr_..."
            className={inputCls}
          />
          <button
            type="button"
            disabled={qrBusy || !qrInput.trim()}
            onClick={handleApproveQr}
            className="shrink-0 rounded-xl bg-[#7C3AED] px-3.5 py-2 text-xs font-medium text-white disabled:opacity-50"
          >
            {qrBusy ? 'Вход…' : 'Подтвердить'}
          </button>
        </div>
      </div>
    </div>
  );
}
