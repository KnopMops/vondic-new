import { useEffect, useState } from 'react';
import {
  X,
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  Video,
  Shield,
  Plus,
  Search,
  Hash,
  Maximize2,
  PhoneOff,
  Mic,
  MicOff,
  Sparkles,
  Bot,
  Lock,
} from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE } from '../lib/config';

// =============================================================================
// 1. Call History Modal (incoming / outgoing / missed + duration + callback)
// =============================================================================

export interface CallHistoryEntry {
  id: string;
  title: string;
  host: string;
  status: string;
  is_group: string;
  chat_id: string;
  invited_users: string;
  with_video: string;
  e2ee_enabled: string;
  created_at: string;
  ended_at: string;
}

export function CallHistoryModal({
  token,
  myUsername,
  dark,
  onClose,
  onCallPeer,
}: {
  token: string;
  myUsername: string;
  dark: boolean;
  onClose: () => void;
  onCallPeer: (peerOrTitle: string, withVideo: boolean, isGroup: boolean) => void;
}) {
  const [items, setItems] = useState<CallHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API_BASE}/api/calls/history`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d)) setItems(d);
      })
      .finally(() => setLoading(false));
  }, [token]);

  const surface = dark ? 'bg-[#17212B] border-[#232E3C] text-[#F5F7FA]' : 'bg-white border-[#EAECEF] text-[#222222]';
  const muted = dark ? 'text-[#7F91A4]' : 'text-[#8C95A2]';

  function fmtDuration(startStr: string, endStr: string): string {
    const s = Number(startStr || 0);
    const e = Number(endStr || 0);
    if (!e || e <= s) return 'Без ответа';
    const sec = Math.floor((e - s) / 1000);
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className={`w-full max-w-lg rounded-2xl border p-5 shadow-2xl ${surface}`}>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold">История звонков</h3>
            <p className={`text-[11px] ${muted}`}>Входящие, исходящие и пропущенные вызовы</p>
          </div>
          <button type="button" onClick={onClose} className={`rounded-full p-1.5 ${muted}`}>
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] space-y-2 overflow-y-auto pr-1">
          {loading ? (
            <div className={`py-8 text-center text-xs ${muted}`}>Загрузка журнала звонков…</div>
          ) : items.length === 0 ? (
            <div className={`py-10 text-center text-xs ${muted}`}>История звонков пока пуста</div>
          ) : (
            items.map((c) => {
              const isOut = c.host === myUsername;
              const ended = Number(c.ended_at || 0);
              const started = Number(c.created_at || 0);
              const isMissed = !isOut && ended > 0 && ended - started < 4000;
              const isVid = c.with_video === 't' || c.with_video === 'true';
              const isGrp = c.is_group === 't' || c.is_group === 'true';
              const isE2ee = c.e2ee_enabled === 't' || c.e2ee_enabled === 'true';
              const peerList = (c.invited_users || '')
                .split(',')
                .map((s) => s.trim())
                .filter((u) => u && u !== myUsername);
              const targetPeer = isOut ? peerList[0] || c.title : c.host;

              return (
                <div
                  key={c.id}
                  className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${
                    dark ? 'border-white/[0.06] bg-white/[0.03]' : 'border-[#EAECEF] bg-[#F8FAFC]'
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                      isMissed
                        ? 'bg-red-500/15 text-red-400'
                        : isOut
                          ? 'bg-[#0077FF]/15 text-[#4F9EFF]'
                          : 'bg-[#10B981]/15 text-[#34D399]'
                    }`}
                  >
                    {isMissed ? (
                      <PhoneMissed className="h-4 w-4" />
                    ) : isOut ? (
                      <PhoneOutgoing className="h-4 w-4" />
                    ) : (
                      <PhoneIncoming className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <span className="truncate">{isGrp ? c.title : `@${targetPeer}`}</span>
                      {isVid && <Video className="h-3 w-3 text-[#4F9EFF]" />}
                      {isE2ee && <Shield className="h-3 w-3 text-[#34D399]" />}
                    </div>
                    <div className={`text-[11px] ${muted}`}>
                      {isMissed ? 'Пропущенный' : isOut ? 'Исходящий' : 'Входящий'} · {fmtDuration(c.created_at, c.ended_at)} ·{' '}
                      {started ? new Date(started).toLocaleString('ru-RU', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onCallPeer(targetPeer, isVid, isGrp);
                      onClose();
                    }}
                    className="btn-tactile rounded-full bg-[#10B981]/15 p-2 text-[#34D399] hover:bg-[#10B981]/25"
                    title="Перезвонить"
                  >
                    <PhoneCall className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// 2. Picture-in-Picture Floating Mini Call Overlay
// =============================================================================

export function CallMiniPiPWindow({
  title,
  durationText,
  muted,
  e2eeActive,
  recording,
  onToggleMute,
  onExpand,
  onHangup,
}: {
  title: string;
  durationText: string;
  muted: boolean;
  e2eeActive: boolean;
  recording: boolean;
  onToggleMute: () => void;
  onExpand: () => void;
  onHangup: () => void;
}) {
  return (
    <div className="fixed bottom-4 right-4 z-50 w-72 overflow-hidden rounded-2xl border border-white/15 bg-[#121824]/95 p-3 text-white shadow-2xl backdrop-blur-md">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <span className="h-2 w-2 rounded-full bg-[#10B981] animate-pulse" />
            <span className="truncate">{title}</span>
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-[10px] text-[#8B9EB0]">
            <span>{durationText}</span>
            {e2eeActive && (
              <span className="inline-flex items-center gap-0.5 text-[#34D399]">
                <Lock className="h-2.5 w-2.5" /> SFrame E2EE
              </span>
            )}
            {recording && <span className="font-bold text-red-400">● REC</span>}
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleMute}
            className={`rounded-full p-2 ${muted ? 'bg-red-500/20 text-red-400' : 'bg-white/10 text-white hover:bg-white/20'}`}
            title={muted ? 'Включить микрофон' : 'Выключить микрофон'}
          >
            {muted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={onExpand}
            className="rounded-full bg-[#0077FF]/25 p-2 text-[#4F9EFF] hover:bg-[#0077FF]/40"
            title="Вернуться в звонок"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onHangup}
            className="rounded-full bg-red-500 p-2 text-white hover:bg-red-600"
            title="Завершить звонок"
          >
            <PhoneOff className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// 3. Forum Group Topics / Threads Bar
// =============================================================================

export interface ChatTopic {
  id: string;
  chat_id: string;
  title: string;
  icon: string;
  color: string;
  is_closed: string;
  pinned: string;
}

export function TopicsBar({
  chatId,
  token,
  dark,
  activeTopicId,
  onSelectTopic,
}: {
  chatId: string;
  token: string;
  dark: boolean;
  activeTopicId: string;
  onSelectTopic: (topicId: string) => void;
}) {
  const [topics, setTopics] = useState<ChatTopic[]>([]);
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newIcon, setNewIcon] = useState('💬');

  async function loadTopics() {
    try {
      const res = await fetch(`${API_BASE}/api/chats/topics/list`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, chat_id: chatId }),
      });
      const d = await res.json();
      if (Array.isArray(d)) setTopics(d);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    void loadTopics();
  }, [chatId]);

  async function handleCreate() {
    if (!newTitle.trim()) return;
    const res = await fetch(`${API_BASE}/api/chats/topics/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, chat_id: chatId, title: newTitle.trim(), icon: newIcon || '💬' }),
    });
    const d = await res.json();
    if (d.error) toast.error(d.message);
    else {
      setNewTitle('');
      setCreating(false);
      await loadTopics();
      onSelectTopic(d.id);
      toast.success(`Топик «${d.title}» создан`);
    }
  }

  return (
    <div
      className={`flex flex-wrap items-center gap-1.5 border-b px-3 py-1.5 text-xs ${
        dark ? 'border-white/[0.06] bg-[#131922]' : 'border-[#EAECEF] bg-[#F8FAFC]'
      }`}
    >
      <button
        type="button"
        onClick={() => onSelectTopic('')}
        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
          activeTopicId === ''
            ? 'bg-[#0077FF] text-white'
            : dark
              ? 'bg-white/[0.06] text-[#A3ACBC] hover:text-white'
              : 'bg-white text-[#555] hover:text-black'
        }`}
      >
        <Hash className="h-3 w-3" />
        <span>Общий</span>
      </button>
      {topics.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onSelectTopic(t.id)}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
            activeTopicId === t.id
              ? 'bg-[#0077FF] text-white'
              : dark
                ? 'bg-white/[0.06] text-[#A3ACBC] hover:text-white'
                : 'bg-white text-[#555] hover:text-black'
          }`}
        >
          <span>{t.icon || '💬'}</span>
          <span>{t.title}</span>
        </button>
      ))}
      {creating ? (
        <div className="flex items-center gap-1">
          <input
            type="text"
            value={newIcon}
            onChange={(e) => setNewIcon(e.target.value.slice(0, 2))}
            className={`w-9 rounded-lg border px-1.5 py-0.5 text-center text-xs ${
              dark ? 'border-white/10 bg-[#0D1017] text-white' : 'border-[#DCE1E6] bg-white'
            }`}
          />
          <input
            type="text"
            autoFocus
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleCreate();
              if (e.key === 'Escape') setCreating(false);
            }}
            placeholder="Название ветки…"
            className={`w-36 rounded-lg border px-2 py-0.5 text-xs ${
              dark ? 'border-white/10 bg-[#0D1017] text-white' : 'border-[#DCE1E6] bg-white'
            }`}
          />
          <button type="button" onClick={handleCreate} className="rounded-lg bg-[#0077FF] px-2 py-0.5 text-[11px] text-white">
            OK
          </button>
          <button type="button" onClick={() => setCreating(false)} className="text-[11px] text-[#8A94A6]">
            ✕
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setCreating(true)}
          className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] ${
            dark ? 'text-[#7F91A4] hover:bg-white/[0.06] hover:text-white' : 'text-[#6B7685] hover:bg-black/5'
          }`}
        >
          <Plus className="h-3 w-3" />
          <span>Топик</span>
        </button>
      )}
    </div>
  );
}

