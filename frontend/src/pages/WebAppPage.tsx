import { useEffect, useRef, useState, FormEvent } from 'react';
import {
  MessageCircle,
  Megaphone,
  Phone,
  Users,
  Search,
  Plus,
  Send,
  Sun,
  Moon,
  Settings,
  Headphones,
  Hash,
  Bookmark,
  CheckCheck,
  Mic,
  MicOff,
  Video,
  VideoOff,
  ScreenShare,
  PhoneOff,
  UserPlus,
  Check,
  ArrowLeft,
  X,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { VondicLogo } from '../components/VondicLogo';
import { getActiveAccount } from '../lib/accounts';

const API_BASE = 'http://127.0.0.1:8080';
const WS_URL = 'ws://127.0.0.1:8081/';

interface WebAppPageProps {
  onNavigate: (path: string) => void;
}

interface ChatItem {
  id: string;
  title: string;
  is_group: string;
}

interface ChannelItem {
  slug: string;
  title: string;
  subscribers: string;
}

interface MessageItem {
  id: string;
  chat_id: string;
  author: string;
  text: string;
  ts: string;
}

interface CallItem {
  id: string;
  title: string;
  codec: string;
  participants: string;
}

interface FriendItem {
  id: string;
  user_name: string;
  friend_name: string;
  status: string;
}

function fmtTime(ts: string): string {
  const n = Number(ts);
  if (!n) return '';
  const d = new Date(n);
  return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

export function WebAppPage({ onNavigate }: WebAppPageProps) {
  const active = getActiveAccount();
  const [dark, setDark] = useState(() => localStorage.getItem('vondic_theme') !== 'light');
  const [section, setSection] = useState<'chats' | 'channels' | 'calls' | 'friends'>('chats');
  const [folder, setFolder] = useState<'all' | 'direct' | 'groups'>('all');
  const [searchQ, setSearchQ] = useState('');

  const [chats, setChats] = useState<ChatItem[]>([]);
  const [channels, setChannels] = useState<ChannelItem[]>([]);
  const [calls, setCalls] = useState<CallItem[]>([]);
  const [friends, setFriends] = useState<FriendItem[]>([]);

  const [selectedChat, setSelectedChat] = useState<ChatItem | null>(null);
  const [selectedChannel, setSelectedChannel] = useState<ChannelItem | null>(null);
  const [activeCall, setActiveCall] = useState<CallItem | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(true);

  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [channelPosts, setChannelPosts] = useState<{ id: string; author: string; text: string; views?: string }[]>([]);
  const [inputText, setInputText] = useState('');

  // Create Modal
  const [createModal, setCreateModal] = useState<'chat' | 'channel' | 'call' | 'friend' | null>(null);
  const [modalValue, setModalValue] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    localStorage.setItem('vondic_theme', next ? 'dark' : 'light');
  }

  // Load initial data
  useEffect(() => {
    if (!active) return;
    fetch(`${API_BASE}/api/chats?token=${encodeURIComponent(active.token)}`)
      .then((r) => r.json())
      .then((d) => Array.isArray(d) && setChats(d))
      .catch(() => {});

    fetch(`${API_BASE}/api/channels`)
      .then((r) => r.json())
      .then((d) => Array.isArray(d) && setChannels(d))
      .catch(() => {});

    fetch(`${API_BASE}/api/calls`)
      .then((r) => r.json())
      .then((d) => Array.isArray(d) && setCalls(d))
      .catch(() => {});

    fetch(`${API_BASE}/api/friends?token=${encodeURIComponent(active.token)}`)
      .then((r) => r.json())
      .then((d) => Array.isArray(d) && setFriends(d))
      .catch(() => {});
  }, [active?.token]);

  // Real-time WebSocket
  useEffect(() => {
    if (!active) return;
    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;
    ws.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(ev.data);
        if (parsed.event === 'message.new' && parsed.data) {
          setMessages((prev) =>
            prev.some((m) => m.id === parsed.data.id) ? prev : [...prev, parsed.data]
          );
        }
        if (parsed.event === 'call.created' && parsed.data) {
          setCalls((prev) =>
            prev.some((c) => c.id === parsed.data.id) ? prev : [parsed.data, ...prev]
          );
        }
      } catch {
        // ignore
      }
    };
    return () => ws.close();
  }, [active?.token]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    if (!selectedChat) return;
    fetch(`${API_BASE}/api/chats/messages?chat_id=${encodeURIComponent(selectedChat.id)}`)
      .then((r) => r.json())
      .then((d) => Array.isArray(d) && setMessages(d))
      .catch(() => {});
  }, [selectedChat?.id]);

  useEffect(() => {
    if (!selectedChannel) return;
    fetch(`${API_BASE}/api/channels/posts?slug=${encodeURIComponent(selectedChannel.slug)}`)
      .then((r) => r.json())
      .then((d) => Array.isArray(d) && setChannelPosts(d))
      .catch(() => {});
  }, [selectedChannel?.slug]);

  async function handleModalSubmit(e: FormEvent) {
    e.preventDefault();
    if (!active || !modalValue.trim()) return;
    const val = modalValue.trim();

    if (createModal === 'chat') {
      const res = await fetch(`${API_BASE}/api/chats`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active.token, title: val, is_group: 'true' }),
      });
      const data = await res.json();
      if (data.id) {
        setChats((prev) => [data, ...prev]);
        setSelectedChat(data);
        toast.success(`Чат «${data.title}» создан`);
      }
    } else if (createModal === 'channel') {
      const slug = val.toLowerCase().replace(/[^a-z0-9]+/gi, '_') + '_' + Math.floor(Math.random() * 999);
      const res = await fetch(`${API_BASE}/api/channels`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active.token, slug, title: val, description: '' }),
      });
      const data = await res.json();
      if (data.slug) {
        setChannels((prev) => [data, ...prev]);
        setSelectedChannel(data);
        toast.success(`Канал «${data.title}» создан`);
      }
    } else if (createModal === 'call') {
      const res = await fetch(`${API_BASE}/api/calls/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active.token, title: val }),
      });
      const data = await res.json();
      if (data.id) {
        setCalls((prev) => [data, ...prev]);
        setActiveCall(data);
        toast.success(`Комната «${data.title}» запущена`);
      }
    } else if (createModal === 'friend') {
      const res = await fetch(`${API_BASE}/api/friends/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active.token, friend_username: val }),
      });
      const data = await res.json();
      if (data.error) {
        toast.error(data.message || 'Ошибка');
      } else {
        toast.success(`Заявка отправлена @${val}`);
        setFriends((prev) => [
          { id: data.id, user_name: active.username, friend_name: val, status: 'pending' },
          ...prev,
        ]);
      }
    }

    setModalValue('');
    setCreateModal(null);
  }

  async function handleAcceptFriend(requestId: string) {
    if (!active) return;
    await fetch(`${API_BASE}/api/friends/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, request_id: requestId }),
    });
    setFriends((prev) => prev.map((f) => (f.id === requestId ? { ...f, status: 'accepted' } : f)));
    toast.success('Заявка в друзья принята');
  }

  async function handleJoinCall(room: CallItem) {
    if (!active) return;
    await fetch(`${API_BASE}/api/calls/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, room_id: room.id }),
    });
    setActiveCall(room);
  }

  async function handleLeaveCall() {
    if (!active || !activeCall) return;
    await fetch(`${API_BASE}/api/calls/leave`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, room_id: activeCall.id }),
    });
    setActiveCall(null);
  }

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    if (!active || !inputText.trim()) return;
    const text = inputText.trim();
    setInputText('');

    if (section === 'chats' && selectedChat) {
      const res = await fetch(`${API_BASE}/api/chats/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active.token, chat_id: selectedChat.id, text }),
      });
      const data = await res.json();
      if (data.id) {
        setMessages((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data]));
      }
    } else if (section === 'channels' && selectedChannel) {
      const res = await fetch(`${API_BASE}/api/channels/posts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active.token, slug: selectedChannel.slug, text }),
      });
      const data = await res.json();
      if (data.id) {
        setChannelPosts((prev) => [data, ...prev]);
      }
    }
  }

  if (!active) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#000000] p-6 text-white">
        <VondicLogo size={54} />
        <h1 className="mt-4 text-xl font-bold">Vondic Web</h1>
        <p className="mt-1.5 text-sm text-[#828282]">Войдите или создайте аккаунт</p>
        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="btn-tactile rounded-xl bg-[#0077FF] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#1985FF]"
          >
            Войти
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/register')}
            className="btn-tactile rounded-xl bg-[#4BB34B] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#52C452]"
          >
            Регистрация
          </button>
        </div>
      </div>
    );
  }

  const bgMain = dark ? 'bg-[#0E1117] text-[#E1E3E6]' : 'bg-[#E6EBEE] text-[#000000]';
  const bgSurface = dark ? 'bg-[#17191E] border-[#262932]' : 'bg-[#FFFFFF] border-[#DCE1E6]';
  const bgItem = dark ? 'hover:bg-[#22252D]' : 'hover:bg-[#F2F4F7]';
  const bgInput = dark ? 'bg-[#22252D] text-white placeholder-[#7C8594]' : 'bg-[#F2F4F7] text-black placeholder-[#6B7685]';
  const muted = dark ? 'text-[#7C8594]' : 'text-[#6B7685]';

  const hasDetailOpen = Boolean(selectedChat || selectedChannel || activeCall);

  const filteredChats = chats.filter((c) => {
    if (!c.title.toLowerCase().includes(searchQ.toLowerCase())) return false;
    if (folder === 'groups') return c.is_group === 't' || c.is_group === 'true';
    if (folder === 'direct') return c.is_group === 'f' || c.is_group === 'false';
    return true;
  });

  return (
    <div className={`flex h-screen overflow-hidden ${bgMain}`}>
      <Toaster theme={dark ? 'dark' : 'light'} position="bottom-right" />

      {/* 1. Desktop Slim Rail */}
      <aside className={`hidden w-16 flex-col items-center justify-between border-r py-3 md:flex ${bgSurface}`}>
        <div className="flex flex-col items-center gap-3">
          <VondicLogo size={34} />
          <nav className="mt-3 flex flex-col gap-1.5">
            {(
              [
                ['chats', MessageCircle, 'Чаты'],
                ['channels', Megaphone, 'Каналы'],
                ['calls', Phone, 'Звонки'],
                ['friends', Users, 'Друзья'],
              ] as const
            ).map(([key, Icon, label]) => (
              <button
                key={key}
                type="button"
                title={label}
                onClick={() => setSection(key)}
                className={`btn-tactile flex h-11 w-11 items-center justify-center rounded-xl ${
                  section === key ? 'bg-[#0077FF] text-white' : `${muted} ${bgItem}`
                }`}
              >
                <Icon className="h-5 w-5" />
              </button>
            ))}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            title="Сменить тему"
            className={`btn-tactile flex h-10 w-10 items-center justify-center rounded-xl ${muted} ${bgItem}`}
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/setup')}
            title="Настройки"
            className={`btn-tactile flex h-10 w-10 items-center justify-center rounded-xl ${muted} ${bgItem}`}
          >
            <Settings className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            title={`@${active.username}`}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0077FF] text-xs font-bold text-white"
          >
            {active.username[0]?.toUpperCase()}
          </button>
        </div>
      </aside>

      {/* 2. Sidebar List (Telegram-style Stories + Folders + List) */}
      <section
        className={`${
          hasDetailOpen ? 'hidden md:flex' : 'flex'
        } w-full flex-col border-r md:w-80 ${bgSurface}`}
      >
        <div className="flex items-center justify-between px-4 py-3">
          <h2 className="text-base font-bold">
            {section === 'chats' && 'Чаты'}
            {section === 'channels' && 'Каналы'}
            {section === 'calls' && 'Звонки HD'}
            {section === 'friends' && 'Контакты'}
          </h2>
          <button
            type="button"
            onClick={() =>
              setCreateModal(
                section === 'chats'
                  ? 'chat'
                  : section === 'channels'
                    ? 'channel'
                    : section === 'calls'
                      ? 'call'
                      : 'friend'
              )
            }
            className="btn-tactile flex h-8 w-8 items-center justify-center rounded-full bg-[#0077FF] text-white hover:bg-[#1985FF]"
          >
            {section === 'friends' ? <UserPlus className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          </button>
        </div>

        {/* Stories / Live Ring Strip (Telegram-style) */}
        {section === 'chats' && (
          <div className="flex gap-3 overflow-x-auto px-4 pb-3">
            <div className="flex shrink-0 flex-col items-center gap-1">
              <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-dashed border-[#0077FF]/60 bg-[#0077FF]/10 text-xs font-bold text-[#0077FF]">
                {active.username[0]?.toUpperCase()}
              </div>
              <span className={`text-[10px] ${muted}`}>Моя</span>
            </div>
            {calls.slice(0, 4).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setSection('calls');
                  handleJoinCall(c);
                }}
                className="flex shrink-0 flex-col items-center gap-1"
              >
                <div className="rounded-full bg-gradient-to-tr from-[#4BB34B] to-[#0077FF] p-[2px]">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#17191E] text-xs font-bold text-white">
                    <Headphones className="h-4 w-4 text-[#4BB34B]" />
                  </div>
                </div>
                <span className={`max-w-[52px] truncate text-[10px] ${muted}`}>{c.title}</span>
              </button>
            ))}
          </div>
        )}

        {/* Search */}
        <div className="px-3 pb-2.5">
          <div className={`flex items-center gap-2 rounded-full px-3.5 py-2 ${bgInput}`}>
            <Search className={`h-4 w-4 ${muted}`} />
            <input
              type="text"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Поиск..."
              className="w-full bg-transparent text-xs focus:outline-none"
            />
          </div>
        </div>

        {/* Telegram Folder Tabs */}
        {section === 'chats' && (
          <div className="flex gap-1 px-3 pb-2">
            {(
              [
                ['all', 'Все'],
                ['direct', 'Личные'],
                ['groups', 'Группы'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFolder(k)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  folder === k ? 'bg-[#0077FF] text-white' : `${muted} ${bgItem}`
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {/* List Items */}
        <div className="flex-1 overflow-y-auto px-2 pb-20 md:pb-3 space-y-0.5">
          {section === 'chats' && (
            <>
              {/* Saved Messages Pinned */}
              <button
                type="button"
                onClick={() =>
                  setSelectedChat({ id: `saved_${active.username}`, title: 'Избранное', is_group: 'false' })
                }
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${
                  selectedChat?.id === `saved_${active.username}` ? 'bg-[#0077FF]/15' : bgItem
                }`}
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0077FF] text-white">
                  <Bookmark className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">Избранное</div>
                  <div className={`truncate text-xs ${muted}`}>Сохранённые заметки</div>
                </div>
              </button>

              {filteredChats.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedChat(c)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${
                    selectedChat?.id === c.id ? 'bg-[#0077FF]/15' : bgItem
                  }`}
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0077FF]/20 text-sm font-bold text-[#0077FF]">
                    {c.title[0]?.toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{c.title}</div>
                    <div className={`truncate text-xs ${muted}`}>
                      {c.is_group === 't' || c.is_group === 'true' ? 'Групповой чат' : 'Личный чат'}
                    </div>
                  </div>
                </button>
              ))}
            </>
          )}

          {section === 'channels' &&
            channels.map((ch) => (
              <button
                key={ch.slug}
                type="button"
                onClick={() => setSelectedChannel(ch)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${
                  selectedChannel?.slug === ch.slug ? 'bg-[#0077FF]/15' : bgItem
                }`}
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0077FF]/20 text-[#0077FF]">
                  <Hash className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{ch.title}</div>
                  <div className={`text-xs ${muted}`}>{ch.subscribers} подписчиков</div>
                </div>
              </button>
            ))}

          {section === 'calls' &&
            calls.map((room) => (
              <button
                key={room.id}
                type="button"
                onClick={() => handleJoinCall(room)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left ${
                  activeCall?.id === room.id ? 'bg-[#4BB34B]/15' : bgItem
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#4BB34B]/15 text-[#4BB34B]">
                    <Headphones className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold">{room.title}</div>
                    <div className={`text-xs ${muted}`}>
                      {room.codec} · {room.participants} уч.
                    </div>
                  </div>
                </div>
                <span className="rounded-lg bg-[#4BB34B] px-2.5 py-1 text-[11px] font-semibold text-white">
                  Войти
                </span>
              </button>
            ))}

          {section === 'friends' &&
            friends.map((f) => {
              const other = f.user_name === active.username ? f.friend_name : f.user_name;
              const incoming = f.friend_name === active.username && f.status === 'pending';
              return (
                <div
                  key={f.id}
                  className={`flex items-center justify-between rounded-xl px-3 py-2.5 ${bgItem}`}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0077FF]/20 text-xs font-bold text-[#0077FF]">
                      {other[0]?.toUpperCase()}
                    </div>
                    <div>
                      <div className="text-sm font-semibold">@{other}</div>
                      <div className={`text-xs ${muted}`}>
                        {f.status === 'accepted' ? 'В друзьях' : incoming ? 'Входящая заявка' : 'Ожидает ответа'}
                      </div>
                    </div>
                  </div>
                  {incoming && (
                    <button
                      type="button"
                      onClick={() => handleAcceptFriend(f.id)}
                      className="btn-tactile flex h-8 w-8 items-center justify-center rounded-lg bg-[#4BB34B] text-white"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                  )}
                </div>
              );
            })}
        </div>

        {/* Mobile Floating Glass Bottom Bar (Telegram iOS style) */}
        <div className="fixed inset-x-4 bottom-4 z-30 flex items-center justify-around rounded-full border border-white/10 bg-[#17191E]/90 px-2 py-2 shadow-2xl backdrop-blur-md md:hidden">
          {(
            [
              ['friends', Users, 'Контакты'],
              ['calls', Phone, 'Звонки'],
              ['chats', MessageCircle, 'Чаты'],
              ['channels', Megaphone, 'Каналы'],
            ] as const
          ).map(([key, Icon, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setSection(key);
                setSelectedChat(null);
                setSelectedChannel(null);
                setActiveCall(null);
              }}
              className={`flex flex-col items-center gap-0.5 rounded-full px-3 py-1 text-[10px] ${
                section === key ? 'bg-[#0077FF]/20 text-[#3390EC]' : 'text-[#8E9299]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* 3. Main Content Area */}
      <main className={`${hasDetailOpen ? 'flex' : 'hidden md:flex'} flex-1 flex-col`}>
        {activeCall ? (
          <div className="flex flex-1 flex-col justify-between p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveCall(null)}
                  className="rounded-lg p-1.5 md:hidden"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <div>
                  <h3 className="text-base font-bold">{activeCall.title}</h3>
                  <div className="flex items-center gap-1.5 text-xs text-[#4BB34B]">
                    <span className="h-2 w-2 rounded-full bg-[#4BB34B]" />
                    <span>HD · 48 kHz Opus · Шумоподавление</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="my-auto grid max-w-2xl mx-auto w-full grid-cols-2 gap-4">
              <div className={`flex flex-col items-center justify-center rounded-2xl border p-8 ${bgSurface}`}>
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#0077FF] text-xl font-bold text-white ring-4 ring-[#4BB34B]/40">
                  {active.username[0]?.toUpperCase()}
                </div>
                <div className="mt-3 text-sm font-semibold">@{active.username} (Вы)</div>
                <div className={`text-xs ${muted}`}>{micMuted ? 'Микрофон выкл.' : 'Говорит...'}</div>
              </div>
              <div className={`flex flex-col items-center justify-center rounded-2xl border border-dashed p-8 ${bgSurface}`}>
                <Headphones className={`h-8 w-8 ${muted}`} />
                <div className={`mt-2 text-xs ${muted}`}>Ожидание участников...</div>
              </div>
            </div>

            <div className="mx-auto flex items-center gap-3 rounded-2xl border border-white/10 bg-[#17191E] p-2.5 shadow-xl">
              <button
                type="button"
                onClick={() => setMicMuted((v) => !v)}
                className={`btn-tactile rounded-xl p-3 ${micMuted ? 'bg-red-500/20 text-red-400' : 'bg-white/10 text-white'}`}
              >
                {micMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </button>
              <button
                type="button"
                onClick={() => setCamOff((v) => !v)}
                className={`btn-tactile rounded-xl p-3 ${camOff ? 'bg-white/10 text-white' : 'bg-[#0077FF] text-white'}`}
              >
                {camOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
              </button>
              <button
                type="button"
                onClick={() => toast.info('Демонстрация экрана 60 FPS готова к подключению WebRTC')}
                className="btn-tactile rounded-xl bg-white/10 p-3 text-white"
              >
                <ScreenShare className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={handleLeaveCall}
                className="btn-tactile rounded-xl bg-red-500 p-3 text-white hover:bg-red-600"
              >
                <PhoneOff className="h-5 w-5" />
              </button>
            </div>
          </div>
        ) : section === 'chats' && selectedChat ? (
          <>
            <header className={`flex h-14 items-center justify-between border-b px-4 ${bgSurface}`}>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedChat(null)}
                  className="rounded-lg p-1.5 md:hidden"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0077FF] text-xs font-bold text-white">
                  {selectedChat.title[0]?.toUpperCase()}
                </div>
                <div>
                  <div className="text-sm font-semibold">{selectedChat.title}</div>
                  <div className="text-[11px] text-[#4BB34B]">в сети · WebSocket</div>
                </div>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-2">
              {messages.map((m) => {
                const mine = m.author === active.username;
                return (
                  <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-md rounded-2xl px-3.5 py-2 text-sm shadow-sm ${
                        mine
                          ? 'bg-[#0077FF] text-white rounded-br-md'
                          : dark
                            ? 'bg-[#17191E] border border-[#262932] rounded-bl-md'
                            : 'bg-white border border-[#DCE1E6] rounded-bl-md'
                      }`}
                    >
                      {!mine && (
                        <div className="mb-0.5 text-[11px] font-semibold text-[#3390EC]">@{m.author}</div>
                      )}
                      <div className="flex items-end gap-2">
                        <span className="break-words">{m.text}</span>
                        <span className={`inline-flex shrink-0 items-center gap-0.5 text-[10px] ${mine ? 'text-white/75' : muted}`}>
                          {fmtTime(m.ts)}
                          {mine && <CheckCheck className="h-3 w-3" />}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>

            <form onSubmit={handleSend} className={`flex items-center gap-2 border-t p-3 ${bgSurface}`}>
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Сообщение..."
                className={`flex-1 rounded-full px-4 py-2.5 text-sm focus:outline-none ${bgInput}`}
              />
              <button
                type="submit"
                className="btn-tactile flex h-10 w-10 items-center justify-center rounded-full bg-[#0077FF] text-white hover:bg-[#1985FF]"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </>
        ) : section === 'channels' && selectedChannel ? (
          <>
            <header className={`flex h-14 items-center justify-between border-b px-4 ${bgSurface}`}>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedChannel(null)}
                  className="rounded-lg p-1.5 md:hidden"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <div>
                  <div className="text-sm font-semibold">{selectedChannel.title}</div>
                  <div className={`text-[11px] ${muted}`}>{selectedChannel.subscribers} подписчиков</div>
                </div>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {channelPosts.map((p) => (
                <div key={p.id} className={`max-w-2xl rounded-2xl border p-4 shadow-sm ${bgSurface}`}>
                  <div className="mb-1 text-xs font-semibold text-[#0077FF]">{selectedChannel.title}</div>
                  <p className="text-sm leading-relaxed">{p.text}</p>
                </div>
              ))}
            </div>

            <form onSubmit={handleSend} className={`flex items-center gap-2 border-t p-3 ${bgSurface}`}>
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Опубликовать пост..."
                className={`flex-1 rounded-full px-4 py-2.5 text-sm focus:outline-none ${bgInput}`}
              />
              <button
                type="submit"
                className="btn-tactile flex h-10 w-10 items-center justify-center rounded-full bg-[#0077FF] text-white hover:bg-[#1985FF]"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
            <VondicLogo size={52} />
            <h3 className="mt-4 text-base font-semibold">Выберите чат, канал или звонок</h3>
            <p className={`mt-1 text-xs ${muted}`}>
              Нажмите «+» в списке слева, чтобы создать новый диалог.
            </p>
          </div>
        )}
      </main>

      {/* Clean Create Modal (replaces window.prompt) */}
      {createModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setCreateModal(null)}
        >
          <form
            onSubmit={handleModalSubmit}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm rounded-2xl border p-5 shadow-2xl ${bgSurface}`}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold">
                {createModal === 'chat' && 'Новый чат'}
                {createModal === 'channel' && 'Новый канал'}
                {createModal === 'call' && 'Новая голосовая комната'}
                {createModal === 'friend' && 'Добавить в друзья'}
              </h3>
              <button type="button" onClick={() => setCreateModal(null)} className={muted}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              required
              value={modalValue}
              onChange={(e) => setModalValue(e.target.value)}
              placeholder={
                createModal === 'friend' ? 'Имя пользователя (@username)' : 'Введите название...'
              }
              className={`w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none ${bgInput}`}
            />
            <button
              type="submit"
              className="btn-tactile mt-4 w-full rounded-xl bg-[#0077FF] py-2.5 text-sm font-medium text-white hover:bg-[#1985FF]"
            >
              Создать
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
