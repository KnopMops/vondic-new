import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { getAccounts, getActiveAccount } from './lib/accounts';
import { API_BASE } from './lib/config';
import { syncGlobalPresence } from './lib/presence';
import { cleanupStalePushIfLoggedOut } from './lib/push';
import { applyGlobalAppearance } from './lib/appearance';

// Code-splitting: every page loads lazily in its own JS chunk
const LandingPage = lazy(() => import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })));
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage })));
const RecoveryPage = lazy(() => import('./pages/RecoveryPage').then((m) => ({ default: m.RecoveryPage })));
const OAuthAuthorizePage = lazy(() => import('./pages/OAuthAuthorizePage').then((m) => ({ default: m.OAuthAuthorizePage })));
const SetupPage = lazy(() => import('./pages/SetupPage').then((m) => ({ default: m.SetupPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const SupportPage = lazy(() => import('./pages/SupportPage').then((m) => ({ default: m.SupportPage })));
const WebAppPage = lazy(() => import('./pages/WebAppPage').then((m) => ({ default: m.WebAppPage })));

function PageFallback() {
  const isDark =
    localStorage.getItem('vondic_theme') === 'dark' || localStorage.getItem('vondic_theme') === 'midnight';
  return (
    <div
      className={`flex min-h-screen items-center justify-center text-xs ${
        isDark ? 'bg-[#17212B] text-[#8B9EB0]' : 'bg-[#FFFFFF] text-[#8C95A2]'
      }`}
    >
      <div
        className={`flex items-center gap-2.5 rounded-full border px-5 py-2.5 ${
          isDark ? 'border-[#232E3C] bg-[#1F2C39]' : 'border-[#EAECEF] bg-[#F8FAFC]'
        }`}
      >
        <span className="h-2 w-2 animate-ping rounded-full bg-[#0088CC]" />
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
    applyGlobalAppearance();
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  function navigate(path: string) {
    window.history.pushState({}, '', path);
    setPathname(path.split('?')[0]);
    window.scrollTo(0, 0);
  }

  const isWebAppRoute =
    pathname !== '/' &&
    !pathname.startsWith('/join/') &&
    pathname !== '/login' &&
    pathname !== '/register' &&
    pathname !== '/recovery' &&
    pathname !== '/oauth/authorize' &&
    pathname !== '/setup' &&
    pathname !== '/settings' &&
    pathname !== '/support';

  // Keep user "Online" on ANY Vondic page (/, /settings, /setup, etc.), not only on /web!
  useEffect(() => {
    syncGlobalPresence(isWebAppRoute || pathname === '/support');
    void cleanupStalePushIfLoggedOut(getAccounts().map((a) => a.username));
  }, [isWebAppRoute, pathname]);

  let content: ReactNode;
  if (pathname === '/') content = <LandingPage onNavigate={navigate} />;
  else if (pathname.startsWith('/join/')) {
    content = <JoinInviteRedirect code={decodeURIComponent(pathname.slice(6))} onNavigate={navigate} />;
  } else if (pathname === '/login') content = <LoginPage onNavigate={navigate} />;
  else if (pathname === '/register') content = <RegisterPage onNavigate={navigate} />;
  else if (pathname === '/recovery') content = <RecoveryPage onNavigate={navigate} />;
  else if (pathname === '/oauth/authorize') content = <OAuthAuthorizePage onNavigate={navigate} />;
  else if (pathname === '/setup') content = <SetupPage onNavigate={navigate} />;
  else if (pathname === '/settings') content = <SettingsPage onNavigate={navigate} />;
  else if (pathname === '/support') content = <SupportPage onNavigate={navigate} />;
  else content = <WebAppPage onNavigate={navigate} />;

  return <Suspense fallback={<PageFallback />}>{content}</Suspense>;
}
