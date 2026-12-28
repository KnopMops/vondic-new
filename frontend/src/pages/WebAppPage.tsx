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

export function WebAppPage({ onNavigate }: WebAppPageProps) {
  const active = getActiveAccount();
  const [dark, setDark] = useState(() => localStorage.getItem('vondic_theme') !== 'light');
  const [section, setSection] = useState<'chats' | 'channels' | 'calls' | 'friends'>('chats');
  const [searchQ, setSearchQ] = useState('');

  const [chats, setChats] = useState<ChatItem[]>([]);
  const [channels, setChannels] = useState<ChannelItem[]>([]);
  const [calls, setCalls] = useState<CallItem[]>([]);

  const [selectedChat, setSelectedChat] = useState<ChatItem | null>(null);
  const [selectedChannel, setSelectedChannel] = useState<ChannelItem | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [channelPosts, setChannelPosts] = useState<{ id: string; author: string; text: string }[]>([]);
  const [inputText, setInputText] = useState('');

  const wsRef = useRef<WebSocket | null>(null);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    localStorage.setItem('vondic_theme', next ? 'dark' : 'light');
  }

  // Load initial lists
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
  }, [active?.token]);

  // Real-time WebSocket connection
  useEffect(() => {
    if (!active) return;
    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;
    ws.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(ev.data);
        if (parsed.event === 'message.new' && parsed.data) {
          setMessages((prev) => {
            if (prev.some((m) => m.id === parsed.data.id)) return prev;
            return [...prev, parsed.data];
          });
        }
      } catch {
        // ignore non-JSON frames
      }
    };
    return () => {
      ws.close();
    };
  }, [active?.token]);

  // Load messages when chat changes
  useEffect(() => {
    if (!selectedChat) return;
    fetch(`${API_BASE}/api/chats/messages?chat_id=${encodeURIComponent(selectedChat.id)}`)
      .then((r) => r.json())
      .then((d) => Array.isArray(d) && setMessages(d))
      .catch(() => {});
  }, [selectedChat?.id]);

  // Load posts when channel changes
  useEffect(() => {
    if (!selectedChannel) return;
    fetch(`${API_BASE}/api/channels/posts?slug=${encodeURIComponent(selectedChannel.slug)}`)
      .then((r) => r.json())
      .then((d) => Array.isArray(d) && setChannelPosts(d))
      .catch(() => {});
  }, [selectedChannel?.slug]);

  async function handleCreateChat() {
    if (!active) return;
    const title = window.prompt('Название нового чата:');
    if (!title?.trim()) return;
    const res = await fetch(`${API_BASE}/api/chats`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, title: title.trim(), is_group: 'true' }),
    });
    const data = await res.json();
    if (data.id) {
      setChats((prev) => [data, ...prev]);
      setSelectedChat(data);
      toast.success(`Чат «${data.title}» создан`);
    }
  }

  async function handleCreateChannel() {
    if (!active) return;
    const title = window.prompt('Название нового канала:');
    if (!title?.trim()) return;
    const slug = title.trim().toLowerCase().replace(/[^a-z0-9а-яё]+/gi, '_') + '_' + Math.floor(Math.random() * 999);
    const res = await fetch(`${API_BASE}/api/channels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, slug, title: title.trim(), description: '' }),
    });
    const data = await res.json();
    if (data.slug) {
      setChannels((prev) => [data, ...prev]);
      setSelectedChannel(data);
      toast.success(`Канал «${data.title}» создан`);
    }
  }

  async function handleCreateCall() {
    if (!active) return;
    const title = window.prompt('Название голосовой комнаты:', 'Созвон команды');
    if (!title?.trim()) return;
    const res = await fetch(`${API_BASE}/api/calls/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, title: title.trim() }),
    });
    const data = await res.json();
    if (data.id) {
      setCalls((prev) => [data, ...prev]);
      toast.success(`Комната «${data.title}» (48 kHz Opus) создана`);
    }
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
        <VondicLogo size={52} />
        <h1 className="mt-4 text-xl font-bold">Добро пожаловать в Vondic Web</h1>
        <p className="mt-1.5 text-sm text-[#828282]">Войдите или создайте аккаунт, чтобы открыть чаты и каналы</p>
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

  const bgMain = dark ? 'bg-[#000000] text-[#E1E3E6]' : 'bg-[#EDEEF0] text-[#000000]';
  const bgSurface = dark ? 'bg-[#19191A] border-[#2C2D2E]' : 'bg-[#FFFFFF] border-[#DCE1E6]';
  const bgItem = dark ? 'hover:bg-[#232325]' : 'hover:bg-[#F2F3F5]';
  const bgInput = dark ? 'bg-[#232325] text-white placeholder-[#828282]' : 'bg-[#F2F3F5] text-black placeholder-[#626D7A]';
  const muted = dark ? 'text-[#828282]' : 'text-[#626D7A]';

  return (
    <div className={`flex h-screen overflow-hidden ${bgMain}`}>
      <Toaster theme={dark ? 'dark' : 'light'} position="bottom-right" />

      {/* 1. Far-left VK-style Navigation Rail */}
      <aside className={`flex w-16 flex-col items-center justify-between border-r py-3 ${bgSurface}`}>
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
            title="Настройки профиля"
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

      {/* 2. Middle-left List Sidebar */}
      <section className={`flex w-72 flex-col border-r ${bgSurface}`}>
        <div className="flex items-center justify-between px-4 py-3.5">
          <h2 className="text-base font-bold">
            {section === 'chats' && 'Чаты'}
            {section === 'channels' && 'Каналы'}
            {section === 'calls' && 'Звонки HD'}
            {section === 'friends' && 'Друзья'}
          </h2>
          <button
            type="button"
            onClick={
              section === 'chats'
                ? handleCreateChat
                : section === 'channels'
                  ? handleCreateChannel
                  : handleCreateCall
            }
            className="btn-tactile flex h-8 w-8 items-center justify-center rounded-lg bg-[#0077FF] text-white hover:bg-[#1985FF]"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <div className="px-3 pb-3">
          <div className={`flex items-center gap-2 rounded-xl px-3 py-2 ${bgInput}`}>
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

        <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-1">
          {section === 'chats' &&
            chats
              .filter((c) => c.title.toLowerCase().includes(searchQ.toLowerCase()))
              .map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedChat(c)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${
                    selectedChat?.id === c.id ? 'bg-[#0077FF]/15 text-[#0077FF]' : bgItem
                  }`}
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0077FF]/20 text-xs font-bold text-[#0077FF]">
                    {c.title[0]?.toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold">{c.title}</div>
                    <div className={`truncate text-[11px] ${muted}`}>Нажмите, чтобы открыть</div>
                  </div>
                </button>
              ))}

          {section === 'channels' &&
            channels
              .filter((ch) => ch.title.toLowerCase().includes(searchQ.toLowerCase()))
              .map((ch) => (
                <button
                  key={ch.slug}
                  type="button"
                  onClick={() => setSelectedChannel(ch)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${
                    selectedChannel?.slug === ch.slug ? 'bg-[#0077FF]/15 text-[#0077FF]' : bgItem
                  }`}
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0077FF]/20 text-[#0077FF]">
                    <Hash className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold">{ch.title}</div>
                    <div className={`text-[11px] ${muted}`}>{ch.subscribers} подписчиков</div>
                  </div>
                </button>
              ))}

          {section === 'calls' &&
            calls.map((room) => (
              <div
                key={room.id}
                className={`flex items-center justify-between rounded-xl px-3 py-2.5 ${bgItem}`}
              >
                <div className="flex items-center gap-2.5">
                  <Headphones className="h-4 w-4 text-[#4BB34B]" />
                  <div>
                    <div className="text-xs font-semibold">{room.title}</div>
                    <div className={`text-[11px] ${muted}`}>
                      {room.codec} · {room.participants} уч.
                    </div>
                  </div>
                </div>
              </div>
            ))}
        </div>
      </section>

      {/* 3. Main Chat / Channel Workspace */}
      <main className="flex flex-1 flex-col">
        {section === 'chats' && selectedChat ? (
          <>
            <header className={`flex h-14 items-center justify-between border-b px-5 ${bgSurface}`}>
              <div>
                <div className="text-sm font-semibold">{selectedChat.title}</div>
                <div className="text-[11px] text-[#4BB34B]">WebSocket подключён</div>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
              {messages.map((m) => {
                const mine = m.author === active.username;
                return (
                  <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-md rounded-2xl px-3.5 py-2 text-sm ${
                        mine
                          ? 'bg-[#0077FF] text-white'
                          : dark
                            ? 'bg-[#19191A] border border-[#2C2D2E]'
                            : 'bg-white border border-[#DCE1E6]'
                      }`}
                    >
                      {!mine && <div className="mb-0.5 text-[11px] font-semibold text-[#0077FF]">@{m.author}</div>}
                      <div>{m.text}</div>
                    </div>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleSend} className={`flex items-center gap-2 border-t p-3 ${bgSurface}`}>
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Написать сообщение..."
                className={`flex-1 rounded-xl px-4 py-2.5 text-sm focus:outline-none ${bgInput}`}
              />
              <button
                type="submit"
                className="btn-tactile flex h-10 w-10 items-center justify-center rounded-xl bg-[#0077FF] text-white hover:bg-[#1985FF]"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </>
        ) : section === 'channels' && selectedChannel ? (
          <>
            <header className={`flex h-14 items-center justify-between border-b px-5 ${bgSurface}`}>
              <div>
                <div className="text-sm font-semibold">{selectedChannel.title}</div>
                <div className={`text-[11px] ${muted}`}>{selectedChannel.subscribers} подписчиков</div>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {channelPosts.map((p) => (
                <div key={p.id} className={`max-w-2xl rounded-2xl border p-4 ${bgSurface}`}>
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
                placeholder="Опубликовать пост в канал..."
                className={`flex-1 rounded-xl px-4 py-2.5 text-sm focus:outline-none ${bgInput}`}
              />
              <button
                type="submit"
                className="btn-tactile flex h-10 w-10 items-center justify-center rounded-xl bg-[#0077FF] text-white hover:bg-[#1985FF]"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center text-center p-6">
            <VondicLogo size={48} />
            <h3 className="mt-4 text-base font-semibold">Выберите чат или канал</h3>
            <p className={`mt-1 text-xs ${muted}`}>
              Или нажмите «+» слева, чтобы создать новый чат, канал или HD-звонок.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
