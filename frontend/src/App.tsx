import { useEffect, useState } from 'react';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { OAuthAuthorizePage } from './pages/OAuthAuthorizePage';
import { SetupPage } from './pages/SetupPage';
import { SettingsPage } from './pages/SettingsPage';
import { WebAppPage } from './pages/WebAppPage';

export default function App() {
  const [pathname, setPathname] = useState(() => {
    if (window.location.pathname === '/') {
      window.history.replaceState({}, '', '/web');
      return '/web';
    }
    return window.location.pathname;
  });

  useEffect(() => {
    const onPop = () => {
      if (window.location.pathname === '/') {
        window.history.replaceState({}, '', '/web');
        setPathname('/web');
      } else {
        setPathname(window.location.pathname);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  function navigate(path: string) {
    const target = path === '/' ? '/web' : path;
    window.history.pushState({}, '', target);
    setPathname(target.split('?')[0]);
    window.scrollTo(0, 0);
  }

  if (pathname === '/login') return <LoginPage onNavigate={navigate} />;
  if (pathname === '/register') return <RegisterPage onNavigate={navigate} />;
  if (pathname === '/oauth/authorize') return <OAuthAuthorizePage onNavigate={navigate} />;
  if (pathname === '/setup') return <SetupPage onNavigate={navigate} />;
  if (pathname === '/settings') return <SettingsPage onNavigate={navigate} />;

  return <WebAppPage onNavigate={navigate} />;

  /*
   * LANDING PAGE (временно закомментировано по запросу пользователя — редирект с / на /web)
   * Вернём и доработаем отдельно, когда будет готов основной /web мессенджер.
   *
   * <header>Vondic Landing — Desktop / Mobile Download + Account Switcher</header>
   */
}
