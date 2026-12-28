import { useEffect, useState } from 'react';
import {
  Globe,
  Monitor,
  Smartphone,
  Download,
  Plus,
  X,
  Sun,
  Moon,
  ChevronRight,
  Headphones,
  MessageCircle,
  Shield,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { VondicLogo } from './components/VondicLogo';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { OAuthAuthorizePage } from './pages/OAuthAuthorizePage';
import { SetupPage } from './pages/SetupPage';
import {
  getAccounts,
  getActiveAccount,
  switchAccount,
  removeAccount,
  MAX_ACCOUNTS,
} from './lib/accounts';

export default function App() {
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [dark, setDark] = useState(() => localStorage.getItem('vondic_theme') !== 'light');
  const [, setTick] = useState(0);

  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    localStorage.setItem('vondic_theme', next ? 'dark' : 'light');
  }

  function navigate(path: string) {
    window.history.pushState({}, '', path);
    setPathname(path.split('?')[0]);
    window.scrollTo(0, 0);
  }

  function handleDownload(platform: string) {
    toast.info(`Сборка Vondic для ${platform} готовится к релизу`, {
      description: 'Вы можете пользоваться Web-версией прямо сейчас.',
    });
  }

  if (pathname === '/login') return <LoginPage onNavigate={navigate} />;
  if (pathname === '/register') return <RegisterPage onNavigate={navigate} />;
  if (pathname === '/oauth/authorize') return <OAuthAuthorizePage onNavigate={navigate} />;
  if (pathname === '/setup') return <SetupPage onNavigate={navigate} />;

  const accounts = getAccounts();
  const activeAccount = getActiveAccount();

  // Authentic VK Light (#EDEEF0 / #FFFFFF) & VK OLED Dark (#000000 / #19191A) tokens
  const pageBg = dark ? 'bg-[#000000] text-[#E1E3E6]' : 'bg-[#EDEEF0] text-[#000000]';
  const headerBg = dark
    ? 'bg-[#19191A] border-[#2C2D2E]'
    : 'bg-[#FFFFFF] border-[#DCE1E6]';
  const cardBg = dark
    ? 'bg-[#19191A] border-[#2C2D2E]'
    : 'bg-[#FFFFFF] border-[#DCE1E6]';
  const subtleBg = dark ? 'bg-[#232325] hover:bg-[#2C2D2E]' : 'bg-[#F2F3F5] hover:bg-[#E5E7EB]';
  const mutedText = dark ? 'text-[#828282]' : 'text-[#626D7A]';

  return (
    <div className={`min-h-screen ${pageBg}`}>
      <Toaster theme={dark ? 'dark' : 'light'} position="bottom-right" />

      {/* VK-style Clean Top Bar */}
      <header className={`sticky top-0 z-40 border-b ${headerBg}`}>
        <div className="mx-auto flex h-12 max-w-[960px] items-center justify-between px-4">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className="flex items-center gap-2"
          >
            <VondicLogo size={26} />
            <span className="text-[15px] font-bold tracking-tight">vondic</span>
          </a>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Переключить тему"
              className={`btn-tactile rounded-lg p-1.5 ${subtleBg}`}
            >
              {dark ? <Sun className="h-4 w-4 text-[#E1E3E6]" /> : <Moon className="h-4 w-4 text-[#5181B8]" />}
            </button>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-lg bg-[#0077FF] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#1985FF]"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>Открыть Web</span>
            </button>
          </div>
        </div>
      </header>

      {/* VK 2-Column Main Layout */}
      <main className="mx-auto max-w-[960px] px-4 py-8 md:py-12">
        <div className="grid items-start gap-4 md:grid-cols-[1fr_340px]">
          {/* Left Column: Product & Apps */}
          <div className="space-y-4">
            <div className={`rounded-2xl border p-6 md:p-7 ${cardBg}`}>
              <h1 className="text-2xl font-bold tracking-tight md:text-[28px]">
                Vondic для всех устройств
              </h1>
              <p className={`mt-2 text-sm leading-relaxed ${mutedText}`}>
                Быстрые личные и групповые чаты, каналы с комментариями и чистые голосовые звонки в
                одном приложении.
              </p>

              <div className="mt-6 grid gap-3 sm:grid-cols-3">
                <div className={`rounded-xl p-3.5 ${dark ? 'bg-[#232325]' : 'bg-[#F5F6F8]'}`}>
                  <MessageCircle className="h-5 w-5 text-[#0077FF]" />
                  <div className="mt-2.5 text-xs font-semibold">Чаты и каналы</div>
                  <div className={`mt-1 text-[11px] leading-snug ${mutedText}`}>
                    Папки, быстрый поиск и комментарии к постам
                  </div>
                </div>
                <div className={`rounded-xl p-3.5 ${dark ? 'bg-[#232325]' : 'bg-[#F5F6F8]'}`}>
                  <Headphones className="h-5 w-5 text-[#4BB34B]" />
                  <div className="mt-2.5 text-xs font-semibold">Звонки HD</div>
                  <div className={`mt-1 text-[11px] leading-snug ${mutedText}`}>
                    Звук 48 kHz, шумоподавление и экран 60 FPS
                  </div>
                </div>
                <div className={`rounded-xl p-3.5 ${dark ? 'bg-[#232325]' : 'bg-[#F5F6F8]'}`}>
                  <Shield className="h-5 w-5 text-[#0077FF]" />
                  <div className="mt-2.5 text-xs font-semibold">Защита и 2FA</div>
                  <div className={`mt-1 text-[11px] leading-snug ${mutedText}`}>
                    Шифрование сообщений и единый Vondic ID
                  </div>
                </div>
              </div>
            </div>

            {/* Download Card */}
            <div className={`rounded-2xl border p-6 ${cardBg}`}>
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">Скачать приложение</h2>
                <span className={`text-xs ${mutedText}`}>Синхронизация в реальном времени</span>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className={`rounded-xl p-4 ${dark ? 'bg-[#232325]' : 'bg-[#F5F6F8]'}`}>
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Monitor className="h-4 w-4 text-[#0077FF]" />
                    <span>Vondic Desktop</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownload('Windows')}
                      className="btn-tactile inline-flex items-center gap-1.5 rounded-lg bg-[#0077FF] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1985FF]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Windows
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload('macOS')}
                      className={`btn-tactile rounded-lg px-3 py-1.5 text-xs font-medium ${
                        dark ? 'bg-[#2C2D2E] text-white' : 'bg-white text-black border border-[#DCE1E6]'
                      }`}
                    >
                      macOS
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload('Linux')}
                      className={`btn-tactile rounded-lg px-3 py-1.5 text-xs font-medium ${
                        dark ? 'bg-[#2C2D2E] text-white' : 'bg-white text-black border border-[#DCE1E6]'
                      }`}
                    >
                      Linux
                    </button>
                  </div>
                </div>

                <div className={`rounded-xl p-4 ${dark ? 'bg-[#232325]' : 'bg-[#F5F6F8]'}`}>
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Smartphone className="h-4 w-4 text-[#4BB34B]" />
                    <span>Vondic Mobile</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownload('iOS')}
                      className={`btn-tactile inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                        dark ? 'bg-white text-black' : 'bg-black text-white'
                      }`}
                    >
                      <Download className="h-3.5 w-3.5" />
                      App Store
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload('Android')}
                      className={`btn-tactile inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                        dark ? 'bg-[#2C2D2E] text-white' : 'bg-white text-black border border-[#DCE1E6]'
                      }`}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Android
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: VK ID-style Account Switcher / Login Card */}
          <div className="space-y-4">
            <div className={`rounded-2xl border p-5 ${cardBg}`}>
              <div className="flex flex-col items-center text-center">
                <VondicLogo size={44} />
                <h2 className="mt-3 text-base font-semibold">
                  {accounts.length > 0 ? 'Выберите аккаунт' : 'Вход в Vondic'}
                </h2>
                <p className={`mt-1 text-xs ${mutedText}`}>
                  {accounts.length > 0
                    ? `Сохранённые сессии (${accounts.length}/${MAX_ACCOUNTS})`
                    : 'Войдите или создайте новый аккаунт'}
                </p>
              </div>

              {accounts.length > 0 ? (
                <div className="mt-4 space-y-2">
                  {accounts.map((acc) => {
                    const isActive = activeAccount?.username === acc.username;
                    return (
                      <div
                        key={acc.username}
                        className={`flex items-center justify-between rounded-xl px-3 py-2.5 transition-colors ${subtleBg}`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            switchAccount(acc.username);
                            setTick((t) => t + 1);
                            toast.success(`Активный аккаунт: @${acc.username}`);
                          }}
                          className="flex flex-1 items-center gap-2.5 text-left"
                        >
                          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0077FF] text-xs font-bold text-white">
                            {acc.username[0]?.toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold">@{acc.username}</div>
                            <div className={`text-[11px] ${isActive ? 'text-[#4BB34B]' : mutedText}`}>
                              {isActive ? 'Активная сессия' : 'Нажмите, чтобы выбрать'}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          aria-label="Удалить сессию"
                          onClick={() => {
                            removeAccount(acc.username);
                            setTick((t) => t + 1);
                          }}
                          className={`rounded-full p-1 ${mutedText} hover:text-red-500`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}

                  {accounts.length < MAX_ACCOUNTS && (
                    <button
                      type="button"
                      onClick={() => navigate('/login')}
                      className={`btn-tactile flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-[#0077FF] ${subtleBg}`}
                    >
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0077FF]/12">
                        <Plus className="h-4 w-4" />
                      </span>
                      <span>Войти в другой аккаунт</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="mt-5 space-y-2.5">
                  <button
                    type="button"
                    onClick={() => navigate('/login')}
                    className="btn-tactile flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0077FF] py-2.5 text-sm font-medium text-white hover:bg-[#1985FF]"
                  >
                    <span>Войти</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            <div className={`rounded-2xl border p-5 text-center ${cardBg}`}>
              <button
                type="button"
                onClick={() => navigate('/register')}
                className="btn-tactile w-full rounded-xl bg-[#4BB34B] py-2.5 text-sm font-medium text-white hover:bg-[#52C452]"
              >
                Создать аккаунт
              </button>
              <p className={`mt-2.5 text-[11px] leading-snug ${mutedText}`}>
                После регистрации вы сможете настроить профиль, тему и двухфакторную защиту 2FA.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
