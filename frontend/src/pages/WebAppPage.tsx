import { useEffect, useRef, useState, FormEvent, ChangeEvent } from 'react';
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
  Paperclip,
  Square,
  Loader2,
  Reply,
  Pencil,
  Trash2,
  Copy,
  Wifi,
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
import { VondicRtcSession, RtcConnectionStats } from '../lib/webrtc';
import { API_BASE, WS_URL, resolveMediaUrl } from '../lib/config';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

interface WebAppPageProps {
  onNavigate: (path: string) => void;
}

interface ChatItem {
  id: string;
  title: string;
  is_group: string;
  members?: string;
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
  reactions?: string;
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

function fmtTime(ts: string | number): string {
  const n = Number(ts);
  if (!n) return '';
  return new Date(n).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

function getDmPeer(chat: ChatItem, myUsername: string): string | null {
  if (chat.id.startsWith('saved_')) return null;
  if (chat.is_group === 't' || chat.is_group === 'true') return null;
  if (chat.members) {
    const other = chat.members
      .split(',')
      .map((s) => s.trim())
      .find((u) => u && u !== myUsername);
    if (other) return other;
  }
  if (chat.id.startsWith('dm_')) {
    const parts = chat.id.slice(3).split('_');
    const other = parts.find((p) => p && p !== myUsername);
    if (other) return other;
  }
  return chat.title;
}

function getChatDisplayTitle(chat: ChatItem, myUsername: string): string {
  if (chat.id.startsWith('saved_')) return 'Избранное';
  const peer = getDmPeer(chat, myUsername);
  return peer || chat.title;
}

function renderMessageContent(text: string) {
  if (text.startsWith('[image:') && text.endsWith(']')) {
    const url = resolveMediaUrl(text.slice(7, -1));
    return (
      <a href={url} target="_blank" rel="noreferrer" className="block">
        <img
          src={url}
          alt="Фото"
          className="max-h-72 max-w-full rounded-xl object-cover"
        />
      </a>
    );
  }
  if (text.startsWith('[video:') && text.endsWith(']')) {
    const url = resolveMediaUrl(text.slice(7, -1));
    return (
      <video
        src={url}
        controls
        className="max-h-72 max-w-full rounded-xl bg-black"
      />
    );
  }
  if (text.startsWith('[audio:') && text.endsWith(']')) {
    const url = resolveMediaUrl(text.slice(7, -1));
    return (
      <div className="flex items-center gap-2 py-0.5">
        <audio src={url} controls className="h-9 max-w-[240px]" />
      </div>
    );
  }
  return (
    <div className="whitespace-pre-wrap [overflow-wrap:anywhere] leading-relaxed">
      {text}
    </div>
  );
}

export function WebAppPage({ onNavigate }: WebAppPageProps) {
  const [, setTick] = useState(0);
  const accounts = getAccounts();
  const active = getActiveAccount();

  const [themeMode, setThemeMode] = useState(() => localStorage.getItem('vondic_theme') || 'dark');
  const accentColor = localStorage.getItem('vondic_accent') || '#0077FF';
  const fontSizePx = Number(localStorage.getItem('vondic_font_size') || '14');
  const dark = themeMode !== 'light';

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
  const [lastSeenMap, setLastSeenMap] = useState<Record<string, number>>({});

  const [selectedChat, setSelectedChat] = useState<ChatItem | null>(null);
  const selectedChatRef = useRef<ChatItem | null>(null);
  useEffect(() => {
    selectedChatRef.current = selectedChat;
  }, [selectedChat]);

  const [selectedChannel, setSelectedChannel] = useState<ChannelItem | null>(null);
  const [activeCall, setActiveCall] = useState<CallItem | null>(null);
  const [incomingCall, setIncomingCall] = useState<{ room: CallItem; from: string; withVideo?: boolean } | null>(null);
  const [showConnInfo, setShowConnInfo] = useState(true);
  const [rtcStats, setRtcStats] = useState<RtcConnectionStats>({
    iceState: 'new',
    connState: 'connecting',
    rttMs: null,
    candidateType: '—',
    audioKbps: 0,
    videoKbps: 0,
    packetsLost: 0,
  });

  // Media upload & voice recording state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);

  // WebRTC call state
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(true);
  const [screenSharing, setScreenSharing] = useState(false);
  const rtcRef = useRef<VondicRtcSession | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);

  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [channelPosts, setChannelPosts] = useState<{ id: string; author: string; text: string }[]>([]);
  const [inputText, setInputText] = useState('');
  const [replyTo, setReplyTo] = useState<MessageItem | null>(null);
  const [editingMsg, setEditingMsg] = useState<MessageItem | null>(null);

  const [createModal, setCreateModal] = useState<'chat' | 'channel' | 'call' | 'friend' | null>(null);
  const [modalValue, setModalValue] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  function toggleTheme() {
    const next = dark ? 'light' : 'dark';
    setThemeMode(next);
    localStorage.setItem('vondic_theme', next);
  }

  // Load initial data + presence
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
      .then((d) => {
        if (d && Array.isArray(d.online)) setOnlineUsers(d.online);
        if (d && d.last_seen) setLastSeenMap(d.last_seen);
      })
      .catch(() => {});

    // Restore any active incoming call even after page reload!
    fetch(`${API_BASE}/api/calls/incoming?token=${encodeURIComponent(active.token)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d && d.room_id && d.from && d.from !== active.username) {
          setIncomingCall({
            room: { id: d.room_id, title: d.title || d.from, codec: 'opus-48khz-hd', participants: '1' },
            from: d.from,
            withVideo: d.with_video === 'true',
          });
        }
      })
      .catch(() => {});
  }, [active?.token, active?.username]);

  // Global search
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

  // Real-time WebSocket (strictly filters messages by active chat_id!)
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
          if (!parsed.online && parsed.last_seen) {
            setLastSeenMap((prev) => ({ ...prev, [parsed.username]: parsed.last_seen }));
          }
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
          if (selectedChatRef.current && parsed.data.chat_id === selectedChatRef.current.id) {
            setMessages((prev) =>
              prev.some((m) => m.id === parsed.data.id) ? prev : [...prev, parsed.data]
            );
          }
        }
        if (parsed.event === 'message.edited' && parsed.data) {
          setMessages((prev) =>
            prev.map((m) => (m.id === parsed.data.id ? { ...m, text: parsed.data.text } : m))
          );
        }
        if (parsed.event === 'message.deleted' && parsed.data) {
          setMessages((prev) => prev.filter((m) => m.id !== parsed.data.id));
        }
        if (parsed.event === 'message.reacted' && parsed.data) {
          setMessages((prev) =>
            prev.map((m) => (m.id === parsed.data.id ? { ...m, reactions: parsed.data.reactions } : m))
          );
        }
        if (parsed.event === 'call.created' && parsed.data) {
          setCalls((prev) =>
            prev.some((c) => c.id === parsed.data.id) ? prev : [parsed.data, ...prev]
          );
        }
        if (parsed.event === 'call.invite' && parsed.data && parsed.data.to === active.username) {
          const d = parsed.data;
          setIncomingCall({
            room: { id: d.room_id, title: d.title || d.from, codec: 'opus-48khz-hd', participants: '1' },
            from: d.from,
            withVideo: d.with_video === 'true',
          });
        }
        if (parsed.event === 'call.declined' && parsed.data) {
          setIncomingCall((cur) => (cur?.room.id === parsed.data.room_id ? null : cur));
          if (parsed.data.by !== active.username) {
            toast.info(`@${parsed.data.by} отклонил(а) звонок`);
          }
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
    setMessages([]);
    fetch(`${API_BASE}/api/chats/messages?chat_id=${encodeURIComponent(selectedChat.id)}`)
      .then((r) => r.json())
      .then((d) => Array.isArray(d) && setMessages(d))
      .catch(() => {});
  }, [selectedChat?.id]);

  useEffect(() => {
    if (!selectedChannel) return;
    setChannelPosts([]);
    fetch(`${API_BASE}/api/channels/posts?slug=${encodeURIComponent(selectedChannel.slug)}`)
      .then((r) => r.json())
      .then((d) => Array.isArray(d) && setChannelPosts(d))
      .catch(() => {});
  }, [selectedChannel?.slug]);

  async function sendChatText(text: string) {
    if (!active || !selectedChat || !text.trim()) return;
    const res = await fetch(`${API_BASE}/api/chats/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, chat_id: selectedChat.id, text }),
    });
    const data = await res.json();
    if (data.id) {
      setMessages((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data]));
    }
  }

  async function uploadMediaBlob(blob: Blob, ext: string) {
    if (blob.size > MAX_UPLOAD_BYTES) {
      toast.error('Файл слишком большой (максимум 10 МБ)');
      return;
    }
    setUploading(true);
    try {
      const res = await fetch(`${API_BASE}/api/media/upload?ext=${encodeURIComponent(ext)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: blob,
      });
      const data = await res.json();
      if (data.error) {
        toast.error(data.message || 'Ошибка загрузки файла');
        return;
      }
      if (data.url && data.type) {
        await sendChatText(`[${data.type}:${data.url}]`);
      }
    } catch {
      toast.error('Не удалось загрузить файл на сервер');
    } finally {
      setUploading(false);
    }
  }

  async function handleFileSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['png', 'jpg', 'jpeg', 'gif', 'webp', 'mp4', 'webm', 'mov'].includes(ext)) {
      toast.error('Поддерживаются только фото (PNG/JPG/WEBP/GIF) и видео (MP4/WEBM)');
      return;
    }
    await uploadMediaBlob(file, ext);
  }

  async function handleToggleVoiceRecord() {
    if (recording) {
      mediaRecRef.current?.stop();
      setRecording(false);
      if (recTimerRef.current) {
        window.clearInterval(recTimerRef.current);
        recTimerRef.current = null;
      }
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      recChunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recChunksRef.current, { type: 'audio/webm' });
        if (blob.size > 200) {
          await uploadMediaBlob(blob, 'audio_webm');
        }
      };
      mediaRecRef.current = rec;
      rec.start();
      setRecordSec(0);
      setRecording(true);
      recTimerRef.current = window.setInterval(() => setRecordSec((s) => s + 1), 1000);
    } catch {
      toast.error('Нет доступа к микрофону для записи голосового');
    }
  }

  function stopAllMedia() {
    rtcRef.current?.close();
    rtcRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    setCamOff(true);
    setScreenSharing(false);
    setHasRemoteVideo(false);
    remoteStreamRef.current = null;
    setRtcStats({
      iceState: 'closed',
      connState: 'closed',
      rttMs: null,
      candidateType: '—',
      audioKbps: 0,
      videoKbps: 0,
      packetsLost: 0,
    });
  }

  // Ensure <video> refs reliably attach streams once rendered
  useEffect(() => {
    if (!camOff && localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
  }, [camOff, activeCall]);

  useEffect(() => {
    if (screenSharing && screenVideoRef.current && screenStreamRef.current) {
      screenVideoRef.current.srcObject = screenStreamRef.current;
    }
  }, [screenSharing, activeCall]);

  useEffect(() => {
    if (hasRemoteVideo && remoteVideoRef.current && remoteStreamRef.current) {
      remoteVideoRef.current.srcObject = remoteStreamRef.current;
    }
  }, [hasRemoteVideo, activeCall]);

  async function handleJoinCall(room: CallItem, opts?: { withVideo?: boolean; withScreen?: boolean }) {
    if (!active) return;
    setIncomingCall(null);
    // Clear pending incoming invite on server
    fetch(`${API_BASE}/api/calls/decline`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, room_id: room.id, peer_username: '' }),
    }).catch(() => {});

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
      (st) => setRtcStats(st),
      (remoteStream, hasVid) => {
        remoteStreamRef.current = remoteStream;
        setHasRemoteVideo(hasVid);
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = remoteStream;
          remoteAudioRef.current.play().catch(() => {});
        }
        if (hasVid && remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = remoteStream;
        }
      }
    );
    rtcRef.current = rtc;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: Boolean(opts?.withVideo),
      });
      localStreamRef.current = stream;
      const aTrack = stream.getAudioTracks()[0] || null;
      const vTrack = stream.getVideoTracks()[0] || null;
      await rtc.setAudioTrack(aTrack);
      if (vTrack) await rtc.setVideoTrack(vTrack);
      setMicMuted(false);
      setCamOff(!opts?.withVideo);
    } catch {
      toast.info('Микрофон/камера недоступны — подключено в режиме слушателя');
      setMicMuted(true);
      setCamOff(true);
    }
    if (opts?.withScreen && navigator.mediaDevices?.getDisplayMedia) {
      try {
        const s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
        screenStreamRef.current = s;
        setScreenSharing(true);
        const vt = s.getVideoTracks()[0];
        if (vt) {
          vt.onended = () => {
            setScreenSharing(false);
            rtc.setVideoTrack(null);
          };
          await rtc.setVideoTrack(vt);
        }
      } catch {
        // cancelled
      }
    }
    rtc.sendJoin();
  }

  async function handleDeclineIncoming() {
    if (!active || !incomingCall) return;
    await fetch(`${API_BASE}/api/calls/decline`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: active.token,
        room_id: incomingCall.room.id,
        peer_username: incomingCall.from,
      }),
    }).catch(() => {});
    setIncomingCall(null);
  }

  async function handleStartChatCall(opts?: { withVideo?: boolean; withScreen?: boolean }) {
    if (!active || !selectedChat) return;
    const peer = getDmPeer(selectedChat, active.username) || '';
    const roomTitle = getChatDisplayTitle(selectedChat, active.username);
    const room: CallItem = {
      id: `call_${selectedChat.id}`,
      title: roomTitle,
      codec: 'opus-48khz-hd',
      participants: '1',
    };
    if (peer) {
      await fetch(`${API_BASE}/api/calls/invite`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: active.token,
          peer_username: peer,
          room_id: room.id,
          title: active.username,
          with_video: opts?.withVideo ? 'true' : 'false',
        }),
      }).catch(() => {});
    }
    await handleJoinCall(room, opts);
  }

  async function handleToggleMic() {
    if (!localStreamRef.current) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false,
        });
        localStreamRef.current = stream;
        await rtcRef.current?.setAudioTrack(stream.getAudioTracks()[0] || null);
        setMicMuted(false);
        return;
      } catch {
        toast.error('Нет доступа к микрофону');
        return;
      }
    }
    const nextMuted = !micMuted;
    localStreamRef.current.getAudioTracks().forEach((t) => (t.enabled = !nextMuted));
    setMicMuted(nextMuted);
  }

  async function handleToggleCam() {
    if (camOff) {
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        const vTrack = camStream.getVideoTracks()[0];
        if (!localStreamRef.current) {
          localStreamRef.current = camStream;
        } else {
          localStreamRef.current.getVideoTracks().forEach((t) => {
            t.stop();
            localStreamRef.current?.removeTrack(t);
          });
          if (vTrack) localStreamRef.current.addTrack(vTrack);
        }
        if (vTrack && rtcRef.current) {
          await rtcRef.current.setVideoTrack(vTrack);
        }
        setScreenSharing(false);
        setCamOff(false);
      } catch {
        toast.error('Нет доступа к веб-камере');
      }
    } else {
      localStreamRef.current?.getVideoTracks().forEach((t) => {
        t.stop();
        localStreamRef.current?.removeTrack(t);
      });
      await rtcRef.current?.setVideoTrack(null);
      setCamOff(true);
    }
  }

  async function handleToggleScreen() {
    if (screenSharing) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      await rtcRef.current?.setVideoTrack(null);
      setScreenSharing(false);
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      toast.error('Демонстрация экрана не поддерживается на этом устройстве');
      return;
    }
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      screenStreamRef.current = s;
      setCamOff(true);
      setScreenSharing(true);
      const vt = s.getVideoTracks()[0];
      if (vt) {
        vt.onended = () => {
          setScreenSharing(false);
          rtcRef.current?.setVideoTrack(null);
        };
        await rtcRef.current?.setVideoTrack(vt);
      }
    } catch {
      // cancelled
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
      prev.map((c) => (c.slug === slug ? { ...c, subscribers: String(Number(c.subscribers || 0) + 1) } : c))
    );
    if (selectedChannel?.slug === slug) {
      setSelectedChannel({ ...selectedChannel, subscribers: String(Number(selectedChannel.subscribers || 0) + 1) });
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
        toast.success(`Заявка отправлена @${val.replace('@', '')}`);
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
    toast.success('Заявка принята');
  }

  async function handleRemoveFriend(requestId: string) {
    if (!active) return;
    await fetch(`${API_BASE}/api/friends/remove`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, request_id: requestId }),
    });
    setFriends((prev) => prev.filter((f) => f.id !== requestId));
    toast.success('Удалено из списка друзей');
  }

  async function handleReactMessage(msgId: string, emoji: string) {
    if (!active) return;
    await fetch(`${API_BASE}/api/chats/messages/react`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, message_id: msgId, emoji }),
    });
  }

  async function handleDeleteMessage(msgId: string) {
    if (!active) return;
    await fetch(`${API_BASE}/api/chats/messages`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, message_id: msgId }),
    });
  }

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    if (!active || !inputText.trim()) return;
    const text = inputText.trim();
    setInputText('');

    if (section === 'chats' && selectedChat) {
      if (editingMsg) {
        await fetch(`${API_BASE}/api/chats/messages`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: active.token, message_id: editingMsg.id, text }),
        });
        setEditingMsg(null);
        return;
      }
      const finalText = replyTo
        ? `↩ @${replyTo.author}: ${replyTo.text.slice(0, 60)}\n${text}`
        : text;
      setReplyTo(null);
      await sendChatText(finalText);
    } else if (section === 'channels' && selectedChannel) {
      const res = await fetch(`${API_BASE}/api/channels/posts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active.token, slug: selectedChannel.slug, text }),
      });
      const data = await res.json();
      if (data.error) toast.error(data.message);
      else if (data.id) setChannelPosts((prev) => [data, ...prev]);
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

  const bgMain =
    themeMode === 'midnight'
      ? 'bg-[#090B14] text-[#E8ECF5]'
      : dark
        ? 'bg-[#0E1117] text-[#E1E3E6]'
        : 'bg-[#E6EBEE] text-[#000000]';
  const bgSurface =
    themeMode === 'midnight'
      ? 'bg-[#111524] border-[#1E243B]'
      : dark
        ? 'bg-[#17191E] border-[#262932]'
        : 'bg-[#FFFFFF] border-[#DCE1E6]';
  const bgItem = dark ? 'hover:bg-white/[0.06]' : 'hover:bg-[#F2F4F7]';
  const bgInput = dark ? 'bg-white/[0.06] text-white placeholder-[#7C8594]' : 'bg-[#F2F4F7] text-black placeholder-[#6B7685]';
  const muted = dark ? 'text-[#7C8594]' : 'text-[#6B7685]';

  const hasDetailOpen = Boolean(selectedChat || selectedChannel || activeCall);

  const filteredChats = chats.filter((c) => {
    const title = getChatDisplayTitle(c, active.username);
    if (!title.toLowerCase().includes(searchQ.toLowerCase())) return false;
    if (folder === 'groups') return c.is_group === 't' || c.is_group === 'true';
    if (folder === 'direct') return c.is_group === 'f' || c.is_group === 'false';
    return true;
  });

  // Compute live status subtitle for selected chat header
  let chatStatusText = 'Групповой чат';
  let chatStatusOnline = false;
  if (selectedChat) {
    if (selectedChat.id.startsWith('saved_')) {
      chatStatusText = 'Личные заметки';
    } else {
      const peer = getDmPeer(selectedChat, active.username);
      if (peer) {
        if (onlineUsers.includes(peer)) {
          chatStatusText = 'Онлайн';
          chatStatusOnline = true;
        } else if (lastSeenMap[peer]) {
          chatStatusText = `Был(а) в сети в ${fmtTime(lastSeenMap[peer])}`;
        } else {
          chatStatusText = 'Не в сети';
        }
      }
    }
  }

  return (
    <div className={`flex h-screen w-screen overflow-hidden ${bgMain}`}>
      <Toaster theme={dark ? 'dark' : 'light'} position="bottom-right" />

      {/* 1. Desktop Slim Rail */}
      <aside className={`relative hidden w-16 shrink-0 flex-col items-center justify-between border-r py-3 md:flex ${bgSurface}`}>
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
                style={section === key ? { backgroundColor: accentColor } : undefined}
                className={`btn-tactile flex h-11 w-11 items-center justify-center rounded-xl ${
                  section === key ? 'text-white shadow-md' : `${muted} ${bgItem}`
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
            style={{ backgroundColor: accentColor }}
            className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold text-white"
          >
            {active.username[0]?.toUpperCase()}
          </button>
        </div>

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
                    setSelectedChat(null);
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
      <section className={`${hasDetailOpen ? 'hidden md:flex' : 'flex'} w-full shrink-0 flex-col border-r md:w-80 ${bgSurface}`}>
        <div className="flex items-center justify-between px-4 py-3">
          <h2 className="text-base font-bold">
            {section === 'chats' && 'Чаты'}
            {section === 'channels' && 'Каналы'}
            {section === 'calls' && 'Звонки HD'}
            {section === 'friends' && 'Контакты'}
          </h2>
          <button
            type="button"
            style={{ backgroundColor: accentColor }}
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
            className="btn-tactile flex h-8 w-8 items-center justify-center rounded-full text-white"
          >
            {section === 'friends' ? <UserPlus className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          </button>
        </div>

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

        {searchResults ? (
          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4 space-y-2">
            <div className={`px-2 text-[11px] font-semibold ${muted}`}>
              Пользователи ({searchResults.users.length})
            </div>
            {searchResults.users.map((u) => (
              <div key={u.id} className={`flex items-center justify-between rounded-xl px-3 py-2 ${bgItem}`}>
                <div>
                  <div className="text-xs font-semibold">{u.display_name || u.username}</div>
                  <div className={`text-[11px] ${muted}`}>@{u.username}</div>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleOpenDirectChat(u.username)}
                    className="rounded-lg bg-[#0077FF]/15 px-2 py-1 text-[11px] font-medium text-[#0077FF]"
                  >
                    Чат
                  </button>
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
                    className="rounded-lg bg-[#4BB34B]/15 px-2 py-1 text-[11px] font-medium text-[#4BB34B]"
                  >
                    + Друг
                  </button>
                </div>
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
                    style={folder === k ? { backgroundColor: accentColor } : undefined}
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      folder === k ? 'text-white' : `${muted} ${bgItem}`
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-20 md:pb-3 space-y-0.5">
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
                    <div
                      style={{ backgroundColor: accentColor }}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white"
                    >
                      <Bookmark className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold">Избранное</div>
                      <div className={`truncate text-xs ${muted}`}>Личные заметки и медиа</div>
                    </div>
                  </button>

                  {filteredChats.map((c) => {
                    const displayTitle = getChatDisplayTitle(c, active.username);
                    const peer = getDmPeer(c, active.username);
                    const isOnline = peer ? onlineUsers.includes(peer) : false;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedChat(c)}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${
                          selectedChat?.id === c.id ? 'bg-[#0077FF]/15' : bgItem
                        }`}
                      >
                        <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#0077FF] to-[#7C3AED] text-sm font-bold text-white">
                          {displayTitle[0]?.toUpperCase()}
                          {peer && (
                            <span
                              className={`absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-[#17191E] ${
                                isOnline ? 'bg-[#4BB34B]' : 'bg-[#6B7685]'
                              }`}
                            />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold">{displayTitle}</div>
                          <div className={`truncate text-xs ${isOnline ? 'text-[#4BB34B]' : muted}`}>
                            {peer
                              ? isOnline
                                ? 'Онлайн'
                                : lastSeenMap[peer]
                                  ? `был(а) в ${fmtTime(lastSeenMap[peer])}`
                                  : 'Не в сети'
                              : 'Групповой чат'}
                          </div>
                        </div>
                      </button>
                    );
                  })}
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
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#06B6D4] to-[#0077FF] text-white">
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
                        <div className="relative flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#0077FF] to-[#EC4899] text-xs font-bold text-white">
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
                                ? 'Онлайн'
                                : lastSeenMap[other]
                                  ? `был(а) в ${fmtTime(lastSeenMap[other])}`
                                  : 'Не в сети'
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
                        <button
                          type="button"
                          title="Удалить"
                          onClick={() => handleRemoveFriend(f.id)}
                          className={`rounded-lg p-1.5 ${muted} hover:text-red-400`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          </>
        )}
      </section>

      {/* 3. Main Content Area (strict min-h-0 flex-1 so chat never overflows screen!) */}
      <main className={`${hasDetailOpen ? 'flex' : 'hidden md:flex'} min-h-0 min-w-0 flex-1 flex-col`}>
        {activeCall ? (
          <div className="flex min-h-0 flex-1 flex-col justify-between p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => setActiveCall(null)} className="rounded-lg p-1.5 md:hidden">
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <div>
                  <h3 className="text-base font-bold">{activeCall.title}</h3>
                  <div className="flex items-center gap-1.5 text-xs text-[#4BB34B]">
                    <span className={`h-2 w-2 rounded-full ${rtcStats.iceState === 'connected' || rtcStats.iceState === 'completed' ? 'bg-[#4BB34B]' : 'bg-amber-400 animate-pulse'}`} />
                    <span>
                      {rtcStats.iceState === 'connected' || rtcStats.iceState === 'completed'
                        ? `Соединение установлено · ${rtcStats.rttMs ?? '—'} мс`
                        : `Подключение (${rtcStats.iceState})...`}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowConnInfo((v) => !v)}
                className={`btn-tactile inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium ${bgSurface}`}
              >
                <Wifi className={`h-3.5 w-3.5 ${rtcStats.iceState === 'connected' || rtcStats.iceState === 'completed' ? 'text-[#4BB34B]' : 'text-amber-400'}`} />
                <span>Инфо о соединении</span>
              </button>
            </div>

            {showConnInfo && (
              <div className={`mt-3 grid grid-cols-2 gap-2 rounded-2xl border p-3 text-xs sm:grid-cols-5 ${bgSurface}`}>
                <div>
                  <div className={`text-[10px] ${muted}`}>ICE / DTLS</div>
                  <div className="font-semibold">{rtcStats.iceState}</div>
                </div>
                <div>
                  <div className={`text-[10px] ${muted}`}>Маршрут</div>
                  <div className="font-semibold">{rtcStats.candidateType}</div>
                </div>
                <div>
                  <div className={`text-[10px] ${muted}`}>Пинг (RTT)</div>
                  <div className="font-semibold text-[#4BB34B]">{rtcStats.rttMs !== null ? `${rtcStats.rttMs} мс` : '—'}</div>
                </div>
                <div>
                  <div className={`text-[10px] ${muted}`}>Битрейт (Аудио / Видео)</div>
                  <div className="font-semibold">{rtcStats.audioKbps} / {rtcStats.videoKbps} kbps</div>
                </div>
                <div>
                  <div className={`text-[10px] ${muted}`}>Потери пакетов</div>
                  <div className="font-semibold">{rtcStats.packetsLost}</div>
                </div>
              </div>
            )}

            <div className="my-auto mx-auto grid w-full max-w-3xl gap-4 md:grid-cols-2">
              <div className={`relative flex min-h-[240px] flex-col items-center justify-center overflow-hidden rounded-2xl border p-4 ${bgSurface}`}>
                {screenSharing ? (
                  <video ref={screenVideoRef} autoPlay muted playsInline className="max-h-72 w-full rounded-xl object-contain" />
                ) : !camOff ? (
                  <video ref={localVideoRef} autoPlay muted playsInline className="max-h-72 w-full rounded-xl object-cover" />
                ) : (
                  <>
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-[#0077FF] to-[#7C3AED] text-xl font-bold text-white ring-4 ring-[#4BB34B]/40">
                      {active.username[0]?.toUpperCase()}
                    </div>
                    <div className="mt-3 text-sm font-semibold">@{active.username} (Вы)</div>
                    <div className={`text-xs ${muted}`}>{micMuted ? 'Микрофон выкл.' : 'Микрофон активен'}</div>
                  </>
                )}
              </div>

              <div className={`relative flex min-h-[240px] flex-col items-center justify-center overflow-hidden rounded-2xl border p-4 ${bgSurface}`}>
                {/* Dedicated audio element (video element below is strictly muted to prevent echo!) */}
                <audio ref={remoteAudioRef} autoPlay />
                {hasRemoteVideo ? (
                  <video ref={remoteVideoRef} autoPlay muted playsInline className="max-h-72 w-full rounded-xl object-contain bg-black" />
                ) : (
                  <>
                    <Headphones className={`h-8 w-8 ${rtcStats.iceState === 'connected' ? 'text-[#4BB34B]' : muted}`} />
                    <div className={`mt-2 text-xs ${muted}`}>
                      {rtcStats.iceState === 'connected' || rtcStats.iceState === 'completed'
                        ? 'Собеседник на связи (аудио)'
                        : 'Ожидание собеседника...'}
                    </div>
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
            <header className={`flex h-14 shrink-0 items-center justify-between border-b px-4 ${bgSurface}`}>
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => setSelectedChat(null)} className="rounded-lg p-1.5 md:hidden">
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <div
                  style={{ backgroundColor: accentColor }}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold text-white"
                >
                  {getChatDisplayTitle(selectedChat, active.username)[0]?.toUpperCase()}
                </div>
                <div>
                  <div className="text-sm font-semibold">{getChatDisplayTitle(selectedChat, active.username)}</div>
                  <div className={`text-[11px] ${chatStatusOnline ? 'text-[#4BB34B]' : muted}`}>
                    {chatStatusText}
                  </div>
                </div>
              </div>
              {!selectedChat.id.startsWith('saved_') && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    title="Голосовой звонок"
                    onClick={() => handleStartChatCall({ withVideo: false })}
                    className={`btn-tactile flex h-9 w-9 items-center justify-center rounded-xl ${muted} ${bgItem} hover:text-[#4BB34B]`}
                  >
                    <Phone className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    title="Видеозвонок (веб-камера)"
                    onClick={() => handleStartChatCall({ withVideo: true })}
                    className={`btn-tactile flex h-9 w-9 items-center justify-center rounded-xl ${muted} ${bgItem} hover:text-[#0077FF]`}
                  >
                    <Video className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    title="Демонстрация экрана"
                    onClick={() => handleStartChatCall({ withScreen: true })}
                    className={`btn-tactile flex h-9 w-9 items-center justify-center rounded-xl ${muted} ${bgItem} hover:text-[#0077FF]`}
                  >
                    <ScreenShare className="h-4 w-4" />
                  </button>
                </div>
              )}
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto p-4 md:p-6 space-y-2.5">
              {messages.map((m) => {
                const mine = m.author === active.username;
                return (
                  <div key={m.id} className={`group flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                    <div className={`flex items-end gap-1.5 max-w-[82%] ${mine ? 'flex-row-reverse' : 'flex-row'}`}>
                      <div
                        style={{
                          fontSize: `${fontSizePx}px`,
                          ...(mine ? { backgroundColor: accentColor } : {}),
                        }}
                        className={`overflow-hidden rounded-2xl px-3.5 py-2 shadow-sm ${
                          mine
                            ? 'text-white rounded-br-md'
                            : dark
                              ? 'bg-[#17191E] border border-[#262932] rounded-bl-md'
                              : 'bg-white border border-[#DCE1E6] rounded-bl-md'
                        }`}
                      >
                        {!mine && <div className="mb-0.5 text-[11px] font-semibold text-[#3390EC]">@{m.author}</div>}
                        {renderMessageContent(m.text)}
                        {m.reactions && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {m.reactions.split(' ').filter(Boolean).map((em, idx) => (
                              <span key={idx} className="rounded-full bg-black/20 px-1.5 py-0.5 text-xs">
                                {em}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${mine ? 'text-white/75' : muted}`}>
                          <span>{fmtTime(m.ts)}</span>
                          {mine && <CheckCheck className="h-3 w-3" />}
                        </div>
                      </div>

                      {/* Telegram / Discord Hover Action Bar */}
                      <div className={`hidden items-center gap-0.5 rounded-xl border px-1 py-0.5 shadow-md group-hover:flex ${bgSurface}`}>
                        {['👍', '❤️', '🔥'].map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => handleReactMessage(m.id, em)}
                            className="rounded-lg px-1 py-0.5 text-xs hover:bg-white/10"
                          >
                            {em}
                          </button>
                        ))}
                        <button
                          type="button"
                          title="Ответить"
                          onClick={() => {
                            setEditingMsg(null);
                            setReplyTo(m);
                          }}
                          className={`rounded-lg p-1 ${muted} hover:text-white`}
                        >
                          <Reply className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Копировать"
                          onClick={() => {
                            navigator.clipboard?.writeText(m.text);
                            toast.success('Скопировано');
                          }}
                          className={`rounded-lg p-1 ${muted} hover:text-white`}
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        {mine && !m.text.startsWith('[') && (
                          <button
                            type="button"
                            title="Редактировать"
                            onClick={() => {
                              setReplyTo(null);
                              setEditingMsg(m);
                              setInputText(m.text);
                            }}
                            className={`rounded-lg p-1 ${muted} hover:text-white`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {mine && (
                          <button
                            type="button"
                            title="Удалить"
                            onClick={() => handleDeleteMessage(m.id)}
                            className={`rounded-lg p-1 ${muted} hover:text-red-400`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>

            {(replyTo || editingMsg) && (
              <div className={`flex shrink-0 items-center justify-between border-t px-4 py-2 text-xs ${bgSurface}`}>
                <div className="truncate">
                  <span className="font-semibold text-[#0077FF]">
                    {editingMsg ? 'Редактирование: ' : `Ответ @${replyTo?.author}: `}
                  </span>
                  <span className={muted}>{editingMsg ? editingMsg.text : replyTo?.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReplyTo(null);
                    setEditingMsg(null);
                    setInputText('');
                  }}
                  className={muted}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <form onSubmit={handleSend} className={`flex shrink-0 items-center gap-2 border-t p-3 ${bgSurface}`}>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*"
                onChange={handleFileSelected}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                title="Прикрепить фото или видео (до 10 МБ)"
                className={`btn-tactile flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${muted} ${bgItem}`}
              >
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
              </button>

              {recording ? (
                <div className="flex flex-1 items-center gap-2 rounded-full bg-red-500/15 px-4 py-2.5 text-xs font-medium text-red-400">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                  <span>Запись голосового... 0:{String(recordSec).padStart(2, '0')}</span>
                </div>
              ) : (
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Сообщение..."
                  className={`flex-1 rounded-full px-4 py-2.5 text-sm focus:outline-none ${bgInput}`}
                />
              )}

              {inputText.trim() ? (
                <button
                  type="submit"
                  style={{ backgroundColor: accentColor }}
                  className="btn-tactile flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
                >
                  <Send className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleToggleVoiceRecord}
                  title={recording ? 'Остановить и отправить' : 'Записать голосовое'}
                  className={`btn-tactile flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white ${
                    recording ? 'bg-red-500' : 'bg-[#0077FF]'
                  }`}
                >
                  {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
              )}
            </form>
          </>
        ) : section === 'channels' && selectedChannel ? (
          <>
            <header className={`flex h-14 shrink-0 items-center justify-between border-b px-4 ${bgSurface}`}>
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
                style={{ backgroundColor: accentColor }}
                className="btn-tactile inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-medium text-white"
              >
                <Bell className="h-3.5 w-3.5" />
                <span>Подписаться</span>
              </button>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto p-5 space-y-3">
              {channelPosts.map((p) => (
                <div key={p.id} className={`max-w-2xl rounded-2xl border p-4 shadow-sm ${bgSurface}`}>
                  <div className="mb-1 text-xs font-semibold text-[#0077FF]">{selectedChannel.title}</div>
                  <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-sm leading-relaxed">{p.text}</p>
                </div>
              ))}
            </div>

            {!selectedChannel.owner || selectedChannel.owner === active.username ? (
              <form onSubmit={handleSend} className={`flex shrink-0 items-center gap-2 border-t p-3 ${bgSurface}`}>
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Опубликовать пост..."
                  className={`flex-1 rounded-full px-4 py-2.5 text-sm focus:outline-none ${bgInput}`}
                />
                <button
                  type="submit"
                  style={{ backgroundColor: accentColor }}
                  className="btn-tactile flex h-10 w-10 items-center justify-center rounded-full text-white"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <div className={`shrink-0 border-t py-3 text-center text-xs ${bgSurface} ${muted}`}>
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

      {/* Persistent Incoming Call Modal (survives page reload!) */}
      {incomingCall && !activeCall && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className={`w-full max-w-sm rounded-3xl border p-7 text-center shadow-2xl ${bgSurface}`}>
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-[#0077FF] to-[#4BB34B] text-2xl font-bold text-white ring-8 ring-[#4BB34B]/20 animate-pulse">
              {incomingCall.from[0]?.toUpperCase()}
            </div>
            <h3 className="mt-4 text-lg font-bold">@{incomingCall.from}</h3>
            <p className={`mt-1 text-xs ${muted}`}>
              {incomingCall.withVideo ? 'Входящий видеозвонок Vondic HD...' : 'Входящий голосовой звонок Vondic HD...'}
            </p>
            <div className="mt-7 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleDeclineIncoming}
                className="btn-tactile flex items-center justify-center gap-2 rounded-2xl bg-red-500 py-3 text-sm font-semibold text-white hover:bg-red-600"
              >
                <PhoneOff className="h-4 w-4" />
                <span>Отклонить</span>
              </button>
              <button
                type="button"
                onClick={() => handleJoinCall(incomingCall.room, { withVideo: incomingCall.withVideo })}
                className="btn-tactile flex items-center justify-center gap-2 rounded-2xl bg-[#4BB34B] py-3 text-sm font-semibold text-white hover:bg-[#52C452]"
              >
                <Phone className="h-4 w-4" />
                <span>Принять</span>
              </button>
            </div>
          </div>
        </div>
      )}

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
              style={{ backgroundColor: accentColor }}
              className="btn-tactile mt-4 w-full rounded-xl py-2.5 text-sm font-medium text-white"
            >
              Создать
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
