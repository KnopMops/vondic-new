import { useState } from 'react';
import { ShieldCheck, Check, Loader2, ExternalLink } from 'lucide-react';
import { VondicLogo } from '../components/VondicLogo';

const API_BASE = 'http://127.0.0.1:8080';

interface OAuthAuthorizePageProps {
  onNavigate: (path: string) => void;
}

export function OAuthAuthorizePage({ onNavigate }: OAuthAuthorizePageProps) {
  const params = new URLSearchParams(window.location.search);
  const clientId = params.get('client_id') || '';
  const appName = params.get('app_name') || 'Внешнее приложение';
  const scope = params.get('scope') || 'profile';

  const token = localStorage.getItem('vondic_token') || '';
  const currentUser = localStorage.getItem('vondic_user') || '';

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resultRedirect, setResultRedirect] = useState('');

  async function handleApprove() {
    if (!clientId) {
      setError('Не указан параметр client_id в адресе');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const url = `${API_BASE}/oauth/authorize?client_id=${encodeURIComponent(clientId)}&token=${encodeURIComponent(token)}`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.error) {
        setError(data.message || 'Ошибка авторизации OAuth');
      } else if (data.redirect_uri) {
        setResultRedirect(data.redirect_uri);
      }
    } catch {
      setError('Не удалось подключиться к серверу Vondic');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#141414] px-5 py-12 text-[#F2F3F5]">
      <div className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#1E1F22] p-7 shadow-2xl">
        <div className="mb-6 flex items-center justify-center gap-3">
          <VondicLogo size={40} />
          <span className="text-lg font-semibold text-white">Vondic ID</span>
        </div>

        <h1 className="text-center text-lg font-semibold text-white">
          Вход в «{appName}»
        </h1>
        <p className="mt-1.5 text-center text-xs text-[#8E9299]">
          Приложение запрашивает доступ к вашему аккаунту Vondic
        </p>

        {!currentUser ? (
          <div className="mt-6 rounded-xl border border-white/[0.07] bg-[#141414] p-4 text-center">
            <p className="text-sm text-[#B5BAC1]">Сначала войдите в свой аккаунт Vondic</p>
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="btn-tactile mt-4 w-full rounded-xl bg-[#2D81E0] py-2.5 text-sm font-medium text-white hover:bg-[#3390EC]"
            >
              Войти в Vondic
            </button>
          </div>
        ) : resultRedirect ? (
          <div className="mt-6 rounded-xl border border-[#4BB34B]/30 bg-[#4BB34B]/10 p-4 text-center">
            <p className="text-sm font-medium text-[#4BB34B]">Доступ разрешён!</p>
            <p className="mt-1 break-all text-xs text-[#B5BAC1]">{resultRedirect}</p>
            <a
              href={resultRedirect}
              className="btn-tactile mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#2D81E0] py-2.5 text-sm font-medium text-white hover:bg-[#3390EC]"
            >
              <span>Вернуться в приложение</span>
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        ) : (
          <>
            <div className="mt-5 flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#141414] px-4 py-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#2D81E0]/20 text-xs font-semibold text-white">
                  {currentUser[0]?.toUpperCase()}
                </div>
                <div>
                  <div className="text-xs font-medium text-white">@{currentUser}</div>
                  <div className="text-[11px] text-[#8E9299]">Текущий аккаунт</div>
                </div>
              </div>
              <ShieldCheck className="h-4 w-4 text-[#4BB34B]" />
            </div>

            <div className="mt-5 space-y-2 rounded-xl border border-white/[0.07] bg-[#141414] p-4 text-xs text-[#B5BAC1]">
              <div className="mb-2 font-medium text-white">Запрашиваемые права ({scope}):</div>
              <div className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-[#4BB34B]" />
                <span>Имя пользователя (@username) и отображаемое имя</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-[#4BB34B]" />
                <span>Идентификатор аккаунта Vondic</span>
              </div>
            </div>

            {error && (
              <div className="mt-4 rounded-xl border border-red-500/20 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400">
                {error}
              </div>
            )}

            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="btn-tactile rounded-xl border border-white/[0.1] bg-[#141414] py-2.5 text-sm font-medium text-[#B5BAC1] hover:text-white"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleApprove}
                className="btn-tactile flex items-center justify-center gap-1.5 rounded-xl bg-[#2D81E0] py-2.5 text-sm font-medium text-white hover:bg-[#3390EC] disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Разрешить
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
