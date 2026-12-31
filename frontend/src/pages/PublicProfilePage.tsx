import { ArrowLeft, BadgeCheck, Bot, Check, Copy, ExternalLink, Loader2, Megaphone, QrCode, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { QrCodeModal } from '../components/QrCodeModal';
import { VondicLogo } from '../components/VondicLogo';
import { API_BASE } from '../lib/config';

interface PublicProfileData {
  kind: 'user' | 'bot' | 'channel';
  handle: string;
  title: string;
  description: string;
  avatar_url: string;
  subscribers: string;
  verified: string;
  posts_json: string;
}

interface ChannelPost {
  id: string;
  author: string;
  text: string;
  views?: string | number;
  created_at?: string | number;
}

export function PublicProfilePage({
  handle,
  onNavigate,
}: {
  handle: string;
  onNavigate: (path: string) => void;
}) {
  const [data, setData] = useState<PublicProfileData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  const dark =
    localStorage.getItem('vondic_theme') === 'dark' || localStorage.getItem('vondic_theme') === 'midnight';
  const cleanHandle = handle.replace(/^@/, '');
  const shareUrl = `${window.location.origin}/@${cleanHandle}`;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    fetch(`${API_BASE}/public/v1/profile?u=${encodeURIComponent(cleanHandle)}`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        if (d?.error) {
          setError(d.message || 'Страница не найдена');
          setData(null);
        } else {
          setData(d);
          document.title = `${d.title} (@${d.handle}) — Vondic`;
        }
      })
      .catch(() => {
        if (!cancelled) setError('Не удалось загрузить профиль');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [cleanHandle]);

  let posts: ChannelPost[] = [];
  if (data?.posts_json) {
    try {
      const parsed = JSON.parse(data.posts_json);
      if (Array.isArray(parsed)) posts = parsed;
    } catch {}
  }

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  }

  return (
    <div className={`min-h-screen ${dark ? 'bg-[#17212B] text-[#F5F7FA]' : 'bg-[#FFFFFF] text-[#222222]'}`}>
      <header className={`safe-top border-b ${dark ? 'border-[#232E3C]' : 'border-[#EAECEF]'}`}>
        <div className="mx-auto flex h-12 max-w-2xl items-center justify-between px-4">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className={`inline-flex items-center gap-1.5 text-sm font-medium ${
              dark ? 'text-[#2AABEE]' : 'text-[#0088CC]'
            }`}
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Vondic</span>
          </button>
          <VondicLogo size={26} />
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-10">
        {loading ? (
          <div className="flex flex-col items-center py-20 opacity-70">
            <Loader2 className="h-6 w-6 animate-spin text-[#0088CC]" />
            <span className="mt-2 text-xs">Загрузка @{cleanHandle}…</span>
          </div>
        ) : error || !data ? (
          <div
            className={`rounded-2xl border p-8 text-center ${
              dark ? 'border-[#232E3C] bg-[#1F2C39]/60' : 'border-[#EAECEF] bg-[#F8FAFC]'
            }`}
          >
            <h1 className="text-lg font-semibold">Профиль не найден</h1>
            <p className="mt-1 text-xs opacity-70">{error || `Адрес @${cleanHandle} свободен или скрыт.`}</p>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="mt-4 rounded-full bg-[#0088CC] px-5 py-2 text-xs font-medium text-white hover:bg-[#0077B5]"
            >
              На главную Vondic
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            <div
              className={`flex flex-col items-center rounded-3xl border p-7 text-center ${
                dark ? 'border-[#232E3C] bg-[#1F2C39]/70' : 'border-[#EAECEF] bg-[#F8FAFC]'
              }`}
            >
              {data.avatar_url ? (
                <img
                  src={data.avatar_url.startsWith('http') ? data.avatar_url : `${API_BASE}${data.avatar_url}`}
                  alt={data.title}
                  className="h-24 w-24 rounded-full object-cover shadow-md"
                />
              ) : (
                <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#0088CC]/20 text-3xl font-bold text-[#2AABEE]">
                  {(data.title || data.handle).slice(0, 1).toUpperCase()}
                </div>
              )}

              <div className="mt-4 flex items-center gap-1.5">
                <h1 className="text-2xl font-bold">{data.title}</h1>
                {data.verified === 'true' && <BadgeCheck className="h-5 w-5 text-[#2AABEE]" />}
              </div>

              <div className="mt-1 flex items-center gap-2 text-xs opacity-75">
                <span>@{data.handle}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  {data.kind === 'channel' ? (
                    <>
                      <Megaphone className="h-3.5 w-3.5" />
                      <span>Канал ({data.subscribers} подп.)</span>
                    </>
                  ) : data.kind === 'bot' ? (
                    <>
                      <Bot className="h-3.5 w-3.5" />
                      <span>Бот</span>
                    </>
                  ) : (
                    <>
                      <User className="h-3.5 w-3.5" />
                      <span>Пользователь</span>
                    </>
                  )}
                </span>
              </div>

              {data.description && (
                <p className={`mt-3 max-w-md text-sm leading-relaxed ${dark ? 'text-[#C8D4E0]' : 'text-[#475569]'}`}>
                  {data.description}
                </p>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigate('/web')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0088CC] px-6 py-2.5 text-xs font-semibold text-white hover:bg-[#0077B5]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Открыть в Vondic</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQrOpen(true)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2.5 text-xs font-medium ${
                    dark ? 'border-[#2E3C4E] hover:bg-[#232E3C]' : 'border-[#DCE1E8] hover:bg-white'
                  }`}
                >
                  <QrCode className="h-3.5 w-3.5" />
                  <span>QR-код</span>
                </button>
                <button
                  type="button"
                  onClick={copyUrl}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2.5 text-xs font-medium ${
                    dark ? 'border-[#2E3C4E] hover:bg-[#232E3C]' : 'border-[#DCE1E8] hover:bg-white'
                  }`}
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Скопировано' : 'Ссылка'}</span>
                </button>
              </div>
            </div>

            {data.kind === 'channel' && posts.length > 0 && (
              <div className="space-y-3">
                <h2 className="text-sm font-semibold opacity-80">Последние публикации канала</h2>
                {posts.map((p) => (
                  <div
                    key={p.id}
                    className={`rounded-2xl border p-4 text-sm leading-relaxed ${
                      dark ? 'border-[#232E3C] bg-[#1F2C39]/50' : 'border-[#EAECEF] bg-[#F8FAFC]'
                    }`}
                  >
                    <p className="whitespace-pre-wrap break-words">{p.text}</p>
                    <div className="mt-2 flex items-center justify-between text-[11px] opacity-60">
                      <span>@{p.author}</span>
                      <span>Просмотров: {p.views || 1}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      <QrCodeModal
        open={qrOpen}
        title={data?.title || `@${cleanHandle}`}
        subtitle={`Отсканируйте камерой телефона, чтобы открыть @${cleanHandle} в Vondic`}
        url={shareUrl}
        dark={dark}
        onClose={() => setQrOpen(false)}
      />
    </div>
  );
}
