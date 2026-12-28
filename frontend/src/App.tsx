import { useEffect, useState } from 'react';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { OAuthAuthorizePage } from './pages/OAuthAuthorizePage';
import { SetupPage } from './pages/SetupPage';
import { SettingsPage } from './pages/SettingsPage';
import { WebAppPage } from './pages/WebAppPage';
import { LandingPage } from './pages/LandingPage';
import { getActiveAccount } from './lib/accounts';
import { API_BASE } from './lib/config';

function JoinInviteRedirect({ code, onNavigate }: { code: string; onNavigate: (path: string) => void }) {
  const [status, setStatus] = useState('Подключение к группе…');
  useEffect(() => {
    const active = getActiveAccount();
    if (!active) {
      localStorage.setItem('vondic_pending_join', code);
      onNavigate('/login');
      return;
    }
    fetch(`${API_BASE}/api/chats/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, code }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.error) {
          setStatus(d.message || 'Недействительная ссылка приглашения');
        } else {
          onNavigate('/web');
        }
      })
      .catch(() => setStatus('Не удалось присоединиться к группе'));
  }, [code, onNavigate]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#0D1017] p-6 text-white">
      <div className="rounded-2xl border border-white/10 bg-[#151923] p-6 text-center space-y-3">
        <div className="text-sm font-semibold">{status}</div>
        <button
          type="button"
          onClick={() => onNavigate('/web')}
          className="rounded-xl bg-[#0077FF] px-4 py-2 text-xs font-semibold text-white"
        >
          Открыть чаты
        </button>
      </div>
    </div>
  );
}

export default function App() {
  const [pathname, setPathname] = useState(() => window.location.pathname);

  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  function navigate(path: string) {
    window.history.pushState({}, '', path);
    setPathname(path.split('?')[0]);
    window.scrollTo(0, 0);
  }

  if (pathname === '/') return <LandingPage onNavigate={navigate} />;
  if (pathname.startsWith('/join/')) {
    return <JoinInviteRedirect code={decodeURIComponent(pathname.slice(6))} onNavigate={navigate} />;
  }
  if (pathname === '/login') return <LoginPage onNavigate={navigate} />;
  if (pathname === '/register') return <RegisterPage onNavigate={navigate} />;
  if (pathname === '/oauth/authorize') return <OAuthAuthorizePage onNavigate={navigate} />;
  if (pathname === '/setup') return <SetupPage onNavigate={navigate} />;
  if (pathname === '/settings') return <SettingsPage onNavigate={navigate} />;

  return <WebAppPage onNavigate={navigate} />;
}
