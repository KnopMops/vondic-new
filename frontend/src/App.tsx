import { useEffect, useState } from 'react';
import {
  Globe,
  Monitor,
  Smartphone,
  Download,
  Headphones,
  MessageSquare,
  ShieldCheck,
  ArrowUpRight,
  ChevronDown,
  LogOut,
  Plus,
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

  function handleDownload(platform: string) {
    toast.info(`Сборка Vondic для ${platform} готовится к релизу`, {
      description: 'Пока можно пользоваться Web-версией прямо в браузере.',
    });
  }

  if (pathname === '/login') return <LoginPage onNavigate={navigate} />;
  if (pathname === '/register') return <RegisterPage onNavigate={navigate} />;
  if (pathname === '/oauth/authorize') return <OAuthAuthorizePage onNavigate={navigate} />;
  if (pathname === '/setup') return <SetupPage onNavigate={navigate} />;

  const accounts = getAccounts();
  const activeAccount = getActiveAccount();

  return (
    <div className="min-h-screen bg-[#0A0C10] text-[#F3F5F8]">
      <Toaster theme="dark" position="bottom-right" />

      {/* Minimal Floating Header */}
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#0A0C10]/80 backdrop-blur-md">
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
            <span className="text-base font-semibold tracking-tight text-white">Vondic</span>
          </a>

          <div className="flex items-center gap-2">
            {activeAccount ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#13161D] px-3 py-1.5 text-xs font-medium text-white hover:bg-white/[0.08]"
                >
                  <span className="h-2 w-2 rounded-full bg-[#34D399]" />
                  <span>@{activeAccount.username}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-[#8A94A6]" />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-white/[0.08] bg-[#13161D] p-2 shadow-2xl">
                    <div className="px-2.5 py-1.5 text-[11px] font-medium text-[#8A94A6]">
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
                              acc.username === activeAccount.username ? 'bg-[#34D399]' : 'bg-white/20'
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
                          className="rounded-lg p-1 text-[#8A94A6] hover:text-red-400"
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
                        className="mt-1 flex w-full items-center gap-2 rounded-xl border-t border-white/[0.06] px-2.5 py-2 text-xs font-medium text-[#4F9EFF] hover:bg-white/[0.05]"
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
                  className="btn-tactile rounded-xl px-3.5 py-2 text-sm font-medium text-[#A3ACBC] hover:text-white"
                >
                  Войти
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/register')}
                  className="btn-tactile hidden rounded-xl border border-white/[0.09] bg-[#13161D] px-3.5 py-2 text-sm font-medium text-white hover:bg-white/[0.07] sm:inline-flex"
                >
                  Регистрация
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#2D81E0] px-4 py-2 text-sm font-medium text-white hover:bg-[#3A8EEB]"
            >
              <Globe className="h-4 w-4" />
              <span>Открыть Web</span>
            </button>
          </div>
        </div>
      </header>

      <main className="bg-editorial-grid">
        {/* Asymmetric Editorial Hero */}
        <section className="relative mx-auto max-w-6xl px-5 pt-20 pb-16 md:pt-28 md:pb-24">
          <div className="pointer-events-none absolute -top-20 left-1/2 h-[360px] w-[680px] -translate-x-1/2 rounded-full bg-[#2D81E0]/12 blur-[110px]" />

          <div className="relative grid items-end gap-12 lg:grid-cols-[1.25fr_0.75fr]">
            <div>
              <div className="stagger-1 mb-6 inline-flex items-center gap-2.5 rounded-full border border-white/[0.08] bg-[#13161D] px-3 py-1 text-xs text-[#A3ACBC]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
                <span>Vondic 1.0 · Web, Desktop и Mobile</span>
              </div>

              <h1 className="stagger-2 text-4xl font-bold tracking-[-0.03em] text-white sm:text-5xl md:text-6xl md:leading-[1.04]">
                Общение без шума.
                <br />
                <span className="text-[#8A94A6]">Звук без задержек.</span>
              </h1>

              <p className="stagger-3 mt-6 max-w-xl text-base leading-relaxed text-[#8A94A6] sm:text-lg">
                Личные и групповые чаты, каналы с комментариями и голосовые комнаты студийного
                качества — всё в одном быстром приложении.
              </p>
            </div>

            {/* Right-side Tactile Quick Launch & Download Dock */}
            <div className="stagger-3 rounded-2xl border border-white/[0.08] bg-[#13161D]/90 p-5 backdrop-blur-md">
              <div className="mb-4 flex items-center justify-between">
                <span className="text-xs font-medium text-[#8A94A6]">Быстрый старт</span>
                <VondicLogo size={26} />
              </div>

              <button
                type="button"
                onClick={() => navigate('/login')}
                className="btn-tactile flex w-full items-center justify-between rounded-xl bg-[#2D81E0] px-4 py-3 text-sm font-semibold text-white hover:bg-[#3A8EEB]"
              >
                <span className="inline-flex items-center gap-2">
                  <Globe className="h-4 w-4" />
                  Открыть Web-версию
                </span>
                <ArrowUpRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => handleDownload('Windows')}
                className="btn-tactile mt-2.5 flex w-full items-center justify-between rounded-xl border border-white/[0.09] bg-[#0A0C10] px-4 py-3 text-sm font-medium text-white hover:bg-white/[0.05]"
              >
                <span className="inline-flex items-center gap-2">
                  <Download className="h-4 w-4 text-[#4F9EFF]" />
                  Скачать для Windows
                </span>
                <span className="text-[11px] text-[#8A94A6]">.exe</span>
              </button>

              <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3 text-xs text-[#8A94A6]">
                <button type="button" onClick={() => handleDownload('macOS')} className="hover:text-white">macOS</button>
                <button type="button" onClick={() => handleDownload('Linux')} className="hover:text-white">Linux</button>
                <button type="button" onClick={() => handleDownload('iOS')} className="hover:text-white">iOS</button>
                <button type="button" onClick={() => handleDownload('Android')} className="hover:text-white">Android</button>
              </div>
            </div>
          </div>
        </section>

        {/* Asymmetric Bento Grid */}
        <section className="mx-auto max-w-6xl px-5 pb-24">
          <div className="grid gap-4 md:grid-cols-3">
            {/* Wide Card (2 cols) */}
            <div className="bento-card flex flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#13161D] p-7 md:col-span-2">
              <div className="flex items-center gap-2.5 text-xs font-medium text-[#4F9EFF]">
                <MessageSquare className="h-4 w-4" />
                <span>Чаты и каналы</span>
              </div>
              <div className="mt-8">
                <h2 className="text-2xl font-semibold tracking-tight text-white">
                  Спокойная структура вместо хаоса
                </h2>
                <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-[#8A94A6]">
                  Папки для личных и рабочих переписок, каналы с живыми комментариями, мгновенный
                  поиск и до 5 аккаунтов с переключением в один клик.
                </p>
              </div>
            </div>

            {/* Tall Acoustic Card (1 col) */}
            <div className="bento-card flex flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#13161D] p-7">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-[#34D399]">
                  <Headphones className="h-4 w-4" />
                  <span>48 kHz Opus</span>
                </span>
                <div className="flex h-4 items-end gap-1">
                  <span className="eq-bar h-full w-1 rounded-full bg-[#34D399]" style={{ animationDelay: '0ms' }} />
                  <span className="eq-bar h-full w-1 rounded-full bg-[#34D399]" style={{ animationDelay: '180ms' }} />
                  <span className="eq-bar h-full w-1 rounded-full bg-[#34D399]" style={{ animationDelay: '340ms' }} />
                </div>
              </div>
              <div className="mt-8">
                <h2 className="text-xl font-semibold tracking-tight text-white">
                  Кристальные звонки
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#8A94A6]">
                  Шумоподавление, демонстрация экрана в 60 FPS и встроенный чат созвона.
                </p>
              </div>
            </div>

            {/* Bottom Security & Platforms Strip (3 cols) */}
            <div className="bento-card grid gap-6 rounded-2xl border border-white/[0.07] bg-[#13161D] p-7 md:col-span-3 md:grid-cols-2 md:items-center">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-medium text-[#A3ACBC]">
                  <ShieldCheck className="h-4 w-4 text-[#4F9EFF]" />
                  <span>Приватность и единый Vondic ID</span>
                </div>
                <h2 className="mt-3 text-xl font-semibold tracking-tight text-white">
                  Шифрование сообщений, 2FA и постоянные сессии
                </h2>
                <p className="mt-2 text-sm text-[#8A94A6]">
                  Синхронизация между Desktop, Mobile и Web без повторных входов.
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5 md:justify-end">
                <button
                  type="button"
                  onClick={() => handleDownload('Desktop')}
                  className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-white/[0.09] bg-[#0A0C10] px-4 py-2.5 text-xs font-medium text-white hover:bg-white/[0.06]"
                >
                  <Monitor className="h-4 w-4 text-[#4F9EFF]" />
                  <span>Desktop (Win / Mac / Linux)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload('Mobile')}
                  className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-white/[0.09] bg-[#0A0C10] px-4 py-2.5 text-xs font-medium text-white hover:bg-white/[0.06]"
                >
                  <Smartphone className="h-4 w-4 text-[#34D399]" />
                  <span>Mobile (iOS / Android)</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/[0.06] py-7">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 text-xs text-[#8A94A6] sm:flex-row">
          <div className="flex items-center gap-2">
            <VondicLogo size={22} />
            <span>Vondic © 2026</span>
          </div>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => navigate('/login')} className="hover:text-white">
              Войти
            </button>
            <button type="button" onClick={() => navigate('/register')} className="hover:text-white">
              Регистрация
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
