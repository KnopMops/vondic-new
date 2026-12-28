import { useEffect, useState } from 'react';
import {
  MessageCircle,
  ShieldCheck,
  PhoneCall,
  Bot,
  KeyRound,
  Cpu,
  ArrowRight,
  Download,
  Sparkles,
} from 'lucide-react';
import { VondicLogo } from '../components/VondicLogo';
import { getActiveAccount } from '../lib/accounts';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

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
    <div className="min-h-screen bg-[#0B0E15] text-[#F3F5F8]">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-white/[0.07] bg-[#0B0E15]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <VondicLogo size={34} />
            <span className="text-lg font-bold tracking-tight">Vondic</span>
            <span className="rounded-full bg-[#0077FF]/15 px-2 py-0.5 text-[10px] font-semibold text-[#4F9EFF]">
              VPHP v1.0
            </span>
          </div>

          <div className="flex items-center gap-2">
            {active ? (
              <button
                type="button"
                onClick={() => onNavigate('/web')}
                className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#0077FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1985FF]"
              >
                <span>Открыть чаты (@{active.username})</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('/login')}
                  className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-white hover:bg-white/[0.06]"
                >
                  Войти
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/register')}
                  className="btn-tactile rounded-xl bg-[#0077FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1985FF]"
                >
                  Регистрация
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="mx-auto max-w-6xl px-5 py-16 md:py-24">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#0077FF]/30 bg-[#0077FF]/10 px-3.5 py-1.5 text-xs font-medium text-[#7CC0FF]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Мессенджер · Каналы · HD-звонки · E2EE · Bot SDK</span>
          </div>

          <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl md:text-6xl">
            Быстрое общение без компромиссов в{' '}
            <span className="bg-gradient-to-r from-[#0077FF] via-[#4F9EFF] to-[#34D399] bg-clip-text text-transparent">
              Vondic
            </span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-[#9AA4B5] sm:text-base">
            Чаты, каналы с комментариями и опросами, 24-часовые истории, HD-звонки 48 kHz с демонстрацией экрана 1080p60, клиентские E2EE секретные чаты и открытая платформа ботов на базе нативного компилятора VPHP v1.0.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/web')}
              className="btn-tactile inline-flex items-center gap-2 rounded-2xl bg-[#0077FF] px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-[#0077FF]/25 hover:bg-[#1985FF]"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Открыть Web-версию</span>
            </button>

            {installEvent && (
              <button
                type="button"
                onClick={async () => {
                  await installEvent.prompt();
                  setInstallEvent(null);
                }}
                className="btn-tactile inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/[0.06] px-6 py-3.5 text-sm font-semibold text-white hover:bg-white/10"
              >
                <Download className="h-4 w-4" />
                <span>Установить PWA</span>
              </button>
            )}

            {!active && (
              <button
                type="button"
                onClick={() => onNavigate('/register')}
                className="btn-tactile inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-[#141822] px-6 py-3.5 text-sm font-medium text-[#D6DCE6] hover:bg-white/[0.07]"
              >
                <span>Создать аккаунт</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Feature Grid */}
        <div className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: MessageCircle,
              title: 'Чаты, каналы и истории',
              desc: 'Ответы, пересылка, закрепы, видеокружочки, альбомы, опросы, комментарии в каналах, кастомные папки и 24ч Stories.',
            },
            {
              icon: PhoneCall,
              title: 'Звонки HD + Демонстрация',
              desc: 'Opus 48 kHz с DSP-шумоподавлением, выбор микрофона/камеры, Push-to-Talk, VAD-индикатор и готовность к LiveKit SFU.',
            },
            {
              icon: ShieldCheck,
              title: 'E2EE Секретные чаты и 2FA',
              desc: 'Клиентское шифрование ECDH P-256 + AES-256-GCM с таймером самоуничтожения, 2FA, чёрный список и трекер сессий.',
            },
            {
              icon: Bot,
              title: 'BotFather, SDK и Mini Apps',
              desc: 'aiogram-стиль SDK на Python и нативном PHP, inline/нижние клавиатуры, модальные формы и встроенные Mini Apps.',
            },
            {
              icon: KeyRound,
              title: 'OAuth 2.0 и Public API v1',
              desc: 'Кнопка «Войти через Vondic» для сторонних сайтов и защищённый Public API по ключу X-API-Key из настроек.',
            },
            {
              icon: Cpu,
              title: 'Нативный движок VPHP v1.0',
              desc: 'Собственный компилятор PHP → C++20 без внешней папки runtime/, с AST tree-shaking, пулом потоков и PostgreSQL.',
            },
          ].map((f) => (
            <div key={f.title} className="rounded-2xl border border-white/[0.08] bg-[#131722] p-5">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#0077FF]/15 text-[#4F9EFF]">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-semibold text-white">{f.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#8A94A6]">{f.desc}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
