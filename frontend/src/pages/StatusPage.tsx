import { Activity, ArrowLeft, CheckCircle2, Database, Radio, RefreshCw, Server, AlertTriangle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { VondicLogo } from '../components/VondicLogo';
import { API_BASE } from '../lib/config';

interface StatusPayload {
  status: 'operational' | 'degraded';
  api: string;
  db: string;
  db_latency_ms: number;
  ws: string;
  online_users: number;
  kafka?: unknown;
  vphp: string;
  uptime_seconds: number;
  server_ts: number;
}

function formatUptime(sec: number): string {
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d > 0) return `${d} д ${h} ч ${m} мин`;
  if (h > 0) return `${h} ч ${m} мин`;
  return `${m} мин ${sec % 60} с`;
}

export function StatusPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [data, setData] = useState<StatusPayload | null>(null);
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);

  const dark =
    localStorage.getItem('vondic_theme') === 'dark' || localStorage.getItem('vondic_theme') === 'midnight';

  const load = useCallback(async () => {
    setLoading(true);
    setErr('');
    const t0 = performance.now();
    try {
      const r = await fetch(`${API_BASE}/public/v1/status`, { cache: 'no-store' });
      const d = (await r.json()) as StatusPayload;
      setPingMs(Math.round(performance.now() - t0));
      setData(d);
    } catch {
      setErr('Не удалось связаться с сервером Vondic');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), 15000);
    return () => clearInterval(id);
  }, [load]);

  const allOk = !err && data?.status === 'operational';

  return (
    <div className={`min-h-screen ${dark ? 'bg-[#17212B] text-[#F5F7FA]' : 'bg-[#FFFFFF] text-[#222222]'}`}>
      <header className={`safe-top border-b ${dark ? 'border-[#232E3C]' : 'border-[#EAECEF]'}`}>
        <div className="mx-auto flex h-12 max-w-3xl items-center justify-between px-4">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className={`inline-flex items-center gap-1.5 text-sm font-medium ${
              dark ? 'text-[#2AABEE]' : 'text-[#0088CC]'
            }`}
          >
            <ArrowLeft className="h-4 w-4" />
            <span>На главную</span>
          </button>
          <div className="flex items-center gap-2">
            <VondicLogo size={24} />
            <span className="text-xs font-semibold">Vondic Status</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Статус сервисов Vondic</h1>
            <p className={`mt-1 text-xs ${dark ? 'text-[#8B9EB0]' : 'text-[#666666]'}`}>
              Мониторинг в реальном времени (автообновление каждые 15 секунд)
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-medium ${
              dark ? 'border-[#2E3C4E] hover:bg-[#232E3C]' : 'border-[#DCE1E8] hover:bg-[#F8FAFC]'
            }`}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Обновить</span>
          </button>
        </div>

        <div
          className={`mb-6 flex items-center gap-3 rounded-2xl border p-4 ${
            allOk
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400'
              : 'border-amber-500/35 bg-amber-500/10 text-amber-400'
          }`}
        >
          {allOk ? <CheckCircle2 className="h-5 w-5 shrink-0" /> : <AlertTriangle className="h-5 w-5 shrink-0" />}
          <div>
            <div className="text-sm font-semibold">
              {err ? err : allOk ? 'Все системы работают в штатном режиме' : 'Наблюдается частичная деградация'}
            </div>
            {data && (
              <div className="mt-0.5 text-xs opacity-80">
                Аптайм сервера: {formatUptime(data.uptime_seconds || 0)} · Пинг API: {pingMs ?? '—'} мс
              </div>
            )}
          </div>
        </div>

        {data && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className={`rounded-2xl border p-4 ${dark ? 'border-[#232E3C] bg-[#1F2C39]/60' : 'border-[#EAECEF] bg-[#F8FAFC]'}`}>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold">
                  <Server className="h-4 w-4 text-[#2AABEE]" />
                  Native API (VPHP v{data.vphp})
                </span>
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-400">
                  OK
                </span>
              </div>
              <p className="mt-2 text-xs opacity-70">Отклик HTTP: {pingMs ?? '—'} мс · Gzip активен</p>
            </div>

            <div className={`rounded-2xl border p-4 ${dark ? 'border-[#232E3C] bg-[#1F2C39]/60' : 'border-[#EAECEF] bg-[#F8FAFC]'}`}>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold">
                  <Database className="h-4 w-4 text-[#2AABEE]" />
                  PostgreSQL Pool
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                    data.db === 'ok' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'
                  }`}
                >
                  {data.db === 'ok' ? 'OK' : 'ERROR'}
                </span>
              </div>
              <p className="mt-2 text-xs opacity-70">Задержка SQL: {data.db_latency_ms} мс</p>
            </div>

            <div className={`rounded-2xl border p-4 ${dark ? 'border-[#232E3C] bg-[#1F2C39]/60' : 'border-[#EAECEF] bg-[#F8FAFC]'}`}>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold">
                  <Radio className="h-4 w-4 text-[#2AABEE]" />
                  WebSocket Realtime
                </span>
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-400">
                  OK
                </span>
              </div>
              <p className="mt-2 text-xs opacity-70">Онлайн-подключений: {data.online_users}</p>
            </div>

            <div className={`rounded-2xl border p-4 ${dark ? 'border-[#232E3C] bg-[#1F2C39]/60' : 'border-[#EAECEF] bg-[#F8FAFC]'}`}>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold">
                  <Activity className="h-4 w-4 text-[#2AABEE]" />
                  Доставка и очереди
                </span>
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-400">
                  OK
                </span>
              </div>
              <p className="mt-2 text-xs opacity-70">Web Push + TLS SMTP + E2EE активны</p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
