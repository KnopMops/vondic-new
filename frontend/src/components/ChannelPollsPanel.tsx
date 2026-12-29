import { useState, FormEvent } from 'react';
import { BarChart3, CheckCircle2, XCircle, Plus, X, Send, MessageSquare, FolderPlus } from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE } from '../lib/config';

export interface PollItem {
  id: string;
  target_id: string;
  target_type: string;
  question: string;
  options_json: string;
  is_quiz: string;
  correct_idx: string;
  created_by: string;
  created_at?: string;
}

export interface PollVoteItem {
  id: string;
  poll_id: string;
  username: string;
  option_idx: string;
}

export interface ChannelCommentItem {
  id: string;
  post_id: string;
  author: string;
  text: string;
  created_at: string;
}

export function PollCard({
  poll,
  votes,
  myUsername,
  onVote,
}: {
  poll: PollItem;
  votes: PollVoteItem[];
  myUsername: string;
  onVote: (pollId: string, idx: number) => void;
}) {
  let options: string[] = [];
  try {
    options = JSON.parse(poll.options_json);
  } catch {
    options = [];
  }
  const pollVotes = votes.filter((v) => v.poll_id === poll.id);
  const myVote = pollVotes.find((v) => v.username === myUsername);
  const total = pollVotes.length;
  const isQuiz = poll.is_quiz === 't' || poll.is_quiz === 'true';
  const correctIdx = Number(poll.correct_idx ?? -1);

  return (
    <div className="rounded-2xl border border-white/10 bg-[#151923] p-4 space-y-2.5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#4F9EFF]">
          <BarChart3 className="h-3.5 w-3.5" />
          <span>{isQuiz ? 'Викторина' : 'Опрос'}</span>
        </div>
        <span className="text-[11px] text-[#8A94A6]">
          {total} {total === 1 ? 'голос' : 'голосов'} · @{poll.created_by}
        </span>
      </div>
      <div className="text-sm font-semibold text-white">{poll.question}</div>
      <div className="space-y-1.5">
        {options.map((opt, idx) => {
          const count = pollVotes.filter((v) => Number(v.option_idx) === idx).length;
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          const chosen = myVote !== undefined && Number(myVote.option_idx) === idx;
          const isRight = isQuiz && myVote !== undefined && idx === correctIdx;
          const isWrong = isQuiz && chosen && idx !== correctIdx;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onVote(poll.id, idx)}
              className={`relative w-full overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                isRight
                  ? 'border-[#10B981]/60 bg-[#10B981]/10'
                  : isWrong
                    ? 'border-red-500/60 bg-red-500/10'
                    : chosen
                      ? 'border-[#0077FF]/60 bg-[#0077FF]/15'
                      : 'border-white/[0.08] bg-[#0D1017] hover:bg-white/[0.04]'
              }`}
            >
              {myVote !== undefined && (
                <div
                  style={{ width: `${pct}%` }}
                  className={`pointer-events-none absolute inset-y-0 left-0 transition-all duration-300 ${
                    isRight ? 'bg-[#10B981]/20' : isWrong ? 'bg-red-500/20' : 'bg-[#0077FF]/20'
                  }`}
                />
              )}
              <div className="relative flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-medium text-white">
                  {isRight && <CheckCircle2 className="h-3.5 w-3.5 text-[#34D399]" />}
                  {isWrong && <XCircle className="h-3.5 w-3.5 text-red-400" />}
                  <span>{opt}</span>
                </span>
                {myVote !== undefined && <span className="font-semibold text-[#A3ACBC]">{pct}%</span>}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function CreatePollModal({
  token,
  targetId,
  targetType,
  onCreated,
  onClose,
}: {
  token: string;
  targetId: string;
  targetType: 'chat' | 'channel';
  onCreated: (poll: PollItem) => void;
  onClose: () => void;
}) {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [isQuiz, setIsQuiz] = useState(false);
  const [correctIdx, setCorrectIdx] = useState(0);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanOpts = options.map((o) => o.trim()).filter(Boolean);
    if (!question.trim() || cleanOpts.length < 2) {
      toast.error('Введите вопрос и минимум 2 варианта ответа');
      return;
    }
    const res = await fetch(`${API_BASE}/api/polls/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token,
        target_id: targetId,
        target_type: targetType,
        question: question.trim(),
        options_json: JSON.stringify(cleanOpts),
        is_quiz: isQuiz ? 'true' : 'false',
        correct_idx: isQuiz ? String(correctIdx) : '-1',
      }),
    });
    const data = await res.json();
    if (data.error) {
      toast.error(data.message || 'Ошибка создания опроса');
      return;
    }
    onCreated(data);
    toast.success(isQuiz ? 'Викторина создана' : 'Опрос опубликован');
    onClose();
  }

  return (
    <div onClick={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-3 rounded-2xl border border-white/10 bg-[#151923] p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <BarChart3 className="h-4 w-4 text-[#4F9EFF]" />
            <span>Новый опрос / викторина</span>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-[#8A94A6] hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Вопрос опроса..."
          className="w-full rounded-xl border border-white/10 bg-[#0D1017] px-3.5 py-2.5 text-xs text-white focus:border-[#0077FF] focus:outline-none"
        />

        <div className="space-y-2">
          {options.map((opt, idx) => (
            <div key={idx} className="flex items-center gap-2">
              {isQuiz && (
                <input
                  type="radio"
                  name="correctOpt"
                  checked={correctIdx === idx}
                  onChange={() => setCorrectIdx(idx)}
                  title="Правильный ответ"
                  className="accent-[#10B981]"
                />
              )}
              <input
                type="text"
                value={opt}
                onChange={(e) => setOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))}
                placeholder={`Вариант ${idx + 1}`}
                className="flex-1 rounded-xl border border-white/10 bg-[#0D1017] px-3 py-2 text-xs text-white focus:border-[#0077FF] focus:outline-none"
              />
            </div>
          ))}
          {options.length < 6 && (
            <button
              type="button"
              onClick={() => setOptions((prev) => [...prev, ''])}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#4F9EFF] hover:underline"
            >
              <Plus className="h-3.5 w-3.5" />
              Добавить вариант
            </button>
          )}
        </div>

        <label className="flex items-center gap-2 text-xs text-[#A3ACBC]">
          <input type="checkbox" checked={isQuiz} onChange={(e) => setIsQuiz(e.target.checked)} className="accent-[#0077FF]" />
          <span>Режим викторины (выбрать правильный ответ)</span>
        </label>

        <button type="submit" className="btn-tactile w-full rounded-xl bg-[#0077FF] py-2.5 text-xs font-semibold text-white">
          Опубликовать
        </button>
      </form>
    </div>
  );
}

export function ChannelCommentsModal({
  post,
  comments,
  onSendComment,
  onClose,
}: {
  post: { id: string; author: string; text: string };
  comments: ChannelCommentItem[];
  onSendComment: (text: string) => Promise<void>;
  onClose: () => void;
}) {
  const [txt, setTxt] = useState('');
  return (
    <div onClick={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#151923] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <MessageSquare className="h-4 w-4 text-[#4F9EFF]" />
            <span>Комментарии ({comments.length})</span>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-[#8A94A6] hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-white/[0.06] bg-[#0D1017] px-4 py-2.5 text-xs text-[#A3ACBC] line-clamp-2">
          <span className="font-semibold text-white">@{post.author}: </span>
          {post.text}
        </div>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
          {comments.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#6D7686]">Пока нет комментариев. Будьте первым!</div>
          ) : (
            comments.map((c) => (
              <div key={c.id} className="rounded-xl border border-white/[0.06] bg-[#0D1017] px-3 py-2">
                <div className="text-[11px] font-semibold text-[#4F9EFF]">@{c.author}</div>
                <div className="mt-0.5 text-xs text-white/95 whitespace-pre-wrap">{c.text}</div>
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!txt.trim()) return;
            const val = txt.trim();
            setTxt('');
            await onSendComment(val);
          }}
          className="flex items-center gap-2 border-t border-white/[0.08] p-3"
        >
          <input
            type="text"
            value={txt}
            onChange={(e) => setTxt(e.target.value)}
            placeholder="Написать комментарий..."
            className="flex-1 rounded-full bg-[#0D1017] px-3.5 py-2 text-xs text-white focus:outline-none"
          />
          <button type="submit" className="btn-tactile flex h-9 w-9 items-center justify-center rounded-full bg-[#0077FF] text-white">
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
}

export function CreateFolderModal({
  token,
  chats,
  onCreated,
  onClose,
}: {
  token: string;
  chats: Array<{ id: string; title: string }>;
  onCreated: (folder: { id: string; title: string; chat_ids: string }) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState('');
  const [picked, setPicked] = useState<string[]>([]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      toast.error('Введите название папки');
      return;
    }
    const res = await fetch(`${API_BASE}/api/folders/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, title: title.trim(), chat_ids: picked.join(',') }),
    });
    const data = await res.json();
    if (data.error) {
      toast.error(data.message || 'Ошибка');
      return;
    }
    onCreated(data);
    toast.success(`Папка «${data.title}» создана`);
    onClose();
  }

  return (
    <div onClick={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm space-y-3 rounded-2xl border border-white/10 bg-[#151923] p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <FolderPlus className="h-4 w-4 text-[#4F9EFF]" />
            <span>Новая папка чатов</span>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-[#8A94A6] hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Например: Работа, Учёба, Боты"
          className="w-full rounded-xl border border-white/10 bg-[#0D1017] px-3.5 py-2.5 text-xs text-white focus:border-[#0077FF] focus:outline-none"
        />

        <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-white/[0.06] bg-[#0D1017] p-2">
          {chats.length === 0 ? (
            <div className="py-4 text-center text-[11px] text-[#6D7686]">Нет доступных чатов</div>
          ) : (
            chats.map((c) => {
              const checked = picked.includes(c.id);
              return (
                <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-white hover:bg-white/[0.05]">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => setPicked((prev) => (checked ? prev.filter((x) => x !== c.id) : [...prev, c.id]))}
                    className="accent-[#0077FF]"
                  />
                  <span className="truncate">{c.title}</span>
                </label>
              );
            })
          )}
        </div>

        <button type="submit" className="btn-tactile w-full rounded-xl bg-[#0077FF] py-2.5 text-xs font-semibold text-white">
          Создать папку
        </button>
      </form>
    </div>
  );
}