// =============================================================================
// 4. Filtered In-Chat Full-Text Search Bar
// =============================================================================

export function ChatSearchV2Bar({
  chatId,
  token,
  dark,
  query,
  onQueryChange,
  onSelectMessage,
  onClose,
}: {
  chatId: string;
  token: string;
  dark: boolean;
  query: string;
  onQueryChange: (q: string) => void;
  onSelectMessage: (msgId: string) => void;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState<'all' | 'media' | 'files' | 'links' | 'voice'>('all');
  const [results, setResults] = useState<Array<{ id: string; author: string; text: string; ts: string }>>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(async () => {
      if (!query.trim() && filter === 'all') {
        setResults([]);
        return;
      }
      setLoading(true);
      try {
        const res = await fetch(`${API_BASE}/api/search/messages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, chat_id: chatId, q: query.trim(), filter }),
        });
        const d = await res.json();
        if (Array.isArray(d.items)) setResults(d.items);
      } finally {
        setLoading(false);
      }
    }, 220);
    return () => window.clearTimeout(t);
  }, [query, filter, chatId, token]);

  return (
    <div className={`border-b px-3 py-2 text-xs ${dark ? 'border-white/[0.08] bg-[#141A24]' : 'border-[#EAECEF] bg-[#F8FAFC]'}`}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#7F91A4]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Поиск по сообщениям…"
            className={`w-full rounded-xl border py-1.5 pl-8 pr-3 text-xs focus:outline-none ${
              dark ? 'border-white/10 bg-[#0D1017] text-white' : 'border-[#DCE1E6] bg-white text-black'
            }`}
          />
        </div>
        <div className="flex items-center gap-1">
          {(
            [
              ['all', 'Все'],
              ['media', 'Медиа'],
              ['files', 'Файлы'],
              ['links', 'Ссылки'],
              ['voice', 'Голос'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`rounded-lg px-2 py-1 text-[11px] font-medium ${
                filter === k ? 'bg-[#0077FF] text-white' : dark ? 'bg-white/[0.06] text-[#A3ACBC]' : 'bg-white text-[#555]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button type="button" onClick={onClose} className="rounded-lg p-1 text-[#7F91A4] hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </div>
      {(loading || results.length > 0) && (
        <div className="mt-2 max-h-40 space-y-1 overflow-y-auto">
          {loading ? (
            <div className="text-[11px] text-[#7F91A4]">Поиск…</div>
          ) : (
            results.slice(0, 15).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onSelectMessage(r.id)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] ${
                  dark ? 'hover:bg-white/[0.06]' : 'hover:bg-black/5'
                }`}
              >
                <span className="font-semibold text-[#4F9EFF]">@{r.author}</span>
                <span className="flex-1 truncate opacity-85">{r.text}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

// =============================================================================
// 5. @Mention Autocomplete & Inline Bot Query Popover
// =============================================================================

export function MentionAutocompletePopover({
  candidates,
  dark,
  onPick,
}: {
  candidates: string[];
  dark: boolean;
  onPick: (username: string) => void;
}) {
  if (candidates.length === 0) return null;
  return (
    <div
      className={`mb-1.5 max-h-44 overflow-y-auto rounded-xl border p-1 shadow-xl ${
        dark ? 'border-white/10 bg-[#17212B] text-white' : 'border-[#DCE1E6] bg-white text-black'
      }`}
    >
      {candidates.slice(0, 8).map((u) => (
        <button
          key={u}
          type="button"
          onClick={() => onPick(u)}
          className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs ${
            dark ? 'hover:bg-white/10' : 'hover:bg-black/5'
          }`}
        >
          <span className="font-semibold text-[#2AABEE]">@{u}</span>
          {u.toLowerCase().endsWith('bot') && (
            <span className="rounded bg-[#0077FF]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#4F9EFF]">BOT</span>
          )}
        </button>
      ))}
    </div>
  );
}

export interface InlineBotResult {
  id: string;
  title: string;
  description?: string;
  message_text: string;
}

export function BotInlinePopover({
  botUsername,
  query,
  results,
  loading,
  dark,
  onPick,
}: {
  botUsername: string;
  query: string;
  results: InlineBotResult[];
  loading: boolean;
  dark: boolean;
  onPick: (text: string) => void;
}) {
  return (
    <div
      className={`mb-1.5 max-h-52 overflow-y-auto rounded-xl border p-2 shadow-xl ${
        dark ? 'border-white/10 bg-[#17212B] text-white' : 'border-[#DCE1E6] bg-white text-black'
      }`}
    >
      <div className="mb-1.5 flex items-center gap-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-[#4F9EFF]">
        <Bot className="h-3.5 w-3.5" />
        <span>Inline @{botUsername}</span>
        {query && <span className="opacity-70">· {query}</span>}
      </div>
      {loading ? (
        <div className="flex items-center gap-1.5 px-2 py-2 text-xs text-[#7F91A4]">
          <Sparkles className="h-3.5 w-3.5 animate-pulse" />
          <span>Запрос к @{botUsername}…</span>
        </div>
      ) : results.length === 0 ? (
        <div className="px-2 py-2 text-xs text-[#7F91A4]">Бот ещё не ответил на inline-запрос</div>
      ) : (
        <div className="space-y-1">
          {results.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onPick(r.message_text)}
              className={`block w-full rounded-lg px-2.5 py-2 text-left transition-colors ${
                dark ? 'hover:bg-white/10' : 'hover:bg-black/5'
              }`}
            >
              <div className="text-xs font-semibold">{r.title}</div>
              {r.description && <div className="text-[11px] opacity-70">{r.description}</div>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
