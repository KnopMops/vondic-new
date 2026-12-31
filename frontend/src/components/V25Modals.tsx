import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  X,
  MessageSquare,
  Radio,
  Bookmark,
  Archive,
  Settings,
  Sun,
  Moon,
  Plus,
  LifeBuoy,
  Mic,
  MicOff,
  Hand,
  PhoneOff,
  ScreenShare,
  Users,
  Bell,
  Clock,
  Trash2,
  Send,
  ImagePlus,
  UserX,
  Volume2,
} from 'lucide-react';
import { Room, RoomEvent } from 'livekit-client';
import { toast } from 'sonner';
import { API_BASE } from '../lib/config';

// =============================================================================
// 1. Command Palette Modal (Ctrl+K / Cmd+K)
// =============================================================================

export interface CommandPaletteChatItem {
  id: string;
  title: string;
  isGroup: boolean;
  isBanned?: boolean;
  unread?: number;
}

export interface CommandPaletteChannelItem {
  slug: string;
  title: string;
}

export function CommandPaletteModal({
  open,
  dark,
  chats,
  channels,
  onClose,
  onSelectChat,
  onSelectChannel,
  onOpenSaved,
  onToggleArchive,
  onOpenNewGroup,
  onToggleTheme,
  onNavigate,
}: {
  open: boolean;
  dark: boolean;
  chats: CommandPaletteChatItem[];
  channels: CommandPaletteChannelItem[];
  onClose: () => void;
  onSelectChat: (chatId: string) => void;
  onSelectChannel: (slug: string) => void;
  onOpenSaved: () => void;
  onToggleArchive: () => void;
  onOpenNewGroup: () => void;
  onToggleTheme: () => void;
  onNavigate: (path: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out: Array<{
      key: string;
      label: string;
      sub: string;
      kind: 'action' | 'chat' | 'channel';
      disabled?: boolean;
      icon: 'chat' | 'channel' | 'saved' | 'archive' | 'group' | 'theme' | 'settings' | 'support' | 'banned';
      run: () => void;
    }> = [];

    const actions = [
      { key: 'act_saved', label: 'Избранное', sub: 'Личные заметки и напоминания', icon: 'saved' as const, run: onOpenSaved },
      { key: 'act_group', label: 'Создать группу', sub: 'Новый групповой чат', icon: 'group' as const, run: onOpenNewGroup },
      { key: 'act_arch', label: 'Показать / скрыть архив', sub: 'Архивные переписки', icon: 'archive' as const, run: onToggleArchive },
      { key: 'act_theme', label: dark ? 'Светлая тема' : 'Тёмная тема', sub: 'Переключить оформление', icon: 'theme' as const, run: onToggleTheme },
      { key: 'act_set', label: 'Настройки', sub: 'Профиль, внешний вид, безопасность', icon: 'settings' as const, run: () => onNavigate('/settings') },
      { key: 'act_sup', label: 'Поддержка / Админка', sub: 'Обращения и модерация', icon: 'support' as const, run: () => onNavigate('/support') },
    ];

    for (const c of chats) {
      const label = c.isBanned ? 'Удаленный аккаунт' : c.title;
      if (!q || label.toLowerCase().includes(q) || c.id.toLowerCase().includes(q)) {
        out.push({
          key: `chat_${c.id}`,
          label,
          sub: c.isBanned ? 'Переписка удалена · вход недоступен' : c.isGroup ? 'Группа' : 'Личный чат',
          kind: 'chat',
          disabled: !!c.isBanned,
          icon: c.isBanned ? 'banned' : 'chat',
          run: () => {
            if (c.isBanned) {
              toast.error('Удаленный аккаунт — вход в чат недоступен');
              return;
            }
            onSelectChat(c.id);
          },
        });
      }
    }

    for (const ch of channels) {
      if (!q || ch.title.toLowerCase().includes(q) || ch.slug.toLowerCase().includes(q)) {
        out.push({
          key: `ch_${ch.slug}`,
          label: ch.title,
          sub: `Канал · @${ch.slug}`,
          kind: 'channel',
          icon: 'channel',
          run: () => onSelectChannel(ch.slug),
        });
      }
    }

    for (const a of actions) {
      if (!q || a.label.toLowerCase().includes(q) || a.sub.toLowerCase().includes(q)) {
        out.push({
          key: a.key,
          label: a.label,
          sub: a.sub,
          kind: 'action',
          icon: a.icon,
          run: a.run,
        });
      }
    }

    return out.slice(0, 20);
  }, [query, chats, channels, dark, onSelectChat, onSelectChannel, onOpenSaved, onToggleArchive, onOpenNewGroup, onToggleTheme, onNavigate]);

  if (!open) return null;

  const surface = dark ? 'bg-[#17212B] border-[#232E3C] text-[#F5F7FA]' : 'bg-white border-[#EAECEF] text-[#111]';

  function renderIcon(ic: string) {
    if (ic === 'banned') return <UserX className="h-4 w-4 text-red-400" />;
    if (ic === 'channel') return <Radio className="h-4 w-4 text-[#2AABEE]" />;
    if (ic === 'saved') return <Bookmark className="h-4 w-4 text-[#2AABEE]" />;
    if (ic === 'archive') return <Archive className="h-4 w-4 text-amber-400" />;
    if (ic === 'group') return <Plus className="h-4 w-4 text-emerald-400" />;
    if (ic === 'theme') return dark ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4 text-indigo-500" />;
    if (ic === 'settings') return <Settings className="h-4 w-4 text-[#8B9EB0]" />;
    if (ic === 'support') return <LifeBuoy className="h-4 w-4 text-sky-400" />;
    return <MessageSquare className="h-4 w-4 text-[#2AABEE]" />;
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center bg-black/65 px-4 pt-[12vh] backdrop-blur-xs" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-lg overflow-hidden rounded-2xl border shadow-2xl ${surface}`}
      >
        <div className="flex items-center gap-2.5 border-b border-white/10 px-4 py-3">
          <Search className="h-4 w-4 text-[#8A94A6]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx((i) => (items.length ? (i + 1) % items.length : 0));
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
              }
              if (e.key === 'Enter' && items[activeIdx]) {
                e.preventDefault();
                items[activeIdx].run();
                onClose();
              }
            }}
            placeholder="Поиск чатов, каналов и быстрых действий…"
            className="flex-1 bg-transparent text-sm focus:outline-none"
          />
          <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-[#8A94A6]">ESC</kbd>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-1.5">
          {items.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#8A94A6]">Ничего не найдено</div>
          ) : (
            items.map((it, idx) => (
              <button
                key={it.key}
                type="button"
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => {
                  it.run();
                  onClose();
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
                  idx === activeIdx
                    ? dark
                      ? 'bg-[#2B5278]/45'
                      : 'bg-[#EBF4FF]'
                    : 'hover:bg-white/[0.04]'
                } ${it.disabled ? 'opacity-60' : ''}`}
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/[0.06]">
                  {renderIcon(it.icon)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold">{it.label}</div>
                  <div className="truncate text-[11px] text-[#8A94A6]">{it.sub}</div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// 2. Album Composer Modal (2-10 Photos/Videos Collage Preview + Shared Caption)
// =============================================================================

export function AlbumComposerModal({
  files,
  dark,
  onCancel,
  onSend,
}: {
  files: File[];
  dark: boolean;
  onCancel: () => void;
  onSend: (selectedFiles: File[], caption: string) => void;
}) {
  const [items, setItems] = useState<Array<{ file: File; url: string }>>([]);
  const [caption, setCaption] = useState('');

  useEffect(() => {
    const mapped = files.slice(0, 10).map((file) => ({ file, url: URL.createObjectURL(file) }));
    setItems(mapped);
    return () => mapped.forEach((m) => URL.revokeObjectURL(m.url));
  }, [files]);

  const surface = dark ? 'bg-[#17212B] border-[#232E3C] text-[#F5F7FA]' : 'bg-white border-[#EAECEF] text-[#111]';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs" onClick={onCancel}>
      <div onClick={(e) => e.stopPropagation()} className={`flex max-h-[88vh] w-full max-w-lg flex-col rounded-2xl border p-4 shadow-2xl ${surface}`}>
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ImagePlus className="h-4 w-4 text-[#2AABEE]" />
            <h3 className="text-sm font-semibold">Альбом ({items.length})</h3>
          </div>
          <button type="button" onClick={onCancel} className="rounded-full p-1 text-[#8A94A6] hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid max-h-[46vh] grid-cols-3 gap-2 overflow-y-auto rounded-xl bg-black/40 p-2">
          {items.map((it, idx) => (
            <div key={it.url} className="group relative aspect-square overflow-hidden rounded-xl bg-black/60">
              {it.file.type.startsWith('video/') ? (
                <video src={it.url} className="h-full w-full object-cover" muted />
              ) : (
                <img src={it.url} alt="" className="h-full w-full object-cover" />
              )}
              <button
                type="button"
                onClick={() => {
                  const next = items.filter((_, i) => i !== idx);
                  if (next.length === 0) onCancel();
                  else setItems(next);
                }}
                className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white opacity-90 hover:bg-red-500"
                title="Убрать из альбома"
              >
                <X className="h-3 w-3" />
              </button>
              <span className="absolute bottom-1 left-1 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                {idx + 1}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-3 flex items-center gap-2">
          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && items.length > 0) {
                e.preventDefault();
                onSend(items.map((i) => i.file), caption.trim());
              }
            }}
            placeholder="Общая подпись к альбому…"
            className={`flex-1 rounded-xl border px-3 py-2 text-xs focus:outline-none ${
              dark ? 'border-white/10 bg-[#0D1017] text-white' : 'border-[#DCE1E6] bg-[#F4F6F9]'
            }`}
          />
          <button
            type="button"
            disabled={items.length === 0}
            onClick={() => onSend(items.map((i) => i.file), caption.trim())}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#0077FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0066DD] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Отправить ({items.length})</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// 3. Live Voice Room / Channel Stream Modal (LiveKit SFU)
// =============================================================================

export interface LiveRoomState {
  id: string;
  target_type: 'group' | 'channel';
  target_id: string;
  title: string;
  host: string;
  speakers: string;
  listeners: string;
  raised_hands: string;
  status: string;
}

function splitCsv(csv: string): string[] {
  return csv
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function LiveRoomModal({
  room,
  token,
  me,
  isGlobalAdmin,
  dark,
  onClose,
  onRoomUpdated,
  onEnded,
}: {
  room: LiveRoomState;
  token: string;
  me: string;
  isGlobalAdmin: boolean;
  dark: boolean;
  onClose: () => void;
  onRoomUpdated: (r: LiveRoomState) => void;
  onEnded: () => void;
}) {
  const lkRoomRef = useRef<Room | null>(null);
  const audioContainerRef = useRef<HTMLDivElement | null>(null);
  const [connected, setConnected] = useState(false);
  const [micEnabled, setMicEnabled] = useState(false);
  const [screenEnabled, setScreenEnabled] = useState(false);

  const speakers = splitCsv(room.speakers);
  const listeners = splitCsv(room.listeners);
  const hands = splitCsv(room.raised_hands);
  const isHost = room.host === me || isGlobalAdmin;
  const isSpeaker = speakers.includes(me) || room.host === me;
  const myHandRaised = hands.includes(me);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/live/join`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, room_id: room.id }),
        });
        const d = await res.json();
        if (cancelled || d.error) {
          if (d.error) toast.error(d.message || 'Не удалось подключиться к эфиру');
          return;
        }
        onRoomUpdated({
          id: d.id,
          target_type: d.target_type,
          target_id: d.target_id,
          title: d.title,
          host: d.host,
          speakers: d.speakers || '',
          listeners: d.listeners || '',
          raised_hands: d.raised_hands || '',
          status: 'live',
        });

        if (d.livekit_url && d.sfu_token) {
          const lk = new Room();
          lkRoomRef.current = lk;
          lk.on(RoomEvent.TrackSubscribed, (track) => {
            if (track.kind === 'audio' || track.kind === 'video') {
              const el = track.attach();
              if (track.kind === 'video') {
                el.className = 'w-full max-h-56 rounded-xl bg-black object-contain mt-2';
              }
              audioContainerRef.current?.appendChild(el);
            }
          });
          lk.on(RoomEvent.TrackUnsubscribed, (track) => {
            track.detach().forEach((el) => el.remove());
          });
          await lk.connect(d.livekit_url, d.sfu_token);
          if (!cancelled) {
            setConnected(true);
            if (d.is_speaker === 'true') {
              try {
                await lk.localParticipant.setMicrophoneEnabled(true);
                setMicEnabled(true);
              } catch {
                setMicEnabled(false);
              }
            }
          }
        } else {
          setConnected(true);
        }
      } catch {
        toast.error('Ошибка подключения к голосовой комнате');
      }
    })();

    return () => {
      cancelled = true;
      try {
        lkRoomRef.current?.disconnect();
      } catch {
        // ignore
      }
      lkRoomRef.current = null;
      fetch(`${API_BASE}/api/live/leave`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, room_id: room.id }),
      }).catch(() => {});
    };
  }, [room.id]);

  async function toggleMic() {
    if (!isSpeaker) {
      toast.info('Поднимите руку, чтобы ведущий выдал вам слово');
      return;
    }
    const lk = lkRoomRef.current;
    if (!lk) {
      setMicEnabled((v) => !v);
      return;
    }
    try {
      const next = !micEnabled;
      await lk.localParticipant.setMicrophoneEnabled(next);
      setMicEnabled(next);
    } catch {
      toast.error('Нет доступа к микрофону');
    }
  }

  async function toggleScreen() {
    if (!isSpeaker || !lkRoomRef.current) return;
    try {
      const next = !screenEnabled;
      await lkRoomRef.current.localParticipant.setScreenShareEnabled(next);
      setScreenEnabled(next);
    } catch {
      toast.error('Не удалось переключить показ экрана');
    }
  }

  async function toggleHand() {
    const res = await fetch(`${API_BASE}/api/live/hand`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, room_id: room.id, raised: myHandRaised ? 'false' : 'true' }),
    });
    const d = await res.json();
    if (!d.error && d.id) onRoomUpdated(d);
  }

  async function setSpeakerRole(username: string, grant: boolean) {
    const res = await fetch(`${API_BASE}/api/live/speaker`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, room_id: room.id, username, grant: grant ? 'true' : 'false' }),
    });
    const d = await res.json();
    if (!d.error && d.id) {
      onRoomUpdated(d);
      toast.success(grant ? `@${username} получил слово` : `@${username} переведён в слушатели`);
    }
  }

  async function handleEndRoom() {
    await fetch(`${API_BASE}/api/live/end`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, room_id: room.id }),
    });
    onEnded();
    onClose();
  }

  const surface = dark ? 'bg-[#121A24] border-[#232E3C] text-[#F5F7FA]' : 'bg-white border-[#EAECEF] text-[#111]';

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className={`flex max-h-[88vh] w-full max-w-lg flex-col rounded-2xl border p-5 shadow-2xl ${surface}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />
            <div>
              <h3 className="text-sm font-semibold">{room.title}</h3>
              <p className="text-[11px] text-[#8A94A6]">
                {room.target_type === 'channel' ? 'Прямой эфир канала' : 'Голосовая комната'} · Ведущий @{room.host}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-1 text-[#8A94A6] hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div ref={audioContainerRef} />

        <div className="mt-4 flex-1 space-y-3 overflow-y-auto">
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8A94A6]">
              <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
              <span>Спикеры ({speakers.length})</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {speakers.map((u) => (
                <div
                  key={u}
                  className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs"
                >
                  <span className="font-semibold">@{u}</span>
                  {u === room.host && <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-300">Ведущий</span>}
                  {isHost && u !== room.host && (
                    <button
                      type="button"
                      onClick={() => void setSpeakerRole(u, false)}
                      className="text-[10px] text-amber-300 hover:underline"
                    >
                      Убрать
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {hands.length > 0 && (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                <Hand className="h-3.5 w-3.5" />
                <span>Подняли руку ({hands.length})</span>
              </div>
              <div className="space-y-1.5">
                {hands.map((u) => (
                  <div key={u} className="flex items-center justify-between rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-1.5 text-xs">
                    <span>✋ @{u}</span>
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => void setSpeakerRole(u, true)}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                      >
                        Дать слово
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8A94A6]">
              <Users className="h-3.5 w-3.5" />
              <span>Слушатели ({listeners.length})</span>
            </div>
            {listeners.length === 0 ? (
              <div className="text-xs text-[#8A94A6]">Пока нет других слушателей</div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {listeners.map((u) => (
                  <div key={u} className="flex items-center gap-1.5 rounded-xl bg-white/[0.06] px-2.5 py-1 text-xs">
                    <span>@{u}</span>
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => void setSpeakerRole(u, true)}
                        className="text-[10px] text-[#2AABEE] hover:underline"
                      >
                        +слово
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
          <div className="flex items-center gap-2">
            {isSpeaker ? (
              <>
                <button
                  type="button"
                  onClick={() => void toggleMic()}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white ${
                    micEnabled ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-white/15 hover:bg-white/25'
                  }`}
                >
                  {micEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                  <span>{micEnabled ? 'Микрофон вкл' : 'Микрофон выкл'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void toggleScreen()}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold ${
                    screenEnabled ? 'bg-[#0077FF] text-white' : 'bg-white/10 hover:bg-white/20'
                  }`}
                >
                  <ScreenShare className="h-4 w-4" />
                  <span>Экран</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void toggleHand()}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                  myHandRaised ? 'bg-amber-500 text-black' : 'bg-white/10 hover:bg-white/20'
                }`}
              >
                <Hand className="h-4 w-4" />
                <span>{myHandRaised ? 'Опустить руку' : 'Поднять руку'}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isHost && (
              <button
                type="button"
                onClick={() => void handleEndRoom()}
                className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-500"
              >
                <PhoneOff className="h-3.5 w-3.5" />
                <span>Завершить эфир</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-white/10 px-3 py-2 text-xs font-medium hover:bg-white/20"
            >
              Выйти
            </button>
          </div>
        </div>
        {!connected && <div className="mt-1 text-center text-[10px] text-[#8A94A6]">Подключение к LiveKit SFU…</div>}
      </div>
    </div>
  );
}

