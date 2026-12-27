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
  Mic,
  Video,
  ScreenShare,
  PhoneOff,
  Hash,
  Send,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { VondicLogo } from './components/VondicLogo';

export default function App() {
  const [authMode, setAuthMode] = useState<'login' | 'register' | null>(null);
  const [previewTab, setPreviewTab] = useState<'chats' | 'calls'>('chats');

  const currentUser =
    typeof window !== 'undefined' ? localStorage.getItem('vondic_user') : null;

  return (
    <div className="min-h-screen bg-[#141414] text-[#F2F3F5]">
      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#141414]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <a href="#" className="flex items-center gap-2.5">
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
            {currentUser ? (
              <span className="hidden items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.05] px-3 py-1.5 text-xs text-[#B5BAC1] sm:inline-flex">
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

      <main>
        {/* Hero Section */}
        <section className="relative overflow-hidden pt-16 pb-20 md:pt-24 md:pb-28">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_at_top,rgba(45,129,224,0.16),transparent_70%)]" />

          <div className="relative mx-auto max-w-6xl px-5 text-center">
            <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight text-white sm:text-5xl md:text-6xl md:leading-[1.08]">
              Быстрый мессенджер для чатов, каналов и звонков
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#8E9299] sm:text-lg">
              Личные и групповые переписки, тематические каналы с комментариями и чистый звук в
              голосовых комнатах — всё в одном лёгком приложении.
            </p>

            {/* Primary Actions */}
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

            {/* Live Vector Interface Preview */}
            <div className="mt-14">
              <div className="mb-5 inline-flex rounded-xl border border-white/[0.08] bg-[#1E1F22] p-1">
                <button
                  type="button"
                  onClick={() => setPreviewTab('chats')}
                  className={`rounded-lg px-4 py-1.5 text-xs font-medium transition-colors ${
                    previewTab === 'chats'
                      ? 'bg-[#2D81E0] text-white'
                      : 'text-[#8E9299] hover:text-white'
                  }`}
                >
                  Чаты и каналы
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('calls')}
                  className={`rounded-lg px-4 py-1.5 text-xs font-medium transition-colors ${
                    previewTab === 'calls'
                      ? 'bg-[#2D81E0] text-white'
                      : 'text-[#8E9299] hover:text-white'
                  }`}
                >
                  Звонки HD
                </button>
              </div>

              <div className="mx-auto max-w-4xl overflow-hidden rounded-2xl border border-white/[0.08] bg-[#18191C] text-left shadow-2xl shadow-black/60">
                {previewTab === 'chats' ? (
                  <div className="grid min-h-[340px] md:grid-cols-[240px_1fr]">
                    {/* Sidebar */}
                    <div className="border-b border-white/[0.06] bg-[#141518] p-3.5 md:border-b-0 md:border-r">
                      <div className="mb-3 flex items-center justify-between px-1">
                        <span className="text-xs font-semibold text-white">Чаты</span>
                        <span className="rounded-md bg-[#2D81E0]/15 px-2 py-0.5 text-[11px] font-medium text-[#3390EC]">
                          Все
                        </span>
                      </div>
                      <div className="space-y-1">
                        {[
                          { name: 'Дизайн и Технологии', sub: 'Новый релиз уже доступен', badge: '12', active: true },
                          { name: 'Алексей', sub: 'Созвонимся в 19:00?', badge: '2', active: false },
                          { name: 'Команда продукта', sub: 'Собрали новую версию', badge: '', active: false },
                        ].map((item) => (
                          <div
                            key={item.name}
                            className={`flex items-center justify-between rounded-xl px-2.5 py-2 ${
                              item.active ? 'bg-[#2D81E0]/15' : 'hover:bg-white/[0.04]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="truncate text-xs font-medium text-white">{item.name}</div>
                              <div className="truncate text-[11px] text-[#8E9299]">{item.sub}</div>
                            </div>
                            {item.badge && (
                              <span className="ml-2 rounded-full bg-[#2D81E0] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                {item.badge}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Main Feed */}
                    <div className="flex flex-col justify-between p-5">
                      <div>
                        <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
                          <div className="flex items-center gap-2">
                            <Hash className="h-4 w-4 text-[#3390EC]" />
                            <span className="text-sm font-semibold text-white">Дизайн и Технологии</span>
                          </div>
                          <span className="text-xs text-[#8E9299]">48 200 подписчиков</span>
                        </div>

                        <div className="mt-4 space-y-3">
                          <div className="rounded-xl border border-white/[0.07] bg-[#1E1F22] p-4">
                            <p className="text-sm leading-relaxed text-[#E3E5E8]">
                              Запустили обновлённый движок доставки сообщений — задержка снизилась
                              до нескольких миллисекунд, а каналы теперь поддерживают мгновенные
                              комментарии.
                            </p>
                            <div className="mt-3 flex items-center justify-between text-xs text-[#8E9299]">
                              <span>36 комментариев</span>
                              <span>14.2K просмотров</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="mt-5 flex items-center gap-2 rounded-xl border border-white/[0.07] bg-[#141518] px-3.5 py-2.5">
                        <span className="flex-1 text-xs text-[#6B707A]">Написать сообщение...</span>
                        <Send className="h-4 w-4 text-[#2D81E0]" />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex min-h-[340px] flex-col justify-between p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-semibold text-white">Команда продукта</div>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-[#4BB34B]">
                          <span className="h-2 w-2 rounded-full bg-[#4BB34B]" />
                          <span>HD · 48 kHz · Шумоподавление</span>
                        </div>
                      </div>
                      <span className="rounded-lg border border-white/[0.07] bg-[#141518] px-2.5 py-1 text-xs text-[#B5BAC1]">
                        24:18
                      </span>
                    </div>

                    <div className="my-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {[
                        { name: 'Анна', speaking: true },
                        { name: 'Максим', speaking: false },
                        { name: 'Елена', speaking: false },
                        { name: 'Дмитрий', speaking: false },
                      ].map((p) => (
                        <div
                          key={p.name}
                          className={`flex flex-col items-center justify-center rounded-xl border bg-[#1E1F22] py-6 ${
                            p.speaking ? 'border-[#4BB34B]/70' : 'border-white/[0.07]'
                          }`}
                        >
                          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#2D81E0]/20 text-sm font-semibold text-white">
                            {p.name[0]}
                          </div>
                          <span className="mt-2.5 text-xs font-medium text-white">{p.name}</span>
                        </div>
                      ))}
                    </div>

                    <div className="mx-auto inline-flex items-center gap-2 rounded-2xl border border-white/[0.08] bg-[#141518] p-2">
                      <span className="rounded-xl bg-white/[0.06] p-2.5 text-white"><Mic className="h-4 w-4" /></span>
                      <span className="rounded-xl bg-white/[0.06] p-2.5 text-white"><Video className="h-4 w-4" /></span>
                      <span className="rounded-xl bg-[#2D81E0]/20 p-2.5 text-[#3390EC]"><ScreenShare className="h-4 w-4" /></span>
                      <span className="rounded-xl bg-red-500/90 p-2.5 text-white"><PhoneOff className="h-4 w-4" /></span>
                    </div>
                  </div>
                )}
              </div>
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
                  Мгновенная синхронизация в реальном времени, надёжное шифрование паролей и единый
                  безопасный вход на всех устройствах.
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
