import { useState } from 'react';
import { Cookie, X } from 'lucide-react';

const COOKIE_KEY = 'vondic_cookie_notice_accepted';

export function CookieBanner({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [visible, setVisible] = useState(() => {
    try {
      return localStorage.getItem(COOKIE_KEY) !== '1';
    } catch {
      return true;
    }
  });

  if (!visible) return null;

  const dark =
    localStorage.getItem('vondic_theme') === 'dark' || localStorage.getItem('vondic_theme') === 'midnight';

  function dismiss() {
    try {
      localStorage.setItem(COOKIE_KEY, '1');
    } catch {}
    setVisible(false);
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-50 flex justify-center px-3 sm:bottom-5 sm:px-5">
      <div
        role="region"
        aria-label="Уведомление о cookie"
        className={`pointer-events-auto flex w-full max-w-2xl flex-col gap-3 rounded-2xl border px-4 py-3.5 shadow-xl backdrop-blur-md sm:flex-row sm:items-center sm:justify-between ${
          dark
            ? 'border-[#2E3C4E] bg-[#1F2C39]/95 text-[#E2E8F0]'
            : 'border-[#DCE1E8] bg-white/95 text-[#222222]'
        }`}
      >
        <div className="flex items-start gap-2.5 text-[12.5px] leading-snug">
          <Cookie className={`mt-0.5 h-4 w-4 shrink-0 ${dark ? 'text-[#2AABEE]' : 'text-[#0088CC]'}`} />
          <p>
            Vondic использует технические файлы cookie и локальное хранилище для входа, безопасности и работы
            мессенджера (без рекламных трекеров). Подробнее — в{' '}
            <button
              type="button"
              onClick={() => onNavigate('/documents/cookie-policy')}
              className={`font-medium underline underline-offset-2 ${
                dark ? 'text-[#2AABEE] hover:text-[#54BFFF]' : 'text-[#0088CC] hover:text-[#006FA8]'
              }`}
            >
              Политике Cookie
            </button>
            .
          </p>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2">
          <button
            type="button"
            onClick={dismiss}
            className="btn-tactile rounded-full bg-[#0088CC] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#0077B5]"
          >
            Понятно
          </button>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Закрыть уведомление о cookie"
            className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
              dark
                ? 'text-[#8B9EB0] hover:bg-[#2E3C4E] hover:text-white'
                : 'text-[#6B7685] hover:bg-[#F1F5F9] hover:text-[#222222]'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