// =============================================================================
// 4. Saved Messages Reminders Modal
// =============================================================================

export interface SavedReminderItem {
  id: string;
  text: string;
  remind_at: string;
}

export function SavedRemindersModal({
  open,
  token,
  dark,
  onClose,
}: {
  open: boolean;
  token: string;
  dark: boolean;
  onClose: () => void;
}) {
  const [items, setItems] = useState<SavedReminderItem[]>([]);
  const [text, setText] = useState('');
  const [whenStr, setWhenStr] = useState('');
  const [saving, setSaving] = useState(false);

  async function refresh() {
    const res = await fetch(`${API_BASE}/api/chats/reminders/list`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    const d = await res.json();
    if (Array.isArray(d)) setItems(d);
  }

  useEffect(() => {
    if (open) {
      const def = new Date(Date.now() + 30 * 60000);
      const localIso = new Date(def.getTime() - def.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      setWhenStr(localIso);
      void refresh();
    }
  }, [open]);

  if (!open) return null;

  async function createReminder(customMs?: number) {
    const clean = text.trim();
    if (!clean) {
      toast.error('Введите текст напоминания');
      return;
    }
    const targetMs = customMs ?? new Date(whenStr).getTime();
    if (!Number.isFinite(targetMs) || targetMs <= Date.now()) {
      toast.error('Выберите время в будущем');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE}/api/chats/reminders/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, text: clean, remind_at: String(Math.round(targetMs)) }),
      });
      const d = await res.json();
      if (d.error) {
        toast.error(d.message || 'Не удалось создать напоминание');
      } else {
        setText('');
        toast.success('Напоминание запланировано');
        void refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  async function deleteReminder(id: string) {
    await fetch(`${API_BASE}/api/chats/reminders/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, id }),
    });
    setItems((prev) => prev.filter((x) => x.id !== id));
  }

  const surface = dark ? 'bg-[#17212B] border-[#232E3C] text-[#F5F7FA]' : 'bg-white border-[#EAECEF] text-[#111]';
  const inputCls = dark
    ? 'w-full rounded-xl border border-white/10 bg-[#0D1017] px-3 py-2 text-xs text-white'
    : 'w-full rounded-xl border border-[#DCE1E6] bg-[#F4F6F9] px-3 py-2 text-xs text-[#111]';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className={`w-full max-w-md rounded-2xl border p-5 shadow-2xl ${surface}`}>
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#2AABEE]" />
            <h3 className="text-sm font-semibold">Напоминания в «Избранном»</h3>
          </div>
          <button type="button" onClick={onClose} className="text-[#8A94A6] hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="О чём напомнить?"
            className={inputCls}
          />
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {[
              ['Через 15 мин', 15 * 60000],
              ['Через 1 час', 60 * 60000],
              ['Через 3 часа', 180 * 60000],
              ['Завтра', 24 * 60 * 60000],
            ].map(([lbl, delta]) => (
              <button
                key={lbl as string}
                type="button"
                disabled={saving}
                onClick={() => void createReminder(Date.now() + (delta as number))}
                className="rounded-lg bg-white/[0.08] px-2.5 py-1 hover:bg-[#0077FF]/30"
              >
                {lbl as string}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="datetime-local"
              value={whenStr}
              onChange={(e) => setWhenStr(e.target.value)}
              className={inputCls}
            />
            <button
              type="button"
              disabled={saving}
              onClick={() => void createReminder()}
              className="shrink-0 rounded-xl bg-[#0077FF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0066DD] disabled:opacity-50"
            >
              Создать
            </button>
          </div>
        </div>

        <div className="mt-4 border-t border-white/10 pt-3">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#8A94A6]">
            Активные напоминания ({items.length})
          </div>
          {items.length === 0 ? (
            <div className="py-4 text-center text-xs text-[#8A94A6]">Нет запланированных напоминаний</div>
          ) : (
            <div className="max-h-48 space-y-1.5 overflow-y-auto">
              {items.map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.05] px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{r.text}</div>
                    <div className="flex items-center gap-1 text-[10px] text-[#8A94A6]">
                      <Clock className="h-3 w-3" />
                      <span>{new Date(Number(r.remind_at)).toLocaleString('ru-RU')}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteReminder(r.id)}
                    className="rounded-lg p-1 text-red-400 hover:bg-red-500/15"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
