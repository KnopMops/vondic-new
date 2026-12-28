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
  LogOut,
  Bell,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { VondicLogo } from '../components/VondicLogo';
import {
  getAccounts,
  getActiveAccount,
  switchAccount,
  removeAccount,
  MAX_ACCOUNTS,
} from '../lib/accounts';
import { VondicRtcSession } from '../lib/webrtc';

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
  owner?: string;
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

interface SearchResults {
  users: { id: string; username: string; display_name: string; bio: string }[];
  channels: { slug: string; title: string; subscribers: string }[];
}

function fmtTime(ts: string): string {
  const n = Number(ts);
  if (!n) return '';
  return new Date(n).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

export function WebAppPage({ onNavigate }: WebAppPageProps) {
  const [, setTick] = useState(0);
  const accounts = getAccounts();
  const active = getActiveAccount();

  const [dark, setDark] = useState(() => localStorage.getItem('vondic_theme') !== 'light');
  const [section, setSection] = useState<'chats' | 'channels' | 'calls' | 'friends'>('chats');
  const [folder, setFolder] = useState<'all' | 'direct' | 'groups'>('all');
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const [chats, setChats] = useState<ChatItem[]>([]);
  const [channels, setChannels] = useState<ChannelItem[]>([]);
  const [calls, setCalls] = useState<CallItem[]>([]);
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<string[]>([]);

  const [selectedChat, setSelectedChat] = useState<ChatItem | null>(null);
  const [selectedChannel, setSelectedChannel] = useState<ChannelItem | null>(null);
  const [activeCall, setActiveCall] = useState<CallItem | null>(null);

  // Real WebRTC media state
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(true);
  const [screenSharing, setScreenSharing] = useState(false);
  const [iceState, setIceState] = useState('STUN готов');
  const rtcRef = useRef<VondicRtcSession | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);

  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [channelPosts, setChannelPosts] = useState<{ id: string; author: string; text: string }[]>([]);
  const [inputText, setInputText] = useState('');

  const [createModal, setCreateModal] = useState<'chat' | 'channel' | 'call' | 'friend' | null>(null);
  const [modalValue, setModalValue] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    localStorage.setItem('vondic_theme', next ? 'dark' : 'light');
  }

  // Load initial lists from PostgreSQL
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

    fetch(`${API_BASE}/api/presence`)
      .then((r) => r.json())
      .then((d) => Array.isArray(d) && setOnlineUsers(d))
      .catch(() => {});
  }, [active?.token]);

  // Live Global Search against PostgreSQL (/api/search?q=...)
  useEffect(() => {
    const q = searchQ.trim();
    if (q.length < 2) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(() => {
      fetch(`${API_BASE}/api/search?q=${encodeURIComponent(q)}`)
        .then((r) => r.json())
        .then((d) => {
          if (d && Array.isArray(d.users) && Array.isArray(d.channels)) {
            setSearchResults(d);
          }
        })
        .catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQ]);

  // Real-time WebSocket (messages + calls + friends + presence + WebRTC signaling)
  useEffect(() => {
    if (!active) return;
    const ws = new WebSocket(`${WS_URL}?user=${encodeURIComponent(active.username)}`);
    wsRef.current = ws;
    ws.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(ev.data);
        if (parsed.event === 'presence.update' && parsed.username) {
          setOnlineUsers((prev) =>
            parsed.online
              ? prev.includes(parsed.username)
                ? prev
                : [...prev, parsed.username]
              : prev.filter((u) => u !== parsed.username)
          );
        }
        if (parsed.event === 'chat.new' && parsed.data) {
          const members: string = parsed.data.members || '';
          if (members.includes(`,${active.username},`)) {
            setChats((prev) =>
              prev.some((c) => c.id === parsed.data.id) ? prev : [parsed.data, ...prev]
            );
          }
        }
        if (parsed.event === 'friend.update') {
          fetch(`${API_BASE}/api/friends?token=${encodeURIComponent(active.token)}`)
            .then((r) => r.json())
            .then((d) => Array.isArray(d) && setFriends(d))
            .catch(() => {});
        }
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
        if (parsed.event?.startsWith('webrtc.') && rtcRef.current) {
          rtcRef.current.handleSignal(parsed);
        }
      } catch {
        // ignore
      }
    };
    return () => ws.close();
  }, [active?.token, active?.username]);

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

  function stopAllMedia() {
    rtcRef.current?.close();
    rtcRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    setCamOff(true);
    setScreenSharing(false);
    setIceState('отключён');
  }

  async function handleJoinCall(room: CallItem) {
    if (!active) return;
    await fetch(`${API_BASE}/api/calls/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, room_id: room.id }),
    });
    setActiveCall(room);
    const rtc = new VondicRtcSession(
      room.id,
      active.username,
      wsRef.current,
      (st) => setIceState(st),
      () => {}
    );
    rtcRef.current = rtc;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      localStreamRef.current = stream;
      rtc.addStream(stream);
      await rtc.createOffer();
      setMicMuted(false);
    } catch {
      toast.info('Микрофон недоступен — подключено в режиме слушателя (STUN)');
      setMicMuted(true);
    }
  }

  async function handleToggleMic() {
    if (!localStreamRef.current) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: !camOff });
        localStreamRef.current = stream;
        setMicMuted(false);
        return;
      } catch {
        toast.error('Нет доступа к микрофону');
        return;
      }
    }
    const nextMuted = !micMuted;
    localStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setMicMuted(nextMuted);
  }

  async function handleToggleCam() {
    if (camOff) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: !micMuted, video: true });
        localStreamRef.current?.getTracks().forEach((t) => t.stop());
        localStreamRef.current = stream;
        setCamOff(false);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
      } catch {
        toast.error('Нет доступа к камере');
      }
    } else {
      localStreamRef.current?.getVideoTracks().forEach((t) => t.stop());
      setCamOff(true);
    }
  }

  async function handleToggleScreen() {
    if (screenSharing) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      setScreenSharing(false);
      return;
    }
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      screenStreamRef.current = s;
      setScreenSharing(true);
      s.getVideoTracks()[0].onended = () => setScreenSharing(false);
      setTimeout(() => {
        if (screenVideoRef.current) screenVideoRef.current.srcObject = s;
      }, 50);
    } catch {
      // user cancelled screen picker
    }
  }

  async function handleLeaveCall() {
    stopAllMedia();
    if (active && activeCall) {
      await fetch(`${API_BASE}/api/calls/leave`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active.token, room_id: activeCall.id }),
      });
    }
    setActiveCall(null);
  }

  async function handleSubscribeChannel(slug: string) {
    if (!active) return;
    await fetch(`${API_BASE}/api/channels/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, slug }),
    });
    setChannels((prev) =>
      prev.map((c) =>
        c.slug === slug ? { ...c, subscribers: String(Number(c.subscribers || 0) + 1) } : c
      )
    );
    if (selectedChannel?.slug === slug) {
      setSelectedChannel({
        ...selectedChannel,
        subscribers: String(Number(selectedChannel.subscribers || 0) + 1),
      });
    }
    toast.success('Вы подписались на канал');
  }

  async function handleLogoutAccount(username: string, token: string) {
    await fetch(`${API_BASE}/api/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    }).catch(() => {});
    removeAccount(username);
    setAccountMenuOpen(false);
    setTick((t) => t + 1);
  }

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
        handleJoinCall(data);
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

  async function handleOpenDirectChat(peerUsername: string) {
    if (!active) return;
    const res = await fetch(`${API_BASE}/api/chats/direct`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, peer_username: peerUsername }),
    });
    const chat = await res.json();
    if (chat.error) {
      toast.error(chat.message || 'Не удалось открыть чат');
      return;
    }
    setChats((prev) => (prev.some((c) => c.id === chat.id) ? prev : [chat, ...prev]));
    setSection('chats');
    setSelectedChat(chat);
    setSearchQ('');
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
      <aside className={`relative hidden w-16 flex-col items-center justify-between border-r py-3 md:flex ${bgSurface}`}>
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
            onClick={() => onNavigate('/settings')}
            title="Настройки"
            className={`btn-tactile flex h-10 w-10 items-center justify-center rounded-xl ${muted} ${bgItem}`}
          >
            <Settings className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setAccountMenuOpen((v) => !v)}
            title={`@${active.username}`}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0077FF] text-xs font-bold text-white"
          >
            {active.username[0]?.toUpperCase()}
          </button>
        </div>

        {/* In-App Multi-Account Switcher (up to 5) */}
        {accountMenuOpen && (
          <div className={`absolute bottom-3 left-16 z-50 w-60 rounded-2xl border p-2.5 shadow-2xl ${bgSurface}`}>
            <div className={`px-2 py-1 text-[11px] font-medium ${muted}`}>
              Аккаунты ({accounts.length}/{MAX_ACCOUNTS})
            </div>
            {accounts.map((acc) => (
              <div key={acc.username} className={`flex items-center justify-between rounded-xl px-2.5 py-2 ${bgItem}`}>
                <button
                  type="button"
                  onClick={() => {
                    switchAccount(acc.username);
                    setAccountMenuOpen(false);
                    setTick((t) => t + 1);
                  }}
                  className="flex flex-1 items-center gap-2 text-left text-xs font-medium"
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      acc.username === active.username ? 'bg-[#4BB34B]' : 'bg-white/20'
                    }`}
                  />
                  <span>@{acc.username}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleLogoutAccount(acc.username, acc.token)}
                  className={`p-1 ${muted} hover:text-red-400`}
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {accounts.length < MAX_ACCOUNTS && (
              <button
                type="button"
                onClick={() => {
                  setAccountMenuOpen(false);
                  onNavigate('/login');
                }}
                className="mt-1 flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[#0077FF] hover:bg-[#0077FF]/10"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Добавить аккаунт</span>
              </button>
            )}
          </div>
        )}
      </aside>

      {/* 2. Sidebar List */}
      <section className={`${hasDetailOpen ? 'hidden md:flex' : 'flex'} w-full flex-col border-r md:w-80 ${bgSurface}`}>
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

        {/* Live Search */}
        <div className="px-3 pb-2.5">
          <div className={`flex items-center gap-2 rounded-full px-3.5 py-2 ${bgInput}`}>
            <Search className={`h-4 w-4 ${muted}`} />
            <input
              type="text"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Глобальный поиск..."
              className="w-full bg-transparent text-xs focus:outline-none"
            />
            {searchQ && (
              <button type="button" onClick={() => setSearchQ('')} className={muted}>
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Global Search Results from PostgreSQL */}
        {searchResults ? (
          <div className="flex-1 overflow-y-auto px-2 pb-4 space-y-2">
            <div className={`px-2 text-[11px] font-semibold ${muted}`}>
              Пользователи ({searchResults.users.length})
            </div>
            {searchResults.users.map((u) => (
              <div key={u.id} className={`flex items-center justify-between rounded-xl px-3 py-2 ${bgItem}`}>
                <div>
                  <div className="text-xs font-semibold">{u.display_name || u.username}</div>
                  <div className={`text-[11px] ${muted}`}>@{u.username}</div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch(`${API_BASE}/api/friends/request`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ token: active.token, friend_username: u.username }),
                    });
                    const d = await res.json();
                    if (d.error) toast.error(d.message);
                    else toast.success(`Заявка отправлена @${u.username}`);
                  }}
                  className="rounded-lg bg-[#0077FF]/15 px-2.5 py-1 text-[11px] font-medium text-[#0077FF]"
                >
                  + Друг
                </button>
              </div>
            ))}

            <div className={`px-2 pt-2 text-[11px] font-semibold ${muted}`}>
              Каналы ({searchResults.channels.length})
            </div>
            {searchResults.channels.map((ch) => (
              <button
                key={ch.slug}
                type="button"
                onClick={() => {
                  setSection('channels');
                  setSelectedChannel(ch);
                  setSearchQ('');
                }}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left ${bgItem}`}
              >
                <Hash className="h-4 w-4 text-[#0077FF]" />
                <div>
                  <div className="text-xs font-semibold">{ch.title}</div>
                  <div className={`text-[11px] ${muted}`}>{ch.subscribers} подписчиков</div>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <>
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
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      folder === k ? 'bg-[#0077FF] text-white' : `${muted} ${bgItem}`
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-2 pb-20 md:pb-3 space-y-0.5">
              {section === 'chats' && (
                <>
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
                      <div className={`truncate text-xs ${muted}`}>Зашифрованные заметки</div>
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
                  const isOnline = onlineUsers.includes(other);
                  return (
                    <div key={f.id} className={`flex items-center justify-between rounded-xl px-3 py-2.5 ${bgItem}`}>
                      <div className="flex items-center gap-3">
                        <div className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#0077FF]/20 text-xs font-bold text-[#0077FF]">
                          {other[0]?.toUpperCase()}
                          <span
                            className={`absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-[#17191E] ${
                              isOnline ? 'bg-[#4BB34B]' : 'bg-[#6B7685]'
                            }`}
                          />
                        </div>
                        <div>
                          <div className="text-sm font-semibold">@{other}</div>
                          <div className={`text-xs ${isOnline ? 'text-[#4BB34B]' : muted}`}>
                            {f.status === 'accepted'
                              ? isOnline
                                ? 'online'
                                : 'offline'
                              : incoming
                                ? 'Входящая заявка'
                                : 'Ожидает ответа'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {incoming && (
                          <button
                            type="button"
                            onClick={() => handleAcceptFriend(f.id)}
                            className="btn-tactile flex h-8 w-8 items-center justify-center rounded-lg bg-[#4BB34B] text-white"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenDirectChat(other)}
                          className="btn-tactile rounded-lg bg-[#0077FF]/15 px-2.5 py-1.5 text-[11px] font-medium text-[#0077FF] hover:bg-[#0077FF] hover:text-white"
                        >
                          Написать
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          </>
        )}
      </section>

      {/* 3. Main Content Area */}
      <main className={`${hasDetailOpen ? 'flex' : 'hidden md:flex'} flex-1 flex-col`}>
        {activeCall ? (
          <div className="flex flex-1 flex-col justify-between p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => setActiveCall(null)} className="rounded-lg p-1.5 md:hidden">
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <div>
                  <h3 className="text-base font-bold">{activeCall.title}</h3>
                  <div className="flex items-center gap-1.5 text-xs text-[#4BB34B]">
                    <span className="h-2 w-2 rounded-full bg-[#4BB34B]" />
                    <span>HD · 48 kHz Opus · WebRTC STUN ({iceState})</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="my-auto mx-auto grid w-full max-w-3xl gap-4 md:grid-cols-2">
              <div className={`relative flex min-h-[220px] flex-col items-center justify-center overflow-hidden rounded-2xl border p-6 ${bgSurface}`}>
                {!camOff ? (
                  <video ref={localVideoRef} autoPlay muted playsInline className="h-full w-full rounded-xl object-cover" />
                ) : (
                  <>
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#0077FF] text-xl font-bold text-white ring-4 ring-[#4BB34B]/40">
                      {active.username[0]?.toUpperCase()}
                    </div>
                    <div className="mt-3 text-sm font-semibold">@{active.username} (Вы)</div>
                    <div className={`text-xs ${muted}`}>{micMuted ? 'Микрофон выкл.' : 'Микрофон активен'}</div>
                  </>
                )}
              </div>

              <div className={`relative flex min-h-[220px] flex-col items-center justify-center overflow-hidden rounded-2xl border p-6 ${bgSurface}`}>
                {screenSharing ? (
                  <video ref={screenVideoRef} autoPlay muted playsInline className="h-full w-full rounded-xl object-contain" />
                ) : (
                  <>
                    <Headphones className={`h-8 w-8 ${muted}`} />
                    <div className={`mt-2 text-xs ${muted}`}>Нажмите «Экран», чтобы начать демонстрацию</div>
                  </>
                )}
              </div>
            </div>

            <div className="mx-auto flex items-center gap-3 rounded-2xl border border-white/10 bg-[#17191E] p-2.5 shadow-xl">
              <button
                type="button"
                onClick={handleToggleMic}
                className={`btn-tactile rounded-xl p-3 ${micMuted ? 'bg-red-500/20 text-red-400' : 'bg-white/10 text-white'}`}
              >
                {micMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </button>
              <button
                type="button"
                onClick={handleToggleCam}
                className={`btn-tactile rounded-xl p-3 ${camOff ? 'bg-white/10 text-white' : 'bg-[#0077FF] text-white'}`}
              >
                {camOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
              </button>
              <button
                type="button"
                onClick={handleToggleScreen}
                className={`btn-tactile rounded-xl p-3 ${screenSharing ? 'bg-[#4BB34B] text-white' : 'bg-white/10 text-white'}`}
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
                <button type="button" onClick={() => setSelectedChat(null)} className="rounded-lg p-1.5 md:hidden">
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0077FF] text-xs font-bold text-white">
                  {selectedChat.title[0]?.toUpperCase()}
                </div>
                <div>
                  <div className="text-sm font-semibold">{selectedChat.title}</div>
                  <div className="text-[11px] text-[#4BB34B]">VProto AEAD · WebSocket</div>
                </div>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-2">
              {messages.map((m) => {
                const mine = m.author === active.username;
                return (
                  <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[75%] overflow-hidden rounded-2xl px-3.5 py-2 text-sm shadow-sm ${
                        mine
                          ? 'bg-gradient-to-br from-[#0077FF] to-[#4F7CFF] text-white rounded-br-md'
                          : dark
                            ? 'bg-[#17191E] border border-[#262932] rounded-bl-md'
                            : 'bg-white border border-[#DCE1E6] rounded-bl-md'
                      }`}
                    >
                      {!mine && <div className="mb-0.5 text-[11px] font-semibold text-[#3390EC]">@{m.author}</div>}
                      <div className="whitespace-pre-wrap break-all leading-relaxed">{m.text}</div>
                      <div className={`mt-1 flex justify-end items-center gap-1 text-[10px] ${mine ? 'text-white/75' : muted}`}>
                        <span>{fmtTime(m.ts)}</span>
                        {mine && <CheckCheck className="h-3 w-3" />}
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
                <button type="button" onClick={() => setSelectedChannel(null)} className="rounded-lg p-1.5 md:hidden">
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <div>
                  <div className="text-sm font-semibold">{selectedChannel.title}</div>
                  <div className={`text-[11px] ${muted}`}>{selectedChannel.subscribers} подписчиков</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleSubscribeChannel(selectedChannel.slug)}
                className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#0077FF] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#1985FF]"
              >
                <Bell className="h-3.5 w-3.5" />
                <span>Подписаться</span>
              </button>
            </header>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {channelPosts.map((p) => (
                <div key={p.id} className={`max-w-2xl rounded-2xl border p-4 shadow-sm ${bgSurface}`}>
                  <div className="mb-1 text-xs font-semibold text-[#0077FF]">{selectedChannel.title}</div>
                  <p className="text-sm leading-relaxed">{p.text}</p>
                </div>
              ))}
            </div>

            {!selectedChannel.owner || selectedChannel.owner === active.username ? (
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
                  className="btn-tactile flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-r from-[#0077FF] to-[#4F7CFF] text-white"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <div className={`border-t py-3 text-center text-xs ${bgSurface} ${muted}`}>
                Публиковать посты в этот канал может только владелец (@{selectedChannel.owner})
              </div>
            )}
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
