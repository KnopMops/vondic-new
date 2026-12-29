import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { getActiveAccount } from './lib/accounts';
import { API_BASE } from './lib/config';

// Code-splitting: every page loads lazily in its own JS chunk
const LandingPage = lazy(() => import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })));
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage })));
const OAuthAuthorizePage = lazy(() => import('./pages/OAuthAuthorizePage').then((m) => ({ default: m.OAuthAuthorizePage })));
const SetupPage = lazy(() => import('./pages/SetupPage').then((m) => ({ default: m.SetupPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const WebAppPage = lazy(() => import('./pages/WebAppPage').then((m) => ({ default: m.WebAppPage })));

function PageFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0D1017] text-xs text-[#8A94A6]">
      <div className="flex items-center gap-2.5 rounded-2xl border border-white/[0.08] bg-[#151923] px-5 py-3">
        <span className="h-2.5 w-2.5 animate-ping rounded-full bg-[#0077FF]" />
        <span>Загрузка Vondic…</span>
      </div>
    </div>
  );
}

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

  let content: ReactNode;
  if (pathname === '/') content = <LandingPage onNavigate={navigate} />;
  else if (pathname.startsWith('/join/')) {
    content = <JoinInviteRedirect code={decodeURIComponent(pathname.slice(6))} onNavigate={navigate} />;
  } else if (pathname === '/login') content = <LoginPage onNavigate={navigate} />;
  else if (pathname === '/register') content = <RegisterPage onNavigate={navigate} />;
  else if (pathname === '/oauth/authorize') content = <OAuthAuthorizePage onNavigate={navigate} />;
  else if (pathname === '/setup') content = <SetupPage onNavigate={navigate} />;
  else if (pathname === '/settings') content = <SettingsPage onNavigate={navigate} />;
  else content = <WebAppPage onNavigate={navigate} />;

  return <Suspense fallback={<PageFallback />}>{content}</Suspense>;
}
