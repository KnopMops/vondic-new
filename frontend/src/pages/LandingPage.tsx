import { useEffect, useState } from 'react';
import {
  Zap,
  ShieldCheck,
  RefreshCw,
  MessageCircle,
  Megaphone,
  Code2,
  Download,
} from 'lucide-react';
import { VondicLogo } from '../components/VondicLogo';
import { getActiveAccount } from '../lib/accounts';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

const REASONS = [
  {
    icon: MessageCircle,
    color: '#2AABEE',
    bg: '#E8F6FE',
    title: 'Удобство',
    text: 'Простой, интуитивный интерфейс.',
  },
  {
    icon: ShieldCheck,
    color: '#22A06B',
    bg: '#E6F8F0',
    title: 'Шифрование',
    text: 'Секретные чаты и удаление по таймеру.',
  },
  {
    icon: RefreshCw,
    color: '#7C5CFF',
    bg: '#F0ECFF',
    title: 'Синхронизация',
    text: 'Доступ с нескольких устройств одновременно.',
  },
  {
    icon: Zap,
    color: '#F59E0B',
    bg: '#FEF6E4',
    title: 'Скорость',
    text: 'Сообщения и звонки без задержек.',
  },
  {
    icon: Megaphone,
    color: '#E11D48',
    bg: '#FDECF1',
    title: 'Каналы',
    text: 'Ленты новостей, опросы и комментарии.',
  },
  {
    icon: Code2,
    color: '#0077FF',
    bg: '#E8F2FF',
    title: 'Открытость',
    text: 'API, OAuth и боты для разработчиков.',
  },
];

export function LandingPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const active = getActiveAccount();
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#222222] selection:bg-[#0088CC]/20">
      {/* Minimal Top Navigation (Telegram-inspired) */}
      <header className="border-b border-[#EAECEF]">
        <div className="mx-auto flex h-12 max-w-4xl items-center justify-between px-5 text-[14px]">
          <nav className="flex items-center gap-6">
            <span className="border-b-2 border-[#0088CC] py-3 font-medium text-[#0088CC]">Главная</span>
            <a href="#features" className="text-[#555555] transition-colors hover:text-[#0088CC]">
              Возможности
            </a>
            <button
              type="button"
              onClick={() => onNavigate('/web')}
              className="text-[#555555] transition-colors hover:text-[#0088CC]"
            >
              Web-версия
            </button>
          </nav>

          <div className="flex items-center gap-4 text-[13px]">
            {active ? (
              <button
                type="button"
                onClick={() => onNavigate('/web')}
                className="font-medium text-[#0088CC] hover:underline"
              >
                @{active.username}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('/login')}
                  className="text-[#0088CC] hover:underline"
                >
                  Войти
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/register')}
                  className="text-[#555555] hover:text-[#0088CC]"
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

          <h1 className="mt-5 text-[32px] font-semibold tracking-tight text-[#222222]">Vondic</h1>
          <p className="mt-1 text-[17px] text-[#8C8C8C]">новая эра в общении</p>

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
                className="btn-tactile rounded-full border border-[#D8DDE3] bg-white px-7 py-2.5 text-[14px] font-medium text-[#222222] transition-colors hover:border-[#0088CC] hover:text-[#0088CC]"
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
                className="btn-tactile inline-flex items-center gap-1.5 rounded-full border border-[#D8DDE3] bg-white px-5 py-2.5 text-[14px] font-medium text-[#0088CC] hover:border-[#0088CC]"
              >
                <Download className="h-4 w-4" />
                <span>Установить PWA</span>
              </button>
            )}
          </div>
        </section>

        {/* Clean Minimal Reasons Grid (no heavy cards/borders, Telegram-style) */}
        <section id="features" className="border-t border-[#EAECEF] py-14">
          <h2 className="mb-10 text-center text-[22px] font-semibold text-[#222222]">
            Почему выбирают Vondic
          </h2>

          <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 md:grid-cols-3">
            {REASONS.map((item) => (
              <div key={item.title} className="flex flex-col items-center text-center">
                <div
                  style={{ backgroundColor: item.bg, color: item.color }}
                  className="mb-3.5 flex h-16 w-16 items-center justify-center rounded-full"
                >
                  <item.icon className="h-7 w-7" />
                </div>
                <h3 className="text-[18px] font-semibold text-[#0088CC]">{item.title}</h3>
                <p className="mt-1 max-w-[220px] text-[14px] leading-snug text-[#555555]">{item.text}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[#EAECEF] py-6 text-center text-[13px] text-[#8C8C8C]">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-center gap-5 px-5">
          <span>Vondic</span>
          <button type="button" onClick={() => onNavigate('/web')} className="hover:text-[#0088CC]">
            Web-версия
          </button>
          <button type="button" onClick={() => onNavigate('/login')} className="hover:text-[#0088CC]">
            Войти
          </button>
          <button type="button" onClick={() => onNavigate('/register')} className="hover:text-[#0088CC]">
            Регистрация
          </button>
        </div>
      </footer>
    </div>
  );
}
