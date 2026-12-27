import { useState } from 'react';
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
} from 'lucide-react';
import { AuthModal } from './components/AuthModal';

export default function App() {
  const [authMode, setAuthMode] = useState<'login' | 'register' | null>(null);
  const [activeTab, setActiveTab] = useState<'channels' | 'calls' | 'mobile'>('channels');

  const currentUser =
    typeof window !== 'undefined' ? localStorage.getItem('vondic_user') : null;

  return (
    <div className="min-h-screen bg-[#141414] text-[#F2F3F5]">
      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#141414]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <a href="#" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#2D81E0] text-sm font-bold text-white shadow-sm">
              V
            </span>
            <span className="text-lg font-semibold tracking-tight text-white">Vondic</span>
          </a>

          <nav className="hidden items-center gap-7 text-sm text-[#8E9299] md:flex">
            <a href="#features" className="transition-colors hover:text-white">
              Возможности
            </a>
            <a href="#showcase" className="transition-colors hover:text-white">
              Интерфейс
            </a>
            <a href="#download" className="transition-colors hover:text-white">
              Скачать
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            {currentUser ? (
              <span className="hidden rounded-lg bg-white/[0.05] border border-white/[0.07] px-3 py-1.5 text-xs text-[#B5BAC1] sm:inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#4BB34B]" />
                @{currentUser}
              </span>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setAuthMode('login')}
                  className="btn-tactile rounded-xl px-3.5 py-2 text-sm font-medium text-[#B5BAC1] hover:bg-white/[0.06] hover:text-white"
                >
                  Войти
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode('register')}
                  className="btn-tactile hidden rounded-xl border border-white/[0.1] bg-[#1E1F22] px-3.5 py-2 text-sm font-medium text-white hover:bg-white/[0.08] sm:inline-flex"
                >
                  Регистрация
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setAuthMode('login')}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#2D81E0] px-4 py-2 text-sm font-medium text-white hover:bg-[#3390EC]"
            >
              <Globe className="h-4 w-4" />
              <span>Web-версия</span>
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main>
        <section className="relative overflow-hidden pt-16 pb-20 md:pt-24 md:pb-28">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_at_top,rgba(45,129,224,0.16),transparent_70%)]" />

          <div className="relative mx-auto max-w-6xl px-5 text-center">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#1E1F22] px-3.5 py-1.5 text-xs font-medium text-[#B5BAC1]">
              <span className="h-2 w-2 rounded-full bg-[#4BB34B]" />
              <span>Нативный бэкенд VPHP · 48 kHz Opus HD · OAuth 2.0</span>
            </div>

            <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight text-white sm:text-5xl md:text-6xl md:leading-[1.08]">
              Мессенджер со скоростью Telegram и звонками уровня Discord
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#8E9299] sm:text-lg">
              Личные и групповые чаты, каналы с комментариями, чистый интерфейс без лишних серверов
              и кристальный звук с демонстрацией экрана.
            </p>

            {/* Primary Action Row (Telegram-style: Web + Desktop + Mobile) */}
            <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setAuthMode('login')}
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

            {/* Quick Platform Pills */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-[#8E9299]">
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

            {/* Interactive Product Showcase */}
            <div id="showcase" className="mt-14">
              <div className="mb-5 inline-flex rounded-xl border border-white/[0.08] bg-[#1E1F22] p-1">
                {(
                  [
                    ['channels', 'Чаты и Каналы'],
                    ['calls', 'Звонки HD'],
                    ['mobile', 'Мобильное приложение'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveTab(key)}
                    className={`rounded-lg px-4 py-1.5 text-xs font-medium transition-colors ${
                      activeTab === key
                        ? 'bg-[#2D81E0] text-white'
                        : 'text-[#8E9299] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-[#1E1F22] shadow-2xl shadow-black/60">
                <img
                  src={
                    activeTab === 'channels'
                      ? '/mockups/vondic-desktop-channels.jpg'
                      : activeTab === 'calls'
                        ? '/mockups/vondic-desktop-calls.jpg'
                        : '/mockups/vondic-mobile-telegram-vk.jpg'
                  }
                  alt="Интерфейс мессенджера Vondic"
                  className="w-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Core Pillars */}
        <section id="features" className="border-t border-white/[0.07] py-20">
          <div className="mx-auto max-w-6xl px-5">
            <div className="grid gap-5 md:grid-cols-3">
              <div className="rounded-2xl border border-white/[0.07] bg-[#1E1F22] p-6">
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-[#2D81E0]/15 text-[#3390EC]">
                  <MessageSquare className="h-5 w-5" />
                </div>
                <h3 className="text-base font-semibold text-white">Чаты и каналы без шума</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#8E9299]">
                  Привычные папки, мгновенный поиск, каналы с комментариями и реакциями в чистой
                  эстетике Telegram × VK.
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.07] bg-[#1E1F22] p-6">
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-[#4BB34B]/15 text-[#4BB34B]">
                  <Headphones className="h-5 w-5" />
                </div>
                <h3 className="text-base font-semibold text-white">Звонки качества Discord</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#8E9299]">
                  Звук 48 kHz Opus, шумоподавление, чёткая демонстрация экрана и встроенный чат
                  звонка в одном окне.
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.07] bg-[#1E1F22] p-6">
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.07] text-white">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h3 className="text-base font-semibold text-white">Нативный движок VPHP</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#8E9299]">
                  Собственный компилируемый бэкенд на C++20, WebSocket в реальном времени, Argon2id
                  и единый вход OAuth 2.0.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Download Hub (Desktop + Mobile Native — Telegram style) */}
        <section id="download" className="border-t border-white/[0.07] py-20">
          <div className="mx-auto max-w-5xl px-5">
            <div className="mb-10 text-center">
              <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Скачать Vondic для любого устройства
              </h2>
              <p className="mt-2 text-sm text-[#8E9299]">
                Мгновенная синхронизация между компьютером, смартфоном и Web-версией.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              {/* Desktop Card */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#1E1F22] p-7">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#2D81E0]/15 text-[#3390EC]">
                    <Monitor className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-white">Vondic Desktop</h3>
                    <p className="text-xs text-[#8E9299]">Нативное приложение для ПК</p>
                  </div>
                </div>

                <ul className="mt-5 space-y-2 text-sm text-[#B5BAC1]">
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[#4BB34B]" />
                    <span>Низкое потребление RAM и мгновенный запуск</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[#4BB34B]" />
                    <span>Глобальные горячие клавиши и демонстрация экрана 60 FPS</span>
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

              {/* Mobile Native Card */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#1E1F22] p-7">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#4BB34B]/15 text-[#4BB34B]">
                    <Smartphone className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-white">Vondic Mobile</h3>
                    <p className="text-xs text-[#8E9299]">Нативные приложения для iOS и Android</p>
                  </div>
                </div>

                <ul className="mt-5 space-y-2 text-sm text-[#B5BAC1]">
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[#4BB34B]" />
                    <span>Плавные жесты, шторка каналов и push-уведомления</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[#4BB34B]" />
                    <span>Фоновые HD-звонки даже при слабой мобильной сети</span>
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
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#2D81E0] text-[11px] font-bold text-white">
              V
            </span>
            <span>Vondic Messenger © 2026</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setAuthMode('login')}
              className="hover:text-white"
            >
              Web-версия
            </button>
            <button
              type="button"
              onClick={() => setAuthMode('register')}
              className="hover:text-white"
            >
              Регистрация
            </button>
            <a href="#download" className="hover:text-white">
              Скачать
            </a>
          </div>
        </div>
      </footer>

      {authMode && (
        <AuthModal
          mode={authMode}
          onClose={() => setAuthMode(null)}
          onSwitchMode={(m) => setAuthMode(m)}
        />
      )}
    </div>
  );
}
