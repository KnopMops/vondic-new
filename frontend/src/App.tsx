import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { getAccounts, getActiveAccount } from './lib/accounts';
import { API_BASE } from './lib/config';
import { syncGlobalPresence } from './lib/presence';
import { cleanupStalePushIfLoggedOut } from './lib/push';
import { applyGlobalAppearance } from './lib/appearance';
import { CookieBanner } from './components/CookieBanner';

// Code-splitting: every page loads lazily in its own JS chunk
const LandingPage = lazy(() => import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })));
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage })));
const RecoveryPage = lazy(() => import('./pages/RecoveryPage').then((m) => ({ default: m.RecoveryPage })));
const OAuthAuthorizePage = lazy(() => import('./pages/OAuthAuthorizePage').then((m) => ({ default: m.OAuthAuthorizePage })));
const SetupPage = lazy(() => import('./pages/SetupPage').then((m) => ({ default: m.SetupPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const SupportPage = lazy(() => import('./pages/SupportPage').then((m) => ({ default: m.SupportPage })));
const DocumentsPage = lazy(() => import('./pages/DocumentsPage').then((m) => ({ default: m.DocumentsPage })));
const DocsPage = lazy(() => import('./pages/DocsPage').then((m) => ({ default: m.DocsPage })));
const PublicProfilePage = lazy(() => import('./pages/PublicProfilePage').then((m) => ({ default: m.PublicProfilePage })));
const StatusPage = lazy(() => import('./pages/StatusPage').then((m) => ({ default: m.StatusPage })));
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
  const [setupCheckTick, setSetupCheckTick] = useState(0);
  const [setupGate, setSetupGate] = useState<{ token: string; status: 'ok' | 'needs_setup' } | null>(null);

  useEffect(() => {
    applyGlobalAppearance();
    const onPop = () => setPathname(window.location.pathname);
    const onSetupDone = () => {
      const cur = getActiveAccount();
      if (cur?.token) {
        setSetupGate({ token: cur.token, status: 'ok' });
      }
      setSetupCheckTick((t) => t + 1);
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener('vondic:setup-completed', onSetupDone);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('vondic:setup-completed', onSetupDone);
    };
  }, []);

  function navigate(path: string) {
    window.history.pushState({}, '', path);
    setPathname(path.split('?')[0]);
    window.scrollTo(0, 0);
  }

  const isDocumentsRoute =
    pathname === '/documents' ||
    pathname.startsWith('/documents/') ||
    pathname === '/privacy' ||
    pathname === '/terms';
  const isPublicHandleRoute = pathname.startsWith('/@') && pathname.length > 2;
  const isStatusRoute = pathname === '/status';
  const isDocsRoute = pathname === '/docs' || pathname.startsWith('/docs/');

  const activeAccount = getActiveAccount();
  const isAuthOrPublicExempt =
    pathname === '/' ||
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/recovery' ||
    pathname === '/support' ||
    pathname === '/setup' ||
    isDocumentsRoute ||
    isPublicHandleRoute ||
    isStatusRoute ||
    isDocsRoute;

  // Enforce mandatory /setup whenever setup_complete = false (cannot be bypassed by closing/reopening/direct URL)
  useEffect(() => {
    if (!activeAccount?.token || isAuthOrPublicExempt) return;
    if (setupGate && setupGate.token === activeAccount.token && setupGate.status === 'ok') return;

    let cancelled = false;
    fetch(`${API_BASE}/api/users/me`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: activeAccount.token }),
    })
      .then((r) => r.json())
      .then((u) => {
        if (cancelled || !u) return;
        if (u.error) {
          // Expired/revoked token: unblock gate so route handles login redirect
          setSetupGate({ token: activeAccount.token, status: 'ok' });
          return;
        }
        const setupOk =
          (u.setup_complete === 't' || u.setup_complete === 'true' || u.setup_complete === true) &&
          (u.two_fa_enabled === 't' || u.two_fa_enabled === 'true' || u.two_fa_enabled === true) &&
          (u.has_cloud_password === 't' || u.has_cloud_password === 'true' || u.has_cloud_password === true);
        if (setupOk) {
          try {
            localStorage.setItem(`vondic_setup_ok:${activeAccount.username}`, '1');
          } catch {
            // ignore
          }
          setSetupGate({ token: activeAccount.token, status: 'ok' });
        } else {
          try {
            localStorage.removeItem(`vondic_setup_ok:${activeAccount.username}`);
          } catch {
            // ignore
          }
          setSetupGate({ token: activeAccount.token, status: 'needs_setup' });
          window.history.replaceState({}, '', '/setup');
          setPathname('/setup');
        }
      })
      .catch(() => {
        if (cancelled) return;
        if (localStorage.getItem(`vondic_setup_ok:${activeAccount.username}`) === '1') {
          setSetupGate({ token: activeAccount.token, status: 'ok' });
        } else {
          setSetupGate({ token: activeAccount.token, status: 'needs_setup' });
          window.history.replaceState({}, '', '/setup');
          setPathname('/setup');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeAccount?.token, isAuthOrPublicExempt, pathname, setupCheckTick]);

  const isWebAppRoute =
    pathname !== '/' &&
    !pathname.startsWith('/join/') &&
    pathname !== '/login' &&
    pathname !== '/register' &&
    pathname !== '/recovery' &&
    pathname !== '/oauth/authorize' &&
    pathname !== '/setup' &&
    pathname !== '/settings' &&
    pathname !== '/support' &&
    !isDocumentsRoute &&
    !isPublicHandleRoute &&
    !isStatusRoute &&
    !isDocsRoute;

  // Keep user "Online" on ANY Vondic page (/, /settings, /setup, etc.), not only on /web!
  useEffect(() => {
    syncGlobalPresence(isWebAppRoute || pathname === '/support');
    void cleanupStalePushIfLoggedOut(getAccounts().map((a) => a.username));
  }, [isWebAppRoute, pathname]);

  const waitingForSetupGuard =
    Boolean(activeAccount?.token) &&
    !isAuthOrPublicExempt &&
    !(setupGate && setupGate.token === activeAccount?.token && setupGate.status === 'ok');

  let content: ReactNode;
  if (waitingForSetupGuard) content = <PageFallback />;
  else if (pathname === '/') content = <LandingPage onNavigate={navigate} />;
  else if (pathname.startsWith('/join/')) {
    content = <JoinInviteRedirect code={decodeURIComponent(pathname.slice(6))} onNavigate={navigate} />;
  } else if (pathname === '/login') content = <LoginPage onNavigate={navigate} />;
  else if (pathname === '/register') content = <RegisterPage onNavigate={navigate} />;
  else if (pathname === '/recovery') content = <RecoveryPage onNavigate={navigate} />;
  else if (pathname === '/oauth/authorize') content = <OAuthAuthorizePage onNavigate={navigate} />;
  else if (pathname === '/setup') content = <SetupPage onNavigate={navigate} />;
  else if (pathname === '/settings') content = <SettingsPage onNavigate={navigate} />;
  else if (pathname === '/support') content = <SupportPage onNavigate={navigate} />;
  else if (isDocumentsRoute) content = <DocumentsPage pathname={pathname} onNavigate={navigate} />;
  else if (isPublicHandleRoute) content = <PublicProfilePage handle={decodeURIComponent(pathname.slice(1))} onNavigate={navigate} />;
  else if (isStatusRoute) content = <StatusPage onNavigate={navigate} />;
  else if (isDocsRoute) content = <DocsPage onNavigate={navigate} />;
  else content = <WebAppPage onNavigate={navigate} />;

  return (
    <Suspense fallback={<PageFallback />}>
      {content}
      <CookieBanner onNavigate={navigate} />
    </Suspense>
  );
}
