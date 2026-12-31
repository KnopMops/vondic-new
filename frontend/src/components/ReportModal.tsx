import { Flag, Loader2, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { API_BASE } from '../lib/config';

export interface ReportTarget {
  kind: 'message' | 'user' | 'group' | 'channel';
  id: string;
  label: string;
  preview?: string;
}

const REASONS = [
  'Спам или навязчивая реклама',
  'Мошенничество или фишинг',
  'Оскорбления или угрозы',
  'Запрещённый контент',
  'Нарушение авторских прав (DMCA)',
  'Другое',
];

export function ReportModal({
  target,
  token,
  username,
  dark = true,
  onClose,
}: {
  target: ReportTarget | null;
  token: string;
  username: string;
  dark?: boolean;
  onClose: () => void;
}) {
  const [reason, setReason] = useState(REASONS[0]);
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);

  if (!target) return null;

  async function submitReport() {
    if (!target || sending) return;
    setSending(true);
    try {
      const kindLabel =
        target.kind === 'message'
          ? 'Сообщение'
          : target.kind === 'channel'
            ? 'Канал'
            : target.kind === 'group'
              ? 'Группа'
              : 'Пользователь';
      const bodyText =
        `[ЖАЛОБА] ${kindLabel}: ${target.label} (ID: ${target.id})\n` +
        `Причина: ${reason}` +
        (target.preview ? `\nФрагмент: ${target.preview.slice(0, 240)}` : '') +
        (details.trim() ? `\nКомментарий: ${details.trim()}` : '');

      const res = await fetch(`${API_BASE}/api/support/tickets/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          category: 'complaint',
          username,
          message: bodyText,
        }),
      });
      const data = await res.json();
      if (data?.error) {
        toast.error(data.message || 'Не удалось отправить жалобу');
      } else {
        toast.success('Жалоба отправлена в модерацию Vondic');
        setDetails('');
        onClose();
      }
    } catch {
      toast.error('Ошибка сети при отправке жалобы');
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-sm rounded-2xl border p-5 shadow-2xl ${
          dark ? 'border-[#2E3C4E] bg-[#17212B] text-[#F5F7FA]' : 'border-[#EAECEF] bg-white text-[#222222]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-red-400">
            <Flag className="h-4 w-4" />
            <h3 className="text-sm font-semibold">Пожаловаться</h3>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-1 opacity-70 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className={`mb-3 text-xs ${dark ? 'text-[#8B9EB0]' : 'text-[#666666]'}`}>
          Объект: <span className="font-medium">{target.label}</span>
        </p>

        <div className="space-y-1.5">
          {REASONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setReason(r)}
              className={`w-full rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                reason === r
                  ? 'border-red-500/60 bg-red-500/15 font-medium text-red-300'
                  : dark
                    ? 'border-[#232E3C] bg-[#0E1621]/60 text-[#C8D4E0] hover:border-[#2E3C4E]'
                    : 'border-[#EAECEF] bg-[#F8FAFC] text-[#334155] hover:border-[#CBD5E1]'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <textarea
          rows={2}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="Дополнительный комментарий (необязательно)..."
          className={`mt-3 w-full resize-none rounded-xl border px-3 py-2 text-xs focus:outline-none ${
            dark
              ? 'border-[#2E3C4E] bg-[#0E1621] text-white placeholder-[#6B7E91] focus:border-[#2AABEE]'
              : 'border-[#DCE1E8] bg-[#F8FAFC] text-[#222222] placeholder-[#94A3B8] focus:border-[#0088CC]'
          }`}
        />

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className={`rounded-xl px-3.5 py-2 text-xs font-medium ${
              dark ? 'text-[#8B9EB0] hover:bg-[#232E3C]' : 'text-[#555555] hover:bg-[#F1F5F9]'
            }`}
          >
            Отмена
          </button>
          <button
            type="button"
            disabled={sending}
            onClick={submitReport}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-500 px-4 py-2 text-xs font-medium text-white hover:bg-red-600 disabled:opacity-60"
          >
            {sending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>Отправить жалобу</span>
          </button>
        </div>
      </div>
    </div>
  );
}
