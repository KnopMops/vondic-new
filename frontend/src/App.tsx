import { useEffect, useState } from 'react';
import {
  Globe,
  Monitor,
  Smartphone,
  Download,
  Headphones,
  MessageSquare,
  ShieldCheck,
  ArrowRight,
  Check,
  ChevronDown,
  LogOut,
  Plus,
} from 'lucide-react';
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [, setTick] = useState(0);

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

  if (pathname === '/login') {
    return <LoginPage onNavigate={navigate} />;
  }
  if (pathname === '/register') {
    return <RegisterPage onNavigate={navigate} />;
  }
  if (pathname === '/oauth/authorize') {
    return <OAuthAuthorizePage onNavigate={navigate} />;
  }
  if (pathname === '/setup') {
    return <SetupPage onNavigate={navigate} />;
  }

  const accounts = getAccounts();
  const activeAccount = getActiveAccount();

  return (
    <div className="min-h-screen bg-[#141414] text-[#F2F3F5]">
      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#141414]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className="flex items-center gap-2.5"
          >
            <VondicLogo size={32} />
            <span className="text-lg font-semibold tracking-tight text-white">Vondic</span>
          </a>

          <nav className="hidden items-center gap-7 text-sm text-[#8E9299] md:flex">
            <a href="#features" className="transition-colors hover:text-white">
              Возможности
            </a>
            <a href="#download" className="transition-colors hover:text-white">
              Скачать
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            {activeAccount ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#1E1F22] px-3 py-1.5 text-xs font-medium text-white hover:bg-white/[0.08]"
                >
                  <span className="h-2 w-2 rounded-full bg-[#4BB34B]" />
                  <span>@{activeAccount.username}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-[#8E9299]" />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-white/[0.08] bg-[#1E1F22] p-2 shadow-2xl">
                    <div className="px-2.5 py-1.5 text-[11px] font-medium text-[#8E9299]">
                      Аккаунты ({accounts.length}/{MAX_ACCOUNTS})
                    </div>
                    {accounts.map((acc) => (
                      <div
                        key={acc.username}
                        className="flex items-center justify-between rounded-xl px-2.5 py-2 hover:bg-white/[0.05]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            switchAccount(acc.username);
                            setMenuOpen(false);
                            setTick((t) => t + 1);
                          }}
                          className="flex flex-1 items-center gap-2 text-left text-xs text-white"
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              acc.username === activeAccount.username ? 'bg-[#4BB34B]' : 'bg-white/20'
                            }`}
                          />
                          <span>@{acc.username}</span>
                        </button>
                        <button
                          type="button"
                          aria-label="Выйти"
                          onClick={() => {
                            removeAccount(acc.username);
                            setTick((t) => t + 1);
                          }}
                          className="rounded-lg p-1 text-[#8E9299] hover:text-red-400"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                    {accounts.length < MAX_ACCOUNTS && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          navigate('/login');
                        }}
                        className="mt-1 flex w-full items-center gap-2 rounded-xl border-t border-white/[0.06] px-2.5 py-2 text-xs font-medium text-[#3390EC] hover:bg-white/[0.05]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Добавить аккаунт</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="btn-tactile rounded-xl px-3.5 py-2 text-sm font-medium text-[#B5BAC1] hover:bg-white/[0.06] hover:text-white"
                >
                  Войти
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/register')}
                  className="btn-tactile hidden rounded-xl border border-white/[0.1] bg-[#1E1F22] px-3.5 py-2 text-sm font-medium text-white hover:bg-white/[0.08] sm:inline-flex"
                >
                  Регистрация
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#2D81E0] px-4 py-2 text-sm font-medium text-white hover:bg-[#3390EC]"
            >
              <Globe className="h-4 w-4" />
              <span>Web-версия</span>
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Clean Hero Section (no demo preview) */}
        <section className="relative overflow-hidden py-24 md:py-32">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_at_top,rgba(45,129,224,0.16),transparent_70%)]" />

          <div className="relative mx-auto max-w-4xl px-5 text-center">
            <div className="mb-7 flex justify-center">
              <VondicLogo size={64} />
            </div>

            <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight text-white sm:text-5xl md:text-6xl md:leading-[1.08]">
              Быстрый мессенджер для чатов, каналов и звонков
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#8E9299] sm:text-lg">
              Личные и групповые переписки, тематические каналы с комментариями и чистый звук в
              голосовых комнатах — всё в одном лёгком приложении.
            </p>

            <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[#2D81E0] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-[#2D81E0]/20 hover:bg-[#3390EC]"
              >
                <Globe className="h-4 w-4" />
                <span>Открыть Web-версию</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <a
                href="#download"
                className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#1E1F22] px-6 py-3 text-sm font-semibold text-white hover:bg-white/[0.08]"
              >
                <Download className="h-4 w-4" />
                <span>Скачать приложение</span>
              </a>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-[#8E9299]">
              <a href="#download" className="hover:text-white">Windows</a>
              <span className="text-white/15">•</span>
              <a href="#download" className="hover:text-white">macOS</a>
              <span className="text-white/15">•</span>
              <a href="#download" className="hover:text-white">Linux</a>
              <span className="text-white/15">•</span>
              <a href="#download" className="hover:text-white">iOS</a>
              <span className="text-white/15">•</span>
              <a href="#download" className="hover:text-white">Android</a>
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="border-t border-white/[0.07] py-20">
          <div className="mx-auto max-w-6xl px-5">
            <div className="grid gap-5 md:grid-cols-3">
              <div className="rounded-2xl border border-white/[0.07] bg-[#1E1F22] p-6">
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-[#2D81E0]/15 text-[#3390EC]">
                  <MessageSquare className="h-5 w-5" />
                </div>
                <h3 className="text-base font-semibold text-white">Чаты и каналы</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#8E9299]">
                  Удобные папки, быстрый поиск по сообщениям, каналы с комментариями и реакциями в
                  спокойном, чистом интерфейсе.
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.07] bg-[#1E1F22] p-6">
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-[#4BB34B]/15 text-[#4BB34B]">
                  <Headphones className="h-5 w-5" />
                </div>
                <h3 className="text-base font-semibold text-white">Кристальные звонки</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#8E9299]">
                  Звук 48 kHz, интеллектуальное шумоподавление, плавная демонстрация экрана и
                  встроенный чат во время созвона.
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.07] bg-[#1E1F22] p-6">
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.07] text-white">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h3 className="text-base font-semibold text-white">Скорость и защита</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#8E9299]">
                  Мгновенная синхронизация в реальном времени, надёжное шифрование и единый
                  безопасный вход Vondic ID.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Download Section */}
        <section id="download" className="border-t border-white/[0.07] py-20">
          <div className="mx-auto max-w-5xl px-5">
            <div className="mb-10 text-center">
              <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Скачать Vondic
              </h2>
              <p className="mt-2 text-sm text-[#8E9299]">
                Работает на компьютере, смартфоне и прямо в браузере.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <div className="rounded-2xl border border-white/[0.08] bg-[#1E1F22] p-7">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#2D81E0]/15 text-[#3390EC]">
                    <Monitor className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-white">Vondic Desktop</h3>
                    <p className="text-xs text-[#8E9299]">Нативное приложение для компьютера</p>
                  </div>
                </div>

                <ul className="mt-5 space-y-2 text-sm text-[#B5BAC1]">
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[#4BB34B]" />
                    <span>Низкое потребление памяти и мгновенный запуск</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[#4BB34B]" />
                    <span>Горячие клавиши и демонстрация экрана в 60 FPS</span>
                  </li>
                </ul>

                <div className="mt-6 grid grid-cols-3 gap-2.5">
                  <a
                    href="#download-windows"
                    className="btn-tactile flex items-center justify-center gap-1.5 rounded-xl bg-[#2D81E0] px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#3390EC]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Windows
                  </a>
                  <a
                    href="#download-macos"
                    className="btn-tactile flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#141414] px-3 py-2.5 text-xs font-medium text-white hover:bg-white/[0.06]"
                  >
                    macOS
                  </a>
                  <a
                    href="#download-linux"
                    className="btn-tactile flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#141414] px-3 py-2.5 text-xs font-medium text-white hover:bg-white/[0.06]"
                  >
                    Linux
                  </a>
                </div>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#1E1F22] p-7">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#4BB34B]/15 text-[#4BB34B]">
                    <Smartphone className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-white">Vondic Mobile</h3>
                    <p className="text-xs text-[#8E9299]">Приложения для iOS и Android</p>
                  </div>
                </div>

                <ul className="mt-5 space-y-2 text-sm text-[#B5BAC1]">
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[#4BB34B]" />
                    <span>Плавные жесты и мгновенные уведомления</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[#4BB34B]" />
                    <span>Стабильные HD-звонки в мобильных сетях</span>
                  </li>
                </ul>

                <div className="mt-6 grid grid-cols-2 gap-2.5">
                  <a
                    href="#download-ios"
                    className="btn-tactile flex items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#141414] hover:bg-white/90"
                  >
                    <Download className="h-3.5 w-3.5" />
                    App Store (iOS)
                  </a>
                  <a
                    href="#download-android"
                    className="btn-tactile flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#141414] px-4 py-2.5 text-xs font-medium text-white hover:bg-white/[0.06]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Android / APK
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/[0.07] py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 text-xs text-[#8E9299] sm:flex-row">
          <div className="flex items-center gap-2">
            <VondicLogo size={24} />
            <span>Vondic © 2026</span>
          </div>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => navigate('/login')} className="hover:text-white">
              Войти
            </button>
            <button type="button" onClick={() => navigate('/register')} className="hover:text-white">
              Регистрация
            </button>
            <a href="#download" className="hover:text-white">
              Скачать
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
