import { useEffect, useState } from 'react';
import {
  Zap,
  ShieldCheck,
  RefreshCw,
  MessageCircle,
  Megaphone,
  Code2,
  Download,
  Sun,
  Moon,
  Monitor,
  Smartphone,
  Share,
} from 'lucide-react';
import { VondicLogo } from '../components/VondicLogo';
import { getActiveAccount } from '../lib/accounts';
import { API_BASE } from '../lib/config';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

const REASONS = [
  {
    icon: MessageCircle,
    color: '#2AABEE',
    bg: '#E8F6FE',
    darkBg: 'rgba(42, 171, 238, 0.14)',
    title: 'Удобство',
    text: 'Простой, интуитивный интерфейс.',
  },
  {
    icon: ShieldCheck,
    color: '#22A06B',
    bg: '#E6F8F0',
    darkBg: 'rgba(34, 160, 107, 0.14)',
    title: 'Шифрование',
    text: 'Секретные чаты и удаление по таймеру.',
  },
  {
    icon: RefreshCw,
    color: '#7C5CFF',
    bg: '#F0ECFF',
    darkBg: 'rgba(124, 92, 255, 0.14)',
    title: 'Синхронизация',
    text: 'Доступ с нескольких устройств одновременно.',
  },
  {
    icon: Zap,
    color: '#F59E0B',
    bg: '#FEF6E4',
    darkBg: 'rgba(245, 158, 11, 0.14)',
    title: 'Скорость',
    text: 'Сообщения и звонки без задержек.',
  },
  {
    icon: Megaphone,
    color: '#E11D48',
    bg: '#FDECF1',
    darkBg: 'rgba(225, 29, 72, 0.14)',
    title: 'Каналы',
    text: 'Ленты новостей, опросы и комментарии.',
  },
  {
    icon: Code2,
    color: '#0088CC',
    bg: '#E8F2FF',
    darkBg: 'rgba(0, 136, 204, 0.16)',
    title: 'Открытость',
    text: 'API, OAuth и боты для разработчиков.',
  },
];

export function LandingPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const active = getActiveAccount();
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installGuide, setInstallGuide] = useState<'none' | 'android' | 'ios'>('none');
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    localStorage.getItem('vondic_theme') === 'dark' || localStorage.getItem('vondic_theme') === 'midnight'
      ? 'dark'
      : 'light'
  );
  const dark = theme === 'dark';

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  function toggleTheme() {
    const next: 'light' | 'dark' = dark ? 'light' : 'dark';
    setTheme(next);
    localStorage.setItem('vondic_theme', next);
    if (active?.token) {
      fetch(`${API_BASE}/api/users/me`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active.token, theme: next }),
      }).catch(() => {});
    }
  }

  return (
    <div
      className={`min-h-screen transition-colors duration-200 selection:bg-[#0088CC]/20 ${
        dark ? 'bg-[#17212B] text-[#F5F7FA]' : 'bg-[#FFFFFF] text-[#222222]'
      }`}
    >
      {/* Minimal Top Navigation (Telegram-inspired) */}
      <header className={`safe-top border-b ${dark ? 'border-[#232E3C]' : 'border-[#EAECEF]'}`}>
        <div className="mx-auto flex h-12 max-w-4xl items-center justify-between px-4 sm:px-5 text-[13px] sm:text-[14px]">
          <nav className="flex items-center gap-3.5 sm:gap-6">
            <span
              className={`border-b-2 py-3 font-medium ${
                dark ? 'border-[#2AABEE] text-[#2AABEE]' : 'border-[#0088CC] text-[#0088CC]'
              }`}
            >
              Главная
            </span>
            <a
              href="#features"
              className={`transition-colors ${
                dark ? 'text-[#8B9EB0] hover:text-[#2AABEE]' : 'text-[#555555] hover:text-[#0088CC]'
              }`}
            >
              Возможности
            </a>
            <button
              type="button"
              onClick={() => onNavigate('/web')}
              className={`transition-colors ${
                dark ? 'text-[#8B9EB0] hover:text-[#2AABEE]' : 'text-[#555555] hover:text-[#0088CC]'
              }`}
            >
              Web-версия
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/docs')}
              className={`transition-colors ${
                dark ? 'text-[#8B9EB0] hover:text-[#2AABEE]' : 'text-[#555555] hover:text-[#0088CC]'
              }`}
            >
              Гайд и Docs
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/documents')}
              className={`transition-colors ${
                dark ? 'text-[#8B9EB0] hover:text-[#2AABEE]' : 'text-[#555555] hover:text-[#0088CC]'
              }`}
            >
              Документы
            </button>
            <a
              href="https://github.com/KnopMops/vondic-new"
              target="_blank"
              rel="noopener noreferrer"
              className={`hidden transition-colors sm:inline ${
                dark ? 'text-[#8B9EB0] hover:text-[#2AABEE]' : 'text-[#555555] hover:text-[#0088CC]'
              }`}
            >
              GitHub
            </a>
          </nav>

          <div className="flex items-center gap-3.5 text-[13px]">
            <button
              type="button"
              onClick={toggleTheme}
              title={dark ? 'Светлая тема' : 'Тёмная тема'}
              aria-label={dark ? 'Переключить на светлую тему' : 'Переключить на тёмную тему'}
              className={`btn-tactile flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                dark
                  ? 'text-[#8B9EB0] hover:bg-[#232E3C] hover:text-[#F5F7FA]'
                  : 'text-[#6B7685] hover:bg-[#F2F4F7] hover:text-[#222222]'
              }`}
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {active ? (
              <button
                type="button"
                onClick={() => onNavigate('/web')}
                className={`font-medium hover:underline ${dark ? 'text-[#2AABEE]' : 'text-[#0088CC]'}`}
              >
                @{active.username}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('/login')}
                  className={`hover:underline ${dark ? 'text-[#2AABEE]' : 'text-[#0088CC]'}`}
                >
                  Войти
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/register')}
                  className={dark ? 'text-[#8B9EB0] hover:text-[#2AABEE]' : 'text-[#555555] hover:text-[#0088CC]'}
                >
                  Регистрация
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Clean Centered Hero */}
      <main className="mx-auto max-w-4xl px-5">
        <section className="flex flex-col items-center pb-14 pt-16 text-center">
          <VondicLogo size={88} />

          <h1 className="mt-5 text-[32px] font-semibold tracking-tight">Vondic</h1>
          <p className={`mt-1 text-[17px] ${dark ? 'text-[#8B9EB0]' : 'text-[#8C8C8C]'}`}>
            новая эра в общении
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/web')}
              className="btn-tactile rounded-full bg-[#0088CC] px-7 py-2.5 text-[14px] font-medium text-white transition-colors hover:bg-[#0077B5]"
            >
              Войти в Web
            </button>

            {!active && (
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className={`btn-tactile rounded-full border px-7 py-2.5 text-[14px] font-medium transition-colors ${
                  dark
                    ? 'border-[#2E3C4E] bg-[#1F2C39] text-[#F5F7FA] hover:border-[#2AABEE] hover:text-[#2AABEE]'
                    : 'border-[#D8DDE3] bg-white text-[#222222] hover:border-[#0088CC] hover:text-[#0088CC]'
                }`}
              >
                Войти в аккаунт
              </button>
            )}

            {installEvent && (
              <button
                type="button"
                onClick={async () => {
                  await installEvent.prompt();
                  setInstallEvent(null);
                }}
                className={`btn-tactile inline-flex items-center gap-1.5 rounded-full border px-5 py-2.5 text-[14px] font-medium transition-colors ${
                  dark
                    ? 'border-[#2E3C4E] bg-[#1F2C39] text-[#2AABEE] hover:border-[#2AABEE]'
                    : 'border-[#D8DDE3] bg-white text-[#0088CC] hover:border-[#0088CC]'
                }`}
              >
                <Download className="h-4 w-4" />
                <span>Установить PWA</span>
              </button>
            )}
          </div>

          {/* Downloads: Desktop, Android (PWA + Push), iPhone (PWA + Push) */}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5 text-[14px]">
            <a
              href="https://github.com/KnopMops/vondic-new/releases/tag/desktop_mobile"
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 font-medium hover:underline ${
                dark ? 'text-[#2AABEE]' : 'text-[#0088CC]'
              }`}
            >
              <Monitor className="h-4 w-4" />
              <span>Скачать Desktop</span>
            </a>
            <button
              type="button"
              onClick={() => setInstallGuide((v) => (v === 'android' ? 'none' : 'android'))}
              className={`inline-flex items-center gap-1.5 font-medium hover:underline ${
                dark ? 'text-[#2AABEE]' : 'text-[#0088CC]'
              }`}
            >
              <Smartphone className="h-4 w-4" />
              <span>Android (PWA + Push)</span>
            </button>
            <button
              type="button"
              onClick={() => setInstallGuide((v) => (v === 'ios' ? 'none' : 'ios'))}
              className={`inline-flex items-center gap-1.5 font-medium hover:underline ${
                dark ? 'text-[#2AABEE]' : 'text-[#0088CC]'
              }`}
            >
              <Share className="h-4 w-4" />
              <span>iPhone (PWA + Push)</span>
            </button>
          </div>

          {installGuide === 'android' && (
            <div
              className={`mt-4 max-w-md rounded-2xl border px-4 py-3 text-left text-[13px] leading-relaxed ${
                dark
                  ? 'border-[#2E3C4E] bg-[#1F2C39] text-[#C8D4E0]'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155]'
              }`}
            >
              <p className="font-semibold">Установка на Android (Chrome):</p>
              <ol className="mt-1.5 list-decimal space-y-1 pl-4">
                <li>Откройте <b>vondic.ru</b> в <b>Google Chrome</b>.</li>
                <li>Нажмите на <b>три точки (⋮)</b> в правом верхнем углу браузера.</li>
                <li>Выберите <b>«Добавить на главный экран»</b> (или <b>«Установить приложение»</b>) → нажмите <b>«Установить»</b>.</li>
                <li>Откройте ярлык <b>Vondic</b> с рабочего стола и включите <b>Push-уведомления</b> в <b>Профиль → 2FA и Push</b>.</li>
              </ol>
              {installEvent && (
                <button
                  type="button"
                  onClick={async () => {
                    await installEvent.prompt();
                    setInstallEvent(null);
                  }}
                  className="btn-tactile mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#0088CC] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#0077B5]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Установить сейчас</span>
                </button>
              )}
            </div>
          )}

          {installGuide === 'ios' && (
            <div
              className={`mt-4 max-w-md rounded-2xl border px-4 py-3 text-left text-[13px] leading-relaxed ${
                dark
                  ? 'border-[#2E3C4E] bg-[#1F2C39] text-[#C8D4E0]'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155]'
              }`}
            >
              <p className="font-semibold">Установка на iPhone (iOS 16.4+):</p>
              <ol className="mt-1.5 list-decimal space-y-1 pl-4">
                <li>Откройте <b>vondic.ru</b> в <b>Safari</b>.</li>
                <li>Нажмите кнопку <b>«Поделиться»</b> (квадрат со стрелкой вверх) и выберите <b>«На экран „Домой“»</b>.</li>
                <li>Откройте иконку Vondic с рабочего стола и включите <b>Push-уведомления</b> в <b>Профиль → 2FA и Push</b>.</li>
              </ol>
            </div>
          )}
        </section>

        {/* Clean Minimal Reasons Grid (no heavy cards/borders, Telegram-style) */}
        <section id="features" className={`border-t py-14 ${dark ? 'border-[#232E3C]' : 'border-[#EAECEF]'}`}>
          <h2 className="mb-10 text-center text-[22px] font-semibold">Почему выбирают Vondic</h2>

          <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 md:grid-cols-3">
            {REASONS.map((item) => (
              <div key={item.title} className="flex flex-col items-center text-center">
                <div
                  style={{ backgroundColor: dark ? item.darkBg : item.bg, color: item.color }}
                  className="mb-3.5 flex h-16 w-16 items-center justify-center rounded-full"
                >
                  <item.icon className="h-7 w-7" />
                </div>
                <h3 className={`text-[18px] font-semibold ${dark ? 'text-[#2AABEE]' : 'text-[#0088CC]'}`}>
                  {item.title}
                </h3>
                <p
                  className={`mt-1 max-w-[220px] text-[14px] leading-snug ${
                    dark ? 'text-[#8B9EB0]' : 'text-[#555555]'
                  }`}
                >
                  {item.text}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer
        className={`border-t py-6 text-center text-[13px] ${
          dark ? 'border-[#232E3C] text-[#7F91A4]' : 'border-[#EAECEF] text-[#8C8C8C]'
        }`}
      >
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-center gap-5 px-5">
          <span>Vondic</span>
          <button
            type="button"
            onClick={() => onNavigate('/web')}
            className={dark ? 'hover:text-[#2AABEE]' : 'hover:text-[#0088CC]'}
          >
            Web-версия
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className={dark ? 'hover:text-[#2AABEE]' : 'hover:text-[#0088CC]'}
          >
            Войти
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/register')}
            className={dark ? 'hover:text-[#2AABEE]' : 'hover:text-[#0088CC]'}
          >
            Регистрация
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/docs')}
            className={dark ? 'hover:text-[#2AABEE]' : 'hover:text-[#0088CC]'}
          >
            Документация
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/documents')}
            className={dark ? 'hover:text-[#2AABEE]' : 'hover:text-[#0088CC]'}
          >
            Документы
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/status')}
            className={dark ? 'hover:text-[#2AABEE]' : 'hover:text-[#0088CC]'}
          >
            Статус
          </button>
          <a
            href="https://github.com/KnopMops/vondic-new/releases/tag/desktop_mobile"
            target="_blank"
            rel="noopener noreferrer"
            className={dark ? 'hover:text-[#2AABEE]' : 'hover:text-[#0088CC]'}
          >
            Скачать Desktop / Android
          </a>
          <a
            href="https://github.com/KnopMops/vondic-new"
            target="_blank"
            rel="noopener noreferrer"
            className={dark ? 'hover:text-[#2AABEE]' : 'hover:text-[#0088CC]'}
          >
            GitHub
          </a>
        </div>
      </footer>
    </div>
  );
}
