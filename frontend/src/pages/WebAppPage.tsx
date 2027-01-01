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
  Gauge,
  Maximize2,
  Minimize2,
  Bot as BotIcon,
  ExternalLink,
  AlertTriangle,
  SlidersHorizontal,
  Pin,
  BellOff,
  Forward,
  Smile,
  CircleDot,
  ChevronUp,
  ChevronDown,
  Lock,
  Clock,
  BarChart3,
  Eye,
  MessageSquare,
  Volume2,
  Radio,
  FolderPlus,
  AppWindow,
  Menu,
  Bold,
  Italic,
  Strikethrough,
  Code,
  EyeOff,
  UserX,
  Archive,
  MoreVertical,
  Eraser,
  ChevronRight,
  Newspaper,
  RefreshCw,
  CheckCircle2,
  UserCircle,
  SquarePen,
  Globe,
  ShieldCheck,
  User,
  LifeBuoy,
  Flag,
  QrCode,
  FolderOpen,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { VondicLogo } from '../components/VondicLogo';
import { QrCodeModal } from '../components/QrCodeModal';
import { ReportModal, type ReportTarget } from '../components/ReportModal';
import { SharedMediaModal } from '../components/SharedMediaModal';
import { getMutedMap, isItemMuted, setItemMute } from '../lib/chatPrefs';
import { ChatSettingsModal, getWallpaperCss } from '../components/ChatSettingsModal';
import { ChannelSettingsModal } from '../components/ChannelSettingsModal';
import { CreateGroupModal } from '../components/CreateGroupModal';
import { UserProfileModal } from '../components/UserProfileModal';
import {
  getNetworkInfo,
  isWeakConnection,
  shouldUseGrpcTransport,
  grpcCall,
} from '../lib/grpcTransport';
import {
  cacheSaveJson,
  cacheReadJson,
  cacheSaveChatMessages,
  cacheReadChatMessages,
  readOutbox,
  enqueueOutboxMessage,
  removeOutboxMessage,
} from '../lib/offlineCache';
import {
  RichMessageText,
  LightboxItem,
  isStickerMessage,
  getMessagePreviewText,
} from '../components/RichMessageText';
import { EmojiStickerPicker } from '../components/EmojiStickerPicker';
import { MediaLightbox, ForwardMessageModal } from '../components/ChatStep1Overlays';
import {
  PollCard,
  CreatePollModal,
  CreateFolderModal,
  type PollItem,
  type PollVoteItem,
  type ChannelCommentItem,
} from '../components/ChannelPollsPanel';
import {
  StoriesStrip,
  StoryViewerModal,
  CreateStoryModal,
  ScheduleMessageModal,
  MiniAppModal,
  type StoryItem,
} from '../components/EcosystemOverlays';
import { ensureE2eeKeypair, e2eeEncrypt, e2eeDecrypt, e2eeEncryptBlob } from '../lib/e2ee';
import {
  CallHistoryModal,
  CallMiniPiPWindow,
  TopicsBar,
  ChatSearchV2Bar,
  MentionAutocompletePopover,
  BotInlinePopover,
  type InlineBotResult,
} from '../components/VondicV2Overlays';
import { createVideoBackgroundProcessor, type ProcessedVideoTrack, type VideoBgMode } from '../lib/videoEffects';
import { VondicCallRecorder } from '../lib/callRecorder';
import {
  PhotoEditorModal,
  GlobalAudioPlayerBar,
  CreateChecklistModal,
  ShareContactModal,
  AppPasscodeLockOverlay,
  type GlobalAudioTrack,
} from '../components/ParityModals';
import {
  CommandPaletteModal,
  AlbumComposerModal,
  LiveRoomModal,
  SavedRemindersModal,
  type LiveRoomState,
} from '../components/V25Modals';
import {
  loadAppearancePrefs,
  resolveGlobalWallpaperCss,
  type AppearancePrefs,
} from '../lib/appearance';
import {
  enqueueOutboxMessage as idbEnqueueOutbox,
  getAllOutboxMessages as idbGetAllOutbox,
  removeOutboxMessage as idbRemoveOutbox,
} from '../lib/offlineOutbox';
import {
  getPasscodeTimeoutMin,
  isAppLocked,
  isPasscodeEnabled,
  lockAppNow,
} from '../lib/appPasscode';
import { syncExistingWebPush, unsubscribeWebPush } from '../lib/push';
import {
  notifyIncomingMessage,
  notifyIncomingCall,
  stopIncomingCallRingtone,
  notifyFriendEvent,
  notifyChannelPost,
  playCallConnectedSound,
  playCallEndedSound,
} from '../lib/notifications';
import { useSecureMedia } from '../lib/mediaLoader';
import {
  compressImageToWebp,
  compressVideoToWebm,
  isImageFileName,
  isVideoFileName,
} from '../lib/mediaCompress';

function SecureAvatarImg({ url, alt, className }: { url: string; alt: string; className: string }) {
  const src = useSecureMedia(url);
  if (!src) return null;
  return <img src={src} alt={alt} className={className} />;
}
import {
  getAccounts,
  getActiveAccount,
  switchAccount,
  removeAccount,
  MAX_ACCOUNTS,
} from '../lib/accounts';
import {
  VondicRtcSession,
  VondicGroupRtcManager,
  RtcConnectionStats,
  type GroupRemotePeer,
} from '../lib/webrtc';
import type { VondicLiveKitSession } from '../lib/livekit';
import { API_BASE, WS_URL, resolveMediaUrl } from '../lib/config';
import { safeExternalUrl } from '../lib/security';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

interface WebAppPageProps {
  onNavigate: (path: string) => void;
}

interface ChatItem {
  id: string;
  title: string;
  description?: string;
  avatar_url?: string;
  wallpaper?: string;
  accent_color?: string;
  pinned?: string;
  muted?: string;
  archived?: string;
  marked_unread?: string;
  permissions_json?: string;
  antispam_json?: string;
  is_banned?: string;
  is_group: string;
  members?: string;
  created_by?: string;
  invite_code?: string;
  public_slug?: string;
  admins?: string;
  banned?: string;
  slow_mode_sec?: string;
  is_secret?: string;
  ttl_seconds?: string;
}

interface ChannelItem {
  slug: string;
  title: string;
  description?: string;
  avatar_url?: string;
  owner?: string;
  subscribers: string;
  is_private?: string;
  is_banned?: string;
  discussion_chat_id?: string;
}

interface ChannelPostItem {
  id: string;
  channel_slug?: string;
  author: string;
  text: string;
  views?: string;
  reactions?: string;
  comments_count?: string;
  created_at?: string;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface MessageItem {
  id: string;
  chat_id: string;
  author: string;
  text: string;
  reactions?: string;
  reply_to_id?: string;
  reply_author?: string;
  reply_preview?: string;
  forwarded_from?: string;
  pinned?: string;
  silent?: string;
  read_by?: string;
  is_e2ee?: string;
  expires_at?: string;
  scheduled_at?: string;
  ts: string;
}

interface CallItem {
  id: string;
  title: string;
  codec: string;
  host?: string;
  participants: string;
  status?: string;
  is_group?: string;
  active_members?: string;
}

function GroupPeerTile({
  peer,
  volume,
  accentColor,
  onExpand,
}: {
  peer: GroupRemotePeer;
  volume: number;
  accentColor: string;
  onExpand?: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [peerVol, setPeerVol] = useState(1);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.srcObject = peer.stream;
      audioRef.current.volume = Math.max(0, Math.min(1, volume * peerVol));
      audioRef.current.play().catch(() => {});
    }
    if (videoRef.current) {
      videoRef.current.srcObject = peer.hasVideo ? peer.stream : null;
    }
  }, [peer.stream, peer.hasVideo, volume, peerVol]);

  return (
    <div
      onClick={onExpand}
      className="group relative h-full w-full min-h-0 min-w-0 cursor-pointer overflow-hidden rounded-xl border-2 border-white/[0.08] bg-[#0D1117]"
    >
      <audio ref={audioRef} autoPlay />
      {peer.hasVideo ? (
        <video ref={videoRef} autoPlay muted playsInline className="absolute inset-0 h-full w-full bg-black object-contain" />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center">
          <div
            style={{ backgroundColor: accentColor }}
            className="flex h-12 w-12 items-center justify-center rounded-full text-base font-bold text-white ring-4 ring-white/10"
          >
            {peer.username[0]?.toUpperCase()}
          </div>
          <span className="mt-2 text-xs font-medium text-white">@{peer.username}</span>
        </div>
      )}
      <span className="absolute bottom-2 left-2 z-10 rounded-md bg-black/65 px-2 py-0.5 text-[10px] text-white">
        @{peer.username}
      </span>
      <div
        onClick={(e) => e.stopPropagation()}
        className="absolute bottom-2 right-2 z-10 flex items-center gap-1 rounded-md bg-black/70 px-2 py-0.5 text-[9px] text-white opacity-0 transition-opacity group-hover:opacity-100"
      >
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={peerVol}
          onChange={(e) => setPeerVol(Number(e.target.value))}
          title={`Громкость @${peer.username}`}
          className="w-12 accent-[#0077FF]"
        />
        <span>{Math.round(peerVol * 100)}%</span>
      </div>
      <span className="absolute top-2 right-2 z-10 rounded bg-black/65 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-[#7CC0FF]">
        {peer.iceState === 'connected' || peer.iceState === 'completed' ? 'HD' : '…'}
      </span>
    </div>
  );
}

interface FriendItem {
  id: string;
  user_name: string;
  friend_name: string;
  status: string;
}

interface SearchResults {
  users: { id: string; username: string; display_name: string; bio: string; avatar_url?: string }[];
  channels: ChannelItem[];
}

interface BotInlineBtn {
  text: string;
  callback_data?: string;
  url?: string;
  web_app?: { url: string; title?: string };
  style?: 'primary' | 'secondary' | 'success' | 'danger';
}

interface BotModalDef {
  id: string;
  title: string;
  submit_text?: string;
  fields: { name: string; label: string; placeholder?: string }[];
}

interface BotUiPayload {
  inline?: BotInlineBtn[][];
  keyboard?: (string | BotInlineBtn)[][];
  keyboard_replace_input?: boolean;
  keyboard_remove?: boolean;
  modal?: BotModalDef;
}

interface BotKeyboardState {
  rows: BotInlineBtn[][];
  replaceInput: boolean;
  botUsername: string;
}

function normalizeBotKeyboard(raw: (string | BotInlineBtn)[][]): BotInlineBtn[][] {
  return raw.map((row) =>
    row.map((cell) =>
      typeof cell === 'string' ? { text: cell, style: 'secondary' as const } : cell
    )
  );
}

function parseBotMessage(raw: string): { text: string; ui: BotUiPayload | null } {
  const marker = '[bot_ui:';
  const idx = raw.indexOf(marker);
  if (idx === -1 || !raw.endsWith(']')) {
    return { text: raw, ui: null };
  }
  const text = raw.slice(0, idx).trimEnd();
  const jsonPart = raw.slice(idx + marker.length, -1);
  try {
    return { text, ui: JSON.parse(jsonPart) as BotUiPayload };
  } catch {
    return { text: raw, ui: null };
  }
}

function isBotUsername(name: string): boolean {
  const l = name.toLowerCase();
  return l === 'vondic' || l === 'botfather' || l.endsWith('_bot') || l.endsWith('bot');
}

function isSystemBotUsername(name: string): boolean {
  const l = name.toLowerCase();
  return l === 'vondic' || l === 'botfather';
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

function isChatBanned(chat: ChatItem): boolean {
  return chat.is_banned === 't' || chat.is_banned === 'true';
}

function isChannelBanned(ch: ChannelItem): boolean {
  return ch.is_banned === 't' || ch.is_banned === 'true';
}

function getChatDisplayTitle(chat: ChatItem, myUsername: string): string {
  if (isChatBanned(chat)) return 'Удаленный аккаунт';
  if (chat.id.startsWith('saved_')) return 'Избранное';
  const peer = getDmPeer(chat, myUsername);
  if (peer && peer.toLowerCase() === 'vondic') return 'Вондик';
  return peer || chat.title;
}

function formatTypingLabel(action: string, username: string, isGroup: boolean): string {
  const prefix = isGroup ? `@${username} ` : '';
  if (action === 'recording_voice') return `${prefix}записывает голосовое…`;
  if (action === 'recording_video') return `${prefix}записывает кружочек…`;
  if (action === 'uploading') return `${prefix}отправляет файл…`;
  return `${prefix}печатает…`;
}

function isMessageReadByOther(m: MessageItem, myUsername: string): boolean {
  const rb = m.read_by || '';
  if (!rb) return false;
  return rb
    .split(',')
    .map((s) => s.trim())
    .some((u) => u && u !== myUsername);
}

interface ChatPinItem {
  id: string;
  chat_id: string;
  message_id: string;
  pinned_by: string;
  scope: 'all' | 'self' | string;
  created_at?: string;
}

function parseReactions(raw: string | undefined, myUsername: string): {
  entries: Array<{ emoji: string; count: number; mine: boolean }>;
  counts: Record<string, number>;
  mineMap: Record<string, boolean>;
} {
  const counts: Record<string, number> = {};
  const mineMap: Record<string, boolean> = {};
  const order: string[] = [];
  if (!raw) return { entries: [], counts, mineMap };
  for (const tok of raw.split(' ').filter(Boolean)) {
    const sep = tok.indexOf('|');
    const em = sep >= 0 ? tok.slice(0, sep) : tok;
    const uname = sep >= 0 ? tok.slice(sep + 1) : '';
    if (!em) continue;
    if (!(em in counts)) order.push(em);
    counts[em] = (counts[em] || 0) + 1;
    if (uname && uname === myUsername) mineMap[em] = true;
  }
  return {
    entries: order.map((emoji) => ({ emoji, count: counts[emoji], mine: Boolean(mineMap[emoji]) })),
    counts,
    mineMap,
  };
}

export function WebAppPage({ onNavigate }: WebAppPageProps) {
  const [, setTick] = useState(0);
  const accounts = getAccounts();
  const active = getActiveAccount();

  const [themeMode, setThemeMode] = useState(() => localStorage.getItem('vondic_theme') || 'light');
  const [accentColor, setAccentColor] = useState(() => {
    const saved = localStorage.getItem('vondic_accent');
    return !saved || saved === '#0077FF' || saved === '#2D81E0' ? '#0088CC' : saved;
  });
  const [fontSizePx, setFontSizePx] = useState(() => Number(localStorage.getItem('vondic_font_size') || '14'));
  const dark = themeMode !== 'light';

  const [section, setSection] = useState<'chats' | 'news' | 'calls' | 'friends'>('chats');
  const [userRole, setUserRole] = useState<'admin' | 'user'>('user');
  const [folder, setFolder] = useState<'all' | 'direct' | 'channels' | 'groups'>('all');
  const [searchQ, setSearchQ] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const mobileSearchInputRef = useRef<HTMLInputElement | null>(null);
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  // Sync mobile status bar theme-color with active Vondic theme
  useEffect(() => {
    const color = themeMode === 'midnight' ? '#111524' : themeMode !== 'light' ? '#17212B' : '#FFFFFF';
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"][data-vondic-dynamic="1"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      meta.setAttribute('data-vondic-dynamic', '1');
      document.head.appendChild(meta);
    }
    meta.content = color;
    document.documentElement.classList.toggle('dark', themeMode !== 'light');
  }, [themeMode]);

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
  const selectedChannelRef = useRef<ChannelItem | null>(null);
  useEffect(() => {
    selectedChannelRef.current = selectedChannel;
  }, [selectedChannel]);
  const [subscribedChannels, setSubscribedChannels] = useState<string[]>([]);
  const subscribedChannelsRef = useRef<string[]>([]);
  useEffect(() => {
    subscribedChannelsRef.current = subscribedChannels;
  }, [subscribedChannels]);
  const [pendingChannelSlugs, setPendingChannelSlugs] = useState<string[]>([]);
  const [newChannelPrivate, setNewChannelPrivate] = useState(false);
  const [profileUsername, setProfileUsername] = useState<string | null>(null);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [deletingMsgIds, setDeletingMsgIds] = useState<string[]>([]);
  const [deletingPostIds, setDeletingPostIds] = useState<string[]>([]);
  const [weakNet, setWeakNet] = useState<boolean>(() => isWeakConnection());
  const usingGrpc = shouldUseGrpcTransport();
  const [activeCall, setActiveCall] = useState<CallItem | null>(null);
  const activeCallRef = useRef<CallItem | null>(null);
  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);
  const [callExpanded, setCallExpanded] = useState(false);
  const [callCollapsed, setCallCollapsed] = useState(false);
  const [dataSaver, setDataSaver] = useState(false);
  const [incomingCall, setIncomingCall] = useState<{ room: CallItem; from: string; withVideo?: boolean } | null>(null);
  const incomingCallRef = useRef<{ room: CallItem; from: string; withVideo?: boolean } | null>(null);
  useEffect(() => {
    incomingCallRef.current = incomingCall;
    if (incomingCall && !activeCall) {
      notifyIncomingCall(incomingCall.from, Boolean(incomingCall.withVideo));
    } else {
      stopIncomingCallRingtone();
    }
    return () => {
      stopIncomingCallRingtone();
    };
  }, [incomingCall, activeCall]);
  const [showConnInfo, setShowConnInfo] = useState(false);
  const [rtcStats, setRtcStats] = useState<RtcConnectionStats>({
    iceState: 'new',
    connState: 'connecting',
    rttMs: null,
    candidateType: '—',
    audioKbps: 0,
    videoKbps: 0,
    packetsLost: 0,
  });

  // Media upload, voice & circular video-note recording state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordMode, setRecordMode] = useState<'voice' | 'videonote'>('voice');
  const [recordSec, setRecordSec] = useState(0);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);
  const videoNotePreviewRef = useRef<HTMLVideoElement | null>(null);
  const videoNoteStreamRef = useRef<MediaStream | null>(null);

  // Step 1 Telegram-grade UX state: drafts, unread, typing, forward, picker, lightbox, search, pagination
  const [drafts, setDrafts] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem('vondic_drafts_v1') || '{}');
    } catch {
      return {};
    }
  });
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [mentionCounts, setMentionCounts] = useState<Record<string, number>>({});
  const [activeTopicId, setActiveTopicId] = useState<string>('');
  const [callHistoryOpen, setCallHistoryOpen] = useState(false);
  const [callE2eeActive, setCallE2eeActive] = useState(false);
  const [callRecording, setCallRecording] = useState(false);
  const [callInviteChatIds, setCallInviteChatIds] = useState<string[]>([]);
  const [callInviteModalOpen, setCallInviteModalOpen] = useState(false);
  const [videoBgMode, setVideoBgMode] = useState<VideoBgMode>('none');
  const callRecorderRef = useRef<VondicCallRecorder | null>(null);
  const videoBgProcRef = useRef<ProcessedVideoTrack | null>(null);
  const [inlineBotState, setInlineBotState] = useState<{
    bot: string;
    query: string;
    queryId: string;
    results: InlineBotResult[];
    loading: boolean;
  } | null>(null);
  const [channelScheduleAt, setChannelScheduleAt] = useState<string>('');
  const [appLocked, setAppLocked] = useState<boolean>(() => isAppLocked());
  const [globalAudio, setGlobalAudio] = useState<GlobalAudioTrack | null>(null);
  const [showArchive, setShowArchive] = useState(false);
  const [archivedChannelSlugs, setArchivedChannelSlugs] = useState<string[]>([]);
  const [chatListMenu, setChatListMenu] = useState<{ chat: ChatItem; x: number; y: number } | null>(null);
  const [channelListMenu, setChannelListMenu] = useState<{ channel: ChannelItem; x: number; y: number } | null>(null);
  const [sharedMediaOpen, setSharedMediaOpen] = useState(false);
  const [qrModal, setQrModal] = useState<{ title: string; subtitle?: string; url: string } | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [mutedMap, setMutedMap] = useState<Record<string, number>>(() => getMutedMap(active?.username || ''));
  const [selectedMsgIds, setSelectedMsgIds] = useState<string[]>([]);
  const [photoEditorFile, setPhotoEditorFile] = useState<File | null>(null);
  const [albumFiles, setAlbumFiles] = useState<File[] | null>(null);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [activeLiveRoom, setActiveLiveRoom] = useState<LiveRoomState | null>(null);
  const [liveRoomModalOpen, setLiveRoomModalOpen] = useState(false);
  const [captchaRequired, setCaptchaRequired] = useState(false);
  const [appearancePrefs, setAppearancePrefs] = useState<AppearancePrefs>(() => loadAppearancePrefs());
  const draftSyncTimerRef = useRef<number | null>(null);
  const [checklistModalOpen, setChecklistModalOpen] = useState(false);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [sendSilent, setSendSilent] = useState(false);
  const swipeTouchXRef = useRef<number | null>(null);
  const [typingMap, setTypingMap] = useState<Record<string, { username: string; action: string; until: number }>>({});
  const lastTypingSentRef = useRef<number>(0);
  const [forwardMsg, setForwardMsg] = useState<MessageItem | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [lightboxItem, setLightboxItem] = useState<LightboxItem | null>(null);
  const [chatSearchOpen, setChatSearchOpen] = useState(false);
  const [chatSearchQ, setChatSearchQ] = useState('');
  const [chatSearchIdx, setChatSearchIdx] = useState(0);
  const [highlightMsgId, setHighlightMsgId] = useState<string | null>(null);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const msgListRef = useRef<HTMLDivElement | null>(null);
  const skipAutoScrollRef = useRef(false);

  // WebRTC call state
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(true);
  const [screenSharing, setScreenSharing] = useState(false);
  const rtcRef = useRef<VondicRtcSession | VondicGroupRtcManager | VondicLiveKitSession | null>(null);
  const [groupPeers, setGroupPeers] = useState<GroupRemotePeer[]>([]);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [remotePeerName, setRemotePeerName] = useState('');

  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [chatPins, setChatPins] = useState<ChatPinItem[]>([]);
  const [activePinIdx, setActivePinIdx] = useState(0);
  const [pinChoiceMsg, setPinChoiceMsg] = useState<MessageItem | null>(null);
  const [allPinsModalOpen, setAllPinsModalOpen] = useState(false);
  const pinnedEntriesRef = useRef<Array<{ msg: MessageItem; scope: 'all' | 'self'; pinnedBy: string }>>([]);
  const [channelPosts, setChannelPosts] = useState<ChannelPostItem[]>([]);
  const [hasMoreChannelPosts, setHasMoreChannelPosts] = useState(false);
  const [loadingOlderChannelPosts, setLoadingOlderChannelPosts] = useState(false);
  const channelListRef = useRef<HTMLDivElement | null>(null);
  const channelBottomRef = useRef<HTMLDivElement | null>(null);
  const skipChannelAutoScrollRef = useRef(false);

  // News Feed state (shuffled unseen posts + "Вы всё просмотрели" + "Посмотреть ещё раз" + dynamic pagination)
  const [newsPosts, setNewsPosts] = useState<ChannelPostItem[]>([]);
  const [newsLoading, setNewsLoading] = useState(false);
  const [newsHasMore, setNewsHasMore] = useState(false);
  const [newsOldestTs, setNewsOldestTs] = useState<number>(0);
  const [newsReplayMode, setNewsReplayMode] = useState(false);
  const [newsLoadedOnce, setNewsLoadedOnce] = useState(false);
  const [newsScrolledToEnd, setNewsScrolledToEnd] = useState(false);
  const newsFeedRef = useRef<HTMLDivElement | null>(null);
  const newsViewedSentRef = useRef<Set<string>>(new Set());
  const newsViewedStorageKey = active ? `vondic_news_viewed_${active.username}` : 'vondic_news_viewed';
  const readNewsViewedSet = (): Set<string> => {
    try {
      const raw = localStorage.getItem(newsViewedStorageKey);
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr : []);
    } catch {
      return new Set();
    }
  };
  const markNewsViewedBatch = (ids: string[]) => {
    if (ids.length === 0) return;
    const set = readNewsViewedSet();
    ids.forEach((id) => set.add(id));
    try {
      localStorage.setItem(newsViewedStorageKey, JSON.stringify(Array.from(set).slice(-1500)));
    } catch {
      // ignore quota
    }
  };
  const [decryptedMap, setDecryptedMap] = useState<Record<string, string>>({});

  // Step 2: Custom folders, polls & channel comments
  const [customFolders, setCustomFolders] = useState<Array<{ id: string; title: string; chat_ids: string }>>([]);
  const [activeCustomFolderId, setActiveCustomFolderId] = useState<string | null>(null);
  const [createFolderOpen, setCreateFolderOpen] = useState(false);
  const [polls, setPolls] = useState<PollItem[]>([]);
  const [pollVotes, setPollVotes] = useState<PollVoteItem[]>([]);
  const [createPollTarget, setCreatePollTarget] = useState<{ id: string; type: 'chat' | 'channel' } | null>(null);
  const [expandedCommentsPostId, setExpandedCommentsPostId] = useState<string | null>(null);
  const [commentsByPost, setCommentsByPost] = useState<Record<string, ChannelCommentItem[]>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [loadingCommentsPostId, setLoadingCommentsPostId] = useState<string | null>(null);

  // Step 3: Discord-grade call controls (devices, volume, VAD, PTT, SFU mode)
  const [callDevicesOpen, setCallDevicesOpen] = useState(false);
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [videoInputs, setVideoInputs] = useState<MediaDeviceInfo[]>([]);
  const [audioOutputs, setAudioOutputs] = useState<MediaDeviceInfo[]>([]);
  const [remoteVolume, setRemoteVolume] = useState(1);
  const [pttMode, setPttMode] = useState(false);
  const [pttHolding, setPttHolding] = useState(false);
  const [localSpeaking, setLocalSpeaking] = useState(false);
  const [remoteSpeaking, setRemoteSpeaking] = useState(false);
  const [sfuMode, setSfuMode] = useState<'p2p' | 'sfu'>('p2p');

  // Step 5: Stories, Scheduled messages & Bot Mini Apps
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [activeStory, setActiveStory] = useState<StoryItem | null>(null);
  const [createStoryOpen, setCreateStoryOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [activeMiniApp, setActiveMiniApp] = useState<{ title: string; url: string; botUsername: string } | null>(null);
  const [inputText, setInputText] = useState('');
  const [composerMenuOpen, setComposerMenuOpen] = useState(false);
  const [channelSettingsOpen, setChannelSettingsOpen] = useState(false);
  const [formatMenu, setFormatMenu] = useState<{
    x: number;
    y: number;
    start: number;
    end: number;
    target: 'chat' | 'channel';
    subOpen: boolean;
  } | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const channelInputRef = useRef<HTMLInputElement | null>(null);
  const recCancelRef = useRef(false);
  const [replyTo, setReplyTo] = useState<MessageItem | null>(null);
  const [editingMsg, setEditingMsg] = useState<MessageItem | null>(null);
  const [botKeyboard, setBotKeyboard] = useState<BotKeyboardState | null>(null);
  const [showInputOverride, setShowInputOverride] = useState(false);
  const [activeBotModal, setActiveBotModal] = useState<{
    botUsername: string;
    chatId: string;
    modal: BotModalDef;
  } | null>(null);
  const [botModalValues, setBotModalValues] = useState<Record<string, string>>({});

  const [createModal, setCreateModal] = useState<'chat' | 'channel' | 'call' | 'friend' | null>(null);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [modalValue, setModalValue] = useState('');
  const [chatSettingsOpen, setChatSettingsOpen] = useState(false);
  const [callSec, setCallSec] = useState(0);
  const [vpnBanner, setVpnBanner] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  function dismissVpnBanner() {
    localStorage.setItem('vondic_vpn_banner_dismissed', '1');
    setVpnBanner(false);
  }

  // Live call duration timer (MM:SS)
  useEffect(() => {
    if (!activeCall) {
      setCallSec(0);
      return;
    }
    const id = window.setInterval(() => setCallSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [activeCall?.id]);

  // IP / GeoIP / Device security tracker on /web entry (respects permanent user dismissal!)
  useEffect(() => {
    const alreadyDismissed = localStorage.getItem('vondic_vpn_banner_dismissed') === '1';
    fetch(`${API_BASE}/api/tracker/visit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active?.token || '', page: '/web' }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (!alreadyDismissed && d && (d.vpn_warning === 'true' || d.is_russia === 'false')) {
          setVpnBanner(true);
        } else {
          setVpnBanner(false);
        }
        if (d && d.security_alert === 'true') {
          toast.warning('Обнаружен вход с нового IP или страны — предупреждение отправлено на вашу почту');
        }
      })
      .catch(() => {});
  }, [active?.token]);

  function toggleTheme() {
    const next = dark ? 'light' : 'dark';
    setThemeMode(next);
    localStorage.setItem('vondic_theme', next);
    if (active?.token) {
      fetch(`${API_BASE}/api/users/me`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active.token, theme: next }),
      }).catch(() => {});
    }
  }

  // Monitor weak / offline network state & auto-flush queued text messages on reconnect
  useEffect(() => {
    const refreshNet = () => {
      const weak = isWeakConnection();
      setWeakNet(weak);
      if (!weak && active) {
        const queued = readOutbox(active.username);
        if (queued.length > 0) {
          queued.forEach((item) => {
            fetch(`${API_BASE}/api/chats/messages`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                token: active.token,
                chat_id: item.chatId,
                text: item.text,
                reply_to_id: item.replyToId || '',
                reply_author: item.replyAuthor || '',
                reply_preview: item.replyPreview || '',
              }),
            })
              .then((r) => r.json())
              .then((d) => {
                if (d && d.id) {
                  removeOutboxMessage(active.username, item.tempId);
                  setMessages((prev) =>
                    prev.map((m) => (m.id === item.tempId ? d : m))
                  );
                }
              })
              .catch(() => {});
          });
        }
      }
    };
    window.addEventListener('online', refreshNet);
    window.addEventListener('offline', refreshNet);
    const conn = getNetworkInfo();
    conn?.addEventListener?.('change', refreshNet);
    return () => {
      window.removeEventListener('online', refreshNet);
      window.removeEventListener('offline', refreshNet);
      conn?.removeEventListener?.('change', refreshNet);
    };
  }, [active?.token, active?.username]);

  // Load initial data + presence (instant hydration from offline cache + gRPC-Web on mobile/weak net)
  useEffect(() => {
    if (!active) return;
    const authBody = JSON.stringify({ token: active.token });
    const postJson = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: authBody };
    const authHeaders = { Authorization: `Bearer ${active.token}` };

    const cachedChats = cacheReadJson<ChatItem[]>(active.username, 'chats', []);
    if (cachedChats.length > 0) setChats(cachedChats);
    const cachedChannels = cacheReadJson<ChannelItem[]>(active.username, 'channels', []);
    if (cachedChannels.length > 0) setChannels(cachedChannels);
    const cachedSubs = cacheReadJson<string[]>(active.username, 'subs', []);
    if (cachedSubs.length > 0) setSubscribedChannels(cachedSubs);

    const loadChatsPromise = shouldUseGrpcTransport()
      ? grpcCall<ChatItem[]>('ListChats', { token: active.token }, { token: active.token })
      : fetch(`${API_BASE}/api/chats/list`, postJson).then((r) => r.json());
    loadChatsPromise
      .then((d) => {
        if (Array.isArray(d)) {
          setChats(d);
          cacheSaveJson(active.username, 'chats', d);
        }
      })
      .catch(() => {});

    const loadChannelsPromise = shouldUseGrpcTransport()
      ? grpcCall<ChannelItem[]>('ListChannels', {}, { token: active.token })
      : fetch(`${API_BASE}/api/channels`).then((r) => r.json());
    loadChannelsPromise
      .then((d) => {
        if (Array.isArray(d)) {
          setChannels(d);
          cacheSaveJson(active.username, 'channels', d);
        }
      })
      .catch(() => {});

    fetch(`${API_BASE}/api/calls`)
      .then((r) => r.json())
      .then((d) => Array.isArray(d) && setCalls(d))
      .catch(() => {});

    fetch(`${API_BASE}/api/friends/list`, postJson)
      .then((r) => r.json())
      .then((d) => Array.isArray(d) && setFriends(d))
      .catch(() => {});

    const loadPresencePromise = shouldUseGrpcTransport()
      ? grpcCall<{ online?: string[]; last_seen?: Record<string, number> }>('GetPresence', { token: active.token }, { token: active.token })
      : fetch(`${API_BASE}/api/presence`, { headers: authHeaders }).then((r) => r.json());
    loadPresencePromise
      .then((d) => {
        if (d && Array.isArray(d.online)) setOnlineUsers(d.online);
        if (d && d.last_seen) setLastSeenMap(d.last_seen);
      })
      .catch(() => {});

    // Load saved user personalization from PostgreSQL (respect local theme toggle if already set)
    fetch(`${API_BASE}/api/users/me`, postJson)
      .then((r) => r.json())
      .then((u) => {
        if (u && !u.error) {
          setUserRole(u.role === 'admin' ? 'admin' : 'user');
          if (u.theme && !localStorage.getItem('vondic_theme')) {
            setThemeMode(u.theme);
            localStorage.setItem('vondic_theme', u.theme);
          }
          if (u.accent_color && u.accent_color !== '#2D81E0' && u.accent_color !== '#0077FF') {
            setAccentColor(u.accent_color);
            localStorage.setItem('vondic_accent', u.accent_color);
          }
          const savedFs = Number(localStorage.getItem('vondic_font_size') || '14');
          setFontSizePx(savedFs);
        }
      })
      .catch(() => {});

    // Restore any active incoming call even after page reload!
    fetch(`${API_BASE}/api/calls/incoming`, postJson)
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

    fetch(`${API_BASE}/api/chats/unread`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (d && typeof d === 'object' && !Array.isArray(d) && !d.error) {
          const parsed: Record<string, number> = {};
          Object.entries(d).forEach(([k, v]) => {
            const n = Number(v);
            if (n > 0) parsed[k] = n;
          });
          setUnreadCounts(parsed);
        }
      })
      .catch(() => {});

    // Load custom chat folders & 24h Stories & publish E2EE identity key
    fetch(`${API_BASE}/api/folders/list`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token }),
    })
      .then((r) => r.json())
      .then((d) => Array.isArray(d) && setCustomFolders(d))
      .catch(() => {});

    fetch(`${API_BASE}/api/stories/list`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token }),
    })
      .then((r) => r.json())
      .then((d) => Array.isArray(d) && setStories(d))
      .catch(() => {});

    fetch(`${API_BASE}/api/channels/subscriptions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d)) {
          setSubscribedChannels(d.map((x: { channel_slug?: string }) => x.channel_slug || '').filter(Boolean));
          setArchivedChannelSlugs(
            d
              .filter((x: { archived?: string | boolean }) => x.archived === 't' || x.archived === 'true' || x.archived === true)
              .map((x: { channel_slug?: string }) => x.channel_slug || '')
              .filter(Boolean)
          );
        }
      })
      .catch(() => {});

    fetch(`${API_BASE}/api/channels/requests/my`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d)) {
          setPendingChannelSlugs(d.map((x: { channel_slug?: string }) => x.channel_slug || '').filter(Boolean));
        }
      })
      .catch(() => {});

    ensureE2eeKeypair(active.username, active.token).catch(() => {});
    syncExistingWebPush(active.token).catch(() => {});
    if (typeof navigator !== 'undefined' && typeof (navigator as unknown as { clearAppBadge?: () => Promise<void> }).clearAppBadge === 'function') {
      (navigator as unknown as { clearAppBadge: () => Promise<void> }).clearAppBadge().catch(() => {});
    }

    const pendingJoin = localStorage.getItem('vondic_pending_join');
    if (pendingJoin) {
      localStorage.removeItem('vondic_pending_join');
      fetch(`${API_BASE}/api/chats/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active.token, code: pendingJoin }),
      })
        .then((r) => r.json())
        .then((d) => {
          if (d?.id) {
            setChats((prev) => (prev.some((c) => c.id === d.id) ? prev : [d, ...prev]));
            toast.success(`Вы присоединились к группе «${d.title}»`);
          }
        })
        .catch(() => {});
    }
  }, [active?.token, active?.username]);

  // Reset speaking indicators when call ends (never attach AudioContext to live WebRTC streams —
  // in Firefox, createMediaStreamSource on WebRTC streams breaks hardware AEC echo cancellation!)
  useEffect(() => {
    if (!activeCall) {
      setLocalSpeaking(false);
      setRemoteSpeaking(false);
    }
  }, [activeCall?.id]);

  // Step 3: Push-to-Talk (Space bar hold)
  useEffect(() => {
    if (!activeCall || !pttMode) return;
    const setTrackEnabled = (on: boolean) => {
      localStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = on;
      });
      setMicMuted(!on);
      setPttHolding(on);
    };
    setTrackEnabled(false);
    const onDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      e.preventDefault();
      setTrackEnabled(true);
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      setTrackEnabled(false);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [activeCall?.id, pttMode]);

  // Step 4: Client-side E2EE decrypt for Secret Chat messages
  useEffect(() => {
    if (!active || !selectedChat) return;
    const peer = getDmPeer(selectedChat, active.username);
    if (!peer) return;
    const e2eeMsgs = messages.filter((m) => (m.text || '').startsWith('e2ee:') && !decryptedMap[m.id]);
    if (e2eeMsgs.length === 0) return;
    let alive = true;
    Promise.all(
      e2eeMsgs.map(async (m) => [m.id, await e2eeDecrypt(m.text, active.username, peer, active.token)] as const)
    ).then((pairs) => {
      if (!alive) return;
      setDecryptedMap((prev) => {
        const next = { ...prev };
        for (const [id, plain] of pairs) next[id] = plain;
        return next;
      });
    });
    return () => {
      alive = false;
    };
  }, [messages, selectedChat?.id, active?.username, active?.token]);

  // Auto-expire typing indicators every 1s
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      setTypingMap((prev) => {
        let changed = false;
        const next: typeof prev = {};
        for (const [k, v] of Object.entries(prev)) {
          if (v.until > now) next[k] = v;
          else changed = true;
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Attach circular video-note live camera preview when recording
  useEffect(() => {
    if (recording && recordMode === 'videonote' && videoNotePreviewRef.current && videoNoteStreamRef.current) {
      videoNotePreviewRef.current.srcObject = videoNoteStreamRef.current;
    }
  }, [recording, recordMode]);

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

  // Real-time WebSocket with auto-reconnect (React StrictMode & Firefox safe)
  useEffect(() => {
    if (!active) return;
    let disposed = false;
    let reconnectTimer: number | null = null;
    let ws: WebSocket | null = null;

    const connect = () => {
      if (disposed) return;
      const socket = new WebSocket(`${WS_URL}?user=${encodeURIComponent(active.username)}`);
      ws = socket;
      wsRef.current = socket;

      socket.onopen = () => {
        if (disposed) {
          socket.close();
          return;
        }
      };

      socket.onmessage = (ev) => {
        if (disposed) return;
        try {
          const parsed = JSON.parse(ev.data);
          if (parsed.event === 'presence.update' || parsed.event === 'presence.refresh') {
            fetch(`${API_BASE}/api/presence`, {
              headers: { Authorization: `Bearer ${active.token}` },
            })
              .then((r) => r.json())
              .then((d) => {
                if (d && Array.isArray(d.online)) setOnlineUsers(d.online);
                if (d && d.last_seen) setLastSeenMap(d.last_seen);
              })
              .catch(() => {});
          }
          if (parsed.event === 'session.revoked' && parsed.data && parsed.data.username === active.username) {
            fetch(`${API_BASE}/api/auth/me`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ token: active.token }),
            })
              .then((r) => r.json())
              .then((d) => {
                if (d && d.error) {
                  toast.error('Эта сессия была закрыта владельцем аккаунта');
                  const remaining = getAccounts().filter((a) => a.username !== active.username).map((a) => a.username);
                  void unsubscribeWebPush(active.token, remaining);
                  removeAccount(active.username);
                  setTick((t) => t + 1);
                }
              })
              .catch(() => {});
          }
          if (parsed.event === 'chat.new' && parsed.data) {
            const members: string = parsed.data.members || '';
            if (members.includes(`,${active.username},`)) {
              setChats((prev) =>
                prev.some((c) => c.id === parsed.data.id) ? prev : [parsed.data, ...prev]
              );
            }
          }
          if (parsed.event === 'chat.updated' && parsed.data) {
            const upd = parsed.data;
            setChats((prev) => prev.map((c) => (c.id === upd.id ? { ...c, ...upd } : c)));
            setSelectedChat((cur) => (cur && cur.id === upd.id ? { ...cur, ...upd } : cur));
          }
          if (parsed.event === 'chat.deleted' && parsed.data) {
            const delId = parsed.data.id;
            setChats((prev) => prev.filter((c) => c.id !== delId));
            setSelectedChat((cur) => (cur && cur.id === delId ? null : cur));
          }
          if (parsed.event === 'friend.update') {
            const fd = parsed.data || {};
            const involvesMe =
              !fd.user_name && !fd.friend_name
                ? true
                : fd.user_name === active.username || fd.friend_name === active.username;
            if (involvesMe) {
              if (fd.status === 'pending' && fd.friend_name === active.username) {
                notifyFriendEvent(`Новая заявка в контакты от @${fd.user_name}`);
                toast.info(`Новая заявка в контакты от @${fd.user_name}`);
              } else if (fd.status === 'accepted' && fd.user_name === active.username) {
                toast.success(`@${fd.friend_name} принял(а) вашу заявку в контакты`);
              }
              fetch(`${API_BASE}/api/friends/list`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: active.token }),
              })
                .then((r) => r.json())
                .then((d) => Array.isArray(d) && setFriends(d))
                .catch(() => {});
            }
          }
          if (parsed.event === 'message.new' && parsed.data) {
            const mChatId: string = parsed.data.chat_id;
            const mAuthor: string = parsed.data.author;
            setChats((prev) => {
              if (mChatId && !mChatId.startsWith('saved_') && !prev.some((c) => c.id === mChatId)) {
                fetch(`${API_BASE}/api/chats`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ token: active.token }),
                })
                  .then((r) => r.json())
                  .then((d) => Array.isArray(d) && setChats(d))
                  .catch(() => {});
              }
              return prev;
            });
            setTypingMap((prev) => {
              if (!prev[mChatId]) return prev;
              const copy = { ...prev };
              delete copy[mChatId];
              return copy;
            });
            if (selectedChatRef.current && mChatId === selectedChatRef.current.id) {
              setMessages((prev) =>
                prev.some((m) => m.id === parsed.data.id) ? prev : [...prev, parsed.data]
              );
              if (mAuthor !== active.username) {
                fetch(`${API_BASE}/api/chats/read`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ token: active.token, chat_id: mChatId }),
                }).catch(() => {});
              }
              const { ui } = parseBotMessage(parsed.data.text || '');
              if (ui?.keyboard_remove) {
                setBotKeyboard(null);
                setShowInputOverride(false);
              } else if (ui?.keyboard) {
                setBotKeyboard({
                  rows: normalizeBotKeyboard(ui.keyboard),
                  replaceInput: Boolean(ui.keyboard_replace_input),
                  botUsername: parsed.data.author,
                });
                if (ui.keyboard_replace_input) setShowInputOverride(false);
              }
              if (ui?.modal && parsed.data.author !== active.username) {
                setBotModalValues({});
                setActiveBotModal({
                  botUsername: parsed.data.author,
                  chatId: parsed.data.chat_id,
                  modal: ui.modal,
                });
              }
            } else if (mAuthor !== active.username && mChatId) {
              setUnreadCounts((prev) => ({ ...prev, [mChatId]: (prev[mChatId] || 0) + 1 }));
              const rawTxt: string = parsed.data.text || '';
              const isMention = rawTxt.toLowerCase().includes(`@${active.username.toLowerCase()}`);
              notifyIncomingMessage(`@${mAuthor}`, getMessagePreviewText(rawTxt || 'Новое сообщение'), isMention);
            }
          }
          if (parsed.event === 'story.new' && parsed.data) {
            setStories((prev) => (prev.some((s) => s.id === parsed.data.id) ? prev : [parsed.data, ...prev]));
          }
          if (parsed.event === 'poll.created' && parsed.data) {
            setPolls((prev) => (prev.some((p) => p.id === parsed.data.id) ? prev : [parsed.data, ...prev]));
          }
          if (parsed.event === 'poll.voted' && parsed.data) {
            const v = parsed.data;
            setPollVotes((prev) => [
              ...prev.filter((x) => !(x.poll_id === v.poll_id && x.username === v.username)),
              { id: `pv_${v.poll_id}_${v.username}`, poll_id: v.poll_id, username: v.username, option_idx: String(v.option_idx) },
            ]);
          }
          if (parsed.event === 'channel.created' && parsed.data) {
            const nc = parsed.data;
            if (nc.slug) {
              setChannels((prev) => (prev.some((c) => c.slug === nc.slug) ? prev : [nc, ...prev]));
              if (nc.owner === active.username) {
                setSubscribedChannels((prev) => (prev.includes(nc.slug) ? prev : [...prev, nc.slug]));
              }
            }
          }
          if (parsed.event === 'channel.subscribed' && parsed.data) {
            const cs = parsed.data;
            if (cs.slug) {
              if (cs.subscribers !== undefined) {
                setChannels((prev) =>
                  prev.map((c) => (c.slug === cs.slug ? { ...c, subscribers: String(cs.subscribers) } : c))
                );
                if (selectedChannelRef.current?.slug === cs.slug) {
                  setSelectedChannel((prev) => (prev ? { ...prev, subscribers: String(cs.subscribers) } : prev));
                }
              }
              if (cs.username === active.username) {
                if (cs.subscribed === 'true') {
                  setSubscribedChannels((prev) => (prev.includes(cs.slug) ? prev : [...prev, cs.slug]));
                } else {
                  setSubscribedChannels((prev) => prev.filter((s) => s !== cs.slug));
                }
              }
            }
          }
          if (parsed.event === 'channel.request_created' && parsed.data) {
            const rc = parsed.data;
            if (rc.slug) {
              setChannels((prev) =>
                prev.some((c) => c.slug === rc.slug)
                  ? prev
                  : [
                      {
                        slug: rc.slug,
                        title: rc.title || rc.slug,
                        description: rc.description || '',
                        avatar_url: rc.avatar_url || '',
                        owner: rc.owner || '',
                        subscribers: String(rc.subscribers || '0'),
                        is_private: 'true',
                      },
                      ...prev,
                    ]
              );
              if (rc.username === active.username) {
                setPendingChannelSlugs((prev) => (prev.includes(rc.slug) ? prev : [...prev, rc.slug]));
              }
            }
          }
          if (parsed.event === 'channel.post_new' && parsed.data) {
            const np = parsed.data;
            const slug: string = np.channel_slug || '';
            if (selectedChannelRef.current && selectedChannelRef.current.slug === slug) {
              setChannelPosts((prev) => (prev.some((p) => p.id === np.id) ? prev : [...prev, np]));
            }
            setNewsPosts((prev) => (prev.some((p) => p.id === np.id) ? prev : [np, ...prev]));
            if (np.author !== active.username && subscribedChannelsRef.current.includes(slug)) {
              const title = np.channel_title || slug;
              notifyChannelPost(title, np.text || 'Новый пост');
              toast.info(`📢 ${title}: ${(np.text || '').slice(0, 80)}`);
            }
          }
          if (parsed.event === 'channel.updated' && parsed.data) {
            const cu = parsed.data;
            setChannels((prev) => prev.map((c) => (c.slug === cu.slug ? { ...c, ...cu } : c)));
            if (selectedChannelRef.current && selectedChannelRef.current.slug === cu.slug) {
              setSelectedChannel((prev) => (prev ? { ...prev, ...cu } : prev));
            }
          }
          if (parsed.event === 'channel.deleted' && parsed.data) {
            const dSlug = parsed.data.slug;
            setChannels((prev) => prev.filter((c) => c.slug !== dSlug));
            setSubscribedChannels((prev) => prev.filter((s) => s !== dSlug));
            setPendingChannelSlugs((prev) => prev.filter((s) => s !== dSlug));
            if (selectedChannelRef.current && selectedChannelRef.current.slug === dSlug) {
              setSelectedChannel(null);
              setChannelPosts([]);
            }
          }
          if (parsed.event === 'channel.request_updated' && parsed.data) {
            const ru = parsed.data;
            const rSlug: string = ru.slug || '';
            if (rSlug) {
              setChannels((prev) => {
                if (prev.some((c) => c.slug === rSlug)) {
                  return ru.subscribers !== undefined
                    ? prev.map((c) => (c.slug === rSlug ? { ...c, subscribers: String(ru.subscribers) } : c))
                    : prev;
                }
                if (ru.status === 'approved' && ru.title) {
                  return [
                    {
                      slug: rSlug,
                      title: ru.title,
                      description: ru.description || '',
                      avatar_url: ru.avatar_url || '',
                      owner: ru.owner || '',
                      subscribers: String(ru.subscribers || '1'),
                      is_private: ru.is_private || 'true',
                    },
                    ...prev,
                  ];
                }
                return prev;
              });
            }
            if (ru.username === active.username) {
              setPendingChannelSlugs((prev) => prev.filter((s) => s !== rSlug));
              if (ru.status === 'approved') {
                setSubscribedChannels((prev) => (prev.includes(rSlug) ? prev : [...prev, rSlug]));
                toast.success(`Ваша заявка в канал «${ru.title || rSlug}» одобрена!`);
              } else if (ru.status === 'rejected') {
                toast.error(`Ваша заявка в канал @${rSlug} отклонена`);
                if (selectedChannelRef.current?.slug === rSlug) {
                  setSelectedChannel(null);
                }
              }
            }
          }
          if (parsed.event === 'channel.post_reacted' && parsed.data) {
            setChannelPosts((prev) =>
              prev.map((p) => (p.id === parsed.data.id ? { ...p, reactions: parsed.data.reactions } : p))
            );
            setNewsPosts((prev) =>
              prev.map((p) => (p.id === parsed.data.id ? { ...p, reactions: parsed.data.reactions } : p))
            );
          }
          if (parsed.event === 'channel.comment' && parsed.data) {
            const cmt = parsed.data;
            setChannelPosts((prev) =>
              prev.map((p) =>
                p.id === cmt.post_id ? { ...p, comments_count: String(Number(p.comments_count || 0) + 1) } : p
              )
            );
            setNewsPosts((prev) =>
              prev.map((p) =>
                p.id === cmt.post_id ? { ...p, comments_count: String(Number(p.comments_count || 0) + 1) } : p
              )
            );
            setCommentsByPost((prev) => {
              const cur = prev[cmt.post_id] || [];
              if (cur.some((x) => x.id === cmt.id)) return prev;
              return { ...prev, [cmt.post_id]: [...cur, cmt] };
            });
          }
          if (parsed.event === 'message.edited' && parsed.data) {
            setMessages((prev) =>
              prev.map((m) => (m.id === parsed.data.id ? { ...m, text: parsed.data.text } : m))
            );
          }
          if (parsed.event === 'channel.post_deleted' && parsed.data && parsed.data.id) {
            const delPid: string = parsed.data.id;
            setDeletingPostIds((prev) => (prev.includes(delPid) ? prev : [...prev, delPid]));
            window.setTimeout(() => {
              setChannelPosts((prev) => prev.filter((p) => p.id !== delPid));
              setNewsPosts((prev) => prev.filter((p) => p.id !== delPid));
              setDeletingPostIds((prev) => prev.filter((id) => id !== delPid));
            }, 220);
          }
          if (parsed.event === 'message.deleted' && parsed.data) {
            const delMid: string = parsed.data.id;
            setDeletingMsgIds((prev) => (prev.includes(delMid) ? prev : [...prev, delMid]));
            window.setTimeout(() => {
              setMessages((prev) => prev.filter((m) => m.id !== delMid));
              setDeletingMsgIds((prev) => prev.filter((id) => id !== delMid));
            }, 220);
          }
          if (parsed.event === 'message.reacted' && parsed.data) {
            setMessages((prev) =>
              prev.map((m) => (m.id === parsed.data.id ? { ...m, reactions: parsed.data.reactions } : m))
            );
          }
          if (parsed.event === 'message.pinned' && parsed.data) {
            const pd = parsed.data;
            setMessages((prev) =>
              prev.map((m) => (m.id === pd.id ? { ...m, pinned: pd.pinned } : m))
            );
            if (selectedChatRef.current && pd.chat_id === selectedChatRef.current.id) {
              if (pd.pinned === 'true' || pd.pinned === 't') {
                setChatPins((prev) => {
                  const key = `pin_${pd.chat_id}_${pd.id}_all`;
                  if (prev.some((x) => x.message_id === pd.id && x.scope === 'all')) return prev;
                  return [
                    ...prev,
                    {
                      id: key,
                      chat_id: pd.chat_id,
                      message_id: pd.id,
                      pinned_by: pd.pinned_by || '',
                      scope: pd.scope || 'all',
                    },
                  ];
                });
              } else {
                setChatPins((prev) => prev.filter((x) => !(x.message_id === pd.id && x.scope === 'all')));
              }
            }
          }
          if (parsed.event === 'message.read' && parsed.data) {
            const { chat_id: rChatId, reader } = parsed.data;
            if (reader && selectedChatRef.current && rChatId === selectedChatRef.current.id) {
              setMessages((prev) =>
                prev.map((m) => {
                  const cur = m.read_by || '';
                  if (cur.includes(`,${reader},`)) return m;
                  return { ...m, read_by: cur ? `${cur}${reader},` : `,${reader},` };
                })
              );
            }
          }
          if (parsed.event === 'chat.typing' && parsed.data) {
            const { chat_id: tChatId, username: tUser, action: tAct } = parsed.data;
            if (tChatId && tUser && tUser !== active.username) {
              if (tAct === 'stop') {
                setTypingMap((prev) => {
                  if (!prev[tChatId]) return prev;
                  const copy = { ...prev };
                  delete copy[tChatId];
                  return copy;
                });
              } else {
                setTypingMap((prev) => ({
                  ...prev,
                  [tChatId]: { username: tUser, action: tAct || 'typing', until: Date.now() + 3600 },
                }));
              }
            }
          }
          if (parsed.event === 'call.created' && parsed.data) {
            setCalls((prev) =>
              prev.some((c) => c.id === parsed.data.id) ? prev : [parsed.data, ...prev]
            );
          }
          if (parsed.event === 'call.updated' && parsed.data) {
            const cu = parsed.data;
            const cid = cu.id || cu.room_id;
            if (cid) {
              setCalls((prev) => {
                const exists = prev.some((c) => c.id === cid);
                if (!exists) return [{ ...cu, id: cid }, ...prev];
                return prev.map((c) => (c.id === cid ? { ...c, ...cu, id: cid } : c));
              });
              if (activeCallRef.current?.id === cid) {
                setActiveCall((prev) => (prev ? { ...prev, ...cu, id: cid } : prev));
              }
            }
          }
          if (parsed.event === 'call.closed' && parsed.data) {
            const cid = parsed.data.id || parsed.data.room_id;
            if (cid) {
              setCalls((prev) =>
                prev.map((c) =>
                  c.id === cid ? { ...c, status: 'closed', participants: '0', active_members: '' } : c
                )
              );
              if (incomingCallRef.current?.room.id === cid) {
                setIncomingCall(null);
              }
              if (activeCallRef.current?.id === cid) {
                stopAllMedia();
                setActiveCall(null);
                toast.info('Звонок завершён и закрыт');
              }
            }
          }
          if (parsed.event === 'call.invite' && parsed.data && parsed.data.to === active.username) {
            const d = parsed.data;
            if (!activeCallRef.current || activeCallRef.current.id !== d.room_id) {
              setIncomingCall({
                room: { id: d.room_id, title: d.title || d.from, codec: 'opus-48khz-hd', participants: '1' },
                from: d.from,
                withVideo: d.with_video === 'true',
              });
            }
          }
          if (parsed.event === 'call.declined' && parsed.data) {
            const roomId = parsed.data.room_id;
            const byUser = parsed.data.by;
            const matchesIncoming = incomingCallRef.current?.room.id === roomId;
            const matchesActive = activeCallRef.current?.id === roomId;
            if (matchesIncoming) {
              setIncomingCall(null);
            }
            if ((matchesIncoming || matchesActive) && byUser && byUser !== active.username) {
              toast.info(`@${byUser} отклонил(а) звонок`);
            }
          }
          if (parsed.event === 'bot.toast' && parsed.data) {
            const bt = parsed.data;
            if (!bt.to_user || bt.to_user === active.username) {
              if (bt.show_alert === 'true') {
                toast.warning(`${bt.bot_username ? `@${bt.bot_username}: ` : ''}${bt.text || ''}`);
              } else {
                toast.info(`${bt.bot_username ? `@${bt.bot_username}: ` : ''}${bt.text || ''}`);
              }
            }
          }
          if (parsed.event === 'bot.inline_results' && parsed.data) {
            const ir = parsed.data;
            setInlineBotState((prev) =>
              prev && prev.queryId === ir.query_id
                ? { ...prev, results: Array.isArray(ir.results) ? ir.results : [], loading: false }
                : prev
            );
          }
          if (parsed.event === 'chat.mention' && parsed.data && parsed.data.to === active.username) {
            const mCid = parsed.data.chat_id;
            if (mCid && selectedChatRef.current?.id !== mCid) {
              setMentionCounts((prev) => ({ ...prev, [mCid]: (prev[mCid] || 0) + 1 }));
            }
            toast.info(`@${parsed.data.from} упомянул(а) вас`);
          }
          if (parsed.event === 'call.recording' && parsed.data) {
            if (activeCallRef.current?.id === parsed.data.room_id) {
              const on = parsed.data.recording_active === 'true';
              setCallRecording(on);
              if (parsed.data.by && parsed.data.by !== active.username) {
                toast.info(on ? `● @${parsed.data.by} начал(а) запись звонка` : `Запись звонка остановлена`);
              }
            }
          }
          if (parsed.event === 'chat.cleared' && parsed.data) {
            if (selectedChatRef.current?.id === parsed.data.chat_id) {
              setMessages([]);
              toast.info('История чата очищена');
            }
          }
          if (parsed.event === 'chat.draft' && parsed.data) {
            if (parsed.data.username === active.username && parsed.data.chat_id) {
              const cid = String(parsed.data.chat_id);
              const dt = String(parsed.data.draft_text || '');
              setDrafts((prev) => {
                const next = { ...prev };
                if (dt) next[cid] = dt;
                else delete next[cid];
                try {
                  localStorage.setItem('vondic_drafts_v1', JSON.stringify(next));
                } catch {
                  // ignore
                }
                return next;
              });
            }
          }
          if (parsed.event === 'chat.banned' && parsed.data) {
            const bid = String(parsed.data.chat_id || '');
            if (bid) {
              setChats((prev) =>
                prev.map((c) =>
                  c.id === bid
                    ? { ...c, is_banned: 'true', title: 'Удаленный аккаунт', avatar_url: '', description: '' }
                    : c
                )
              );
              if (selectedChatRef.current?.id === bid) {
                setSelectedChat(null);
                setMessages([]);
                setChatSettingsOpen(false);
                toast.error('Удаленный аккаунт — переписка удалена, вход в чат закрыт');
              }
            }
          }
          if (parsed.event === 'account.banned' && parsed.data) {
            const targetU = String(parsed.data.username || '');
            if (targetU && targetU.toLowerCase() === active.username.toLowerCase()) {
              toast.error('Ваш аккаунт был заблокирован администратором');
              removeAccount(active.username);
              onNavigate('/login');
            }
          }
          if (parsed.event === 'channel.banned' && parsed.data) {
            const bSlug = String(parsed.data.slug || '');
            if (bSlug) {
              setChannels((prev) =>
                prev.map((ch) =>
                  ch.slug === bSlug
                    ? { ...ch, is_banned: 'true', title: 'Удаленный аккаунт', avatar_url: '', description: '' }
                    : ch
                )
              );
              if (selectedChannelRef.current?.slug === bSlug) {
                setSelectedChannel(null);
                setChannelPosts([]);
                setChannelSettingsOpen(false);
                toast.error('Удаленный аккаунт — канал заблокирован, вход закрыт');
              }
            }
          }
          if ((parsed.event === 'live.started' || parsed.event === 'live.updated') && parsed.data) {
            const lr = parsed.data as LiveRoomState;
            const curChat = selectedChatRef.current;
            const curChan = selectedChannelRef.current;
            if (
              (lr.target_type === 'group' && curChat && curChat.id === lr.target_id) ||
              (lr.target_type === 'channel' && curChan && curChan.slug === lr.target_id)
            ) {
              setActiveLiveRoom(lr);
            }
          }
          if (parsed.event === 'live.ended' && parsed.data) {
            const endedId = String(parsed.data.id || '');
            setActiveLiveRoom((cur) => (cur && cur.id === endedId ? null : cur));
            setLiveRoomModalOpen(false);
          }
          if (parsed.event === 'reminder.fired' && parsed.data) {
            if (parsed.data.username === active.username) {
              toast.info(`⏰ Напоминание: ${parsed.data.text || ''}`);
            }
          }
          if (parsed.event?.startsWith('webrtc.') && rtcRef.current) {
            rtcRef.current.handleSignal(parsed);
          }
        } catch {
          // ignore
        }
      };

      socket.onclose = () => {
        if (wsRef.current === socket) wsRef.current = null;
        if (!disposed) {
          reconnectTimer = window.setTimeout(connect, 2000);
        }
      };
    };

    // Defer connect by 60ms so React 19 StrictMode's synchronous dev double-mount
    // cancels the timer before opening (and aborting) a handshake in Firefox.
    const startTimer = window.setTimeout(connect, 60);
    return () => {
      disposed = true;
      window.clearTimeout(startTimer);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (ws) {
        ws.onmessage = null;
        ws.onclose = null;
        if (ws.readyState === WebSocket.OPEN) {
          ws.close();
        } else if (ws.readyState === WebSocket.CONNECTING) {
          const pending = ws;
          pending.onopen = () => pending.close();
        }
        if (wsRef.current === ws) wsRef.current = null;
      }
    };
  }, [active?.token, active?.username]);

  useEffect(() => {
    if (skipAutoScrollRef.current) {
      skipAutoScrollRef.current = false;
      return;
    }
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  // Ctrl+K / Cmd+K Command Palette & live global appearance sync
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((o) => !o);
      }
    };
    const onAppearance = (e: Event) => {
      const det = (e as CustomEvent<AppearancePrefs>).detail;
      if (det) setAppearancePrefs(det);
      else setAppearancePrefs(loadAppearancePrefs());
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('vondic:appearance-changed', onAppearance);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('vondic:appearance-changed', onAppearance);
    };
  }, []);

  // Cloud Drafts initial fetch, IndexedDB Outbox auto-flush, and 30s Saved Reminders check
  useEffect(() => {
    if (!active) return;
    fetch(`${API_BASE}/api/chats/drafts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token }),
    })
      .then((r) => r.json())
      .then((rows) => {
        if (!Array.isArray(rows)) return;
        setDrafts((prev) => {
          const next = { ...prev };
          for (const row of rows) {
            if (row.chat_id && row.draft_text) next[row.chat_id] = row.draft_text;
          }
          try {
            localStorage.setItem('vondic_drafts_v1', JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
      })
      .catch(() => {});

    const flushIdbOutbox = async () => {
      if (!navigator.onLine) return;
      const queued = await idbGetAllOutbox();
      for (const item of queued) {
        if (item.author !== active.username) continue;
        try {
          const res = await fetch(`${API_BASE}/api/chats/messages`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              token: active.token,
              chat_id: item.chatId,
              text: item.text,
              reply_to_id: item.replyToId || '',
              reply_author: item.replyAuthor || '',
              reply_preview: item.replyPreview || '',
              topic_id: item.topicId || '',
              silent: item.silent ? 'true' : 'false',
            }),
          });
          const d = await res.json();
          if (d && !d.error) {
            await idbRemoveOutbox(item.localId);
          }
        } catch {
          break;
        }
      }
    };
    void flushIdbOutbox();
    window.addEventListener('online', flushIdbOutbox);

    const checkReminders = () => {
      fetch(`${API_BASE}/api/chats/reminders/list`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active.token }),
      }).catch(() => {});
    };
    checkReminders();
    const remTimer = window.setInterval(checkReminders, 30000);
    return () => {
      window.removeEventListener('online', flushIdbOutbox);
      window.clearInterval(remTimer);
    };
  }, [active?.token, active?.username]);

  // Fetch Active Live Room & Group Captcha Gate when switching chat or channel
  useEffect(() => {
    if (!active) return;
    setCaptchaRequired(false);
    if (selectedChat && (selectedChat.is_group === 't' || selectedChat.is_group === 'true')) {
      fetch(`${API_BASE}/api/live/active`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active.token, target_type: 'group', target_id: selectedChat.id }),
      })
        .then((r) => r.json())
        .then((d) => setActiveLiveRoom(d && d.active === 'true' ? d : null))
        .catch(() => setActiveLiveRoom(null));

      fetch(`${API_BASE}/api/chats/captcha/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active.token, chat_id: selectedChat.id }),
      })
        .then((r) => r.json())
        .then((d) => setCaptchaRequired(d?.required === 'true' && d?.verified !== 'true'))
        .catch(() => setCaptchaRequired(false));
    } else if (selectedChannel) {
      fetch(`${API_BASE}/api/live/active`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active.token, target_type: 'channel', target_id: selectedChannel.slug }),
      })
        .then((r) => r.json())
        .then((d) => setActiveLiveRoom(d && d.active === 'true' ? d : null))
        .catch(() => setActiveLiveRoom(null));
    } else {
      setActiveLiveRoom(null);
    }
  }, [selectedChat?.id, selectedChannel?.slug, active?.token]);

  function saveDraft(chatId: string, val: string) {
    setDrafts((prev) => {
      const next = { ...prev };
      if (val.trim()) next[chatId] = val;
      else delete next[chatId];
      try {
        localStorage.setItem('vondic_drafts_v1', JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
    if (active) {
      if (draftSyncTimerRef.current) window.clearTimeout(draftSyncTimerRef.current);
      draftSyncTimerRef.current = window.setTimeout(() => {
        fetch(`${API_BASE}/api/chats/drafts/save`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: active.token, chat_id: chatId, draft_text: val.trim() }),
        }).catch(() => {});
      }, 500);
    }
  }

  function notifyTyping(action: 'typing' | 'recording_voice' | 'recording_video' | 'uploading' | 'stop') {
    if (!active || !selectedChat || selectedChat.id.startsWith('saved_')) return;
    const now = Date.now();
    if (action === 'typing' && now - lastTypingSentRef.current < 2000) return;
    lastTypingSentRef.current = now;
    fetch(`${API_BASE}/api/chats/typing`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, chat_id: selectedChat.id, action }),
    }).catch(() => {});
  }

  function jumpToMessage(msgId: string) {
    const el = document.getElementById(`msg-${msgId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightMsgId(msgId);
      window.setTimeout(() => setHighlightMsgId((cur) => (cur === msgId ? null : cur)), 1600);
    }
  }

  useEffect(() => {
    if (!selectedChat || !active) return;
    setMessages([]);
    setBotKeyboard(null);
    setShowInputOverride(false);
    setReplyTo(null);
    setEditingMsg(null);
    setPickerOpen(false);
    setChatSearchOpen(false);
    setChatSearchQ('');
    setHasMoreMessages(false);
    setChatPins([]);
    setActivePinIdx(0);
    setAllPinsModalOpen(false);
    setActiveTopicId('');
    setInputText(drafts[selectedChat.id] || '');
    setMentionCounts((prev) => {
      if (!prev[selectedChat.id]) return prev;
      const copy = { ...prev };
      delete copy[selectedChat.id];
      return copy;
    });

    fetch(`${API_BASE}/api/chats/pins`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, chat_id: selectedChat.id }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d)) setChatPins(d);
      })
      .catch(() => {});

    setUnreadCounts((prev) => {
      if (!prev[selectedChat.id]) return prev;
      const copy = { ...prev };
      delete copy[selectedChat.id];
      return copy;
    });

    fetch(`${API_BASE}/api/chats/read`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, chat_id: selectedChat.id }),
    }).catch(() => {});

    const cachedMsgs = cacheReadChatMessages<MessageItem>(active.username, selectedChat.id);
    if (cachedMsgs.length > 0) setMessages(cachedMsgs);

    const loadMsgsPromise = shouldUseGrpcTransport()
      ? grpcCall<MessageItem[]>(
          'GetMessages',
          { token: active.token, chat_id: selectedChat.id, limit: 50 },
          { token: active.token }
        )
      : fetch(`${API_BASE}/api/chats/messages/list`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: active.token, chat_id: selectedChat.id, limit: '50' }),
        }).then((r) => r.json());
    loadMsgsPromise
      .then((d) => {
        if (Array.isArray(d)) {
          const ordered = d.slice().sort((a, b) => Number(a.ts || 0) - Number(b.ts || 0));
          setMessages(ordered);
          cacheSaveChatMessages(active.username, selectedChat.id, ordered);
          setHasMoreMessages(d.length >= 50);
          for (let i = ordered.length - 1; i >= 0; i--) {
            const { ui } = parseBotMessage(ordered[i].text || '');
            if (ui?.keyboard_remove) {
              setBotKeyboard(null);
              break;
            }
            if (ui?.keyboard) {
              setBotKeyboard({
                rows: normalizeBotKeyboard(ui.keyboard),
                replaceInput: Boolean(ui.keyboard_replace_input),
                botUsername: ordered[i].author,
              });
              break;
            }
          }
        }
      })
      .catch(() => {});

    fetch(`${API_BASE}/api/polls/list`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, target_id: selectedChat.id }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (d && Array.isArray(d.polls)) setPolls(d.polls);
        if (d && Array.isArray(d.votes)) setPollVotes(d.votes);
      })
      .catch(() => {});
  }, [selectedChat?.id, active?.token]);

  async function loadOlderMessages() {
    if (!active || !selectedChat || loadingOlder || !hasMoreMessages || messages.length === 0) return;
    const oldestTs = messages[0]?.ts;
    if (!oldestTs) return;
    setLoadingOlder(true);
    const listEl = msgListRef.current;
    const prevScrollHeight = listEl ? listEl.scrollHeight : 0;
    try {
      const res = await fetch(`${API_BASE}/api/chats/messages/list`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active.token, chat_id: selectedChat.id, before_ts: String(oldestTs), limit: '50' }),
      });
      const d = await res.json();
      if (Array.isArray(d) && d.length > 0) {
        const older = d.slice().sort((a, b) => Number(a.ts || 0) - Number(b.ts || 0));
        skipAutoScrollRef.current = true;
        setMessages((prev) => {
          const existing = new Set(prev.map((x) => x.id));
          return [...older.filter((x) => !existing.has(x.id)), ...prev];
        });
        setHasMoreMessages(d.length >= 50);
        window.requestAnimationFrame(() => {
          if (listEl) {
            listEl.scrollTop = listEl.scrollHeight - prevScrollHeight;
          }
        });
      } else {
        setHasMoreMessages(false);
      }
    } finally {
      setLoadingOlder(false);
    }
  }

  useEffect(() => {
    if (!selectedChannel) return;
    setChannelPosts([]);
    setHasMoreChannelPosts(false);
    setComposerMenuOpen(false);
    setPickerOpen(false);
    const isPriv = selectedChannel.is_private === 't' || selectedChannel.is_private === 'true';
    const canRead =
      !isPriv ||
      !selectedChannel.owner ||
      selectedChannel.owner === active?.username ||
      subscribedChannels.includes(selectedChannel.slug);
    if (!canRead) return;
    fetch(`${API_BASE}/api/channels/posts?slug=${encodeURIComponent(selectedChannel.slug)}&limit=25`, {
      headers: active ? { Authorization: `Bearer ${active.token}` } : undefined,
    })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d)) {
          // Order oldest -> newest so new posts appear at the bottom (like Telegram)
          const ordered = d.slice().sort((a, b) => Number(a.created_at || 0) - Number(b.created_at || 0));
          setChannelPosts(ordered);
          setHasMoreChannelPosts(d.length >= 25);
          if (active) {
            ordered.slice(-10).forEach((post: ChannelPostItem) => {
              fetch(`${API_BASE}/api/channels/posts/view`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: active.token, post_id: post.id }),
              }).catch(() => {});
            });
          }
        }
      })
      .catch(() => {});

    if (active) {
      fetch(`${API_BASE}/api/polls/list`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active.token, target_id: selectedChannel.slug }),
      })
        .then((r) => r.json())
        .then((d) => {
          if (d && Array.isArray(d.polls)) setPolls(d.polls);
          if (d && Array.isArray(d.votes)) setPollVotes(d.votes);
        })
        .catch(() => {});
    }
  }, [selectedChannel?.slug, active?.token, subscribedChannels.join(',')]);

  useEffect(() => {
    if (!selectedChannel) return;
    if (skipChannelAutoScrollRef.current) {
      skipChannelAutoScrollRef.current = false;
      return;
    }
    channelBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [channelPosts.length, selectedChannel?.slug]);

  async function loadOlderChannelPosts() {
    if (!selectedChannel || loadingOlderChannelPosts || !hasMoreChannelPosts || channelPosts.length === 0) return;
    const oldestTs = channelPosts[0]?.created_at;
    if (!oldestTs) return;
    setLoadingOlderChannelPosts(true);
    const listEl = channelListRef.current;
    const prevScrollHeight = listEl ? listEl.scrollHeight : 0;
    try {
      const res = await fetch(
        `${API_BASE}/api/channels/posts?slug=${encodeURIComponent(selectedChannel.slug)}&before_ts=${encodeURIComponent(String(oldestTs))}&limit=25`,
        { headers: active ? { Authorization: `Bearer ${active.token}` } : undefined }
      );
      const d = await res.json();
      if (Array.isArray(d) && d.length > 0) {
        const older = d.slice().sort((a, b) => Number(a.created_at || 0) - Number(b.created_at || 0));
        skipChannelAutoScrollRef.current = true;
        setChannelPosts((prev) => {
          const existing = new Set(prev.map((x) => x.id));
          return [...older.filter((x) => !existing.has(x.id)), ...prev];
        });
        setHasMoreChannelPosts(d.length >= 25);
        window.requestAnimationFrame(() => {
          if (listEl) {
            listEl.scrollTop = listEl.scrollHeight - prevScrollHeight;
          }
        });
      } else {
        setHasMoreChannelPosts(false);
      }
    } finally {
      setLoadingOlderChannelPosts(false);
    }
  }

  async function loadNewsFeed(opts?: { reset?: boolean; replay?: boolean }) {
    if (!active || newsLoading) return;
    const isReset = Boolean(opts?.reset);
    const isReplay = opts?.replay !== undefined ? opts.replay : newsReplayMode;
    const cursor = isReset ? 0 : newsOldestTs;
    setNewsLoading(true);
    try {
      const body: Record<string, string> = { token: active.token, limit: '20' };
      if (cursor > 0) body.before_ts = String(cursor);
      const res = await fetch(`${API_BASE}/api/channels/feed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const d = await res.json();
      if (Array.isArray(d)) {
        const hasMoreBatch = d.length >= 20;
        const minTs = d.reduce((acc, item) => {
          const t = Number(item.created_at || 0);
          return t > 0 && (acc === 0 || t < acc) ? t : acc;
        }, 0);
        if (minTs > 0) setNewsOldestTs(minTs);
        setNewsHasMore(hasMoreBatch);

        const viewedSet = readNewsViewedSet();
        const filtered = isReplay ? d : d.filter((p: ChannelPostItem) => !viewedSet.has(p.id));
        const mixed = shuffleArray(filtered);

        if (isReset) {
          setNewsPosts(mixed);
          setNewsScrolledToEnd(mixed.length === 0);
        } else {
          setNewsPosts((prev) => {
            const seen = new Set(prev.map((x) => x.id));
            const added = mixed.filter((x) => !seen.has(x.id));
            return [...prev, ...added];
          });
        }
        setNewsLoadedOnce(true);
      }
    } catch {
      // ignore
    } finally {
      setNewsLoading(false);
    }
  }

  useEffect(() => {
    if (section === 'news' && active && !newsLoadedOnce) {
      loadNewsFeed({ reset: true, replay: false });
    }
  }, [section, active?.token]);

  // Mark news posts as viewed ONLY when the user actually scrolls them into view
  useEffect(() => {
    if (section !== 'news' || !active || newsPosts.length === 0) return;
    const root = newsFeedRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;
    const timers = new Map<string, number>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const pid = (entry.target as HTMLElement).dataset.newsPostId || '';
          if (!pid) continue;
          if (entry.isIntersecting) {
            if (!timers.has(pid) && !newsViewedSentRef.current.has(pid)) {
              const t = window.setTimeout(() => {
                timers.delete(pid);
                newsViewedSentRef.current.add(pid);
                markNewsViewedBatch([pid]);
                fetch(`${API_BASE}/api/channels/posts/view`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ token: active.token, post_id: pid }),
                }).catch(() => {});
              }, 700);
              timers.set(pid, t);
            }
          } else {
            const existing = timers.get(pid);
            if (existing) {
              window.clearTimeout(existing);
              timers.delete(pid);
            }
          }
        }
      },
      { root, threshold: 0.55 }
    );
    const nodes = root.querySelectorAll<HTMLElement>('[data-news-post-id]');
    nodes.forEach((n) => io.observe(n));
    return () => {
      io.disconnect();
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [section, active?.token, newsPosts]);

  // Load unread @mention counts + handle Tauri / web deep links (?deeplink=...)
  useEffect(() => {
    if (!active) return;
    fetch(`${API_BASE}/api/chats/mentions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token }),
    })
      .then((r) => r.json())
      .then((rows) => {
        if (Array.isArray(rows)) {
          const map: Record<string, number> = {};
          for (const row of rows) {
            if (row.chat_id) map[row.chat_id] = Number(row.count || 0);
          }
          setMentionCounts(map);
        }
      })
      .catch(() => {});

    const params = new URLSearchParams(window.location.search);
    const dl = params.get('deeplink');
    if (dl) {
      params.delete('deeplink');
      const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
      window.history.replaceState({}, '', nextUrl);
      const [kind, ...rest] = dl.split('/');
      const arg = rest.join('/');
      if (kind === 'chat' && arg) {
        const found = chats.find((c) => c.id === arg);
        if (found) {
          setSection('chats');
          setSelectedChannel(null);
          setSelectedChat(found);
        }
      } else if (kind === 'channel' && arg) {
        const found = channels.find((c) => c.slug === arg);
        if (found) {
          setSection('chats');
          setSelectedChat(null);
          setSelectedChannel(found);
        }
      } else if (kind === 'join' && arg) {
        fetch(`${API_BASE}/api/chats/join`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: active.token, code: arg }),
        })
          .then((r) => r.json())
          .then((d) => {
            if (d.id) {
              toast.success(`Вы присоединились к группе «${d.title}»`);
              setSelectedChannel(null);
              setSelectedChat(d);
            } else if (d.message) {
              toast.error(d.message);
            }
          })
          .catch(() => {});
      } else if (kind === 'sticker' && arg) {
        fetch(`${API_BASE}/api/stickers/packs/install`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: active.token, slug: arg }),
        })
          .then((r) => r.json())
          .then((d) => {
            if (!d.error) toast.success(`Стикерпак «${arg}» добавлен!`);
          })
          .catch(() => {});
      } else if (kind === 'folder' && arg) {
        fetch(`${API_BASE}/api/folders/import`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: active.token, code: arg }),
        })
          .then((r) => r.json())
          .then((d) => {
            if (d.id) {
              setCustomFolders((prev) => (prev.some((f) => f.id === d.id) ? prev : [...prev, d]));
              toast.success(`Папка «${d.title}» импортирована!`);
            }
          })
          .catch(() => {});
      } else if (kind === 'qr' && arg) {
        fetch(`${API_BASE}/api/auth/qr/approve`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: active.token, qr_code: `vondic://qr/${arg}` }),
        })
          .then((r) => r.json())
          .then((d) => {
            if (d.error) toast.error(d.message);
            else toast.success('QR-вход подтверждён!');
          })
          .catch(() => {});
      }
    }
    // Auto-lock inactivity timer for App Passcode Lock
    let lockTimer: number | null = null;
    const resetLockTimer = () => {
      if (lockTimer) window.clearTimeout(lockTimer);
      if (!isPasscodeEnabled()) return;
      const mins = getPasscodeTimeoutMin();
      if (mins <= 0) return;
      lockTimer = window.setTimeout(() => {
        lockAppNow();
        setAppLocked(true);
      }, mins * 60_000);
    };
    resetLockTimer();
    const evs = ['mousemove', 'keydown', 'touchstart', 'click'] as const;
    evs.forEach((ev) => window.addEventListener(ev, resetLockTimer, { passive: true }));
    return () => {
      if (lockTimer) window.clearTimeout(lockTimer);
      evs.forEach((ev) => window.removeEventListener(ev, resetLockTimer));
    };
  }, [active?.token, chats.length, channels.length]);

  // Reload messages when switching group forum topic
  useEffect(() => {
    if (!selectedChat || !active) return;
    if (selectedChat.is_group !== 't' && selectedChat.is_group !== 'true') return;
    fetch(`${API_BASE}/api/chats/messages/list`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: active.token,
        chat_id: selectedChat.id,
        topic_id: activeTopicId,
        limit: '50',
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d)) {
          setMessages(d.slice().sort((a, b) => Number(a.ts || 0) - Number(b.ts || 0)));
        }
      })
      .catch(() => {});
  }, [activeTopicId]);

  // Inline bot mode detector: typing `@some_bot query` queries the bot in real time
  useEffect(() => {
    if (!selectedChat || !active) {
      setInlineBotState(null);
      return;
    }
    const m = inputText.match(/^@([a-zA-Z0-9_]*bot)\s+(.*)$/i);
    if (!m) {
      setInlineBotState(null);
      return;
    }
    const botName = m[1];
    const qText = m[2];
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`${API_BASE}/api/bots/inline`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: active.token,
            bot_username: botName,
            chat_id: selectedChat.id,
            query: qText,
          }),
        });
        const d = await res.json();
        if (d.query_id) {
          setInlineBotState({ bot: botName, query: qText, queryId: d.query_id, results: [], loading: true });
          window.setTimeout(async () => {
            try {
              const rr = await fetch(`${API_BASE}/api/bots/inline/results?query_id=${encodeURIComponent(d.query_id)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: active.token, query_id: d.query_id }),
              });
              const rd = await rr.json();
              if (rd.ready && Array.isArray(rd.results)) {
                setInlineBotState((prev) =>
                  prev && prev.queryId === d.query_id ? { ...prev, results: rd.results, loading: false } : prev
                );
              } else {
                setInlineBotState((prev) =>
                  prev && prev.queryId === d.query_id ? { ...prev, loading: false } : prev
                );
              }
            } catch {
              // ignore
            }
          }, 1300);
        }
      } catch {
        // ignore
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [inputText, selectedChat?.id, active?.token]);

  async function publishChannelPost(text: string, scheduledAtMs = 0) {
    if (!active || !selectedChannel || !text.trim()) return;
    const bodyObj: Record<string, string> = {
      token: active.token,
      slug: selectedChannel.slug,
      text,
    };
    if (scheduledAtMs > Date.now()) {
      bodyObj.scheduled_at = String(scheduledAtMs);
    }
    const res = await fetch(`${API_BASE}/api/channels/posts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyObj),
    });
    const data = await res.json();
    if (data.error) {
      toast.error(data.message || 'Не удалось опубликовать пост');
    } else if (scheduledAtMs > Date.now()) {
      toast.success(`Пост запланирован на ${new Date(scheduledAtMs).toLocaleString('ru-RU')}`);
      setChannelScheduleAt('');
    } else if (data.id) {
      setChannelPosts((prev) => (prev.some((p) => p.id === data.id) ? prev : [...prev, data]));
    }
  }

  async function sendToActiveTarget(text: string) {
    if (selectedChannel) {
      await publishChannelPost(text);
    } else {
      await sendChatText(text);
    }
  }

  async function sendChatText(
    text: string,
    opts?: {
      chatId?: string;
      replyTo?: MessageItem | null;
      replyQuote?: string;
      forwardedFrom?: string;
      scheduledAt?: number;
      silent?: boolean;
    }
  ) {
    const targetChatId = opts?.chatId || selectedChat?.id;
    if (!active || !targetChatId || !text.trim()) return;
    let finalBodyText = text;
    let isE2ee = false;
    const isSecretTarget =
      targetChatId.startsWith('sec_') ||
      (selectedChat?.id === targetChatId && (selectedChat.is_secret === 't' || selectedChat.is_secret === 'true'));
    if (isSecretTarget && selectedChat) {
      const peer = getDmPeer(selectedChat, active.username);
      if (peer) {
        const enc = await e2eeEncrypt(text, active.username, peer, active.token);
        if (enc) {
          finalBodyText = enc;
          isE2ee = true;
        }
      }
    }

    const isSilentSend = Boolean(opts?.silent || sendSilent);
    const payload: Record<string, string> = {
      token: active.token,
      chat_id: targetChatId,
      text: finalBodyText,
      is_e2ee: isE2ee ? 'true' : 'false',
      silent: isSilentSend ? 'true' : 'false',
    };
    if (sendSilent) setSendSilent(false);
    if (activeTopicId && selectedChat?.id === targetChatId) {
      payload.topic_id = activeTopicId;
    }
    if (opts?.scheduledAt && opts.scheduledAt > Date.now()) {
      payload.scheduled_at = String(opts.scheduledAt);
    }
    if (opts?.replyTo) {
      payload.reply_to_id = opts.replyTo.id;
      payload.reply_author = opts.replyTo.author;
      payload.reply_preview = opts.replyQuote?.trim() || getMessagePreviewText(opts.replyTo.text);
    }
    if (opts?.forwardedFrom) {
      payload.forwarded_from = opts.forwardedFrom;
    }
    try {
      const data = shouldUseGrpcTransport()
        ? await grpcCall<MessageItem & { error?: string; message?: string }>('SendMessage', payload, { token: active.token })
        : await fetch(`${API_BASE}/api/chats/messages`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }).then((r) => r.json());
      if (data.error) {
        toast.error(data.message || 'Не удалось отправить сообщение');
        return;
      }
      if (opts?.scheduledAt && opts.scheduledAt > Date.now()) {
        toast.success(`Отложенное сообщение запланировано на ${new Date(opts.scheduledAt).toLocaleString('ru-RU')}`);
        return;
      }
      if (data.id && selectedChat && targetChatId === selectedChat.id) {
        if (isE2ee) {
          setDecryptedMap((prev) => ({ ...prev, [data.id]: text }));
        }
        setMessages((prev) => {
          const next = prev.some((m) => m.id === data.id) ? prev : [...prev, data];
          cacheSaveChatMessages(active.username, targetChatId, next);
          return next;
        });
      }
    } catch {
      const tempId = `outbox_${Date.now()}`;
      const tsNow = Date.now();
      enqueueOutboxMessage(active.username, {
        tempId,
        chatId: targetChatId,
        text: finalBodyText,
        replyToId: opts?.replyTo?.id,
        replyAuthor: opts?.replyTo?.author,
        replyPreview: opts?.replyTo ? getMessagePreviewText(opts.replyTo.text) : undefined,
        ts: tsNow,
      });
      void idbEnqueueOutbox({
        localId: tempId,
        chatId: targetChatId,
        author: active.username,
        text: finalBodyText,
        replyToId: opts?.replyTo?.id,
        replyAuthor: opts?.replyTo?.author,
        replyPreview: opts?.replyTo ? getMessagePreviewText(opts.replyTo.text) : undefined,
        topicId: activeTopicId && selectedChat?.id === targetChatId ? activeTopicId : undefined,
        silent: isSilentSend,
        ts: tsNow,
      });
      if (selectedChat && targetChatId === selectedChat.id) {
        const localMsg: MessageItem = {
          id: tempId,
          chat_id: targetChatId,
          author: active.username,
          text: `${text} (⏳ ожидает сети)`,
          ts: String(tsNow),
        };
        setMessages((prev) => [...prev, localMsg]);
      }
      toast.info('Слабая сеть — сообщение в очереди и отправится автоматически');
    }
  }

  async function uploadSingleBlob(blob: Blob, ext: string, origFilename?: string): Promise<{ url: string; type: string; size?: number; name?: string } | null> {
    if (blob.size > MAX_UPLOAD_BYTES) {
      const sizeMb = (blob.size / (1024 * 1024)).toFixed(1);
      toast.error(`Файл слишком большой (${sizeMb} МБ, максимум 10 МБ)`, {
        description: 'Загрузите файл в облако (Яндекс Диск / Google Диск) и вставьте ссылку в сообщение.',
        action: {
          label: 'Вставить ссылку',
          onClick: () => {
            setInputText((prev) => (prev ? `${prev} https://` : 'https://'));
          },
        },
        duration: 8000,
      });
      return null;
    }
    const headers: Record<string, string> = { 'Content-Type': 'application/octet-stream' };
    if (origFilename) {
      headers['X-Filename'] = origFilename.replace(/[^\x20-\x7E]/g, '_').slice(0, 120);
    }
    const res = await fetch(`${API_BASE}/api/media/upload?ext=${encodeURIComponent(ext)}`, {
      method: 'POST',
      headers,
      body: blob,
    });
    const data = await res.json();
    if (data.error) {
      toast.error(data.message || 'Ошибка загрузки файла');
      return null;
    }
    return data.url && data.type ? data : null;
  }

  async function uploadMediaBlob(blob: Blob, ext: string, origFilename?: string) {
    setUploading(true);
    notifyTyping('uploading');
    try {
      const isSecretActive =
        selectedChat &&
        (selectedChat.id.startsWith('sec_') || selectedChat.is_secret === 't' || selectedChat.is_secret === 'true');
      if (isSecretActive && !selectedChannel) {
        const { encryptedBlob, keyB64, ivB64 } = await e2eeEncryptBlob(blob);
        const up = await uploadSingleBlob(encryptedBlob, 'bin', 'encrypted.bin');
        if (up?.url) {
          const mime = blob.type || 'application/octet-stream';
          const fname = origFilename || `secret.${ext}`;
          await sendToActiveTarget(`[e2ee_file:${up.url}|${keyB64}|${ivB64}|${mime}|${fname}]`);
        }
        return;
      }
      const data = await uploadSingleBlob(blob, ext, origFilename);
      if (data) {
        if (data.type === 'document') {
          await sendToActiveTarget(`[file:${data.url}|${origFilename || data.name || 'document'}|${data.size || blob.size}]`);
        } else {
          await sendToActiveTarget(`[${data.type}:${data.url}]`);
        }
      }
    } catch {
      toast.error('Не удалось загрузить файл на сервер');
    } finally {
      setUploading(false);
      notifyTyping('stop');
    }
  }

  async function handleFileSelected(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const allImages = files.length > 1 && files.every((f) => isImageFileName(f.name) || isVideoFileName(f.name));
    if (allImages) {
      setAlbumFiles(files.slice(0, 10));
      return;
    }

    // Open interactive Photo Editor for single image upload!
    if (files.length === 1 && isImageFileName(files[0].name)) {
      setPhotoEditorFile(files[0]);
      return;
    }

    for (const file of files.slice(0, 5)) {
      if (isImageFileName(file.name)) {
        try {
          const { blob, ext } = await compressImageToWebp(file, 1920, 0.82);
          await uploadMediaBlob(blob, ext, file.name);
        } catch {
          toast.error('Не удалось сжать изображение в WebP');
        }
      } else if (isVideoFileName(file.name)) {
        toast.info('Сжатие видео в WebM…');
        const { blob, ext } = await compressVideoToWebm(file, 1280, 850_000);
        await uploadMediaBlob(blob, ext, file.name);
      } else {
        const ext = file.name.split('.').pop()?.toLowerCase() || '';
        await uploadMediaBlob(file, ext, file.name);
      }
    }
  }

  function handleInputContextMenu(e: React.MouseEvent<HTMLInputElement>, target: 'chat' | 'channel') {
    const el = e.currentTarget;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (start === end) {
      setFormatMenu(null);
      return; // No text selected — keep standard browser context menu
    }
    e.preventDefault();
    const x = Math.min(e.clientX, window.innerWidth - 230);
    const y = Math.max(16, Math.min(e.clientY, window.innerHeight - 280));
    setFormatMenu({ x, y, start, end, target, subOpen: false });
  }

  function applyTextFormat(kind: 'bold' | 'italic' | 'strike' | 'code' | 'codeblock' | 'spoiler' | 'clear') {
    if (!formatMenu) return;
    const { start, end, target } = formatMenu;
    const before = inputText.slice(0, start);
    const sel = inputText.slice(start, end);
    const after = inputText.slice(end);
    let formatted = sel;
    if (kind === 'bold') formatted = `**${sel}**`;
    else if (kind === 'italic') formatted = `*${sel}*`;
    else if (kind === 'strike') formatted = `~~${sel}~~`;
    else if (kind === 'code') formatted = `\`${sel}\``;
    else if (kind === 'codeblock') formatted = `\`\`\`\n${sel}\n\`\`\``;
    else if (kind === 'spoiler') formatted = `||${sel}||`;
    else if (kind === 'clear') {
      formatted = sel
        .replace(/```[\s\S]*?```/g, (m) => m.slice(3, -3).trim())
        .replace(/(\*\*|\|\||~~|`|[*])/g, '');
    }
    const next = before + formatted + after;
    setInputText(next);
    if (target === 'chat' && selectedChat && !editingMsg) {
      saveDraft(selectedChat.id, next);
    }
    setFormatMenu(null);
    window.requestAnimationFrame(() => {
      const refEl = target === 'chat' ? chatInputRef.current : channelInputRef.current;
      if (refEl) {
        refEl.focus();
        const caret = before.length + formatted.length;
        refEl.setSelectionRange(caret, caret);
      }
    });
  }

  function cancelMediaRecord() {
    if (!recording) return;
    recCancelRef.current = true;
    mediaRecRef.current?.stop();
    setRecording(false);
    notifyTyping('stop');
    if (recTimerRef.current) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    toast.info('Запись отменена');
  }

  async function handleToggleMediaRecord(modeOverride?: 'voice' | 'videonote') {
    if (recording) {
      recCancelRef.current = false;
      mediaRecRef.current?.stop();
      setRecording(false);
      notifyTyping('stop');
      if (recTimerRef.current) {
        window.clearInterval(recTimerRef.current);
        recTimerRef.current = null;
      }
      return;
    }
    const effMode = modeOverride || recordMode;
    if (modeOverride) setRecordMode(modeOverride);
    const isVideoNote = effMode === 'videonote';
    recCancelRef.current = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia(
        isVideoNote ? { audio: true, video: { width: { ideal: 360 }, height: { ideal: 360 }, facingMode: 'user' } } : { audio: true }
      );
      if (isVideoNote) {
        videoNoteStreamRef.current = stream;
      }
      const recOpts: MediaRecorderOptions = isVideoNote
        ? {
            mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
              ? 'video/webm;codecs=vp8,opus'
              : 'video/webm',
            videoBitsPerSecond: 600_000,
            audioBitsPerSecond: 64_000,
          }
        : { audioBitsPerSecond: 48_000 };
      const rec = new MediaRecorder(stream, recOpts);
      recChunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        videoNoteStreamRef.current = null;
        if (recCancelRef.current) {
          recCancelRef.current = false;
          recChunksRef.current = [];
          return;
        }
        const blob = new Blob(recChunksRef.current, { type: isVideoNote ? 'video/webm' : 'audio/webm' });
        if (blob.size > 300) {
          await uploadMediaBlob(blob, isVideoNote ? 'videonote_webm' : 'audio_webm');
        }
      };
      mediaRecRef.current = rec;
      rec.start();
      setRecordSec(0);
      setRecording(true);
      notifyTyping(isVideoNote ? 'recording_video' : 'recording_voice');
      recTimerRef.current = window.setInterval(() => setRecordSec((s) => s + 1), 1000);
    } catch {
      toast.error(isVideoNote ? 'Нет доступа к камере/микрофону для кружочка' : 'Нет доступа к микрофону для записи голосового');
    }
  }

  function stopAllMedia() {
    stopIncomingCallRingtone();
    playCallEndedSound();
    rtcRef.current?.close();
    rtcRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (screenVideoRef.current) screenVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
    setCamOff(true);
    setScreenSharing(false);
    setHasRemoteVideo(false);
    setRemotePeerName('');
    setGroupPeers([]);
    setCallExpanded(false);
    setCallCollapsed(false);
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

  // Ensure <video> refs reliably attach/clear streams (prevents frozen last frame on disable!)
  useEffect(() => {
    if (!localVideoRef.current) return;
    localVideoRef.current.srcObject = !camOff && localStreamRef.current ? localStreamRef.current : null;
  }, [camOff, activeCall]);

  useEffect(() => {
    if (!screenVideoRef.current) return;
    screenVideoRef.current.srcObject = screenSharing && screenStreamRef.current ? screenStreamRef.current : null;
  }, [screenSharing, activeCall]);

  useEffect(() => {
    if (!remoteVideoRef.current) return;
    remoteVideoRef.current.srcObject = hasRemoteVideo && remoteStreamRef.current ? remoteStreamRef.current : null;
  }, [hasRemoteVideo, activeCall]);

  async function handleJoinCall(room: CallItem, opts?: { withVideo?: boolean; withScreen?: boolean }) {
    if (!active) return;
    stopIncomingCallRingtone();
    if (room.status === 'closed') {
      toast.error('Этот звонок уже закрыт — подключиться нельзя');
      return;
    }
    const callerHint = incomingCallRef.current?.room.id === room.id ? incomingCallRef.current.from : '';
    setIncomingCall(null);

    const joinRes = await fetch(`${API_BASE}/api/calls/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, room_id: room.id }),
    });
    const joinData = await joinRes.json().catch(() => ({}));
    if (joinData?.error === 'call_closed' || joinData?.status === 'closed') {
      setCalls((prev) => prev.map((c) => (c.id === room.id ? { ...c, status: 'closed', participants: '0' } : c)));
      toast.error(joinData?.message || 'Звонок уже закрыт — подключиться нельзя');
      return;
    }
    const mergedRoom: CallItem = {
      ...room,
      status: joinData?.status || room.status || 'calling',
      participants: joinData?.participants || room.participants || '1',
      is_group: joinData?.is_group ?? room.is_group,
      active_members: joinData?.active_members ?? room.active_members,
    };
    const isGroupCall = mergedRoom.is_group === 't' || mergedRoom.is_group === 'true';
    const otherFromMembers = (mergedRoom.active_members || '')
      .split(',')
      .map((s) => s.trim())
      .find((u) => u && u !== active.username);
    setRemotePeerName(otherFromMembers || callerHint || (mergedRoom.title !== active.username ? mergedRoom.title : ''));

    setActiveCall(mergedRoom);
    setCallCollapsed(false);

    const handleSingleRemoteStream = (remoteStream: MediaStream, hasVid: boolean) => {
      remoteStreamRef.current = remoteStream;
      setHasRemoteVideo(hasVid);
      if (remoteAudioRef.current) {
        if (remoteAudioRef.current.srcObject !== remoteStream) {
          remoteAudioRef.current.srcObject = remoteStream;
        }
        if (remoteAudioRef.current.paused) {
          remoteAudioRef.current.play().catch(() => {});
        }
      }
      if (remoteVideoRef.current) {
        const nextVid = hasVid ? remoteStream : null;
        if (remoteVideoRef.current.srcObject !== nextVid) {
          remoteVideoRef.current.srcObject = nextVid;
        }
      }
    };
    const handleSinglePeerName = (peerName: string) => {
      if (peerName && peerName !== active.username) setRemotePeerName(peerName);
    };

    if (isGroupCall) setGroupPeers([]);

    // 1. Параллельно запрашиваем микрофон (строго моно channelCount: 1 для аппаратного AEC3!) и SFU-токен —
    //    так разрешение запрашивается ровно 1 раз и без 3-секундной задержки перед getUserMedia.
    const sfuPromise = fetch(`${API_BASE}/api/calls/sfu-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, room_id: mergedRoom.id }),
    })
      .then((r) => r.json() as Promise<{ mode?: string; livekit_url?: string; sfu_token?: string; e2ee_passphrase?: string }>)
      .catch(() => null);

    let capturedStream: MediaStream | null = null;
    try {
      capturedStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: false,
          autoGainControl: true,
          channelCount: 1,
        },
        video: opts?.withVideo
          ? dataSaver
            ? { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 15 } }
            : { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }
          : false,
      });
      localStreamRef.current = capturedStream;
      setMicMuted(false);
      setCamOff(!opts?.withVideo);
    } catch {
      toast.info('Микрофон/камера недоступны — подключено в режиме слушателя');
      setMicMuted(true);
      setCamOff(true);
    }
    refreshCallDevices();

    const sfuInfo = await sfuPromise;
    let rtc: VondicRtcSession | VondicGroupRtcManager | VondicLiveKitSession | null = null;
    if (sfuInfo?.mode === 'sfu' && sfuInfo.livekit_url && sfuInfo.sfu_token) {
      let lk: VondicLiveKitSession | null = null;
      try {
        const { VondicLiveKitSession } = await import('../lib/livekit');
        lk = new VondicLiveKitSession({
          url: sfuInfo.livekit_url,
          token: sfuInfo.sfu_token,
          isGroup: isGroupCall,
          e2eePassphrase: sfuInfo.e2ee_passphrase || undefined,
          onE2eeState: (enabled) => setCallE2eeActive(enabled),
          onStats: (st) => setRtcStats(st),
          onRemoteStream: isGroupCall ? undefined : handleSingleRemoteStream,
          onPeerName: isGroupCall ? undefined : handleSinglePeerName,
          onGroupPeers: isGroupCall ? (peersList) => setGroupPeers(peersList) : undefined,
          onSpeakingChange: (loc, rem) => {
            setLocalSpeaking(loc);
            setRemoteSpeaking(rem);
          },
        });
        lk.dataSaver = dataSaver;
        await lk.connect();
        rtc = lk;
        setSfuMode('sfu');
      } catch (err) {
        lk?.close();
        console.warn('[Vondic] LiveKit SFU недоступен, переключение на P2P:', err);
        setSfuMode('p2p');
      }
    } else {
      setSfuMode('p2p');
    }

    if (!rtc) {
      if (isGroupCall) {
        rtc = new VondicGroupRtcManager(
          mergedRoom.id,
          active.username,
          () => wsRef.current,
          (st) => setRtcStats(st),
          (peersList) => setGroupPeers(peersList)
        );
      } else {
        rtc = new VondicRtcSession(
          mergedRoom.id,
          active.username,
          () => wsRef.current,
          (st) => setRtcStats(st),
          handleSingleRemoteStream,
          handleSinglePeerName
        );
      }
      rtc.dataSaver = dataSaver;
    }

    if (capturedStream) {
      const rawAudio = capturedStream.getAudioTracks()[0] || null;
      const vTrack = capturedStream.getVideoTracks()[0] || null;
      await rtc.setAudioTrack(rawAudio);
      if (vTrack) await rtc.setVideoTrack(vTrack, false);
    }
    playCallConnectedSound();
    if (opts?.withScreen && navigator.mediaDevices?.getDisplayMedia) {
      try {
        const s = await navigator.mediaDevices.getDisplayMedia({
          video: dataSaver
            ? { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 15 } }
            : { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 60 } },
          audio: false,
        });
        screenStreamRef.current = s;
        setScreenSharing(true);
        const vt = s.getVideoTracks()[0];
        if (vt) {
          vt.onended = () => {
            setScreenSharing(false);
            rtc.setVideoTrack(null);
          };
          await rtc.setVideoTrack(vt, true);
        }
      } catch {
        // cancelled
      }
    }
    // Expose rtcRef AFTER local mic/video tracks are ready so incoming offers always answer with audio!
    rtcRef.current = rtc;
    rtc.sendJoin();
  }

  async function handleToggleDataSaver() {
    const next = !dataSaver;
    setDataSaver(next);
    await rtcRef.current?.setDataSaver(next, screenSharing);
    toast.info(next ? 'Экономия трафика: 28 kbps аудио / 450 kbps видео' : 'Высокое качество: Opus 128 kbps / HD 60 FPS');
  }

  async function handleDeclineIncoming() {
    stopIncomingCallRingtone();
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
    if (weakNet) {
      toast.warning('Звонки недоступны при слабом соединении — текстовый режим активен');
      return;
    }
    const isGroupChat = selectedChat.is_group === 't' || selectedChat.is_group === 'true';
    const peer = getDmPeer(selectedChat, active.username) || '';
    const roomTitle = getChatDisplayTitle(selectedChat, active.username);

    let room: CallItem = {
      id: `call_${selectedChat.id}`,
      title: roomTitle,
      codec: 'opus-48khz-hd',
      participants: '1',
      status: 'calling',
      is_group: isGroupChat ? 'true' : 'false',
    };
    try {
      const createdRes = await fetch(`${API_BASE}/api/calls/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: active.token,
          title: roomTitle,
          is_group: isGroupChat ? 'true' : 'false',
        }),
      });
      const created = await createdRes.json();
      if (created && created.id) {
        room = created;
        setCalls((prev) => (prev.some((c) => c.id === created.id) ? prev : [created, ...prev]));
      }
    } catch {
      // fallback
    }

    const targets = isGroupChat
      ? (selectedChat.members || '')
          .split(',')
          .map((s) => s.trim())
          .filter((u) => u && u !== active.username)
      : peer
        ? [peer]
        : [];

    for (const targetUser of targets) {
      await fetch(`${API_BASE}/api/calls/invite`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: active.token,
          peer_username: targetUser,
          room_id: room.id,
          title: isGroupChat ? roomTitle : active.username,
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
          audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true, channelCount: 1 },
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
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: dataSaver
            ? { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 15 } }
            : { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
          audio: false,
        });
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
          await rtcRef.current.setVideoTrack(vTrack, false);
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
      await rtcRef.current?.setVideoTrack(null, false);
      setCamOff(true);
    }
  }

  async function handleToggleScreen() {
    if (screenSharing) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      await rtcRef.current?.setVideoTrack(null, false);
      setScreenSharing(false);
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      toast.error('Демонстрация экрана не поддерживается на этом устройстве');
      return;
    }
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({
        video: dataSaver
          ? { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 15 } }
          : { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 60 } },
        audio: false,
      });
      screenStreamRef.current = s;
      setCamOff(true);
      setScreenSharing(true);
      const vt = s.getVideoTracks()[0];
      if (vt) {
        vt.onended = () => {
          setScreenSharing(false);
          rtcRef.current?.setVideoTrack(null, false);
        };
        await rtcRef.current?.setVideoTrack(vt, true);
      }
    } catch {
      // cancelled
    }
  }

  async function refreshCallDevices() {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devs = await navigator.mediaDevices.enumerateDevices();
      setAudioInputs(devs.filter((d) => d.kind === 'audioinput'));
      setVideoInputs(devs.filter((d) => d.kind === 'videoinput'));
      setAudioOutputs(devs.filter((d) => d.kind === 'audiooutput'));
    } catch {
      // ignore
    }
  }

  async function handleSwitchMicDevice(deviceId: string) {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: deviceId }, echoCancellation: true, noiseSuppression: false, autoGainControl: true, channelCount: 1 } });
      const newTrack = s.getAudioTracks()[0];
      if (newTrack && rtcRef.current) {
        localStreamRef.current?.getAudioTracks().forEach((t) => t.stop());
        localStreamRef.current = s;
        await rtcRef.current.setAudioTrack(newTrack);
        toast.success('Микрофон переключён');
      }
    } catch {
      toast.error('Не удалось переключить микрофон');
    }
  }

  async function handleSwitchCamDevice(deviceId: string) {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      const newTrack = s.getVideoTracks()[0];
      if (newTrack && rtcRef.current) {
        localStreamRef.current?.getVideoTracks().forEach((t) => t.stop());
        localStreamRef.current?.addTrack(newTrack);
        await rtcRef.current.setVideoTrack(newTrack, false);
        setCamOff(false);
        toast.success('Камера переключена');
      }
    } catch {
      toast.error('Не удалось переключить камеру');
    }
  }

  async function handleSwitchSpeakerDevice(deviceId: string) {
    const el = remoteAudioRef.current as (HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }) | null;
    if (el && typeof el.setSinkId === 'function') {
      await el.setSinkId(deviceId).catch(() => {});
      toast.success('Динамики переключены');
    }
  }

  async function handleLeaveCall() {
    const durStr = `${String(Math.floor(callSec / 60)).padStart(2, '0')}:${String(callSec % 60).padStart(2, '0')}`;
    const endedChatId = selectedChat?.id;
    stopAllMedia();
    setPttMode(false);
    setCallDevicesOpen(false);
    if (active && activeCall) {
      await fetch(`${API_BASE}/api/calls/leave`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active.token, room_id: activeCall.id }),
      });
      if (endedChatId && !endedChatId.startsWith('saved_')) {
        await sendChatText(callSec > 0 ? `[call:outgoing|${durStr}]` : `[call:missed|0:00]`, { chatId: endedChatId }).catch(() => {});
      }
    }
    setActiveCall(null);
  }

  async function handleOpenSecretChat(peerUsername: string) {
    if (!active) return;
    await ensureE2eeKeypair(active.username, active.token);
    const res = await fetch(`${API_BASE}/api/chats/secret`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, peer_username: peerUsername, ttl_seconds: '60' }),
    });
    const chat = await res.json();
    if (chat.error) {
      toast.error(chat.message || 'Не удалось создать секретный чат');
      return;
    }
    setChats((prev) => (prev.some((c) => c.id === chat.id) ? prev : [chat, ...prev]));
    setSection('chats');
    setSelectedChat(chat);
    toast.success(`Секретный E2EE-чат с @${peerUsername} открыт (таймер 60с)`);
  }

  async function handleVotePoll(pollId: string, optionIdx: number) {
    if (!active) return;
    await fetch(`${API_BASE}/api/polls/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, poll_id: pollId, option_idx: String(optionIdx) }),
    });
    setPollVotes((prev) => [
      ...prev.filter((x) => !(x.poll_id === pollId && x.username === active.username)),
      { id: `pv_${pollId}_${active.username}`, poll_id: pollId, username: active.username, option_idx: String(optionIdx) },
    ]);
  }

  async function handleTogglePostComments(post: ChannelPostItem) {
    if (expandedCommentsPostId === post.id) {
      setExpandedCommentsPostId(null);
      return;
    }
    setExpandedCommentsPostId(post.id);
    setLoadingCommentsPostId(post.id);
    try {
      const res = await fetch(`${API_BASE}/api/channels/posts/comments/list`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ post_id: post.id }),
      });
      const d = await res.json();
      if (Array.isArray(d)) {
        const ordered = d.slice().sort((a, b) => Number(a.created_at || 0) - Number(b.created_at || 0));
        setCommentsByPost((prev) => ({ ...prev, [post.id]: ordered }));
      }
    } finally {
      setLoadingCommentsPostId(null);
    }
  }

  async function handleSendPostComment(post: ChannelPostItem) {
    if (!active) return;
    const text = (commentDrafts[post.id] || '').trim();
    if (!text) return;
    setCommentDrafts((prev) => ({ ...prev, [post.id]: '' }));
    const slug = selectedChannel?.slug || post.channel_slug || '';
    const res = await fetch(`${API_BASE}/api/channels/posts/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: active.token,
        post_id: post.id,
        slug,
        text,
      }),
    });
    const d = await res.json();
    if (d.error) {
      toast.error(d.message || 'Не удалось отправить комментарий');
    } else if (d.id) {
      setCommentsByPost((prev) => {
        const cur = prev[post.id] || [];
        if (cur.some((x) => x.id === d.id)) return prev;
        return { ...prev, [post.id]: [...cur, d] };
      });
    }
  }

  async function handleToggleChannelSubscription(ch: ChannelItem) {
    if (!active) return;
    const isOwner = ch.owner === active.username;
    const isSub = isOwner || subscribedChannels.includes(ch.slug);
    const isPending = !isSub && pendingChannelSlugs.includes(ch.slug);
    if (isOwner) {
      toast.info('Вы владелец этого канала');
      return;
    }
    if (isPending) {
      const res = await fetch(`${API_BASE}/api/channels/requests/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active.token, slug: ch.slug }),
      });
      const d = await res.json();
      if (!d.error) {
        setPendingChannelSlugs((prev) => prev.filter((s) => s !== ch.slug));
        toast.info(`Заявка в «${ch.title}» отозвана`);
      }
      return;
    }
    const endpoint = isSub ? '/api/channels/unsubscribe' : '/api/channels/subscribe';
    const res = await fetch(`${API_BASE}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, slug: ch.slug }),
    });
    const d = await res.json();
    if (d.error) {
      toast.error(d.message || 'Ошибка');
      return;
    }
    if (d.requested === 'true') {
      setPendingChannelSlugs((prev) => (prev.includes(ch.slug) ? prev : [...prev, ch.slug]));
      toast.success(
        d.already === 'true'
          ? 'Заявка уже отправлена и ожидает одобрения'
          : `Заявка в приватный канал «${ch.title}» отправлена владельцу`
      );
      return;
    }
    const nextSubs = d.subscribers !== undefined ? String(d.subscribers) : ch.subscribers;
    setChannels((prev) =>
      prev.map((c) => (c.slug === ch.slug ? { ...c, subscribers: nextSubs } : c))
    );
    if (selectedChannel?.slug === ch.slug) {
      setSelectedChannel({ ...selectedChannel, subscribers: nextSubs });
    }
    if (isSub) {
      setSubscribedChannels((prev) => prev.filter((s) => s !== ch.slug));
      toast.info(`Вы отписались от «${ch.title}»`);
    } else {
      setSubscribedChannels((prev) => (prev.includes(ch.slug) ? prev : [...prev, ch.slug]));
      setPendingChannelSlugs((prev) => prev.filter((s) => s !== ch.slug));
      toast.success(d.already === 'true' ? 'Вы уже подписаны на этот канал' : `Вы подписались на «${ch.title}»`);
    }
  }

  async function handleLogoutAccount(username: string, token: string) {
    const remaining = getAccounts().filter((a) => a.username !== username).map((a) => a.username);
    await unsubscribeWebPush(token, remaining);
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
    setSelectedChannel(null);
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
        body: JSON.stringify({
          token: active.token,
          slug,
          title: val,
          description: '',
          is_private: newChannelPrivate ? 'true' : 'false',
        }),
      });
      const data = await res.json();
      if (data.slug) {
        setChannels((prev) => (prev.some((c) => c.slug === data.slug) ? prev : [data, ...prev]));
        setSubscribedChannels((prev) => (prev.includes(data.slug) ? prev : [...prev, data.slug]));
        setSection('chats');
        setSelectedChat(null);
        setSelectedChannel(data);
        toast.success(`${newChannelPrivate ? 'Приватный' : 'Публичный'} канал «${data.title}» создан`);
      }
      setNewChannelPrivate(false);
    } else if (createModal === 'call') {
      await handleCreateCallRoom(val, false);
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
    setCallInviteChatIds([]);
    setCreateModal(null);
  }

  async function sendCallInviteToChats(roomId: string, roomTitle: string, targetChatIds: string[]) {
    if (!active || targetChatIds.length === 0) return;
    let sent = 0;
    for (const cid of targetChatIds) {
      const c = chats.find((x) => x.id === cid);
      if (!c || isChatBanned(c)) continue;
      await sendChatText(
        `📞 Приглашение в созвон «${roomTitle}» — откройте вкладку «Звонки» чтобы присоединиться`,
        { chatId: cid }
      );
      const peer = getDmPeer(c, active.username);
      if (peer && c.is_group !== 't' && c.is_group !== 'true') {
        await fetch(`${API_BASE}/api/calls/invite`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: active.token,
            peer_username: peer,
            room_id: roomId,
            title: roomTitle,
            with_video: 'false',
          }),
        }).catch(() => {});
      }
      sent += 1;
    }
    if (sent > 0) {
      toast.success(`Приглашение в созвон отправлено в чаты (${sent})`);
    }
  }

  async function handleCreateCallRoom(rawTitle: string, sendInvitesToChat: boolean) {
    if (!active) return;
    const val = rawTitle.trim() || 'Голосовая комната';
    const res = await fetch(`${API_BASE}/api/calls/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, title: val, is_group: 'true' }),
    });
    const data = await res.json();
    if (data.id) {
      setCalls((prev) => (prev.some((c) => c.id === data.id) ? prev : [data, ...prev]));
      if (sendInvitesToChat) {
        const targets =
          callInviteChatIds.length > 0
            ? callInviteChatIds
            : selectedChat && !selectedChat.id.startsWith('saved_') && !isChatBanned(selectedChat)
              ? [selectedChat.id]
              : [];
        if (targets.length === 0) {
          setCallInviteModalOpen(true);
        } else {
          await sendCallInviteToChats(data.id, data.title || val, targets);
        }
      }
      handleJoinCall(data);
    }
    setModalValue('');
    setCallInviteChatIds([]);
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

  async function handleBotCallback(botUsername: string, data: string) {
    if (!active || !selectedChat) return;
    await fetch(`${API_BASE}/api/bots/callback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: active.token,
        bot_username: botUsername,
        chat_id: selectedChat.id,
        data,
      }),
    });
  }

  async function handleBotModalSubmit(e: FormEvent) {
    e.preventDefault();
    if (!active || !activeBotModal) return;
    const payload = JSON.stringify({
      _modal_id: activeBotModal.modal.id,
      ...botModalValues,
    });
    await fetch(`${API_BASE}/api/bots/modal_submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: active.token,
        bot_username: activeBotModal.botUsername,
        chat_id: activeBotModal.chatId,
        payload,
      }),
    });
    toast.success('Форма отправлена боту');
    setActiveBotModal(null);
    setBotModalValues({});
  }

  async function handlePinMessage(msg: MessageItem, scope?: 'all' | 'self') {
    if (!active || !selectedChat) return;
    const curPin = chatPins.find((p) => p.message_id === msg.id);
    const isLegacyPinned = msg.pinned === 't' || msg.pinned === 'true';
    const isCurrentlyPinned = Boolean(curPin || isLegacyPinned);

    // If unpinned and no explicit scope chosen yet, ask scope (except Saved Messages which is always 'self')
    if (!isCurrentlyPinned && !scope) {
      if (selectedChat.id.startsWith('saved_')) {
        return handlePinMessage(msg, 'self');
      }
      setPinChoiceMsg(msg);
      return;
    }

    const nextPin = !isCurrentlyPinned;
    const effScope: 'all' | 'self' = nextPin
      ? (scope || 'all')
      : (curPin?.scope === 'self' && !isLegacyPinned ? 'self' : 'all');

    const res = await fetch(`${API_BASE}/api/chats/messages/pin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: active.token,
        message_id: msg.id,
        pinned: nextPin ? 'true' : 'false',
        scope: effScope,
      }),
    });
    const d = await res.json();
    if (d.error) {
      toast.error(d.message || 'Не удалось изменить закрепление');
      return;
    }

    if (nextPin) {
      const pid = effScope === 'self' ? `pin_${selectedChat.id}_${msg.id}_${active.username}` : `pin_${selectedChat.id}_${msg.id}_all`;
      setChatPins((prev) => [
        ...prev.filter((x) => !(x.message_id === msg.id && x.scope === effScope)),
        { id: pid, chat_id: selectedChat.id, message_id: msg.id, pinned_by: active.username, scope: effScope },
      ]);
      if (effScope === 'all') {
        setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, pinned: 'true' } : m)));
      }
      toast.success(effScope === 'self' ? 'Закреплено только у вас' : 'Закреплено для всех');
    } else {
      setChatPins((prev) => prev.filter((x) => x.message_id !== msg.id));
      if (effScope === 'all') {
        setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, pinned: 'false' } : m)));
      }
      toast.success('Сообщение откреплено');
    }
  }

  function syncActivePinFromScroll() {
    const listEl = msgListRef.current;
    const entries = pinnedEntriesRef.current;
    if (!listEl || entries.length <= 1) {
      setActivePinIdx(Math.max(0, entries.length - 1));
      return;
    }
    const containerBottom = listEl.getBoundingClientRect().bottom;
    let chosen = 0;
    for (let i = entries.length - 1; i >= 0; i--) {
      const el = document.getElementById(`msg-${entries[i].msg.id}`);
      if (!el) {
        chosen = i;
        break;
      }
      const rect = el.getBoundingClientRect();
      if (rect.top <= containerBottom - 16) {
        chosen = i;
        break;
      }
    }
    setActivePinIdx(chosen);
  }

  useEffect(() => {
    const id = window.requestAnimationFrame(() => syncActivePinFromScroll());
    return () => window.cancelAnimationFrame(id);
  }, [chatPins.length, messages.length, selectedChat?.id]);

  async function handleForwardToChat(targetChatId: string) {
    if (!forwardMsg) return;
    const msg = forwardMsg;
    setForwardMsg(null);
    await sendChatText(msg.text, {
      chatId: targetChatId,
      forwardedFrom: msg.forwarded_from || msg.author,
    });
    toast.success('Сообщение переслано');
  }

  async function handleDeleteMessage(msgId: string) {
    if (!active) return;
    setDeletingMsgIds((prev) => (prev.includes(msgId) ? prev : [...prev, msgId]));
    const res = await fetch(`${API_BASE}/api/chats/messages`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: active.token, message_id: msgId }),
    }).catch(() => null);
    window.setTimeout(() => {
      if (res && res.ok) {
        setMessages((prev) => prev.filter((m) => m.id !== msgId));
      }
      setDeletingMsgIds((prev) => prev.filter((id) => id !== msgId));
    }, 220);
  }

  async function handleDeleteChannelPost(postId: string) {
    if (!active) return;
    setDeletingPostIds((prev) => (prev.includes(postId) ? prev : [...prev, postId]));
    try {
      const res = await fetch(`${API_BASE}/api/channels/posts`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active.token, post_id: postId }),
      });
      const d = await res.json();
      if (d.error) {
        setDeletingPostIds((prev) => prev.filter((id) => id !== postId));
        toast.error(d.message || 'Не удалось удалить пост');
        return;
      }
      window.setTimeout(() => {
        setChannelPosts((prev) => prev.filter((p) => p.id !== postId));
        setNewsPosts((prev) => prev.filter((p) => p.id !== postId));
        setDeletingPostIds((prev) => prev.filter((id) => id !== postId));
      }, 220);
    } catch {
      setDeletingPostIds((prev) => prev.filter((id) => id !== postId));
      toast.error('Ошибка сети');
    }
  }

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    if (!active || !inputText.trim()) return;
    const text = inputText.trim();
    setInputText('');
    setPickerOpen(false);

    if (selectedChannel && section !== 'news') {
      await publishChannelPost(text);
    } else if (section === 'chats' && selectedChat) {
      saveDraft(selectedChat.id, '');
      notifyTyping('stop');
      if (editingMsg) {
        await fetch(`${API_BASE}/api/chats/messages`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: active.token, message_id: editingMsg.id, text }),
        });
        setEditingMsg(null);
        return;
      }
      const curReply = replyTo;
      setReplyTo(null);
      await sendChatText(text, { replyTo: curReply });
    }
  }

  if (!active) {
    return (
      <div
        className={`flex min-h-screen flex-col items-center justify-center p-6 transition-colors ${
          dark ? 'bg-[#17212B] text-[#F5F7FA]' : 'bg-[#FFFFFF] text-[#222222]'
        }`}
      >
        {weakNet && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-sky-500/25 bg-sky-500/15 px-4 py-1.5 text-[11px] font-medium text-sky-300">
          <div className="flex items-center gap-2 min-w-0">
            <Wifi className="h-3.5 w-3.5 shrink-0 text-sky-400" />
            <span className="truncate">
              Слабое соединение · Текстовый режим (звонки отключены{usingGrpc ? ', gRPC-Web активен' : ''})
            </span>
          </div>
        </div>
      )}

      {vpnBanner && (
          <div
            className={`mb-6 flex max-w-md items-center justify-between gap-3 rounded-full border px-4 py-2 text-left text-xs font-medium ${
              dark
                ? 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                : 'border-amber-300 bg-amber-50 text-amber-800'
            }`}
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
              <span>Отключите VPN для корректной работы Vondic</span>
            </div>
            <button
              type="button"
              onClick={dismissVpnBanner}
              className="shrink-0 rounded-full p-1 hover:bg-amber-500/20"
              title="Закрыть и больше не показывать"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <VondicLogo size={72} />
        <h1 className="mt-5 text-[28px] font-semibold tracking-tight">Vondic Web</h1>
        <p className={`mt-1 text-[15px] ${dark ? 'text-[#8B9EB0]' : 'text-[#8C8C8C]'}`}>
          Войдите или создайте аккаунт
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="btn-tactile rounded-full bg-[#0088CC] px-7 py-2.5 text-sm font-medium text-white hover:bg-[#0077B5]"
          >
            Войти
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/register')}
            className={`btn-tactile rounded-full border px-7 py-2.5 text-sm font-medium transition-colors ${
              dark
                ? 'border-[#2E3C4E] bg-[#1F2C39] text-[#F5F7FA] hover:border-[#2AABEE] hover:text-[#2AABEE]'
                : 'border-[#D8DDE3] bg-white text-[#222222] hover:border-[#0088CC] hover:text-[#0088CC]'
            }`}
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
        ? 'bg-[#0E1621] text-[#F5F7FA]'
        : 'bg-[#F4F6F9] text-[#222222]';
  const bgSurface =
    themeMode === 'midnight'
      ? 'bg-[#111524] border-[#1E243B]'
      : dark
        ? 'bg-[#17212B] border-[#232E3C]'
        : 'bg-[#FFFFFF] border-[#EAECEF]';
  const bgItem = dark ? 'hover:bg-[#202B36]' : 'hover:bg-[#F5F7FA]';
  const bgActive = dark ? 'bg-[#2B5278]/35' : 'bg-[#E8F6FE]';
  const bgInput = dark
    ? 'bg-[#242F3D] text-[#F5F7FA] placeholder-[#7F91A4]'
    : 'bg-[#F2F4F7] text-[#222222] placeholder-[#8C95A2]';
  const muted = dark ? 'text-[#7F91A4]' : 'text-[#8C95A2]';
  const dotRing = themeMode === 'midnight' ? 'border-[#111524]' : dark ? 'border-[#17212B]' : 'border-white';
  const dividerBorder = dark ? 'border-[#232E3C]' : 'border-[#EAECEF]';
  const hoverText = dark ? 'hover:text-[#F5F7FA]' : 'hover:text-[#222222]';
  const brandText = dark ? 'text-[#2AABEE]' : 'text-[#0088CC]';

  const hasDetailOpen = Boolean(selectedChat || selectedChannel || (activeCall && !callCollapsed) || section === 'news');
  const showMobileBottomNav = !selectedChat && !selectedChannel && !(activeCall && !callCollapsed);
  const totalUnread = Object.values(unreadCounts).reduce((sum, n) => sum + (Number(n) || 0), 0);

  // Show channels the user owns, subscribed to, OR has a pending join request for (rendered faded/locked)
  const myChannels = channels.filter(
    (ch) =>
      ch.owner === active.username ||
      subscribedChannels.includes(ch.slug) ||
      pendingChannelSlugs.includes(ch.slug)
  );

  const filteredChats = chats.filter((c) => {
    const title = getChatDisplayTitle(c, active.username);
    const peerLow = (getDmPeer(c, active.username) || '').toLowerCase();
    // Exclude pinned system chats (Saved Messages, Vondic System Bot & BotFather) so they never duplicate
    if (
      c.id.startsWith('saved_') ||
      peerLow === 'botfather' ||
      peerLow === 'vondic' ||
      title.toLowerCase() === 'botfather' ||
      title.toLowerCase() === 'вондик'
    ) {
      return false;
    }
    if (!title.toLowerCase().includes(searchQ.replace('@', '').toLowerCase())) return false;
    if (activeCustomFolderId) {
      const cf = customFolders.find((f) => f.id === activeCustomFolderId);
      if (cf) {
        const ids = (cf.chat_ids || '').split(',').map((s) => s.trim()).filter(Boolean);
        return ids.includes(c.id);
      }
    }
    if (folder === 'groups') return c.is_group === 't' || c.is_group === 'true';
    if (folder === 'direct') return c.is_group === 'f' || c.is_group === 'false';
    return true;
  });

  // Compute live status subtitle for selected chat header
  let chatStatusText = 'Групповой чат';
  let chatStatusOnline = false;
  let selectedChatIsBot = false;
  if (selectedChat) {
    if (selectedChat.id.startsWith('saved_')) {
      chatStatusText = 'Личные заметки';
    } else {
      const peer = getDmPeer(selectedChat, active.username);
      if (peer) {
        if (isBotUsername(peer)) {
          selectedChatIsBot = true;
          chatStatusText = 'бот';
        } else if (onlineUsers.includes(peer)) {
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
    <div className={`app-dvh flex w-full flex-col overflow-hidden ${bgMain}`}>
      <Toaster theme={dark ? 'dark' : 'light'} position="top-center" />

      {weakNet && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-sky-500/25 bg-sky-500/15 px-4 py-1.5 text-[11px] font-medium text-sky-300">
          <div className="flex items-center gap-2 min-w-0">
            <Wifi className="h-3.5 w-3.5 shrink-0 text-sky-400" />
            <span className="truncate">
              Слабое соединение · Текстовый режим (звонки отключены{usingGrpc ? ', gRPC-Web активен' : ''})
            </span>
          </div>
        </div>
      )}

      {vpnBanner && (
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-amber-500/30 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-300">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span className="truncate">Отключите VPN для корректной работы Vondic</span>
          </div>
          <button
            type="button"
            onClick={dismissVpnBanner}
            className="shrink-0 rounded-md p-1 text-amber-300 hover:bg-amber-500/20"
            title="Закрыть и больше не показывать"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">

      {/* 1. Desktop Minimalist Navigation Rail */}
      <aside className={`relative hidden w-[68px] shrink-0 flex-col items-center justify-between border-r py-3.5 md:flex ${bgSurface}`}>
        <div className="flex w-full flex-col items-center gap-4 px-1.5">
          <button type="button" onClick={() => onNavigate('/')} title="На главную Vondic" className="btn-tactile">
            <VondicLogo size={34} />
          </button>
          <nav className="flex w-full flex-col gap-1">
            {(
              [
                ['chats', MessageCircle, 'Чаты'],
                ['news', Newspaper, 'Новости'],
                ['calls', Phone, 'Звонки'],
                ['friends', Users, 'Контакты'],
              ] as const
            ).map(([key, Icon, label]) => (
              <button
                key={key}
                type="button"
                title={label}
                onClick={() => {
                  setSection(key);
                  if (key === 'news') {
                    setNewsReplayMode(false);
                    setNewsScrolledToEnd(false);
                    loadNewsFeed({ reset: true, replay: false });
                  }
                }}
                className={`btn-tactile flex w-full flex-col items-center justify-center gap-1 rounded-xl py-2 transition-colors ${
                  section === key
                    ? dark
                      ? 'bg-[#2AABEE]/15 text-[#2AABEE]'
                      : 'bg-[#E8F6FE] text-[#0088CC]'
                    : `${muted} ${bgItem}`
                }`}
              >
                <Icon className="h-[19px] w-[19px]" />
                <span className="text-[10px] font-medium leading-none">{label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('/support')}
            title={userRole === 'admin' ? 'Панель поддержки (Админ)' : 'Техподдержка'}
            className={`btn-tactile relative flex h-9 w-9 items-center justify-center rounded-full ${
              userRole === 'admin'
                ? dark
                  ? 'bg-[#2AABEE]/18 text-[#2AABEE] hover:bg-[#2AABEE]/28'
                  : 'bg-[#E8F6FE] text-[#0088CC] hover:bg-[#D6EFFD]'
                : `${muted} ${bgItem} ${hoverText}`
            }`}
          >
            <LifeBuoy className="h-4 w-4" />
            {userRole === 'admin' && (
              <span className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 ${dotRing} bg-[#0088CC]`} />
            )}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            title={dark ? 'Светлая тема' : 'Тёмная тема'}
            className={`btn-tactile flex h-9 w-9 items-center justify-center rounded-full ${muted} ${bgItem} ${hoverText}`}
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/settings')}
            title="Настройки"
            className={`btn-tactile flex h-9 w-9 items-center justify-center rounded-full ${muted} ${bgItem} ${hoverText}`}
          >
            <Settings className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setAccountMenuOpen((v) => !v)}
            title={`@${active.username}`}
            style={{ backgroundColor: accentColor }}
            className="relative flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold text-white"
          >
            {active.username[0]?.toUpperCase()}
            <span className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 ${dotRing} bg-[#22A06B]`} />
          </button>
        </div>

        {accountMenuOpen && (
          <div className={`absolute bottom-3 left-16 z-50 w-60 rounded-2xl border p-2 shadow-xl ${bgSurface}`}>
            <div className={`px-2.5 py-1 text-[11px] font-medium ${muted}`}>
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
                      acc.username === active.username ? 'bg-[#22A06B]' : dark ? 'bg-white/20' : 'bg-[#D8DDE3]'
                    }`}
                  />
                  <span>@{acc.username}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleLogoutAccount(acc.username, acc.token)}
                  className={`p-1 ${muted} hover:text-red-500`}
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
                className={`mt-1 flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium ${brandText} ${bgItem}`}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Добавить аккаунт</span>
              </button>
            )}
          </div>
        )}
      </aside>

      {/* 2. Sidebar List (hidden in full-width News feed mode) */}
      <section className={`${section === 'news' ? 'hidden' : hasDetailOpen ? 'hidden md:flex' : 'flex'} w-full shrink-0 flex-col border-r md:w-80 ${bgSurface}`}>
        <div className="safe-top flex items-center justify-between px-4 py-3">
          {/* Mobile Header (matches native PWA mockup) */}
          <div className="flex items-center gap-2.5 md:hidden">
            {section === 'chats' && <VondicLogo size={26} />}
            <h2 className="text-[19px] font-bold tracking-tight">
              {section === 'chats' && 'Vondic'}
              {section === 'calls' && 'Звонки'}
              {section === 'friends' && 'Контакты'}
            </h2>
          </div>
          {/* Desktop Header */}
          <h2 className="hidden text-base font-bold md:block">
            {section === 'chats' && (folder === 'channels' ? 'Каналы' : 'Чаты')}
            {section === 'calls' && 'Звонки HD'}
            {section === 'friends' && 'Контакты'}
          </h2>
          <div className="flex items-center gap-1.5">
            {section === 'chats' && Object.keys(unreadCounts).length > 0 && (
              <button
                type="button"
                title="Прочитать все чаты"
                onClick={async () => {
                  const ids = Object.keys(unreadCounts);
                  setUnreadCounts({});
                  for (const cid of ids) {
                    await fetch(`${API_BASE}/api/chats/read`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ token: active.token, chat_id: cid }),
                    }).catch(() => {});
                  }
                  toast.success('Все чаты отмечены прочитанными');
                }}
                className="hidden rounded-lg bg-[#0077FF]/15 px-2 py-1 text-[11px] font-medium text-[#4F9EFF] hover:bg-[#0077FF]/25 sm:inline-flex"
              >
                Прочитать всё
              </button>
            )}
            {userRole === 'admin' && (
              <div className={`inline-flex items-center rounded-full border p-0.5 text-[10px] font-semibold ${dark ? 'border-white/10 bg-[#0E1621]' : 'border-[#D8DDE3] bg-[#F0F2F5]'}`}>
                <span className="rounded-full bg-[#0088CC] px-2 py-0.5 text-white">Обычный</span>
                <button
                  type="button"
                  title="Перейти в режим администрирования (поддержка)"
                  onClick={() => onNavigate('/support')}
                  className={`rounded-full px-2 py-0.5 transition-colors hover:text-[#2AABEE] ${muted}`}
                >
                  Админ
                </button>
              </div>
            )}
            <button
              type="button"
              title="Контакты"
              onClick={() => setSection(section === 'friends' ? 'chats' : 'friends')}
              className={`btn-tactile relative flex h-9 w-9 items-center justify-center rounded-full md:hidden ${
                section === 'friends' ? brandText : `${muted} ${bgItem}`
              }`}
            >
              <Users className="h-[19px] w-[19px]" />
              {friends.some((f) => f.friend_name === active.username && f.status === 'pending') && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500" />
              )}
            </button>
            <button
              type="button"
              title="Поиск"
              onClick={() => {
                setMobileSearchOpen((v) => {
                  const next = !v;
                  if (!next) setSearchQ('');
                  else setTimeout(() => mobileSearchInputRef.current?.focus(), 40);
                  return next;
                });
              }}
              className={`btn-tactile flex h-9 w-9 items-center justify-center rounded-full md:hidden ${
                mobileSearchOpen || searchQ ? brandText : `${muted} ${bgItem}`
              }`}
            >
              <Search className="h-[19px] w-[19px]" />
            </button>
            <div className="relative">
              <button
                type="button"
                title={section === 'chats' ? 'Создать канал или группу' : section === 'calls' ? 'Новый звонок' : 'Добавить контакт'}
                onClick={() => {
                  if (section === 'chats') {
                    setCreateMenuOpen((o) => !o);
                  } else {
                    setCreateModal(section === 'calls' ? 'call' : 'friend');
                  }
                }}
                className={`btn-tactile flex h-9 w-9 items-center justify-center rounded-full md:hidden ${brandText} ${bgItem}`}
              >
                {section === 'friends' ? (
                  <UserPlus className="h-[19px] w-[19px]" />
                ) : section === 'chats' ? (
                  <SquarePen className="h-[19px] w-[19px]" />
                ) : (
                  <Plus className="h-[20px] w-[20px]" />
                )}
              </button>
              <button
                type="button"
                style={{ backgroundColor: accentColor }}
                title={section === 'chats' ? 'Создать канал или группу' : section === 'calls' ? 'Новый звонок' : 'Добавить контакт'}
                onClick={() => {
                  if (section === 'chats') {
                    setCreateMenuOpen((o) => !o);
                  } else {
                    setCreateModal(section === 'calls' ? 'call' : 'friend');
                  }
                }}
                className="btn-tactile hidden h-8 w-8 items-center justify-center rounded-full text-white md:flex"
              >
                {section === 'friends' ? <UserPlus className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              </button>

              {createMenuOpen && section === 'chats' && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setCreateMenuOpen(false)} />
                  <div
                    className={`absolute right-0 top-10 z-50 w-52 rounded-2xl border p-1.5 shadow-2xl ${bgSurface}`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setCreateMenuOpen(false);
                        setNewChannelPrivate(false);
                        setCreateModal('channel');
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium ${bgItem}`}
                    >
                      <Megaphone className={`h-4 w-4 ${brandText}`} />
                      <span>Создать канал</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCreateMenuOpen(false);
                        setCreateGroupOpen(true);
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium ${bgItem}`}
                    >
                      <Users className="h-4 w-4 text-[#22A06B]" />
                      <span>Создать группу</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCreateMenuOpen(false);
                        setCreateModal('call');
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium ${bgItem}`}
                    >
                      <Phone className="h-4 w-4 text-[#7C5CFF]" />
                      <span>Новый звонок</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCreateMenuOpen(false);
                        setCreateModal('friend');
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium ${bgItem}`}
                    >
                      <UserPlus className="h-4 w-4 text-amber-400" />
                      <span>Добавить контакт</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Active Call Return Banner (matches mobile mockup: green dot + Call • Title • HD + Return pill) */}
        {globalAudio && (
        <div className="fixed left-0 right-0 top-0 z-50">
          <GlobalAudioPlayerBar track={globalAudio} dark={dark} onClose={() => setGlobalAudio(null)} />
        </div>
      )}

      {photoEditorFile && (
        <PhotoEditorModal
          file={photoEditorFile}
          dark={dark}
          onCancel={() => setPhotoEditorFile(null)}
          onSend={async (res) => {
            setPhotoEditorFile(null);
            setUploading(true);
            notifyTyping('uploading');
            try {
              const ext = res.asUncompressedFile
                ? res.filename.split('.').pop()?.toLowerCase() || 'png'
                : 'webp';
              const up = await uploadSingleBlob(res.blob, ext, res.filename);
              if (up?.url) {
                if (res.asUncompressedFile) {
                  await sendToActiveTarget(`[file:${up.url}|${res.filename}|${res.blob.size}]`);
                } else if (res.asSpoiler) {
                  await sendToActiveTarget(
                    res.caption ? `[image_spoiler:${up.url}|${res.caption}]` : `[image_spoiler:${up.url}]`
                  );
                } else {
                  await sendToActiveTarget(
                    res.caption ? `[image:${up.url}|${res.caption}]` : `[image:${up.url}]`
                  );
                }
              }
            } finally {
              setUploading(false);
              notifyTyping('stop');
            }
          }}
        />
      )}

      {checklistModalOpen && (
        <CreateChecklistModal
          dark={dark}
          onClose={() => setChecklistModalOpen(false)}
          onCreate={(encoded) => void sendToActiveTarget(encoded)}
        />
      )}

      {contactModalOpen && (
        <ShareContactModal
          friends={friends
            .filter((f) => f.status === 'accepted')
            .map((f) => (f.user_name === active.username ? f.friend_name : f.user_name))}
          dark={dark}
          onClose={() => setContactModalOpen(false)}
          onSelect={(payload) => void sendToActiveTarget(payload)}
        />
      )}

      {appLocked && <AppPasscodeLockOverlay onUnlocked={() => setAppLocked(false)} />}

      {activeCall && callCollapsed && (
          <div className="mx-3 mb-2.5 flex items-center justify-between gap-2 rounded-2xl border border-[#22A06B]/30 bg-gradient-to-r from-[#22A06B]/15 via-[#17212B]/90 to-[#0088CC]/15 px-3 py-2">
            <button
              type="button"
              onClick={() => setCallCollapsed(false)}
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
            >
              <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-[#22A06B]" />
              <span className="truncate text-xs font-semibold">
                Звонок · {activeCall.title} · HD
              </span>
            </button>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCallCollapsed(false)}
                style={{ backgroundColor: accentColor }}
                className="btn-tactile rounded-full px-3 py-1 text-[11px] font-semibold text-white"
              >
                Вернуться
              </button>
              <button
                type="button"
                title="Завершить звонок"
                onClick={handleLeaveCall}
                className="btn-tactile flex h-7 w-7 items-center justify-center rounded-full bg-red-500/90 text-white hover:bg-red-600"
              >
                <PhoneOff className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <div className={`${mobileSearchOpen || searchQ ? 'block' : 'hidden md:block'} px-3 pb-2.5`}>
          <div className={`flex items-center gap-2 rounded-full px-3.5 py-2 ${bgInput}`}>
            <Search className={`h-4 w-4 ${muted}`} />
            <input
              ref={mobileSearchInputRef}
              type="text"
              enterKeyHint="search"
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
              Пользователи и боты ({searchResults.users.length})
            </div>
            {searchResults.users.map((u) => {
              const isBot = isBotUsername(u.username);
              return (
                <div key={u.id} className={`flex items-center justify-between rounded-xl px-3 py-2 ${bgItem}`}>
                    <button
                      type="button"
                      onClick={() => setProfileUsername(u.username)}
                      className="flex items-center gap-2.5 min-w-0 text-left"
                    >
                      {u.username.toLowerCase() === 'vondic' ? (
                        <div className="shrink-0">
                          <VondicLogo size={32} />
                        </div>
                      ) : isBot ? (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#0077FF] to-[#06B6D4] text-white">
                          <BotIcon className="h-4 w-4" />
                        </div>
                      ) : (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0077FF]/20 text-xs font-bold text-[#0077FF]">
                          {(u.display_name || u.username)[0]?.toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-semibold">
                          <span className="truncate">{u.display_name || u.username}</span>
                          {isSystemBotUsername(u.username) ? (
                            <span className="rounded bg-[#0088CC]/20 px-1 py-0.2 text-[9px] font-bold text-[#2AABEE]">
                              СИСТЕМА
                            </span>
                          ) : isBot ? (
                            <span className="rounded bg-[#0077FF]/20 px-1 py-0.2 text-[9px] font-bold text-[#4F9EFF]">
                              BOT
                            </span>
                          ) : null}
                        </div>
                        <div className={`truncate text-[11px] ${muted}`}>@{u.username}</div>
                      </div>
                    </button>
                  <div className="flex shrink-0 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleOpenDirectChat(u.username)}
                      className="rounded-lg bg-[#0077FF]/15 px-2.5 py-1 text-[11px] font-medium text-[#0077FF]"
                    >
                      {isBot ? 'Открыть' : 'Написать'}
                    </button>
                    {!isBot && (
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
                    )}
                  </div>
                </div>
              );
            })}

            <div className={`px-2 pt-2 text-[11px] font-semibold ${muted}`}>
              Каналы ({searchResults.channels.length})
            </div>
            {searchResults.channels.map((ch) => {
              const isPriv = ch.is_private === 't' || ch.is_private === 'true';
              const chBanned = isChannelBanned(ch);
              return (
                <button
                  key={ch.slug}
                  type="button"
                  onClick={() => {
                    if (chBanned) {
                      toast.error('Удаленный аккаунт — канал заблокирован, вход недоступен');
                      return;
                    }
                    setSection('chats');
                    setSelectedChat(null);
                    setSelectedChannel(ch);
                    setSearchQ('');
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left ${chBanned ? 'cursor-not-allowed opacity-60' : bgItem}`}
                >
                  {chBanned ? (
                    <UserX className="h-4 w-4 shrink-0 text-[#8B9EB0]" />
                  ) : isPriv ? (
                    <Lock className="h-4 w-4 shrink-0 text-amber-400" />
                  ) : (
                    <Hash className="h-4 w-4 shrink-0 text-[#0077FF]" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <span className="truncate">{chBanned ? 'Удаленный аккаунт' : ch.title}</span>
                      {!chBanned && isPriv && (
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.2 text-[9px] font-semibold text-amber-400">
                          Приватный
                        </span>
                      )}
                    </div>
                    {!chBanned && (
                      <div className={`text-[11px] ${muted}`}>{ch.subscribers} подписчиков</div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <>
            {section === 'chats' && (
              <>
                <StoriesStrip
                  stories={stories}
                  dark={dark}
                  onAddStory={() => setCreateStoryOpen(true)}
                  onOpenStory={(st) => setActiveStory(st)}
                />
                <div className={`flex items-center gap-0.5 overflow-x-auto border-b ${dividerBorder} px-2.5 mb-1.5 scrollbar-none`}>
                  {(
                    [
                      ['all', 'Все'],
                      ['direct', 'Личные'],
                      ['channels', 'Каналы'],
                      ['groups', 'Группы'],
                    ] as const
                  ).map(([k, label]) => {
                    const isActive = !activeCustomFolderId && folder === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => {
                          setActiveCustomFolderId(null);
                          setFolder(k);
                        }}
                        className={`relative shrink-0 px-2.5 pb-2.5 pt-1 text-center text-xs font-medium transition-colors ${
                          isActive ? brandText : `${muted} ${hoverText}`
                        }`}
                      >
                        {label}
                        {isActive && (
                          <span
                            style={{ backgroundColor: accentColor }}
                            className="absolute inset-x-1.5 bottom-0 h-[2px] rounded-full"
                          />
                        )}
                      </button>
                    );
                  })}
                  {customFolders.map((cf) => {
                    const isActive = activeCustomFolderId === cf.id;
                    return (
                      <button
                        key={cf.id}
                        type="button"
                        onClick={() => setActiveCustomFolderId(isActive ? null : cf.id)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          fetch(`${API_BASE}/api/folders`, {
                            method: 'DELETE',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ token: active.token, id: cf.id }),
                          }).catch(() => {});
                          setCustomFolders((prev) => prev.filter((x) => x.id !== cf.id));
                          if (activeCustomFolderId === cf.id) setActiveCustomFolderId(null);
                          toast.info(`Папка «${cf.title}» удалена`);
                        }}
                        onDoubleClick={async () => {
                          const r = await fetch(`${API_BASE}/api/folders/share`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ token: active.token, id: cf.id }),
                          });
                          const d = await r.json();
                          if (d.link) {
                            navigator.clipboard?.writeText(d.link);
                            toast.success(`Ссылка на папку скопирована: ${d.link}`);
                          }
                        }}
                        title="Двойной клик — поделиться ссылкой, ПКМ — удалить папку"
                        className={`relative shrink-0 px-2.5 pb-2.5 pt-1 text-center text-xs font-medium transition-colors ${
                          isActive ? brandText : `${muted} ${hoverText}`
                        }`}
                      >
                        {cf.title}
                        {isActive && (
                          <span
                            style={{ backgroundColor: accentColor }}
                            className="absolute inset-x-1.5 bottom-0 h-[2px] rounded-full"
                          />
                        )}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setCreateFolderOpen(true)}
                    title="Создать папку чатов"
                    className={`shrink-0 rounded-lg p-1.5 pb-2.5 ${muted} ${hoverText}`}
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </>
            )}

            <div className="scroll-contain min-h-0 flex-1 overflow-y-auto px-2 pb-3 space-y-0.5">
              {section === 'chats' && folder !== 'channels' && (
                <>
                  {/* Archive Row ALWAYS positioned directly ABOVE Saved Messages ("Избранное") */}
                  {(() => {
                    const archivedChatsCount = filteredChats.filter((c) => c.archived === 't' || c.archived === 'true').length;
                    const archivedChannelsCount = myChannels.filter((ch) => archivedChannelSlugs.includes(ch.slug)).length;
                    const totalArchived = archivedChatsCount + archivedChannelsCount;
                    return (
                      <button
                        type="button"
                        onClick={() => setShowArchive((v) => !v)}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                          showArchive ? bgActive : bgItem
                        }`}
                      >
                        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white ${showArchive ? 'bg-[#0088CC]' : 'bg-[#64748B]'}`}>
                          <Archive className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="truncate text-sm font-semibold">Архив чатов</span>
                            <span
                              className={`inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                totalArchived > 0
                                  ? dark
                                    ? 'bg-white/15 text-white'
                                    : 'bg-[#DCE1E6] text-[#333]'
                                  : muted
                              }`}
                            >
                              {totalArchived}
                            </span>
                          </div>
                          <div className={`truncate text-xs ${muted}`}>
                            {showArchive
                              ? 'Нажмите, чтобы вернуться ко всем чатам'
                              : totalArchived > 0
                                ? `Скрытых чатов и каналов: ${totalArchived}`
                                : 'ПКМ или ⋮ по чату/каналу, чтобы убрать в архив'}
                          </div>
                        </div>
                      </button>
                    );
                  })()}

                  {!showArchive && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const existingSaved = chats.find((c) => c.id === `saved_${active.username}`);
                          setSelectedChannel(null);
                          setSelectedChat(
                            existingSaved || { id: `saved_${active.username}`, title: 'Избранное', is_group: 'false' }
                          );
                        }}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                          selectedChat?.id === `saved_${active.username}` ? bgActive : bgItem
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
                          <div className={`truncate text-xs ${muted}`}>Личные заметки и напоминания</div>
                        </div>
                      </button>

                      {(() => {
                        const vondicChat = chats.find(
                          (c) => (getDmPeer(c, active.username) || '').toLowerCase() === 'vondic'
                        );
                        const vondicUnread = vondicChat ? unreadCounts[vondicChat.id] || 0 : 0;
                        const isVondicSelected = Boolean(
                          selectedChat && (getDmPeer(selectedChat, active.username) || '').toLowerCase() === 'vondic'
                        );
                        return (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedChannel(null);
                              if (vondicChat) setSelectedChat(vondicChat);
                              else handleOpenDirectChat('Vondic');
                            }}
                            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                              isVondicSelected ? bgActive : bgItem
                            }`}
                          >
                            <div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full">
                              <VondicLogo size={44} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1.5">
                                <div className="flex min-w-0 items-center gap-1.5">
                                  <span className="truncate text-sm font-semibold">Вондик</span>
                                  <span className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-bold ${dark ? 'bg-[#2AABEE]/20 text-[#2AABEE]' : 'bg-[#E8F6FE] text-[#0088CC]'}`}>
                                    <ShieldCheck className="h-2.5 w-2.5" />
                                    СИСТЕМА
                                  </span>
                                </div>
                                {vondicUnread > 0 && (
                                  <span
                                    style={{ backgroundColor: accentColor }}
                                    className="inline-flex min-w-[18px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold text-white"
                                  >
                                    {vondicUnread > 99 ? '99+' : vondicUnread}
                                  </span>
                                )}
                              </div>
                              <div className={`truncate text-xs ${muted}`}>Коды входа, безопасность и заявки</div>
                            </div>
                          </button>
                        );
                      })()}

                      <button
                        type="button"
                        onClick={() => handleOpenDirectChat('BotFather')}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                          selectedChat && getChatDisplayTitle(selectedChat, active.username).toLowerCase() === 'botfather'
                            ? bgActive
                            : bgItem
                        }`}
                      >
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#2AABEE] text-white">
                          <BotIcon className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-semibold">BotFather</span>
                            <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${dark ? 'bg-[#2AABEE]/20 text-[#2AABEE]' : 'bg-[#E8F6FE] text-[#0088CC]'}`}>
                              BOT
                            </span>
                          </div>
                          <div className={`truncate text-xs ${muted}`}>Создание и управление ботами</div>
                        </div>
                      </button>
                    </>
                  )}

                  {showArchive &&
                    filteredChats.filter((c) => c.archived === 't' || c.archived === 'true').length === 0 &&
                    myChannels.filter((ch) => archivedChannelSlugs.includes(ch.slug)).length === 0 && (
                    <div className={`px-4 py-8 text-center text-xs ${muted}`}>
                      Архив пуст. Нажмите правой кнопкой мыши или ⋮ по любому чату или каналу, чтобы перенести его в архив.
                    </div>
                  )}

                  {filteredChats
                    .filter((c) => {
                      const isArch = c.archived === 't' || c.archived === 'true';
                      return showArchive ? isArch : !isArch;
                    })
                    .sort((a, b) => {
                      const ap = a.pinned === 't' || a.pinned === 'true' ? 1 : 0;
                      const bp = b.pinned === 't' || b.pinned === 'true' ? 1 : 0;
                      return bp - ap;
                    })
                    .map((c) => {
                    const displayTitle = getChatDisplayTitle(c, active.username);
                    const bannedChat = isChatBanned(c);
                    const peer = getDmPeer(c, active.username);
                    const isBot = !bannedChat && peer ? isBotUsername(peer) : false;
                    const isOnline = !bannedChat && peer && !isBot ? onlineUsers.includes(peer) : false;
                    const isGroup = c.is_group === 't' || c.is_group === 'true';
                    const unread = bannedChat ? 0 : unreadCounts[c.id] || 0;
                    const markedUnread = !bannedChat && (c.marked_unread === 't' || c.marked_unread === 'true');
                    const typingInfo = bannedChat ? undefined : typingMap[c.id];
                    const draftText = bannedChat ? '' : drafts[c.id];
                    const openRowMenu = (clientX: number, clientY: number) => {
                      const x = Math.min(clientX, window.innerWidth - 220);
                      const y = Math.min(clientY, window.innerHeight - 200);
                      setChatListMenu({ chat: c, x: Math.max(8, x), y: Math.max(8, y) });
                    };
                    return (
                      <div
                        key={c.id}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          openRowMenu(e.clientX, e.clientY);
                        }}
                        className="group relative flex items-center"
                      >
                      <button
                        type="button"
                        onTouchStart={(e) => {
                          swipeTouchXRef.current = e.touches[0]?.clientX ?? null;
                        }}
                        onTouchEnd={async (e) => {
                          const startX = swipeTouchXRef.current;
                          swipeTouchXRef.current = null;
                          if (startX === null) return;
                          const dx = (e.changedTouches[0]?.clientX ?? startX) - startX;
                          if (dx < -70) {
                            const nextArch = !(c.archived === 't' || c.archived === 'true');
                            await fetch(`${API_BASE}/api/chats/archive`, {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ token: active.token, chat_id: c.id, archived: nextArch ? 'true' : 'false' }),
                            }).catch(() => {});
                            setChats((prev) => prev.map((x) => (x.id === c.id ? { ...x, archived: nextArch ? 'true' : 'false' } : x)));
                            toast.info(nextArch ? `«${displayTitle}» в Архиве` : `«${displayTitle}» из Архива`);
                          }
                        }}
                        onClick={() => {
                          if (bannedChat) {
                            toast.error('Удаленный аккаунт — переписка удалена, вход в чат недоступен');
                            return;
                          }
                          setSelectedChannel(null);
                          setSelectedChat(c);
                          if (markedUnread) {
                            setChats((prev) => prev.map((x) => (x.id === c.id ? { ...x, marked_unread: 'false' } : x)));
                            fetch(`${API_BASE}/api/chats/mark-unread`, {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ token: active.token, chat_id: c.id, unread: 'false' }),
                            }).catch(() => {});
                          }
                        }}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 pr-9 text-left transition-colors ${
                          bannedChat
                            ? 'opacity-65 hover:bg-white/[0.04]'
                            : selectedChat?.id === c.id
                              ? bgActive
                              : bgItem
                        }`}
                      >
                        <div className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white ${bannedChat ? 'bg-[#5A6572]' : isBot ? 'bg-[#2AABEE]' : 'bg-[#54A9EB]'}`}>
                          {bannedChat ? (
                            <UserX className="h-5 w-5" />
                          ) : c.avatar_url ? (
                            <SecureAvatarImg url={c.avatar_url} alt={displayTitle} className="h-11 w-11 rounded-full object-cover" />
                          ) : isBot ? (
                            <BotIcon className="h-5 w-5" />
                          ) : (
                            displayTitle[0]?.toUpperCase()
                          )}
                          {peer && !isBot && !bannedChat && (
                            <span
                              className={`absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 ${dotRing} ${
                                isOnline ? 'bg-[#22A06B]' : 'bg-[#9CA6B2]'
                              }`}
                            />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="truncate text-sm font-semibold">{displayTitle}</span>
                              {isBot && !bannedChat && (
                                <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${dark ? 'bg-[#2AABEE]/20 text-[#2AABEE]' : 'bg-[#E8F6FE] text-[#0088CC]'}`}>
                                  BOT
                                </span>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              {!bannedChat && (c.muted === 't' || c.muted === 'true' || isItemMuted(mutedMap, c.id)) && <BellOff className="h-3 w-3 text-amber-400" />}
                              {!bannedChat && (c.pinned === 't' || c.pinned === 'true') && <Pin className={`h-3 w-3 ${brandText}`} />}
                              {!bannedChat && (mentionCounts[c.id] || 0) > 0 && (
                                <span
                                  title={`Непрочитанных упоминаний: ${mentionCounts[c.id]}`}
                                  className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#F59E0B] px-1 text-[10px] font-bold text-white"
                                >
                                  @
                                </span>
                              )}
                              {markedUnread && unread === 0 && (
                                <span
                                  style={{ backgroundColor: accentColor }}
                                  title="Помечено как непрочитанное"
                                  className="h-2.5 w-2.5 rounded-full"
                                />
                              )}
                              {unread > 0 && (
                                <span
                                  style={{ backgroundColor: c.muted === 't' || c.muted === 'true' ? '#8C95A2' : accentColor }}
                                  className="inline-flex min-w-[18px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold text-white"
                                >
                                  {unread > 99 ? '99+' : unread}
                                </span>
                              )}
                            </div>
                          </div>
                          {!bannedChat && (
                            <div
                              className={`truncate text-xs ${
                                typingInfo
                                  ? `${brandText} animate-pulse`
                                  : draftText
                                    ? 'text-rose-500'
                                    : isOnline
                                      ? 'text-[#22A06B]'
                                      : muted
                              }`}
                            >
                              {typingInfo
                                ? formatTypingLabel(typingInfo.action, typingInfo.username, isGroup)
                                : draftText
                                  ? `Черновик: ${draftText}`
                                  : isBot
                                    ? 'бот'
                                    : peer
                                      ? isOnline
                                        ? 'Онлайн'
                                        : lastSeenMap[peer]
                                          ? `был(а) в ${fmtTime(lastSeenMap[peer])}`
                                          : 'Не в сети'
                                      : 'Групповой чат'}
                            </div>
                          )}
                        </div>
                      </button>
                      <button
                        type="button"
                        title="Действия с чатом (Архив и др.)"
                        onClick={(e) => {
                          e.stopPropagation();
                          const rect = e.currentTarget.getBoundingClientRect();
                          openRowMenu(rect.right - 180, rect.bottom + 4);
                        }}
                        className={`absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full opacity-75 transition-opacity hover:bg-white/10 group-hover:opacity-100 ${muted}`}
                      >
                        <MoreVertical className="h-4 w-4" />
                      </button>
                      </div>
                    );
                  })}

                  {/* Accepted contacts always appear in the chat list even before the first message */}
                  {!showArchive && folder !== 'groups' &&
                    friends
                      .filter((f) => f.status === 'accepted')
                      .map((f) => (f.user_name === active.username ? f.friend_name : f.user_name))
                      .filter((contactName, idx, arr) => arr.indexOf(contactName) === idx)
                      .filter((contactName) => {
                        if (searchQ && !contactName.toLowerCase().includes(searchQ.replace('@', '').toLowerCase())) {
                          return false;
                        }
                        // Skip if already rendered in filteredChats
                        return !filteredChats.some((c) => getDmPeer(c, active.username) === contactName);
                      })
                      .map((contactName) => {
                        const isOnline = onlineUsers.includes(contactName);
                        return (
                          <button
                            key={`contact_${contactName}`}
                            type="button"
                            onClick={() => handleOpenDirectChat(contactName)}
                            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${bgItem}`}
                          >
                            <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#22A06B] text-sm font-semibold text-white">
                              {contactName[0]?.toUpperCase()}
                              <span
                                className={`absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 ${dotRing} ${
                                  isOnline ? 'bg-[#22A06B]' : 'bg-[#9CA6B2]'
                                }`}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="truncate text-sm font-semibold">{contactName}</span>
                                <span className={`text-[10px] ${muted}`}>контакт</span>
                              </div>
                              <div className={`truncate text-xs ${isOnline ? 'text-[#22A06B]' : muted}`}>
                                {isOnline
                                  ? 'Онлайн'
                                  : lastSeenMap[contactName]
                                    ? `был(а) в ${fmtTime(lastSeenMap[contactName])}`
                                    : 'Нажмите, чтобы написать'}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                </>
              )}

              {section === 'chats' && !activeCustomFolderId && (folder === 'all' || folder === 'channels') && (() => {
                const visibleChannels = myChannels.filter((ch) => {
                  const isArch = archivedChannelSlugs.includes(ch.slug);
                  return showArchive ? isArch : !isArch;
                });
                if (visibleChannels.length === 0) {
                  return folder === 'channels' && !showArchive ? (
                    <div className={`px-4 py-8 text-center text-xs ${muted}`}>
                      <Megaphone className="mx-auto mb-2 h-7 w-7 opacity-40" />
                      <div className="font-medium">У вас пока нет каналов</div>
                      <p className="mt-1 leading-relaxed">
                        Найдите канал через поиск или создайте свой кнопкой «+».
                      </p>
                    </div>
                  ) : null;
                }
                return visibleChannels.map((ch) => {
                    const isOwner = ch.owner === active.username;
                    const isSub = isOwner || subscribedChannels.includes(ch.slug);
                    const isPriv = ch.is_private === 't' || ch.is_private === 'true';
                    const chBanned = isChannelBanned(ch);
                    const isPendingLocked = !chBanned && !isSub && pendingChannelSlugs.includes(ch.slug);
                    const openChannelMenu = (clientX: number, clientY: number) => {
                      const x = Math.min(clientX, window.innerWidth - 230);
                      const y = Math.min(clientY, window.innerHeight - 210);
                      setChannelListMenu({ channel: ch, x: Math.max(8, x), y: Math.max(8, y) });
                    };
                    return (
                      <div
                        key={`ch_${ch.slug}`}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          openChannelMenu(e.clientX, e.clientY);
                        }}
                        className="group relative flex items-center"
                      >
                      <button
                        type="button"
                        onClick={() => {
                          if (chBanned) {
                            toast.error('Удаленный аккаунт — канал заблокирован, вход недоступен');
                            return;
                          }
                          if (isPendingLocked) {
                            toast.info(`Заявка в канал «${ch.title}» на рассмотрении у владельца`);
                            return;
                          }
                          setSelectedChat(null);
                          setSelectedChannel(ch);
                        }}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 pr-9 text-left transition-colors ${
                          chBanned
                            ? 'opacity-65 hover:bg-white/[0.04]'
                            : isPendingLocked
                              ? 'cursor-not-allowed opacity-45 grayscale-[35%]'
                              : selectedChannel?.slug === ch.slug
                                ? bgActive
                                : bgItem
                        }`}
                      >
                        <div className={`relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full text-white ${chBanned ? 'bg-[#5A6572]' : isPendingLocked ? 'bg-[#64748B]' : 'bg-[#0088CC]'}`}>
                          {chBanned ? (
                            <UserX className="h-5 w-5" />
                          ) : ch.avatar_url ? (
                            <SecureAvatarImg url={ch.avatar_url} alt={ch.title} className="h-11 w-11 rounded-full object-cover" />
                          ) : isPriv ? (
                            <Lock className="h-4 w-4" />
                          ) : (
                            <Megaphone className="h-4 w-4" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            {!chBanned && <Megaphone className={`h-3.5 w-3.5 shrink-0 ${isPendingLocked ? muted : brandText}`} />}
                            <span className="truncate text-sm font-semibold">{chBanned ? 'Удаленный аккаунт' : ch.title}</span>
                            {!chBanned && isPriv && <Lock className={`h-3 w-3 shrink-0 ${isPendingLocked ? 'text-amber-400' : muted}`} />}
                          </div>
                          {!chBanned && (
                            <div className={`truncate text-xs ${isPendingLocked ? 'text-amber-400' : muted}`}>
                              {isPendingLocked
                                ? 'Заявка на рассмотрении · недоступен'
                                : `${ch.subscribers} подписчиков`}
                            </div>
                          )}
                        </div>
                      </button>
                      <button
                        type="button"
                        title="Действия с каналом (Архив и др.)"
                        onClick={(e) => {
                          e.stopPropagation();
                          const rect = e.currentTarget.getBoundingClientRect();
                          openChannelMenu(rect.right - 190, rect.bottom + 4);
                        }}
                        className={`absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full opacity-75 transition-opacity hover:bg-white/10 group-hover:opacity-100 ${muted}`}
                      >
                        <MoreVertical className="h-4 w-4" />
                      </button>
                      </div>
                    );
                  });
              })()}

              {section === 'calls' && (
                <div className="mb-2 px-1">
                  <button
                    type="button"
                    onClick={() => setCallHistoryOpen(true)}
                    className={`btn-tactile flex w-full items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium ${
                      dark
                        ? 'border-white/10 bg-white/[0.04] text-[#DCE3EB] hover:bg-white/[0.08]'
                        : 'border-[#DCE1E6] bg-white text-[#222] hover:bg-[#F4F6F9]'
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5 text-[#2AABEE]" />
                    <span>История звонков</span>
                  </button>
                </div>
              )}

              {section === 'calls' &&
                calls.map((room) => {
                  const isClosed = room.status === 'closed';
                  const isGrp = room.is_group === 't' || room.is_group === 'true';
                  const isInCall = activeCall?.id === room.id;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      disabled={isClosed}
                      onClick={() => !isClosed && handleJoinCall(room)}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition-colors ${
                        isClosed
                          ? 'cursor-not-allowed opacity-60'
                          : isInCall
                            ? 'bg-[#22A06B]/15'
                            : bgItem
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                            isClosed
                              ? dark
                                ? 'bg-white/[0.06] text-[#7F91A4]'
                                : 'bg-[#F2F4F7] text-[#8C95A2]'
                              : 'bg-[#22A06B]/15 text-[#22A06B]'
                          }`}
                        >
                          {isGrp ? <Users className="h-5 w-5" /> : <Headphones className="h-5 w-5" />}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-semibold">{room.title}</span>
                            {isGrp && (
                              <span
                                className={`rounded-full px-1.5 py-0.2 text-[9px] font-semibold ${
                                  dark ? 'bg-[#2AABEE]/15 text-[#2AABEE]' : 'bg-[#E8F6FE] text-[#0088CC]'
                                }`}
                              >
                                группа
                              </span>
                            )}
                          </div>
                          <div className={`text-xs ${muted}`}>
                            {isClosed
                              ? 'Звонок завершён'
                              : room.status === 'calling'
                                ? `Вызов… · ${room.participants} уч.`
                                : `${room.codec} · ${room.participants} уч.`}
                          </div>
                        </div>
                      </div>
                      {isClosed ? (
                        <span
                          className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium ${
                            dark ? 'bg-white/[0.08] text-[#7F91A4]' : 'bg-[#EAECEF] text-[#6B7685]'
                          }`}
                        >
                          Закрыт
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-full bg-[#22A06B] px-3 py-1 text-[11px] font-medium text-white">
                          {isInCall ? 'В звонке' : 'Войти'}
                        </span>
                      )}
                    </button>
                  );
                })}

              {section === 'friends' &&
                friends.map((f) => {
                  const other = f.user_name === active.username ? f.friend_name : f.user_name;
                  const incoming = f.friend_name === active.username && f.status === 'pending';
                  const isOnline = onlineUsers.includes(other);
                  return (
                    <div key={f.id} className={`flex items-center justify-between rounded-xl px-3 py-2.5 ${bgItem}`}>
                      <button
                        type="button"
                        onClick={() => setProfileUsername(other)}
                        className="flex items-center gap-3 text-left"
                      >
                        <div className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#54A9EB] text-xs font-semibold text-white">
                          {other[0]?.toUpperCase()}
                          <span
                            className={`absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 ${dotRing} ${
                              isOnline ? 'bg-[#22A06B]' : 'bg-[#9CA6B2]'
                            }`}
                          />
                        </div>
                        <div>
                          <div className="text-sm font-semibold hover:underline">@{other}</div>
                          <div className={`text-xs ${isOnline ? 'text-[#22A06B]' : muted}`}>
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
                      </button>
                      <div className="flex items-center gap-1.5">
                        {incoming && (
                          <button
                            type="button"
                            onClick={() => handleAcceptFriend(f.id)}
                            className="btn-tactile flex h-8 w-8 items-center justify-center rounded-full bg-[#22A06B] text-white"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenDirectChat(other)}
                          className={`btn-tactile rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors ${
                            dark
                              ? 'bg-[#2AABEE]/15 text-[#2AABEE] hover:bg-[#0088CC] hover:text-white'
                              : 'bg-[#E8F6FE] text-[#0088CC] hover:bg-[#0088CC] hover:text-white'
                          }`}
                        >
                          Написать
                        </button>
                        <button
                          type="button"
                          title="Удалить"
                          onClick={() => handleRemoveFriend(f.id)}
                          className={`rounded-full p-1.5 ${muted} hover:text-red-500`}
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

      {/* 3. Main Content Area (Workspace Split-Pane: Compact Call Panel + Chat simultaneously!) */}
      <main className={`${hasDetailOpen ? 'flex' : 'hidden md:flex'} min-h-0 min-w-0 flex-1 flex-col`}>
        {/* Always mounted remote audio element so audio never cuts out when collapsing call */}
        <audio ref={remoteAudioRef} autoPlay />

        {activeCall && !callCollapsed && (
          <div
            onClick={() => {
              if (remoteAudioRef.current && remoteAudioRef.current.paused && remoteStreamRef.current) {
                remoteAudioRef.current.play().catch(() => {});
              }
            }}
            className={`safe-top flex shrink-0 flex-col justify-between overflow-hidden border-b p-3 sm:p-3.5 transition-all ${
              callExpanded ? 'safe-bottom-pad flex-1' : 'h-[280px] sm:h-[340px]'
            } ${dark ? 'border-[#262932] bg-[#0B0D12]' : 'border-[#DCE1E6] bg-[#14171F] text-white'}`}
          >
            {/* Vondic Studio Call Header (Mockup-aligned) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
              <div className="flex items-center gap-2.5">
                <span className="text-sm font-semibold text-white">Созвон: {activeCall.title}</span>
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.05] px-2.5 py-1 text-[11px] text-[#B5BAC1]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#4BB34B]" />
                  <span>
                    {dataSaver ? 'Экономия' : 'HD · 48 kHz'}
                    {rtcStats.rttMs !== null ? ` · ${rtcStats.rttMs} мс` : ''}
                  </span>
                </span>
                {callE2eeActive && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-[#10B981]/30 bg-[#10B981]/15 px-2 py-1 text-[10px] font-semibold text-[#34D399]">
                    <Lock className="h-3 w-3" />
                    <span>SFrame E2EE</span>
                  </span>
                )}
                {callRecording && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-red-500/20 px-2 py-1 text-[10px] font-bold text-red-400 animate-pulse">
                    <span>● REC</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.05] px-2.5 py-1 font-mono text-[11px] font-medium text-white">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      rtcStats.iceState === 'connected' || rtcStats.iceState === 'completed'
                        ? 'bg-[#4BB34B]'
                        : 'animate-pulse bg-amber-400'
                    }`}
                  />
                  <span>
                    {String(Math.floor(callSec / 60)).padStart(2, '0')}:{String(callSec % 60).padStart(2, '0')}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setCallInviteModalOpen(true)}
                  title="Скинуть приглашение людям в чат"
                  className="btn-tactile inline-flex items-center gap-1 rounded-lg bg-[#0077FF]/25 px-2.5 py-1 text-[11px] font-semibold text-[#4F9EFF] hover:bg-[#0077FF]/35"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">В чат</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowConnInfo((v) => !v)}
                  title="Информация о соединении"
                  className={`btn-tactile inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] ${
                    showConnInfo ? 'bg-[#0077FF]/25 text-[#4F9EFF]' : 'bg-white/[0.06] text-[#A3ACBC] hover:text-white'
                  }`}
                >
                  <Wifi className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Связь</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCallExpanded((v) => !v)}
                  title={callExpanded ? 'Компактный вид' : 'На весь экран'}
                  className="btn-tactile rounded-lg bg-white/[0.06] p-1.5 text-[#A3ACBC] hover:text-white"
                >
                  {callExpanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setCallCollapsed(true)}
                  title="Свернуть в панель"
                  className="btn-tactile rounded-lg bg-white/[0.06] px-2 py-1 text-[11px] text-[#A3ACBC] hover:text-white"
                >
                  Свернуть
                </button>
              </div>
            </div>

            {showConnInfo && (
              <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-[11px] sm:grid-cols-5">
                <div>
                  <span className="block text-[9px] text-[#8A94A6]">ICE</span>
                  <span className="font-semibold text-white">{rtcStats.iceState}</span>
                </div>
                <div>
                  <span className="block text-[9px] text-[#8A94A6]">Маршрут</span>
                  <span className="font-semibold text-white">{rtcStats.candidateType}</span>
                </div>
                <div>
                  <span className="block text-[9px] text-[#8A94A6]">Пинг</span>
                  <span className="font-semibold text-[#4BB34B]">{rtcStats.rttMs !== null ? `${rtcStats.rttMs} мс` : '—'}</span>
                </div>
                <div>
                  <span className="block text-[9px] text-[#8A94A6]">Аудио / Видео</span>
                  <span className="font-semibold text-white">{rtcStats.audioKbps}/{rtcStats.videoKbps}k</span>
                </div>
                <div>
                  <span className="block text-[9px] text-[#8A94A6]">Потери</span>
                  <span className="font-semibold text-white">{rtcStats.packetsLost}</span>
                </div>
              </div>
            )}

            {/* Compact Video / Participant Tiles (clean aspect-preserving scaling, click video to expand) */}
            <div
              className={`my-2 grid min-h-0 min-w-0 flex-1 auto-rows-fr gap-2.5 overflow-hidden ${
                (activeCall.is_group === 't' || activeCall.is_group === 'true') && groupPeers.length >= 2
                  ? 'grid-cols-2 sm:grid-cols-3'
                  : callExpanded
                    ? 'grid-cols-1 sm:grid-cols-2'
                    : 'grid-cols-2'
              }`}
            >
              <div
                onClick={() => {
                  if (screenSharing || !camOff) setCallExpanded((v) => !v);
                }}
                title={screenSharing || !camOff ? 'Нажмите, чтобы развернуть / свернуть' : undefined}
                className={`relative h-full w-full min-h-0 min-w-0 overflow-hidden rounded-xl border-2 bg-[#0D1117] transition-all ${
                  screenSharing || !camOff ? 'cursor-pointer' : ''
                } ${
                  localSpeaking ? 'border-[#4BB34B] shadow-[0_0_20px_rgba(75,179,75,0.35)]' : 'border-white/[0.08]'
                }`}
              >
                {screenSharing ? (
                  <video ref={screenVideoRef} autoPlay muted playsInline className="absolute inset-0 h-full w-full bg-black object-contain" />
                ) : !camOff ? (
                  <video ref={localVideoRef} autoPlay muted playsInline className="absolute inset-0 h-full w-full scale-x-[-1] bg-black object-contain" />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center">
                    <div
                      style={{ backgroundColor: accentColor }}
                      className={`flex h-12 w-12 items-center justify-center rounded-full text-base font-bold text-white transition-all ${
                        localSpeaking ? 'ring-4 ring-[#4BB34B] scale-105' : 'ring-4 ring-white/10'
                      }`}
                    >
                      {active.username[0]?.toUpperCase()}
                    </div>
                    <span className="mt-2 text-xs font-medium text-white">@{active.username}</span>
                  </div>
                )}
                <span className="absolute bottom-2 left-2 z-10 rounded-md bg-black/65 px-2 py-0.5 text-[10px] text-white">
                  Вы {pttMode ? (pttHolding ? '· PTT ГОВОРИТЕ' : '· PTT (Space)') : micMuted ? '(выкл.)' : ''}
                </span>
              </div>

              {activeCall.is_group === 't' || activeCall.is_group === 'true' ? (
                groupPeers.length > 0 ? (
                  groupPeers.map((gp) => (
                    <GroupPeerTile
                      key={gp.username}
                      peer={gp}
                      volume={remoteVolume}
                      accentColor={accentColor}
                      onExpand={() => gp.hasVideo && setCallExpanded((v) => !v)}
                    />
                  ))
                ) : (
                  <div className="relative flex h-full w-full min-h-0 min-w-0 flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-white/[0.08] bg-[#0D1117]">
                    <Users className="h-7 w-7 text-[#7C8594]" />
                    <span className="mt-2 text-xs text-[#A3ACBC]">
                      Групповой звонок · {activeCall.participants || '1'} уч.
                    </span>
                    <span className="mt-1 text-[10px] text-[#7C8594]">Ожидание участников…</span>
                  </div>
                )
              ) : (() => {
                const otherMember = (activeCall.active_members || '')
                  .split(',')
                  .map((s) => s.trim())
                  .find((u) => u && u !== active.username);
                const peerDisplay =
                  otherMember ||
                  remotePeerName ||
                  (activeCall.title && activeCall.title !== active.username ? activeCall.title : 'Участник');
                const isConnected = rtcStats.iceState === 'connected' || rtcStats.iceState === 'completed';
                return (
                  <div
                    onClick={() => {
                      if (hasRemoteVideo) setCallExpanded((v) => !v);
                    }}
                    title={hasRemoteVideo ? 'Нажмите, чтобы развернуть / свернуть' : undefined}
                    className={`relative h-full w-full min-h-0 min-w-0 overflow-hidden rounded-xl border-2 bg-[#0D1117] transition-all ${
                      hasRemoteVideo ? 'cursor-pointer' : ''
                    } ${
                      remoteSpeaking ? 'border-[#4BB34B] shadow-[0_0_20px_rgba(75,179,75,0.35)]' : 'border-white/[0.08]'
                    }`}
                  >
                    {hasRemoteVideo ? (
                      <video ref={remoteVideoRef} autoPlay muted playsInline className="absolute inset-0 h-full w-full bg-black object-contain" />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center">
                        <div
                          style={{ backgroundColor: isConnected ? '#22A06B' : accentColor }}
                          className={`flex h-12 w-12 items-center justify-center rounded-full text-base font-bold text-white transition-all ${
                            remoteSpeaking ? 'ring-4 ring-[#4BB34B] scale-105' : 'ring-4 ring-white/10'
                          }`}
                        >
                          {peerDisplay[0]?.toUpperCase()}
                        </div>
                        <span className="mt-2 text-xs font-medium text-white">@{peerDisplay}</span>
                        <span className={`mt-0.5 text-[10px] ${isConnected ? 'text-[#4BB34B]' : 'text-[#8A94A6]'}`}>
                          {isConnected ? 'В звонке · HD' : 'Ожидание подключения…'}
                        </span>
                      </div>
                    )}
                    <span className="absolute bottom-2 left-2 z-10 rounded-md bg-black/65 px-2 py-0.5 text-[10px] text-white">
                      @{peerDisplay}
                    </span>
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute bottom-2 right-2 z-10 flex items-center gap-1.5 rounded-lg bg-black/65 px-2 py-1 text-[10px] text-white"
                    >
                      <Volume2 className="h-3 w-3 text-[#4F9EFF]" />
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        value={remoteVolume}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setRemoteVolume(v);
                          if (remoteAudioRef.current) remoteAudioRef.current.volume = v;
                        }}
                        className="w-16 accent-[#0077FF]"
                        title="Громкость собеседника"
                      />
                      <span>{Math.round(remoteVolume * 100)}%</span>
                    </div>
                    <span className="absolute top-2 right-2 z-10 rounded bg-black/65 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-[#7CC0FF]">
                      {sfuMode === 'sfu' ? 'LiveKit SFU' : 'P2P HD'}
                    </span>
                  </div>
                );
              })()}
            </div>

            {callDevicesOpen && (
              <div className="mb-2 grid grid-cols-1 gap-2 rounded-xl border border-white/10 bg-[#151821] p-2.5 text-[11px] sm:grid-cols-3">
                <label className="space-y-1">
                  <span className="text-[#8A94A6]">Микрофон</span>
                  <select
                    onChange={(e) => e.target.value && handleSwitchMicDevice(e.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-[#0D1017] px-2 py-1 text-xs text-white"
                  >
                    <option value="">По умолчанию</option>
                    {audioInputs.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>{d.label || 'Микрофон'}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[#8A94A6]">Камера</span>
                  <select
                    onChange={(e) => e.target.value && handleSwitchCamDevice(e.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-[#0D1017] px-2 py-1 text-xs text-white"
                  >
                    <option value="">По умолчанию</option>
                    {videoInputs.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>{d.label || 'Камера'}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[#8A94A6]">Динамики</span>
                  <select
                    onChange={(e) => e.target.value && handleSwitchSpeakerDevice(e.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-[#0D1017] px-2 py-1 text-xs text-white"
                  >
                    <option value="">По умолчанию</option>
                    {audioOutputs.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>{d.label || 'Динамики'}</option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            {/* Floating Capsule Call Controls (Vondic Studio style) */}
            <div className="mx-auto flex flex-wrap items-center justify-center gap-2 rounded-full border border-white/10 bg-[#1B1E24]/95 px-3.5 py-2 shadow-2xl">
              <button
                type="button"
                title="Размытие / виртуальный фон камеры"
                onClick={async () => {
                  const order: VideoBgMode[] = ['none', 'blur', 'studio', 'midnight'];
                  const next = order[(order.indexOf(videoBgMode) + 1) % order.length];
                  setVideoBgMode(next);
                  if (videoBgProcRef.current) {
                    if (next === 'none') {
                      videoBgProcRef.current.stop();
                      videoBgProcRef.current = null;
                      const origTrack = localStreamRef.current?.getVideoTracks()[0] || null;
                      if (origTrack && rtcRef.current) {
                        await rtcRef.current.setVideoTrack(origTrack, false).catch(() => {});
                      }
                    } else {
                      videoBgProcRef.current.setMode(next);
                    }
                  } else if (next !== 'none') {
                    const camTrack = localStreamRef.current?.getVideoTracks()[0];
                    if (!camTrack) {
                      toast.info('Включите камеру, чтобы применить размытие фона');
                      setVideoBgMode('none');
                      return;
                    }
                    const proc = createVideoBackgroundProcessor(camTrack, next);
                    videoBgProcRef.current = proc;
                    if (rtcRef.current) {
                      await rtcRef.current.setVideoTrack(proc.track, false).catch(() => {});
                    }
                  }
                  toast.info(
                    next === 'none'
                      ? 'Фон камеры: выключен'
                      : next === 'blur'
                        ? 'Фон камеры: размытие'
                        : next === 'studio'
                          ? 'Фон камеры: студия'
                          : 'Фон камеры: полночь'
                  );
                }}
                className={`btn-tactile rounded-xl px-2.5 py-2 text-[11px] font-medium ${
                  videoBgMode !== 'none' ? 'bg-[#7C3AED]/30 text-[#C4B5FD]' : 'bg-white/10 text-white'
                }`}
              >
                {videoBgMode === 'none' ? 'Фон' : `Фон: ${videoBgMode}`}
              </button>
              <button
                type="button"
                title={callRecording ? 'Остановить запись и сохранить' : 'Начать запись звонка'}
                onClick={async () => {
                  if (!activeCall || !active) return;
                  if (!callRecording) {
                    const rec = new VondicCallRecorder();
                    const remotes: MediaStream[] = [];
                    if (remoteStreamRef.current) remotes.push(remoteStreamRef.current);
                    for (const gp of groupPeers) remotes.push(gp.stream);
                    const vidTrack = localStreamRef.current?.getVideoTracks()[0] || null;
                    if (!rec.start(localStreamRef.current, remotes, camOff ? null : vidTrack)) {
                      toast.error('Не удалось запустить запись звонка');
                      return;
                    }
                    callRecorderRef.current = rec;
                    setCallRecording(true);
                    fetch(`${API_BASE}/api/calls/record/start`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ token: active.token, room_id: activeCall.id }),
                    }).catch(() => {});
                    toast.success('● Запись звонка начата');
                  } else {
                    setCallRecording(false);
                    fetch(`${API_BASE}/api/calls/record/stop`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ token: active.token, room_id: activeCall.id }),
                    }).catch(() => {});
                    const result = await callRecorderRef.current?.stop();
                    callRecorderRef.current = null;
                    if (result && result.blob.size > 0) {
                      const ext = 'webm';
                      const fname = `vondic_call_${Date.now()}.${ext}`;
                      const up = await uploadSingleBlob(result.blob, ext, fname);
                      if (up?.url) {
                        const saveRes = await fetch(`${API_BASE}/api/calls/record/save`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            token: active.token,
                            room_id: activeCall.id,
                            media_url: up.url,
                            is_video: result.isVideo ? 'true' : 'false',
                            duration_sec: String(result.durationSec),
                          }),
                        }).then((r) => r.json());
                        const hostLabel = saveRes?.host || activeCall.host || active.username;
                        toast.success(`Запись звонка (${result.durationSec} сек.) отправлена в «Избранное» @${hostLabel}!`);
                      } else {
                        const url = URL.createObjectURL(result.blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = fname;
                        a.click();
                        toast.success('Запись звонка скачана на устройство');
                      }
                    }
                  }
                }}
                className={`btn-tactile rounded-xl px-2.5 py-2 text-[11px] font-semibold ${
                  callRecording ? 'bg-red-500 text-white animate-pulse' : 'bg-white/10 text-white'
                }`}
              >
                {callRecording ? '⏹ Стоп REC' : '● REC'}
              </button>
              <button
                type="button"
                title="Микрофон"
                onClick={handleToggleMic}
                className={`btn-tactile rounded-xl p-2 ${micMuted ? 'bg-red-500/20 text-red-400' : 'bg-white/10 text-white'}`}
              >
                {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
              <button
                type="button"
                title="Рация (Push-to-Talk по пробелу)"
                onClick={() => {
                  const next = !pttMode;
                  setPttMode(next);
                  toast.info(next ? 'Режим Рация (PTT): удерживайте Space, чтобы говорить' : 'Обычный режим микрофона');
                }}
                className={`btn-tactile hidden items-center gap-1 rounded-xl px-2.5 py-2 text-[11px] font-medium md:inline-flex ${
                  pttMode ? (pttHolding ? 'bg-[#4BB34B] text-white' : 'bg-[#0077FF]/25 text-[#7CC0FF]') : 'bg-white/10 text-[#A3ACBC]'
                }`}
              >
                <Radio className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">PTT</span>
              </button>
              <button
                type="button"
                title="Веб-камера (720p)"
                onClick={handleToggleCam}
                className={`btn-tactile rounded-xl p-2 ${camOff ? 'bg-white/10 text-white' : 'bg-[#0077FF] text-white'}`}
              >
                {camOff ? <VideoOff className="h-4 w-4" /> : <Video className="h-4 w-4" />}
              </button>
              <button
                type="button"
                title="Демонстрация экрана (1080p 60FPS)"
                onClick={handleToggleScreen}
                className={`btn-tactile rounded-xl p-2 ${screenSharing ? 'bg-[#4BB34B] text-white' : 'bg-white/10 text-white'}`}
              >
                <ScreenShare className="h-4 w-4" />
              </button>
              <button
                type="button"
                title="Выбор микрофона / камеры / наушников"
                onClick={() => {
                  refreshCallDevices();
                  setCallDevicesOpen((o) => !o);
                }}
                className={`btn-tactile rounded-xl p-2 ${callDevicesOpen ? 'bg-[#0077FF] text-white' : 'bg-white/10 text-[#A3ACBC]'}`}
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>
              <button
                type="button"
                title="Экономия трафика"
                onClick={handleToggleDataSaver}
                className={`btn-tactile inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-[11px] font-medium ${
                  dataSaver ? 'bg-amber-500/20 text-amber-400' : 'bg-white/10 text-[#A3ACBC]'
                }`}
              >
                <Gauge className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Экономия</span>
              </button>
              <button
                type="button"
                title="Завершить звонок"
                onClick={handleLeaveCall}
                className="btn-tactile rounded-xl bg-red-500 p-2 text-white hover:bg-red-600"
              >
                <PhoneOff className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {!callExpanded && section === 'chats' && selectedChat ? (
          <>
            <header className={`safe-top flex min-h-[56px] shrink-0 items-center justify-between gap-1 border-b px-2.5 py-1.5 sm:px-4 ${bgSurface}`}>
              <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
                <button type="button" onClick={() => setSelectedChat(null)} className="btn-tactile flex h-9 w-9 shrink-0 items-center justify-center rounded-full md:hidden">
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const peer = getDmPeer(selectedChat, active.username);
                    if (peer && selectedChat.is_group !== 't' && selectedChat.is_group !== 'true') {
                      setProfileUsername(peer);
                    } else {
                      setChatSettingsOpen(true);
                    }
                  }}
                  title="Профиль и настройки"
                  className={`flex min-w-0 items-center gap-3 rounded-xl px-1.5 py-1 text-left transition-colors ${bgItem}`}
                >
                  {(getDmPeer(selectedChat, active.username) || '').toLowerCase() === 'vondic' ? (
                    <div className="shrink-0">
                      <VondicLogo size={36} />
                    </div>
                  ) : selectedChat.avatar_url ? (
                    <SecureAvatarImg
                      url={selectedChat.avatar_url}
                      alt={getChatDisplayTitle(selectedChat, active.username)}
                      className="h-9 w-9 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <div
                      style={{ backgroundColor: selectedChat.accent_color || accentColor }}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                    >
                      {getChatDisplayTitle(selectedChat, active.username)[0]?.toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-sm font-semibold">
                      <span className="truncate">{getChatDisplayTitle(selectedChat, active.username)}</span>
                      {(selectedChat.is_secret === 't' || selectedChat.is_secret === 'true' || selectedChat.id.startsWith('sec_')) && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-[#10B981]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#34D399]">
                          <Lock className="h-2.5 w-2.5" />
                          E2EE
                        </span>
                      )}
                      {(() => {
                        const peer = getDmPeer(selectedChat, active.username);
                        if (peer && isSystemBotUsername(peer)) {
                          return (
                            <span className="rounded bg-[#0088CC]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#2AABEE]">
                              СИСТЕМА
                            </span>
                          );
                        }
                        if (selectedChatIsBot) {
                          return (
                            <span className="rounded bg-[#0077FF]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#3390EC]">
                              BOT
                            </span>
                          );
                        }
                        return null;
                      })()}
                      {(selectedChat.pinned === 't' || selectedChat.pinned === 'true') && (
                        <Pin className="h-3 w-3 shrink-0 text-[#4F9EFF]" />
                      )}
                      {(selectedChat.muted === 't' || selectedChat.muted === 'true') && (
                        <BellOff className="h-3 w-3 shrink-0 text-amber-400" />
                      )}
                    </div>
                    <div
                      className={`truncate text-[11px] ${
                        typingMap[selectedChat.id]
                          ? 'text-[#4F9EFF] animate-pulse'
                          : chatStatusOnline
                            ? 'text-[#4BB34B]'
                            : muted
                      }`}
                    >
                      {typingMap[selectedChat.id]
                        ? formatTypingLabel(
                            typingMap[selectedChat.id].action,
                            typingMap[selectedChat.id].username,
                            selectedChat.is_group === 't' || selectedChat.is_group === 'true'
                          )
                        : selectedChat.description
                          ? `${chatStatusText} · ${selectedChat.description}`
                          : chatStatusText}
                    </div>
                  </div>
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                {selectedChat.id.startsWith('saved_') && (
                  <button
                    type="button"
                    title="Напоминания в «Избранном»"
                    onClick={() => setRemindersOpen(true)}
                    className={`btn-tactile flex h-9 w-9 items-center justify-center rounded-full ${muted} ${bgItem} hover:text-[#2AABEE]`}
                  >
                    <Bell className="h-4 w-4" />
                  </button>
                )}
                {(selectedChat.is_group === 't' || selectedChat.is_group === 'true') && (
                  <button
                    type="button"
                    title={activeLiveRoom ? 'Войти в голосовую комнату' : 'Запустить голосовую комнату'}
                    onClick={async () => {
                      if (activeLiveRoom) {
                        setLiveRoomModalOpen(true);
                        return;
                      }
                      const res = await fetch(`${API_BASE}/api/live/start`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          token: active.token,
                          target_type: 'group',
                          target_id: selectedChat.id,
                          title: `Голосовой чат · ${selectedChat.title}`,
                        }),
                      });
                      const d = await res.json();
                      if (d.error) toast.error(d.message);
                      else {
                        setActiveLiveRoom(d);
                        setLiveRoomModalOpen(true);
                      }
                    }}
                    className={`btn-tactile flex h-9 w-9 items-center justify-center rounded-full ${
                      activeLiveRoom ? 'bg-red-500/20 text-red-400 animate-pulse' : `${muted} ${bgItem} hover:text-emerald-400`
                    }`}
                  >
                    <Radio className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  title="Поиск по чату"
                  onClick={() => {
                    setChatSearchOpen((o) => !o);
                    setChatSearchQ('');
                    setChatSearchIdx(0);
                  }}
                  className={`btn-tactile flex h-9 w-9 items-center justify-center rounded-full ${
                    chatSearchOpen ? (dark ? 'bg-[#2AABEE]/20 text-[#2AABEE]' : 'bg-[#E8F6FE] text-[#0088CC]') : `${muted} ${bgItem} ${hoverText}`
                  }`}
                >
                  <Search className="h-4 w-4" />
                </button>
                {!selectedChat.id.startsWith('saved_') && !selectedChatIsBot && (
                  <>
                    {!(selectedChat.is_group === 't' || selectedChat.is_group === 'true') &&
                    !(selectedChat.is_secret === 't' || selectedChat.is_secret === 'true' || selectedChat.id.startsWith('sec_')) ? (
                      <button
                        type="button"
                        title="Открыть Секретный чат (клиентский E2EE + самоуничтожение)"
                        onClick={() => {
                          const p = getDmPeer(selectedChat, active.username);
                          if (p) handleOpenSecretChat(p);
                        }}
                        className={`btn-tactile hidden h-9 w-9 items-center justify-center rounded-xl sm:flex ${muted} ${bgItem} hover:text-[#34D399]`}
                      >
                        <Lock className="h-4 w-4" />
                      </button>
                    ) : null}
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
                      className={`btn-tactile hidden h-9 w-9 items-center justify-center rounded-xl sm:flex ${muted} ${bgItem} hover:text-[#0077FF]`}
                    >
                      <ScreenShare className="h-4 w-4" />
                    </button>
                  </>
                )}
                {(() => {
                  const dmPeer = getDmPeer(selectedChat, active.username);
                  if (!dmPeer || selectedChat.is_group === 't' || selectedChat.is_group === 'true') return null;
                  return (
                    <button
                      type="button"
                      title="Профиль пользователя"
                      onClick={() => setProfileUsername(dmPeer)}
                      className={`btn-tactile flex h-9 w-9 items-center justify-center rounded-xl ${muted} ${bgItem} hover:text-[#2AABEE]`}
                    >
                      <User className="h-4 w-4" />
                    </button>
                  );
                })()}
                <button
                  type="button"
                  title="Вложения (Медиа, Файлы, Ссылки, Голосовые)"
                  onClick={() => setSharedMediaOpen(true)}
                  className={`btn-tactile flex h-9 w-9 items-center justify-center rounded-xl ${muted} ${bgItem} hover:text-[#2AABEE]`}
                >
                  <FolderOpen className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="QR-код и ссылка"
                  onClick={() => {
                    const dmPeer = getDmPeer(selectedChat, active.username);
                    const url = dmPeer
                      ? `${window.location.origin}/@${dmPeer}`
                      : selectedChat.invite_code
                        ? `${window.location.origin}/join/${selectedChat.invite_code}`
                        : `${window.location.origin}/web`;
                    setQrModal({
                      title: getChatDisplayTitle(selectedChat, active.username),
                      subtitle: dmPeer ? `Публичная ссылка профиля @${dmPeer}` : 'Поделитесь чатом по QR-коду',
                      url,
                    });
                  }}
                  className={`btn-tactile flex h-9 w-9 items-center justify-center rounded-xl ${muted} ${bgItem} hover:text-[#2AABEE]`}
                >
                  <QrCode className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="Пожаловаться"
                  onClick={() => {
                    const isGrp = selectedChat.is_group === 't' || selectedChat.is_group === 'true';
                    setReportTarget({
                      kind: isGrp ? 'group' : 'user',
                      id: selectedChat.id,
                      label: getChatDisplayTitle(selectedChat, active.username),
                    });
                  }}
                  className={`btn-tactile flex h-9 w-9 items-center justify-center rounded-xl ${muted} ${bgItem} hover:text-red-400`}
                >
                  <Flag className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="Настройки и оформление чата"
                  onClick={() => setChatSettingsOpen(true)}
                  className={`btn-tactile flex h-9 w-9 items-center justify-center rounded-xl ${muted} ${bgItem} hover:text-[#0077FF]`}
                >
                  <SlidersHorizontal className="h-4 w-4" />
                </button>
              </div>
            </header>

            {/* Forum Group Topics / Threads Bar */}
            {(selectedChat.is_group === 't' || selectedChat.is_group === 'true') && (
              <TopicsBar
                chatId={selectedChat.id}
                token={active.token}
                dark={dark}
                activeTopicId={activeTopicId}
                onSelectTopic={(tid) => setActiveTopicId(tid)}
              />
            )}

            {/* In-Chat Full-Text Filtered Search Bar (v2) */}
            {chatSearchOpen && (
              <ChatSearchV2Bar
                chatId={selectedChat.id}
                token={active.token}
                dark={dark}
                query={chatSearchQ}
                onQueryChange={(q) => {
                  setChatSearchQ(q);
                  setChatSearchIdx(0);
                }}
                onSelectMessage={(mid) => {
                  setHighlightMsgId(mid);
                  const el = document.getElementById(`msg-${mid}`);
                  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }}
                onClose={() => {
                  setChatSearchOpen(false);
                  setChatSearchQ('');
                }}
              />
            )}

            {/* Legacy instant jump helper kept hidden when v2 search is active */}
            {false && chatSearchOpen && (() => {
              const qLow = chatSearchQ.trim().toLowerCase();
              const matched = qLow ? messages.filter((m) => (m.text || '').toLowerCase().includes(qLow)) : [];
              const safeIdx = matched.length > 0 ? Math.min(chatSearchIdx, matched.length - 1) : 0;
              return (
                <div className={`flex shrink-0 items-center gap-2 border-b px-4 py-2 ${bgSurface}`}>
                  <Search className={`h-4 w-4 shrink-0 ${muted}`} />
                  <input
                    type="text"
                    autoFocus
                    value={chatSearchQ}
                    onChange={(e) => {
                      setChatSearchQ(e.target.value);
                      setChatSearchIdx(0);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setChatSearchOpen(false);
                        setChatSearchQ('');
                      } else if (e.key === 'Enter' && matched.length > 0) {
                        const next = (safeIdx + 1) % matched.length;
                        setChatSearchIdx(next);
                        jumpToMessage(matched[next].id);
                      }
                    }}
                    placeholder="Поиск сообщений в этом чате..."
                    className="flex-1 bg-transparent text-xs focus:outline-none"
                  />
                  {qLow && (
                    <span className={`text-[11px] ${muted}`}>
                      {matched.length > 0 ? `${safeIdx + 1} / ${matched.length}` : '0 совпадений'}
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={matched.length === 0}
                    onClick={() => {
                      if (matched.length === 0) return;
                      const prev = (safeIdx - 1 + matched.length) % matched.length;
                      setChatSearchIdx(prev);
                      jumpToMessage(matched[prev].id);
                    }}
                    className={`rounded-lg p-1 ${muted} ${hoverText} disabled:opacity-30`}
                  >
                    <ChevronUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={matched.length === 0}
                    onClick={() => {
                      if (matched.length === 0) return;
                      const next = (safeIdx + 1) % matched.length;
                      setChatSearchIdx(next);
                      jumpToMessage(matched[next].id);
                    }}
                    className={`rounded-lg p-1 ${muted} ${hoverText} disabled:opacity-30`}
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setChatSearchOpen(false);
                      setChatSearchQ('');
                    }}
                    className={`rounded-lg p-1 ${muted} ${hoverText}`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              );
            })()}

            {/* Telegram-style Multi-Pin Scroll-Aware Banner */}
            {(() => {
              const pinMap = new Map<string, { scope: 'all' | 'self'; pinnedBy: string }>();
              for (const p of chatPins) {
                if (p.scope === 'all' || p.pinned_by === active.username) {
                  const existing = pinMap.get(p.message_id);
                  if (!existing || p.scope === 'all') {
                    pinMap.set(p.message_id, {
                      scope: p.scope === 'self' ? 'self' : 'all',
                      pinnedBy: p.pinned_by,
                    });
                  }
                }
              }
              const entries: Array<{ msg: MessageItem; scope: 'all' | 'self'; pinnedBy: string }> = [];
              for (const m of messages) {
                const rec = pinMap.get(m.id);
                if (rec) {
                  entries.push({ msg: m, scope: rec.scope, pinnedBy: rec.pinnedBy });
                } else if (m.pinned === 't' || m.pinned === 'true') {
                  entries.push({ msg: m, scope: 'all', pinnedBy: '' });
                }
              }
              pinnedEntriesRef.current = entries;
              if (entries.length === 0) return null;

              const safePinIdx = Math.min(Math.max(0, activePinIdx), entries.length - 1);
              const currentPin = entries[safePinIdx];
              const maxSegs = Math.min(entries.length, 4);
              const segOffset = Math.max(0, safePinIdx - maxSegs + 1);

              return (
                <div className={`flex shrink-0 items-center justify-between gap-3 border-b px-4 py-2 ${bgSurface}`}>
                  <button
                    type="button"
                    onClick={() => {
                      const targetEl = document.getElementById(`msg-${currentPin.msg.id}`);
                      const listEl = msgListRef.current;
                      if (entries.length > 1 && targetEl && listEl) {
                        const tRect = targetEl.getBoundingClientRect();
                        const lRect = listEl.getBoundingClientRect();
                        const isVisible = tRect.top >= lRect.top && tRect.bottom <= lRect.bottom;
                        if (isVisible) {
                          const prevIdx = (safePinIdx - 1 + entries.length) % entries.length;
                          setActivePinIdx(prevIdx);
                          jumpToMessage(entries[prevIdx].msg.id);
                          return;
                        }
                      }
                      jumpToMessage(currentPin.msg.id);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    {/* Telegram vertical multi-pin bar indicator */}
                    <div className="flex h-8 w-1 shrink-0 flex-col justify-between gap-0.5">
                      {Array.from({ length: maxSegs }).map((_, i) => {
                        const idx = segOffset + i;
                        const activeBar = idx === safePinIdx;
                        return (
                          <span
                            key={idx}
                            style={activeBar ? { backgroundColor: accentColor } : undefined}
                            className={`w-0.5 flex-1 rounded-full transition-colors ${
                              activeBar ? '' : dark ? 'bg-white/20' : 'bg-[#D8DDE3]'
                            }`}
                          />
                        );
                      })}
                    </div>
                    <Pin className={`h-3.5 w-3.5 shrink-0 ${brandText}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className={`text-[11px] font-semibold ${brandText}`}>
                          Закреплённое сообщение{entries.length > 1 ? ` #${safePinIdx + 1}` : ''}
                        </span>
                        <span
                          className={`rounded-full px-1.5 py-0.2 text-[9px] font-medium ${
                            currentPin.scope === 'self'
                              ? dark
                                ? 'bg-amber-500/15 text-amber-300'
                                : 'bg-amber-50 text-amber-700'
                              : dark
                                ? 'bg-[#2AABEE]/15 text-[#2AABEE]'
                                : 'bg-[#E8F6FE] text-[#0088CC]'
                          }`}
                        >
                          {currentPin.scope === 'self' ? 'только у вас' : 'у всех'}
                        </span>
                      </div>
                      <div className={`truncate text-xs ${muted}`}>{getMessagePreviewText(currentPin.msg.text)}</div>
                    </div>
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    {entries.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setAllPinsModalOpen(true)}
                        title="Все закреплённые сообщения"
                        className={`rounded-full px-2 py-1 text-[11px] font-medium ${brandText} ${bgItem}`}
                      >
                        {entries.length} закрепл.
                      </button>
                    )}
                    <button
                      type="button"
                      title="Открепить это сообщение"
                      onClick={() => handlePinMessage(currentPin.msg)}
                      className={`rounded-lg p-1 ${muted} ${hoverText}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })()}

            <div
              ref={msgListRef}
              onScroll={(e) => {
                if (e.currentTarget.scrollTop < 120 && hasMoreMessages && !loadingOlder) {
                  loadOlderMessages();
                }
                syncActivePinFromScroll();
              }}
              style={{
                background: getWallpaperCss(selectedChat.wallpaper) || resolveGlobalWallpaperCss(appearancePrefs.wallpaper),
                fontSize: 'var(--vondic-msg-font-size, 14px)',
              }}
              className={`scroll-contain min-h-0 flex-1 overflow-y-auto p-3 sm:p-4 md:p-6 transition-all ${
                appearancePrefs.bubbleDensity === 'compact' ? 'space-y-1.5' : 'space-y-2.5'
              }`}
            >
              {activeLiveRoom && activeLiveRoom.target_type === 'group' && activeLiveRoom.target_id === selectedChat.id && (
                <div className="sticky top-0 z-10 mb-2 flex items-center justify-between gap-2 rounded-2xl border border-red-500/35 bg-[#19121A]/95 px-3.5 py-2 text-xs text-white shadow-lg backdrop-blur-md">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="h-2 w-2 shrink-0 animate-ping rounded-full bg-red-500" />
                    <span className="truncate font-semibold">{activeLiveRoom.title}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLiveRoomModalOpen(true)}
                    className="shrink-0 rounded-full bg-red-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-red-500"
                  >
                    Войти в эфир
                  </button>
                </div>
              )}
              {captchaRequired && (
                <div className="sticky top-0 z-10 mb-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/35 bg-amber-500/15 px-3.5 py-2.5 text-xs text-amber-200 backdrop-blur-md">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-amber-400" />
                    <span>Антиспам группы: подтвердите, что вы не бот, чтобы писать сообщения.</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await fetch(`${API_BASE}/api/chats/captcha/verify`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ token: active.token, chat_id: selectedChat.id }),
                      });
                      const d = await r.json();
                      if (!d.error) {
                        setCaptchaRequired(false);
                        toast.success('Проверка пройдена! Теперь вы можете писать в группу.');
                      }
                    }}
                    className="rounded-xl bg-amber-500 px-3 py-1 text-[11px] font-bold text-black hover:bg-amber-400"
                  >
                    Я не бот
                  </button>
                </div>
              )}
              {hasMoreMessages && (
                <div className="flex justify-center pb-2">
                  <button
                    type="button"
                    disabled={loadingOlder}
                    onClick={loadOlderMessages}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[11px] font-medium transition-colors ${
                      dark
                        ? 'border-[#232E3C] bg-[#17212B]/90 text-[#8B9EB0] hover:text-[#F5F7FA]'
                        : 'border-[#EAECEF] bg-white/95 text-[#6B7685] shadow-xs hover:text-[#222222]'
                    }`}
                  >
                    {loadingOlder && <Loader2 className="h-3 w-3 animate-spin" />}
                    <span>{loadingOlder ? 'Загрузка истории…' : 'Загрузить ранние сообщения'}</span>
                  </button>
                </div>
              )}

              {polls.filter((p) => p.target_id === selectedChat.id).length > 0 && (
                <div className="space-y-2 pb-2">
                  {polls
                    .filter((p) => p.target_id === selectedChat.id)
                    .map((pl) => (
                      <PollCard
                        key={pl.id}
                        poll={pl}
                        votes={pollVotes}
                        myUsername={active.username}
                        onVote={handleVotePoll}
                      />
                    ))}
                </div>
              )}

              {selectedMsgIds.length > 0 && (
                <div
                  className={`sticky top-0 z-20 mb-2 flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs shadow-lg ${bgSurface}`}
                >
                  <span className="font-semibold">Выбрано: {selectedMsgIds.length}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const txt = messages
                          .filter((x) => selectedMsgIds.includes(x.id))
                          .map((x) => `@${x.author}: ${x.text}`)
                          .join('\n');
                        navigator.clipboard?.writeText(txt);
                        toast.success(`Скопировано ${selectedMsgIds.length} сообщ.`);
                        setSelectedMsgIds([]);
                      }}
                      className="rounded-lg bg-white/10 px-2.5 py-1 hover:bg-white/20"
                    >
                      Копировать
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const first = messages.find((x) => selectedMsgIds.includes(x.id));
                        if (first) setForwardMsg(first);
                        setSelectedMsgIds([]);
                      }}
                      className="rounded-lg bg-[#0077FF]/25 px-2.5 py-1 text-[#4F9EFF] hover:bg-[#0077FF]/35"
                    >
                      Переслать
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const idsCsv = selectedMsgIds.join(',');
                        await fetch(`${API_BASE}/api/chats/messages/bulk-delete`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ token: active.token, chat_id: selectedChat.id, message_ids: idsCsv }),
                        });
                        setMessages((prev) => prev.filter((x) => !selectedMsgIds.includes(x.id)));
                        setSelectedMsgIds([]);
                        toast.success('Выбранные сообщения удалены');
                      }}
                      className="rounded-lg bg-red-500/20 px-2.5 py-1 text-red-400 hover:bg-red-500/30"
                    >
                      Удалить
                    </button>
                    <button type="button" onClick={() => setSelectedMsgIds([])} className="px-1.5 text-[#8A94A6]">
                      ✕
                    </button>
                  </div>
                </div>
              )}

              {messages.map((m) => {
                const mine = m.author === active.username;
                const activeBubbleAccent = selectedChat.accent_color || accentColor;
                const isSticker = isStickerMessage(m.text);
                const msgPinRec = chatPins.find((p) => p.message_id === m.id && (p.scope === 'all' || p.pinned_by === active.username));
                const isPinned = Boolean(msgPinRec || m.pinned === 't' || m.pinned === 'true');
                const isRead = mine && (selectedChat.id.startsWith('saved_') || isMessageReadByOther(m, active.username));
                const parsedRx = parseReactions(m.reactions, active.username);
                const isSelectedMsg = selectedMsgIds.includes(m.id);
                return (
                  <div
                    id={`msg-${m.id}`}
                    key={m.id}
                    onTouchStart={(e) => {
                      swipeTouchXRef.current = e.touches[0]?.clientX ?? null;
                    }}
                    onTouchEnd={(e) => {
                      const sx = swipeTouchXRef.current;
                      swipeTouchXRef.current = null;
                      if (sx === null) return;
                      const dx = (e.changedTouches[0]?.clientX ?? sx) - sx;
                      if (dx < -65) {
                        setEditingMsg(null);
                        setReplyTo(m);
                        chatInputRef.current?.focus();
                      }
                    }}
                    onClick={() => {
                      if (selectedMsgIds.length > 0) {
                        setSelectedMsgIds((prev) =>
                          prev.includes(m.id) ? prev.filter((id) => id !== m.id) : [...prev, m.id]
                        );
                      }
                    }}
                    className={`group flex flex-col rounded-2xl transition-all duration-300 ${
                      mine ? 'items-end' : 'items-start'
                    } ${deletingMsgIds.includes(m.id) ? 'animate-delete-out' : ''} ${
                      isSelectedMsg
                        ? 'bg-[#0077FF]/15 ring-1 ring-[#4F9EFF]/50 p-1'
                        : highlightMsgId === m.id
                          ? 'bg-[#0077FF]/20 ring-2 ring-[#4F9EFF]/60 p-1'
                          : ''
                    }`}
                  >
                    <div className={`flex items-end gap-1.5 max-w-[88%] sm:max-w-[82%] ${mine ? 'flex-row-reverse' : 'flex-row'}`}>
                      <div
                        style={{
                          fontSize: `${fontSizePx}px`,
                          ...(mine && !isSticker ? { backgroundColor: activeBubbleAccent } : {}),
                        }}
                        className={`overflow-hidden rounded-2xl ${
                          isSticker
                            ? 'bg-transparent px-1 py-1'
                            : mine
                              ? 'px-3.5 py-2 shadow-sm text-white rounded-br-md'
                              : dark
                                ? 'px-3.5 py-2 shadow-sm bg-[#182533] border border-[#232E3C] text-[#F5F7FA] rounded-bl-md'
                                : 'px-3.5 py-2 shadow-xs bg-white border border-[#EAECEF] text-[#222222] rounded-bl-md'
                        }`}
                      >
                        {!mine && !isSticker && (
                          <button
                            type="button"
                            onClick={() => setProfileUsername(m.author)}
                            className="mb-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#3390EC] hover:underline"
                          >
                            <span>{m.author.toLowerCase() === 'vondic' ? 'Вондик' : `@${m.author}`}</span>
                            {isSystemBotUsername(m.author) ? (
                              <span className="rounded bg-[#0088CC]/20 px-1 py-0.2 text-[9px] font-bold text-[#2AABEE]">
                                СИСТЕМА
                              </span>
                            ) : isBotUsername(m.author) ? (
                              <span className="rounded bg-[#0077FF]/20 px-1 py-0.2 text-[9px] font-bold text-[#4F9EFF]">
                                BOT
                              </span>
                            ) : null}
                          </button>
                        )}
                        {m.forwarded_from && (
                          <div className={`mb-1 flex items-center gap-1 text-[11px] font-medium ${mine ? 'text-white/80' : 'text-[#4F9EFF]'}`}>
                            <Forward className="h-3 w-3 shrink-0" />
                            <span>Переслано от @{m.forwarded_from}</span>
                          </div>
                        )}
                        {m.reply_to_id && (
                          <button
                            type="button"
                            onClick={() => jumpToMessage(m.reply_to_id!)}
                            className={`mb-1.5 flex w-full flex-col rounded-lg border-l-2 px-2 py-1 text-left text-[11px] transition-colors ${
                              mine
                                ? 'border-white/80 bg-black/20 hover:bg-black/30'
                                : 'border-[#4F9EFF] bg-[#0077FF]/10 hover:bg-[#0077FF]/15'
                            }`}
                          >
                            <span className="font-semibold">@{m.reply_author || 'сообщение'}</span>
                            <span className="truncate opacity-80">{m.reply_preview || 'Перейти к сообщению'}</span>
                          </button>
                        )}
                        {(() => {
                          const displayRaw = m.text.startsWith('e2ee:') ? (decryptedMap[m.id] || '🔒 Расшифровка E2EE…') : m.text;
                          const { text: cleanText, ui } = parseBotMessage(displayRaw);
                          return (
                            <>
                              {cleanText && (
                                <RichMessageText
                                  text={cleanText}
                                  mine={mine}
                                  token={active.token}
                                  highlightQuery={chatSearchOpen ? chatSearchQ : ''}
                                  onOpenLightbox={(item) => setLightboxItem(item)}
                                  onMentionClick={(uname) => setProfileUsername(uname)}
                                  onCallBack={() => handleStartChatCall({ withVideo: false })}
                                  onToggleChecklist={async (itemIdx) => {
                                    await fetch(`${API_BASE}/api/chats/messages/checklist-toggle`, {
                                      method: 'POST',
                                      headers: { 'Content-Type': 'application/json' },
                                      body: JSON.stringify({
                                        token: active.token,
                                        message_id: m.id,
                                        item_index: String(itemIdx),
                                      }),
                                    });
                                  }}
                                  onPlayGlobalAudio={(blobUrl, title) =>
                                    setGlobalAudio({ src: blobUrl, title: `${title} · @${m.author}`, author: m.author })
                                  }
                                />
                              )}
                              {ui?.inline && (
                                <div className="mt-2.5 space-y-1.5">
                                  {ui.inline.map((row, rIdx) => (
                                    <div key={rIdx} className="flex flex-wrap gap-1.5">
                                      {row.map((btn, bIdx) => {
                                        const cls =
                                          btn.style === 'danger'
                                            ? 'bg-red-500 text-white hover:bg-red-600'
                                            : btn.style === 'success'
                                              ? 'bg-[#4BB34B] text-white hover:bg-[#52C452]'
                                              : btn.style === 'secondary'
                                                ? 'bg-white/10 text-white hover:bg-white/20'
                                                : 'bg-[#0077FF] text-white hover:bg-[#1985FF]';
                                        if (btn.web_app?.url) {
                                          return (
                                            <button
                                              key={bIdx}
                                              type="button"
                                              onClick={() =>
                                                setActiveMiniApp({
                                                  title: btn.web_app!.title || btn.text,
                                                  url: btn.web_app!.url,
                                                  botUsername: m.author,
                                                })
                                              }
                                              className={`btn-tactile inline-flex flex-1 items-center justify-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium ${cls}`}
                                            >
                                              <AppWindow className="h-3 w-3" />
                                              <span>{btn.text}</span>
                                            </button>
                                          );
                                        }
                                        const safeHref = safeExternalUrl(btn.url);
                                        if (safeHref) {
                                          return (
                                            <a
                                              key={bIdx}
                                              href={safeHref}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className={`btn-tactile inline-flex flex-1 items-center justify-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium ${cls}`}
                                            >
                                              <span>{btn.text}</span>
                                              <ExternalLink className="h-3 w-3" />
                                            </a>
                                          );
                                        }
                                        return (
                                          <button
                                            key={bIdx}
                                            type="button"
                                            onClick={() =>
                                              btn.callback_data && handleBotCallback(m.author, btn.callback_data)
                                            }
                                            className={`btn-tactile flex-1 rounded-xl px-3 py-1.5 text-xs font-medium ${cls}`}
                                          >
                                            {btn.text}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  ))}
                                </div>
                              )}
                              {ui?.modal && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBotModalValues({});
                                    setActiveBotModal({
                                      botUsername: m.author,
                                      chatId: m.chat_id,
                                      modal: ui.modal!,
                                    });
                                  }}
                                  className="btn-tactile mt-2 w-full rounded-xl bg-[#0077FF]/20 px-3 py-1.5 text-xs font-semibold text-[#4F9EFF] hover:bg-[#0077FF]/30"
                                >
                                  Открыть форму: {ui.modal.title}
                                </button>
                              )}
                            </>
                          );
                        })()}
                        {parsedRx.entries.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {parsedRx.entries.map((rx) => (
                              <button
                                key={rx.emoji}
                                type="button"
                                onClick={() => handleReactMessage(m.id, rx.emoji)}
                                title={rx.mine ? 'Нажмите, чтобы убрать реакцию' : 'Поставить реакцию'}
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs transition-colors ${
                                  rx.mine
                                    ? mine
                                      ? 'bg-white/25 text-white ring-1 ring-white/50'
                                      : dark
                                        ? 'bg-[#2AABEE]/25 text-[#2AABEE] ring-1 ring-[#2AABEE]/40'
                                        : 'bg-[#E8F6FE] text-[#0088CC] ring-1 ring-[#0088CC]/35'
                                    : mine
                                      ? 'bg-black/20 text-white/90 hover:bg-black/30'
                                      : dark
                                        ? 'bg-white/[0.08] text-[#DCE3EB] hover:bg-white/[0.14]'
                                        : 'bg-[#F2F4F7] text-[#222222] hover:bg-[#E8F6FE]'
                                }`}
                              >
                                <span>{rx.emoji}</span>
                                {rx.count > 1 && <span className="text-[10px] font-semibold">{rx.count}</span>}
                              </button>
                            ))}
                          </div>
                        )}
                        <div className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${mine && !isSticker ? 'text-white/75' : muted}`}>
                          {(m.silent === 't' || m.silent === 'true') && (
                            <span title="Отправлено без звука">
                              <BellOff className="h-2.5 w-2.5 opacity-75" />
                            </span>
                          )}
                          {isPinned && <Pin className={`h-2.5 w-2.5 ${mine && !isSticker ? 'text-white/90' : brandText}`} />}
                          <span>{fmtTime(m.ts)}</span>
                          {mine && (
                            isRead ? (
                              <span title="Прочитано">
                                <CheckCheck className="h-3.5 w-3.5 text-[#7DD3FC]" />
                              </span>
                            ) : (
                              <span title="Отправлено">
                                <Check className="h-3 w-3 opacity-80" />
                              </span>
                            )
                          )}
                        </div>
                      </div>

                      {/* Telegram / Discord Hover Action Bar */}
                      <div className={`hidden items-center gap-0.5 rounded-xl border px-1 py-0.5 shadow-md group-hover:flex ${bgSurface}`}>
                        {['👍', '❤️', '🔥'].map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => handleReactMessage(m.id, em)}
                            className={`rounded-lg px-1 py-0.5 text-xs transition-colors ${
                              parsedRx.mineMap[em]
                                ? dark
                                  ? 'bg-[#2AABEE]/25'
                                  : 'bg-[#E8F6FE]'
                                : bgItem
                            }`}
                          >
                            {em}
                          </button>
                        ))}
                        <button
                          type="button"
                          title="Выбрать несколько сообщений"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedMsgIds((prev) =>
                              prev.includes(m.id) ? prev.filter((id) => id !== m.id) : [...prev, m.id]
                            );
                          }}
                          className={`rounded-lg px-1 py-0.5 text-[10px] font-bold ${isSelectedMsg ? brandText : `${muted} ${hoverText}`}`}
                        >
                          ☑
                        </button>
                        <button
                          type="button"
                          title="Ответить (если выделен фрагмент текста — процитирует его)"
                          onClick={() => {
                            const sel = window.getSelection?.()?.toString().trim() || '';
                            setEditingMsg(null);
                            setReplyTo(sel ? { ...m, text: `«${sel.slice(0, 140)}»` } : m);
                          }}
                          className={`rounded-lg p-1 ${muted} ${hoverText}`}
                        >
                          <Reply className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Переслать"
                          onClick={() => setForwardMsg(m)}
                          className={`rounded-lg p-1 ${muted} ${hoverText}`}
                        >
                          <Forward className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title={isPinned ? 'Открепить' : 'Закрепить'}
                          onClick={() => handlePinMessage(m)}
                          className={`rounded-lg p-1 ${isPinned ? brandText : `${muted} ${hoverText}`}`}
                        >
                          <Pin className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Копировать"
                          onClick={() => {
                            navigator.clipboard?.writeText(m.text);
                            toast.success('Скопировано');
                          }}
                          className={`rounded-lg p-1 ${muted} ${hoverText}`}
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
                            className={`rounded-lg p-1 ${muted} ${hoverText}`}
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
                  <span className={muted}>
                    {editingMsg ? editingMsg.text : getMessagePreviewText(replyTo?.text || '')}
                  </span>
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

            {!(botKeyboard && botKeyboard.replaceInput && !showInputOverride) && (
              <div className={`relative shrink-0 border-t ${bgSurface}`}>
                {pickerOpen && (
                  <div className="absolute bottom-full left-3 z-30 mb-2">
                    <EmojiStickerPicker
                      token={active.token}
                      onSelectEmoji={(em) => {
                        const next = inputText + em;
                        setInputText(next);
                        if (!editingMsg) saveDraft(selectedChat.id, next);
                      }}
                      onSelectSticker={async (payload) => {
                        setPickerOpen(false);
                        const curReply = replyTo;
                        setReplyTo(null);
                        await sendChatText(payload, { replyTo: curReply });
                      }}
                    />
                  </div>
                )}

                {/* @Mention Autocomplete & Inline Bot Query Popovers */}
                {(() => {
                  const mentionMatch = inputText.match(/(?:^|\s)@([a-zA-Z0-9_]{0,24})$/);
                  if (inlineBotState) {
                    return (
                      <div className="px-3 pt-1.5">
                        <BotInlinePopover
                          botUsername={inlineBotState.bot}
                          query={inlineBotState.query}
                          results={inlineBotState.results}
                          loading={inlineBotState.loading}
                          dark={dark}
                          onPick={async (msgTxt) => {
                            setInlineBotState(null);
                            setInputText('');
                            await sendChatText(msgTxt);
                          }}
                        />
                      </div>
                    );
                  }
                  if (mentionMatch) {
                    const frag = mentionMatch[1].toLowerCase();
                    const members = (selectedChat.members || '')
                      .split(',')
                      .map((s) => s.trim())
                      .filter((u) => u && u !== active.username && u.toLowerCase().includes(frag));
                    if (members.length > 0) {
                      return (
                        <div className="px-3 pt-1.5">
                          <MentionAutocompletePopover
                            candidates={members}
                            dark={dark}
                            onPick={(uname) => {
                              const replaced = inputText.replace(/@([a-zA-Z0-9_]{0,24})$/, `@${uname} `);
                              setInputText(replaced);
                              chatInputRef.current?.focus();
                            }}
                          />
                        </div>
                      );
                    }
                  }
                  return null;
                })()}

                {recording && recordMode === 'videonote' && (
                  <div className="absolute bottom-full right-4 z-30 mb-3 flex flex-col items-center rounded-2xl border border-white/10 bg-[#141821]/95 p-3 shadow-2xl">
                    <div className="h-36 w-36 overflow-hidden rounded-full border-2 border-red-500 bg-black">
                      <video ref={videoNotePreviewRef} autoPlay muted playsInline className="h-full w-full scale-x-[-1] object-cover" />
                    </div>
                    <span className="mt-1.5 text-[11px] font-semibold text-red-400">
                      Кружочек · 0:{String(recordSec).padStart(2, '0')}
                    </span>
                  </div>
                )}

                {composerMenuOpen && (
                  <div
                    className={`absolute bottom-full left-3 z-30 mb-2 w-56 rounded-2xl border p-1.5 shadow-xl ${bgSurface}`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setComposerMenuOpen(false);
                        setCreatePollTarget({ id: selectedChat.id, type: 'chat' });
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium ${bgItem}`}
                    >
                      <BarChart3 className={`h-4 w-4 ${brandText}`} />
                      <span>Создать опрос</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setComposerMenuOpen(false);
                        handleToggleMediaRecord('voice');
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium ${bgItem}`}
                    >
                      <Mic className="h-4 w-4 text-[#22A06B]" />
                      <span>Голосовое (ГС)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setComposerMenuOpen(false);
                        handleToggleMediaRecord('videonote');
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium ${bgItem}`}
                    >
                      <CircleDot className="h-4 w-4 text-[#7C5CFF]" />
                      <span>Видеокружочек</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setComposerMenuOpen(false);
                        setChecklistModalOpen(true);
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium ${bgItem}`}
                    >
                      <Check className="h-4 w-4 text-[#34D399]" />
                      <span>Чеклист / Задачи</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setComposerMenuOpen(false);
                        setContactModalOpen(true);
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium ${bgItem}`}
                    >
                      <User className="h-4 w-4 text-[#2AABEE]" />
                      <span>Отправить контакт</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setComposerMenuOpen(false);
                        setSendSilent((v) => !v);
                        toast.info(!sendSilent ? '🔇 Следующее сообщение уйдёт без звука' : '🔔 Обычная отправка со звуком');
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium ${bgItem}`}
                    >
                      <BellOff className={`h-4 w-4 ${sendSilent ? 'text-amber-400' : muted}`} />
                      <span>{sendSilent ? 'Без звука: ВКЛ' : 'Отправить без звука'}</span>
                    </button>
                    {!editingMsg && inputText.trim() && (
                      <button
                        type="button"
                        onClick={() => {
                          setComposerMenuOpen(false);
                          setScheduleOpen(true);
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium ${bgItem}`}
                      >
                        <Clock className="h-4 w-4 text-amber-500" />
                        <span>Отложенная отправка</span>
                      </button>
                    )}
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    if (recording) {
                      e.preventDefault();
                      handleToggleMediaRecord();
                      return;
                    }
                    handleSend(e);
                  }}
                  className="safe-bottom-pad flex items-center gap-1.5 px-2 pt-2 sm:p-3"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/*,video/*,.pdf,.zip,.rar,.7z,.txt,.md,.csv,.json,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.fig"
                    onChange={handleFileSelected}
                    className="hidden"
                  />

                  {/* 3-bars unified menu: Poll, Voice (ГС), Video Note (Кружок) in ALL chats */}
                  <button
                    type="button"
                    onClick={() => {
                      setPickerOpen(false);
                      setComposerMenuOpen((o) => !o);
                    }}
                    title="Опрос, голосовое (ГС), видеокружочек"
                    className={`btn-tactile flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                      composerMenuOpen
                        ? dark
                          ? 'bg-[#2AABEE]/20 text-[#2AABEE]'
                          : 'bg-[#E8F6FE] text-[#0088CC]'
                        : `${muted} ${bgItem} ${hoverText}`
                    }`}
                  >
                    <Menu className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => {
                      setComposerMenuOpen(false);
                      fileInputRef.current?.click();
                    }}
                    title="Прикрепить фото (можно несколько), видео или документ (до 10 МБ)"
                    className={`btn-tactile flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${muted} ${bgItem} ${hoverText}`}
                  >
                    {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setComposerMenuOpen(false);
                      setPickerOpen((o) => !o);
                    }}
                    title="Эмодзи, стикеры и GIF"
                    className={`btn-tactile flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                      pickerOpen
                        ? dark
                          ? 'bg-[#2AABEE]/20 text-[#2AABEE]'
                          : 'bg-[#E8F6FE] text-[#0088CC]'
                        : `${muted} ${bgItem} ${hoverText}`
                    }`}
                  >
                    <Smile className="h-4 w-4" />
                  </button>

                  {recording ? (
                    <div className="flex flex-1 items-center justify-between gap-2 rounded-full bg-red-500/15 px-4 py-2 text-xs font-medium text-red-500">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                        <span>
                          {recordMode === 'videonote' ? 'Запись видеокружочка…' : 'Запись голосового…'} 0:{String(recordSec).padStart(2, '0')}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={cancelMediaRecord}
                        className="rounded-full px-2 py-0.5 text-[11px] font-medium text-red-500 hover:bg-red-500/15"
                      >
                        Отмена
                      </button>
                    </div>
                  ) : (
                    <input
                      ref={chatInputRef}
                      type="text"
                      enterKeyHint="send"
                      value={inputText}
                      onFocus={() => setComposerMenuOpen(false)}
                      onContextMenu={(e) => handleInputContextMenu(e, 'chat')}
                      onChange={(e) => {
                        const v = e.target.value;
                        setInputText(v);
                        if (!editingMsg) saveDraft(selectedChat.id, v);
                        if (v.trim()) notifyTyping('typing');
                      }}
                      placeholder="Сообщение…"
                      className={`min-w-0 flex-1 rounded-full px-3.5 py-2.5 text-sm focus:outline-none sm:px-4 ${bgInput}`}
                    />
                  )}

                  {botKeyboard && botKeyboard.replaceInput && showInputOverride && (
                    <button
                      type="button"
                      onClick={() => setShowInputOverride(false)}
                      title="Вернуться к кнопкам бота"
                      className={`btn-tactile rounded-full px-3 py-2 text-xs font-medium ${bgInput}`}
                    >
                      Кнопки
                    </button>
                  )}

                  {/* Right side: Send button (right-click -> Send Silently!) */}
                  <button
                    type="submit"
                    disabled={!recording && !inputText.trim()}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      if (!recording && inputText.trim()) {
                        const txt = inputText.trim();
                        const curReply = replyTo;
                        setInputText('');
                        setReplyTo(null);
                        void sendChatText(txt, { replyTo: curReply, silent: true });
                        toast.info('🔇 Отправлено без звука');
                      }
                    }}
                    title={
                      recording
                        ? 'Остановить и отправить запись'
                        : sendSilent
                          ? 'Отправить БЕЗ ЗВУКА (ПКМ — тоже без звука)'
                          : 'Отправить (ПКМ — отправить без звука)'
                    }
                    style={recording ? undefined : { backgroundColor: sendSilent ? '#64748B' : accentColor }}
                    className={`btn-tactile flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition-opacity disabled:opacity-40 ${
                      recording ? 'bg-red-500 hover:bg-red-600' : ''
                    }`}
                  >
                    {sendSilent ? <BellOff className="h-4 w-4" /> : <Send className="h-4 w-4" />}
                  </button>
                </form>
              </div>
            )}

            {/* Bot Bottom Keyboard (supports inline-style buttons & replacing message input!) */}
            {botKeyboard && botKeyboard.rows.length > 0 && !(botKeyboard.replaceInput && showInputOverride) && (
              <div className={`shrink-0 border-t p-3 space-y-2 ${bgSurface}`}>
                <div className="flex items-center justify-between px-0.5">
                  <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${muted}`}>
                    <BotIcon className="h-3.5 w-3.5 text-[#0077FF]" />
                    <span>{botKeyboard.replaceInput ? 'Меню бота' : 'Клавиатура бота'}</span>
                  </span>
                  <div className="flex items-center gap-2">
                    {botKeyboard.replaceInput && (
                      <button
                        type="button"
                        onClick={() => setShowInputOverride(true)}
                        className={`text-[11px] ${muted} ${hoverText}`}
                      >
                        Ввести текст
                      </button>
                    )}
                    {!botKeyboard.replaceInput && (
                      <button
                        type="button"
                        onClick={() => setBotKeyboard(null)}
                        className={`text-[11px] ${muted} ${hoverText}`}
                      >
                        Скрыть
                      </button>
                    )}
                  </div>
                </div>
                {botKeyboard.rows.map((row, rIdx) => (
                  <div key={rIdx} className="flex gap-2">
                    {row.map((btn, bIdx) => {
                      const cls =
                        btn.style === 'danger'
                          ? 'bg-red-500/90 text-white hover:bg-red-500'
                          : btn.style === 'success'
                            ? 'bg-[#4BB34B] text-white hover:bg-[#57C257]'
                            : btn.style === 'primary'
                              ? 'bg-[#0077FF] text-white hover:bg-[#1985FF]'
                              : dark
                                ? 'bg-white/[0.09] text-white hover:bg-white/[0.15] border border-white/[0.08]'
                                : 'bg-[#EAEDF2] text-[#111317] hover:bg-[#DCE1E8]';
                      const safeHref = safeExternalUrl(btn.url);
                      if (safeHref) {
                        return (
                          <a
                            key={bIdx}
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`btn-tactile inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold ${cls}`}
                          >
                            <span>{btn.text}</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        );
                      }
                      return (
                        <button
                          key={bIdx}
                          type="button"
                          onClick={() => {
                            if (btn.callback_data) {
                              handleBotCallback(botKeyboard.botUsername, btn.callback_data);
                            } else {
                              sendChatText(btn.text);
                            }
                          }}
                          className={`btn-tactile flex-1 rounded-xl px-3 py-2.5 text-xs font-semibold ${cls}`}
                        >
                          {btn.text}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </>
        ) : !callExpanded && section === 'news' ? (
          <>
            <header className={`safe-top flex min-h-[56px] shrink-0 items-center justify-between border-b px-3.5 py-2 sm:px-5 ${bgSurface}`}>
              <div className="flex items-center gap-2.5 sm:gap-3">
                <VondicLogo size={26} />
                <div className="text-base font-bold sm:text-sm sm:font-semibold">Новости</div>
              </div>
              <button
                type="button"
                disabled={newsLoading}
                onClick={() => {
                  setNewsReplayMode(false);
                  setNewsScrolledToEnd(false);
                  loadNewsFeed({ reset: true, replay: false });
                }}
                className={`btn-tactile inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium ${dividerBorder} ${muted} ${bgItem} ${hoverText}`}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${newsLoading ? 'animate-spin' : ''}`} />
                <span>Обновить</span>
              </button>
            </header>

            <div
              ref={newsFeedRef}
              onScroll={(e) => {
                const el = e.currentTarget;
                const distToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
                if (distToBottom < 220 && newsHasMore && !newsLoading) {
                  loadNewsFeed({ reset: false, replay: newsReplayMode });
                }
                if (distToBottom < 80 && !newsHasMore && newsPosts.length > 0) {
                  setNewsScrolledToEnd(true);
                }
              }}
              className="scroll-contain min-h-0 flex-1 overflow-y-auto p-3 sm:p-5 space-y-3.5 sm:space-y-4"
            >
              {newsPosts.map((p) => {
                const ch = channels.find((c) => c.slug === p.channel_slug);
                const chTitle = ch?.title || p.channel_slug || 'Канал';
                const isOwner = ch?.owner === active.username;
                const isSub = isOwner || (p.channel_slug ? subscribedChannels.includes(p.channel_slug) : false);
                const postRx = parseReactions(p.reactions, active.username);
                return (
                  <article
                    key={p.id}
                    data-news-post-id={p.id}
                    className={`mx-auto max-w-2xl rounded-2xl border p-4 shadow-xs ${
                      dark ? 'border-[#232E3C] bg-[#17212B]' : 'border-[#EAECEF] bg-white'
                    }`}
                  >
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (ch) {
                            setSection('chats');
                            setSelectedChat(null);
                            setSelectedChannel(ch);
                          }
                        }}
                        className="flex min-w-0 items-center gap-2.5 text-left"
                      >
                        <div
                          style={{ backgroundColor: accentColor }}
                          className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-semibold text-white"
                        >
                          {ch?.avatar_url ? (
                            <SecureAvatarImg url={ch.avatar_url} alt={chTitle} className="h-8 w-8 rounded-full object-cover" />
                          ) : (
                            chTitle[0]?.toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className={`truncate text-xs font-semibold hover:underline ${dark ? 'text-[#F5F7FA]' : 'text-[#222222]'}`}>
                            {chTitle}
                          </div>
                          <div className={`text-[10px] ${muted}`}>
                            @{p.author}{p.created_at ? ` · ${fmtTime(p.created_at)}` : ''}
                          </div>
                        </div>
                      </button>

                      {ch && !isOwner && (
                        <button
                          type="button"
                          onClick={() => handleToggleChannelSubscription(ch)}
                          style={!isSub ? { backgroundColor: accentColor } : undefined}
                          className={`btn-tactile shrink-0 rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
                            isSub
                              ? dark
                                ? 'border border-[#2E3C4E] bg-[#1F2C39] text-[#8B9EB0]'
                                : 'border border-[#D8DDE3] bg-white text-[#6B7685]'
                              : 'text-white'
                          }`}
                        >
                          {isSub ? 'Вы подписаны' : 'Подписаться'}
                        </button>
                      )}
                    </div>

                    <div className="text-sm leading-relaxed">
                      <RichMessageText
                        text={p.text}
                        mine={false}
                        token={active.token}
                        onOpenLightbox={(item) => setLightboxItem(item)}
                        onMentionClick={(uname) => handleOpenDirectChat(uname)}
                      />
                    </div>

                    <div className={`mt-3 flex flex-wrap items-center justify-between gap-2 border-t ${dividerBorder} pt-2.5`}>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {['🔥', '👍', '❤️', '👏'].map((em) => {
                          const cnt = postRx.counts[em] || 0;
                          const isMine = Boolean(postRx.mineMap[em]);
                          return (
                            <button
                              key={em}
                              type="button"
                              onClick={async () => {
                                await fetch(`${API_BASE}/api/channels/posts/react`, {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ token: active.token, post_id: p.id, emoji: em }),
                                });
                              }}
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors ${
                                isMine
                                  ? dark
                                    ? 'border-[#2AABEE]/50 bg-[#2AABEE]/20 text-[#2AABEE]'
                                    : 'border-[#0088CC]/40 bg-[#E8F6FE] text-[#0088CC]'
                                  : dark
                                    ? 'border-[#232E3C] bg-[#202B36] hover:bg-[#2B3947]'
                                    : 'border-[#EAECEF] bg-[#F5F7FA] hover:bg-[#E8F6FE]'
                              }`}
                            >
                              <span>{em}</span>
                              {cnt > 0 ? <span className={`text-[11px] font-medium ${isMine ? '' : muted}`}>{cnt}</span> : null}
                            </button>
                          );
                        })}
                      </div>
                      <div className={`flex items-center gap-3 text-xs ${muted}`}>
                        <span className="inline-flex items-center gap-1">
                          <Eye className="h-3.5 w-3.5" />
                          <span>{p.views || '1'}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleTogglePostComments(p)}
                          className={`inline-flex items-center gap-1 ${brandText} hover:underline`}
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span>{p.comments_count || '0'} коммент.</span>
                        </button>
                      </div>
                    </div>

                    {/* Inline Expandable Comments Panel under News Post */}
                    {expandedCommentsPostId === p.id && (
                      <div className={`mt-3 rounded-xl border p-3 ${dividerBorder} ${dark ? 'bg-[#0E1621]/70' : 'bg-[#F8FAFC]'}`}>
                        <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                          {loadingCommentsPostId === p.id ? (
                            <div className={`flex items-center justify-center gap-1.5 py-3 text-xs ${muted}`}>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              <span>Загрузка комментариев…</span>
                            </div>
                          ) : (commentsByPost[p.id] || []).length === 0 ? (
                            <div className={`py-2 text-center text-xs ${muted}`}>Пока нет комментариев — будьте первым!</div>
                          ) : (
                            (commentsByPost[p.id] || []).map((c) => (
                              <div
                                key={c.id}
                                className={`rounded-xl px-3 py-2 text-xs ${dark ? 'bg-[#17212B]' : 'bg-white border border-[#EAECEF]'}`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setProfileUsername(c.author)}
                                    className={`font-semibold hover:underline ${brandText}`}
                                  >
                                    @{c.author}
                                  </button>
                                  <span className={`text-[10px] ${muted}`}>{fmtTime(c.created_at)}</span>
                                </div>
                                <div className="mt-0.5 whitespace-pre-wrap [overflow-wrap:anywhere]">{c.text}</div>
                              </div>
                            ))
                          )}
                        </div>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleSendPostComment(p);
                          }}
                          className="mt-2.5 flex items-center gap-2"
                        >
                          <input
                            type="text"
                            value={commentDrafts[p.id] || ''}
                            onChange={(e) => setCommentDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))}
                            placeholder="Написать комментарий…"
                            className={`flex-1 rounded-full px-3.5 py-2 text-xs focus:outline-none ${bgInput}`}
                          />
                          <button
                            type="submit"
                            disabled={!(commentDrafts[p.id] || '').trim()}
                            style={{ backgroundColor: accentColor }}
                            className="btn-tactile flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white disabled:opacity-40"
                          >
                            <Send className="h-3.5 w-3.5" />
                          </button>
                        </form>
                      </div>
                    )}
                  </article>
                );
              })}

              {newsLoading && (
                <div className={`flex items-center justify-center gap-2 py-6 text-xs ${muted}`}>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Загрузка ленты…</span>
                </div>
              )}

              {newsLoadedOnce && !newsLoading && (newsPosts.length === 0 || (!newsHasMore && newsScrolledToEnd)) && (
                <div
                  className={`mx-auto max-w-md rounded-2xl border p-8 text-center ${
                    dark ? 'border-[#232E3C] bg-[#17212B]' : 'border-[#EAECEF] bg-white'
                  }`}
                >
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#22A06B]/15 text-[#22A06B]">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <h3 className="text-base font-semibold">Вы всё просмотрели</h3>
                  <p className={`mt-1 text-xs ${muted}`}>
                    Новых постов пока нет. Можно посмотреть ленту ещё раз в новом порядке.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setNewsReplayMode(true);
                      setNewsScrolledToEnd(false);
                      loadNewsFeed({ reset: true, replay: true });
                    }}
                    style={{ backgroundColor: accentColor }}
                    className="btn-tactile mt-4 inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-medium text-white"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Посмотреть ещё раз</span>
                  </button>
                </div>
              )}
            </div>
          </>
        ) : !callExpanded && selectedChannel ? (
          <>
            <header className={`safe-top flex min-h-[56px] shrink-0 items-center justify-between gap-1 border-b px-2.5 py-1.5 sm:px-4 ${bgSurface}`}>
              <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
                <button type="button" onClick={() => setSelectedChannel(null)} className="btn-tactile flex h-9 w-9 shrink-0 items-center justify-center rounded-full md:hidden">
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setChannelSettingsOpen(true)}
                  title="Настройки и описание канала"
                  className={`flex min-w-0 items-center gap-3 rounded-xl px-1.5 py-1 text-left transition-colors ${bgItem}`}
                >
                  <div
                    style={{ backgroundColor: accentColor }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-semibold text-white"
                  >
                    {selectedChannel.avatar_url ? (
                      <SecureAvatarImg
                        url={selectedChannel.avatar_url}
                        alt={selectedChannel.title}
                        className="h-9 w-9 rounded-full object-cover"
                      />
                    ) : (
                      <Hash className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{selectedChannel.title}</div>
                    <div className={`truncate text-[11px] ${muted}`}>
                      {selectedChannel.subscribers} подписчиков
                      {selectedChannel.description ? ` · ${selectedChannel.description}` : ''}
                    </div>
                  </div>
                </button>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {(activeLiveRoom?.target_type === 'channel' && activeLiveRoom.target_id === selectedChannel.slug) ||
                selectedChannel.owner === active.username ||
                userRole === 'admin' ? (
                  <button
                    type="button"
                    title={activeLiveRoom ? 'Войти в прямой эфир канала' : 'Запустить прямой эфир'}
                    onClick={async () => {
                      if (activeLiveRoom && activeLiveRoom.target_id === selectedChannel.slug) {
                        setLiveRoomModalOpen(true);
                        return;
                      }
                      const res = await fetch(`${API_BASE}/api/live/start`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          token: active.token,
                          target_type: 'channel',
                          target_id: selectedChannel.slug,
                          title: `Эфир · ${selectedChannel.title}`,
                        }),
                      });
                      const d = await res.json();
                      if (d.error) toast.error(d.message);
                      else {
                        setActiveLiveRoom(d);
                        setLiveRoomModalOpen(true);
                      }
                    }}
                    className={`btn-tactile inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold ${
                      activeLiveRoom && activeLiveRoom.target_id === selectedChannel.slug
                        ? 'bg-red-600 text-white animate-pulse'
                        : dark
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    <Radio className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">
                      {activeLiveRoom && activeLiveRoom.target_id === selectedChannel.slug ? 'В эфире' : 'Эфир'}
                    </span>
                  </button>
                ) : null}
                {selectedChannel.discussion_chat_id && (
                  <button
                    type="button"
                    title="Открыть привязанный чат обсуждений"
                    onClick={() => {
                      const linked = chats.find((c) => c.id === selectedChannel.discussion_chat_id);
                      if (linked) {
                        setSelectedChannel(null);
                        setSelectedChat(linked);
                      } else {
                        toast.info('Группа обсуждений скоро синхронизируется');
                      }
                    }}
                    className={`btn-tactile inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium ${
                      dark ? 'bg-[#2AABEE]/15 text-[#2AABEE]' : 'bg-[#E8F6FE] text-[#0088CC]'
                    }`}
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Обсудить</span>
                  </button>
                )}
                <button
                  type="button"
                  title="Вложения канала (Медиа, Файлы, Ссылки)"
                  onClick={() => setSharedMediaOpen(true)}
                  className={`btn-tactile flex h-9 w-9 items-center justify-center rounded-full ${muted} ${bgItem} ${hoverText}`}
                >
                  <FolderOpen className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="QR-код канала"
                  onClick={() =>
                    setQrModal({
                      title: selectedChannel.title,
                      subtitle: `Публичная страница канала @${selectedChannel.slug}`,
                      url: `${window.location.origin}/@${selectedChannel.slug}`,
                    })
                  }
                  className={`btn-tactile flex h-9 w-9 items-center justify-center rounded-full ${muted} ${bgItem} ${hoverText}`}
                >
                  <QrCode className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="Пожаловаться на канал"
                  onClick={() =>
                    setReportTarget({
                      kind: 'channel',
                      id: selectedChannel.slug,
                      label: `${selectedChannel.title} (@${selectedChannel.slug})`,
                    })
                  }
                  className={`btn-tactile flex h-9 w-9 items-center justify-center rounded-full ${muted} ${bgItem} hover:text-red-400`}
                >
                  <Flag className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="Настройки канала"
                  onClick={() => setChannelSettingsOpen(true)}
                  className={`btn-tactile flex h-9 w-9 items-center justify-center rounded-full ${muted} ${bgItem} ${hoverText}`}
                >
                  <SlidersHorizontal className="h-4 w-4" />
                </button>
                {(() => {
                  const isOwner = selectedChannel.owner === active.username;
                  const isSub = isOwner || subscribedChannels.includes(selectedChannel.slug);
                  const isPriv = selectedChannel.is_private === 't' || selectedChannel.is_private === 'true';
                  const isPending = !isSub && pendingChannelSlugs.includes(selectedChannel.slug);
                  return (
                    <button
                      type="button"
                      onClick={() => handleToggleChannelSubscription(selectedChannel)}
                      style={!isSub && !isPending ? { backgroundColor: accentColor } : undefined}
                      className={`btn-tactile inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                        isSub || isPending
                          ? dark
                            ? 'border border-[#2E3C4E] bg-[#1F2C39] text-[#F5F7FA] hover:bg-[#243444]'
                            : 'border border-[#D8DDE3] bg-white text-[#222222] hover:border-[#0088CC]'
                          : 'text-white'
                      }`}
                    >
                      {isSub ? (
                        <Check className="h-3.5 w-3.5 text-[#22A06B]" />
                      ) : isPending ? (
                        <Clock className="h-3.5 w-3.5 text-amber-400" />
                      ) : isPriv ? (
                        <Lock className="h-3.5 w-3.5" />
                      ) : (
                        <Bell className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isOwner
                          ? 'Ваш канал'
                          : isSub
                            ? 'Вы подписаны'
                            : isPending
                              ? 'Заявка отправлена'
                              : isPriv
                                ? 'Подать заявку'
                                : 'Подписаться'}
                      </span>
                    </button>
                  );
                })()}
              </div>
            </header>

            {(() => {
              const isOwner = !selectedChannel.owner || selectedChannel.owner === active.username;
              const isSub = isOwner || subscribedChannels.includes(selectedChannel.slug);
              const isPriv = selectedChannel.is_private === 't' || selectedChannel.is_private === 'true';
              const isPending = !isSub && pendingChannelSlugs.includes(selectedChannel.slug);
              if (isPriv && !isSub) {
                return (
                  <div className="flex min-h-0 flex-1 flex-col items-center justify-center p-6 text-center">
                    <div
                      className={`w-full max-w-sm rounded-3xl border p-6 shadow-sm ${
                        dark ? 'border-[#232E3C] bg-[#17212B]' : 'border-[#EAECEF] bg-white'
                      }`}
                    >
                      <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-amber-500/15 text-amber-400">
                        <Lock className="h-6 w-6" />
                      </div>
                      <h3 className="text-base font-bold">{selectedChannel.title}</h3>
                      <p className={`mt-1 text-xs ${muted}`}>
                        Приватный канал · {selectedChannel.subscribers} подписчиков
                      </p>
                      {selectedChannel.description && (
                        <p className={`mt-2.5 text-xs leading-relaxed ${muted}`}>
                          {selectedChannel.description}
                        </p>
                      )}
                      <p className={`mt-3 text-xs leading-relaxed ${muted}`}>
                        {isPending
                          ? 'Ваша заявка отправлена владельцу канала через системного бота Вондик. Как только её примут, канал откроется автоматически.'
                          : 'Чтобы читать публикации этого канала, отправьте заявку владельцу.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => handleToggleChannelSubscription(selectedChannel)}
                        style={!isPending ? { backgroundColor: accentColor } : undefined}
                        className={`btn-tactile mt-5 w-full rounded-full py-2.5 text-xs font-semibold transition-colors ${
                          isPending
                            ? dark
                              ? 'border border-[#2E3C4E] bg-[#1F2C39] text-amber-300 hover:bg-[#243444]'
                              : 'border border-[#D8DDE3] bg-[#F5F7FA] text-amber-700'
                            : 'text-white'
                        }`}
                      >
                        {isPending ? 'Заявка на рассмотрении (отозвать)' : 'Подать заявку на вступление'}
                      </button>
                    </div>
                  </div>
                );
              }
              return (
            <div
              ref={channelListRef}
              onScroll={(e) => {
                if (e.currentTarget.scrollTop < 120 && hasMoreChannelPosts && !loadingOlderChannelPosts) {
                  loadOlderChannelPosts();
                }
              }}
              className="scroll-contain min-h-0 flex-1 overflow-y-auto p-3 sm:p-5 space-y-3.5 sm:space-y-4"
            >
              {hasMoreChannelPosts && (
                <div className="flex justify-center pb-1">
                  <button
                    type="button"
                    disabled={loadingOlderChannelPosts}
                    onClick={loadOlderChannelPosts}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[11px] font-medium transition-colors ${
                      dark
                        ? 'border-[#232E3C] bg-[#17212B]/90 text-[#8B9EB0] hover:text-[#F5F7FA]'
                        : 'border-[#EAECEF] bg-white/95 text-[#6B7685] shadow-xs hover:text-[#222222]'
                    }`}
                  >
                    {loadingOlderChannelPosts && <Loader2 className="h-3 w-3 animate-spin" />}
                    <span>{loadingOlderChannelPosts ? 'Загрузка ранних постов…' : 'Загрузить ранние посты'}</span>
                  </button>
                </div>
              )}

              {/* Unified Chronological Channel Timeline: Polls = Posts (oldest -> newest at bottom!) */}
              {(() => {
                const timeline: Array<
                  | { kind: 'post'; ts: number; post: ChannelPostItem }
                  | { kind: 'poll'; ts: number; poll: PollItem }
                > = [
                  ...channelPosts.map((post) => ({
                    kind: 'post' as const,
                    ts: Number(post.created_at || 0),
                    post,
                  })),
                  ...polls
                    .filter((pl) => pl.target_id === selectedChannel.slug)
                    .map((poll) => ({
                      kind: 'poll' as const,
                      ts: Number(poll.created_at || 0),
                      poll,
                    })),
                ];
                timeline.sort((a, b) => a.ts - b.ts);

                return timeline.map((item) => {
                  if (item.kind === 'poll') {
                    return (
                      <div key={`poll_${item.poll.id}`} className="mx-auto max-w-2xl">
                        <PollCard
                          poll={item.poll}
                          votes={pollVotes}
                          myUsername={active.username}
                          onVote={handleVotePoll}
                        />
                      </div>
                    );
                  }
                  const p = item.post;
                  const postRx = parseReactions(p.reactions, active.username);
                  const isCommentsOpen = expandedCommentsPostId === p.id;
                  const postCmts = commentsByPost[p.id] || [];
                  return (
                    <article
                      key={p.id}
                      className={`mx-auto max-w-2xl rounded-2xl border p-4 shadow-xs ${
                        deletingPostIds.includes(p.id) ? 'animate-delete-out' : ''
                      } ${
                        dark ? 'border-[#232E3C] bg-[#17212B]' : 'border-[#EAECEF] bg-white'
                      }`}
                    >
                      <div className="mb-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div
                            style={{ backgroundColor: accentColor }}
                            className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full text-[11px] font-semibold text-white"
                          >
                            {selectedChannel.avatar_url ? (
                              <SecureAvatarImg
                                url={selectedChannel.avatar_url}
                                alt={selectedChannel.title}
                                className="h-7 w-7 rounded-full object-cover"
                              />
                            ) : (
                              selectedChannel.title[0]?.toUpperCase()
                            )}
                          </div>
                          <span className={`text-xs font-semibold ${dark ? 'text-[#F5F7FA]' : 'text-[#222222]'}`}>
                            {selectedChannel.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`text-[11px] ${muted}`}>
                            @{p.author}{p.created_at ? ` · ${fmtTime(p.created_at)}` : ''}
                          </span>
                          {(p.author === active.username || selectedChannel.owner === active.username) && (
                            <button
                              type="button"
                              title="Удалить пост"
                              onClick={() => handleDeleteChannelPost(p.id)}
                              className={`btn-tactile rounded-lg p-1 ${muted} hover:bg-red-500/15 hover:text-red-400`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="text-sm leading-relaxed">
                        <RichMessageText
                          text={p.text}
                          mine={false}
                          token={active.token}
                          onOpenLightbox={(lb) => setLightboxItem(lb)}
                          onMentionClick={(uname) => handleOpenDirectChat(uname)}
                        />
                      </div>

                      <div className={`mt-3 flex flex-wrap items-center justify-between gap-2 border-t ${dividerBorder} pt-2.5`}>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {['🔥', '👍', '❤️', '👏'].map((em) => {
                            const cnt = postRx.counts[em] || 0;
                            const isMine = Boolean(postRx.mineMap[em]);
                            return (
                              <button
                                key={em}
                                type="button"
                                onClick={async () => {
                                  await fetch(`${API_BASE}/api/channels/posts/react`, {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ token: active.token, post_id: p.id, emoji: em }),
                                  });
                                }}
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors ${
                                  isMine
                                    ? dark
                                      ? 'border-[#2AABEE]/50 bg-[#2AABEE]/20 text-[#2AABEE]'
                                      : 'border-[#0088CC]/40 bg-[#E8F6FE] text-[#0088CC]'
                                    : dark
                                      ? 'border-[#232E3C] bg-[#202B36] hover:bg-[#2B3947]'
                                      : 'border-[#EAECEF] bg-[#F5F7FA] hover:bg-[#E8F6FE]'
                                }`}
                              >
                                <span>{em}</span>
                                {cnt > 0 ? <span className={`text-[11px] font-medium ${isMine ? '' : muted}`}>{cnt}</span> : null}
                              </button>
                            );
                          })}
                        </div>
                        <div className={`flex items-center gap-3 text-xs ${muted}`}>
                          <span className="inline-flex items-center gap-1">
                            <Eye className="h-3.5 w-3.5" />
                            <span>{p.views || '1'}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleTogglePostComments(p)}
                            className={`inline-flex items-center gap-1 ${brandText} hover:underline`}
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            <span>{p.comments_count || '0'} коммент.</span>
                          </button>
                        </div>
                      </div>

                      {/* Inline Expandable Comments Panel UNDER Post (oldest -> newest at bottom, input below) */}
                      {isCommentsOpen && (
                        <div className={`mt-3 rounded-xl border p-3 ${dividerBorder} ${dark ? 'bg-[#0E1621]/70' : 'bg-[#F8FAFC]'}`}>
                          <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                            {loadingCommentsPostId === p.id ? (
                              <div className={`flex items-center justify-center gap-1.5 py-3 text-xs ${muted}`}>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                <span>Загрузка комментариев…</span>
                              </div>
                            ) : postCmts.length === 0 ? (
                              <div className={`py-2 text-center text-xs ${muted}`}>Пока нет комментариев — напишите первым!</div>
                            ) : (
                              postCmts.map((c) => (
                                <div
                                  key={c.id}
                                  className={`rounded-xl px-3 py-2 text-xs ${dark ? 'bg-[#17212B]' : 'bg-white border border-[#EAECEF]'}`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <button
                                    type="button"
                                    onClick={() => setProfileUsername(c.author)}
                                    className={`font-semibold hover:underline ${brandText}`}
                                  >
                                    @{c.author}
                                  </button>
                                    <span className={`text-[10px] ${muted}`}>{fmtTime(c.created_at)}</span>
                                  </div>
                                  <div className="mt-0.5 whitespace-pre-wrap [overflow-wrap:anywhere]">{c.text}</div>
                                </div>
                              ))
                            )}
                          </div>
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              handleSendPostComment(p);
                            }}
                            className="mt-2.5 flex items-center gap-2"
                          >
                            <input
                              type="text"
                              value={commentDrafts[p.id] || ''}
                              onChange={(e) => setCommentDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))}
                              placeholder="Написать комментарий…"
                              className={`flex-1 rounded-full px-3.5 py-2 text-xs focus:outline-none ${bgInput}`}
                            />
                            <button
                              type="submit"
                              disabled={!(commentDrafts[p.id] || '').trim()}
                              style={{ backgroundColor: accentColor }}
                              className="btn-tactile flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white disabled:opacity-40"
                            >
                              <Send className="h-3.5 w-3.5" />
                            </button>
                          </form>
                        </div>
                      )}
                    </article>
                  );
                });
              })()}
              <div ref={channelBottomRef} />
            </div>
              );
            })()}

            {!selectedChannel.owner || selectedChannel.owner === active.username ? (
              <div className={`relative shrink-0 border-t ${bgSurface}`}>
                {pickerOpen && (
                  <div className="absolute bottom-full left-3 z-30 mb-2">
                    <EmojiStickerPicker
                      token={active.token}
                      onSelectEmoji={(em) => setInputText((prev) => prev + em)}
                      onSelectSticker={async (payload) => {
                        setPickerOpen(false);
                        await publishChannelPost(payload);
                      }}
                    />
                  </div>
                )}

                {channelScheduleAt && (
                  <div className={`flex items-center justify-between gap-2 border-b px-3 py-1.5 text-xs ${dividerBorder}`}>
                    <span className="text-amber-400">📅 Отложенный пост:</span>
                    <input
                      type="datetime-local"
                      value={channelScheduleAt}
                      onChange={(e) => setChannelScheduleAt(e.target.value)}
                      className={`rounded-lg px-2 py-0.5 text-xs ${bgInput}`}
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const ts = new Date(channelScheduleAt).getTime();
                        if (!inputText.trim() || !Number.isFinite(ts) || ts <= Date.now()) {
                          toast.error('Введите текст поста и выберите будущее время');
                          return;
                        }
                        await publishChannelPost(inputText.trim(), ts);
                        setInputText('');
                      }}
                      className="rounded-lg bg-[#0077FF] px-2.5 py-1 text-[11px] font-medium text-white"
                    >
                      Запланировать
                    </button>
                    <button type="button" onClick={() => setChannelScheduleAt('')} className={muted}>
                      ✕
                    </button>
                  </div>
                )}

                {recording && recordMode === 'videonote' && (
                  <div className="absolute bottom-full right-4 z-30 mb-3 flex flex-col items-center rounded-2xl border border-white/10 bg-[#141821]/95 p-3 shadow-2xl">
                    <div className="h-36 w-36 overflow-hidden rounded-full border-2 border-red-500 bg-black">
                      <video ref={videoNotePreviewRef} autoPlay muted playsInline className="h-full w-full scale-x-[-1] object-cover" />
                    </div>
                    <span className="mt-1.5 text-[11px] font-semibold text-red-400">
                      Кружочек · 0:{String(recordSec).padStart(2, '0')}
                    </span>
                  </div>
                )}

                {composerMenuOpen && (
                  <div
                    className={`absolute bottom-full left-3 z-30 mb-2 w-56 rounded-2xl border p-1.5 shadow-xl ${bgSurface}`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setComposerMenuOpen(false);
                        setCreatePollTarget({ id: selectedChannel.slug, type: 'channel' });
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium ${bgItem}`}
                    >
                      <BarChart3 className={`h-4 w-4 ${brandText}`} />
                      <span>Создать опрос</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setComposerMenuOpen(false);
                        handleToggleMediaRecord('voice');
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium ${bgItem}`}
                    >
                      <Mic className="h-4 w-4 text-[#22A06B]" />
                      <span>Голосовое (ГС)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setComposerMenuOpen(false);
                        handleToggleMediaRecord('videonote');
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium ${bgItem}`}
                    >
                      <CircleDot className="h-4 w-4 text-[#7C5CFF]" />
                      <span>Видеокружочек</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setComposerMenuOpen(false);
                        const def = new Date(Date.now() + 3600_000).toISOString().slice(0, 16);
                        setChannelScheduleAt(def);
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium ${bgItem}`}
                    >
                      <Clock className="h-4 w-4 text-amber-500" />
                      <span>Отложенный пост</span>
                    </button>
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    if (recording) {
                      e.preventDefault();
                      handleToggleMediaRecord();
                      return;
                    }
                    handleSend(e);
                  }}
                  className="safe-bottom-pad flex items-center gap-1.5 px-2 pt-2 sm:p-3"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/*,video/*,.pdf,.zip,.rar,.7z,.txt,.md,.csv,.json,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.fig"
                    onChange={handleFileSelected}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => {
                      setPickerOpen(false);
                      setComposerMenuOpen((o) => !o);
                    }}
                    title="Опрос, голосовое (ГС), видеокружочек"
                    className={`btn-tactile flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                      composerMenuOpen
                        ? dark
                          ? 'bg-[#2AABEE]/20 text-[#2AABEE]'
                          : 'bg-[#E8F6FE] text-[#0088CC]'
                        : `${muted} ${bgItem} ${hoverText}`
                    }`}
                  >
                    <Menu className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => {
                      setComposerMenuOpen(false);
                      fileInputRef.current?.click();
                    }}
                    title="Прикрепить фото, видео или документ (до 10 МБ)"
                    className={`btn-tactile flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${muted} ${bgItem} ${hoverText}`}
                  >
                    {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setComposerMenuOpen(false);
                      setPickerOpen((o) => !o);
                    }}
                    title="Эмодзи, стикеры и GIF"
                    className={`btn-tactile flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                      pickerOpen
                        ? dark
                          ? 'bg-[#2AABEE]/20 text-[#2AABEE]'
                          : 'bg-[#E8F6FE] text-[#0088CC]'
                        : `${muted} ${bgItem} ${hoverText}`
                    }`}
                  >
                    <Smile className="h-4 w-4" />
                  </button>

                  {recording ? (
                    <div className="flex flex-1 items-center justify-between gap-2 rounded-full bg-red-500/15 px-4 py-2 text-xs font-medium text-red-500">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                        <span>
                          {recordMode === 'videonote' ? 'Запись видеокружочка…' : 'Запись голосового…'} 0:{String(recordSec).padStart(2, '0')}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={cancelMediaRecord}
                        className="rounded-full px-2 py-0.5 text-[11px] font-medium text-red-500 hover:bg-red-500/15"
                      >
                        Отмена
                      </button>
                    </div>
                  ) : (
                    <input
                      ref={channelInputRef}
                      type="text"
                      enterKeyHint="send"
                      value={inputText}
                      onFocus={() => setComposerMenuOpen(false)}
                      onContextMenu={(e) => handleInputContextMenu(e, 'channel')}
                      onChange={(e) => setInputText(e.target.value)}
                      placeholder="Опубликовать пост…"
                      className={`min-w-0 flex-1 rounded-full px-3.5 py-2.5 text-sm focus:outline-none sm:px-4 ${bgInput}`}
                    />
                  )}

                  <button
                    type="submit"
                    disabled={!recording && !inputText.trim()}
                    title={recording ? 'Остановить и отправить запись' : 'Опубликовать'}
                    style={recording ? undefined : { backgroundColor: accentColor }}
                    className={`btn-tactile flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition-opacity disabled:opacity-40 ${
                      recording ? 'bg-red-500 hover:bg-red-600' : ''
                    }`}
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </div>
            ) : (
              <div className={`safe-bottom-pad shrink-0 border-t px-4 pt-2.5 text-center ${bgSurface}`}>
                {(() => {
                  const isSub = subscribedChannels.includes(selectedChannel.slug);
                  const isPriv = selectedChannel.is_private === 't' || selectedChannel.is_private === 'true';
                  const isPending = !isSub && pendingChannelSlugs.includes(selectedChannel.slug);
                  return (
                    <button
                      type="button"
                      onClick={() => handleToggleChannelSubscription(selectedChannel)}
                      className={`btn-tactile w-full rounded-xl py-2 text-sm font-medium transition-colors ${
                        isSub
                          ? `${brandText} ${bgItem}`
                          : isPending
                            ? 'text-amber-400 hover:bg-amber-500/10'
                            : 'bg-[#0088CC] text-white'
                      }`}
                    >
                      {isSub
                        ? 'Отписаться от канала'
                        : isPending
                          ? 'Заявка на рассмотрении · Отозвать'
                          : isPriv
                            ? 'Подать заявку на вступление'
                            : 'Подписаться на канал'}
                    </button>
                  );
                })()}
              </div>
            )}
          </>
        ) : !callExpanded ? (
          <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
            <div
              className={`rounded-full border px-5 py-2 text-xs font-medium ${
                dark
                  ? 'border-[#232E3C] bg-[#17212B] text-[#8B9EB0]'
                  : 'border-[#EAECEF] bg-white text-[#6B7685] shadow-xs'
              }`}
            >
              Выберите чат, канал или нажмите «+» слева
            </div>
          </div>
        ) : null}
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

      {/* Dynamic Bot Modal Dialog triggered from chat */}
      {activeBotModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setActiveBotModal(null)}
        >
          <form
            onSubmit={handleBotModalSubmit}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border p-6 shadow-2xl ${bgSurface}`}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BotIcon className="h-5 w-5 text-[#0077FF]" />
                <div>
                  <h3 className="text-base font-bold">{activeBotModal.modal.title}</h3>
                  <p className={`text-[11px] ${muted}`}>@{activeBotModal.botUsername}</p>
                </div>
              </div>
              <button type="button" onClick={() => setActiveBotModal(null)} className={muted}>
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              {activeBotModal.modal.fields.map((field) => (
                <div key={field.name}>
                  <label className={`mb-1 block text-xs font-medium ${muted}`}>{field.label}</label>
                  <input
                    type="text"
                    required
                    value={botModalValues[field.name] || ''}
                    onChange={(e) =>
                      setBotModalValues((prev) => ({ ...prev, [field.name]: e.target.value }))
                    }
                    placeholder={field.placeholder || ''}
                    className={`w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none ${bgInput}`}
                  />
                </div>
              ))}
            </div>

            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setActiveBotModal(null)}
                className={`btn-tactile flex-1 rounded-xl py-2.5 text-xs font-medium ${bgInput}`}
              >
                Отмена
              </button>
              <button
                type="submit"
                style={{ backgroundColor: accentColor }}
                className="btn-tactile flex-1 rounded-xl py-2.5 text-xs font-semibold text-white"
              >
                {activeBotModal.modal.submit_text || 'Отправить'}
              </button>
            </div>
          </form>
        </div>
      )}

      {lightboxItem && (
        <MediaLightbox item={lightboxItem} onClose={() => setLightboxItem(null)} />
      )}

      {forwardMsg && (
        <ForwardMessageModal
          chats={[
            { id: `saved_${active.username}`, title: 'Избранное', subtitle: 'Личные заметки' },
            ...chats.map((c) => ({
              id: c.id,
              title: getChatDisplayTitle(c, active.username),
              subtitle: c.is_group === 't' || c.is_group === 'true' ? 'Группа' : 'Личный чат',
            })),
          ]}
          preview={getMessagePreviewText(forwardMsg.text)}
          onForward={handleForwardToChat}
          onClose={() => setForwardMsg(null)}
        />
      )}

      {createPollTarget && (
        <CreatePollModal
          token={active.token}
          targetId={createPollTarget.id}
          targetType={createPollTarget.type}
          onCreated={(pl) => setPolls((prev) => (prev.some((x) => x.id === pl.id) ? prev : [pl, ...prev]))}
          onClose={() => setCreatePollTarget(null)}
        />
      )}

      {createFolderOpen && (
        <CreateFolderModal
          token={active.token}
          chats={chats
            .filter((c) => !c.id.startsWith('saved_'))
            .map((c) => ({ id: c.id, title: getChatDisplayTitle(c, active.username) }))}
          onCreated={(fld) => setCustomFolders((prev) => [...prev, fld])}
          onClose={() => setCreateFolderOpen(false)}
        />
      )}

      {activeStory && (
        <StoryViewerModal
          story={activeStory}
          myUsername={active.username}
          token={active.token}
          onDelete={async (id) => {
            await fetch(`${API_BASE}/api/stories`, {
              method: 'DELETE',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ token: active.token, story_id: id }),
            });
            setStories((prev) => prev.filter((s) => s.id !== id));
            setActiveStory(null);
            toast.success('История удалена');
          }}
          onClose={() => setActiveStory(null)}
        />
      )}

      {createStoryOpen && (
        <CreateStoryModal
          token={active.token}
          onCreated={(st) => setStories((prev) => (prev.some((x) => x.id === st.id) ? prev : [st, ...prev]))}
          onClose={() => setCreateStoryOpen(false)}
        />
      )}

      {scheduleOpen && selectedChat && inputText.trim() && (
        <ScheduleMessageModal
          text={inputText.trim()}
          onSchedule={async (ts) => {
            const t = inputText.trim();
            setScheduleOpen(false);
            setInputText('');
            saveDraft(selectedChat.id, '');
            await sendChatText(t, { scheduledAt: ts });
          }}
          onClose={() => setScheduleOpen(false)}
        />
      )}

      {activeMiniApp && (
        <MiniAppModal
          title={activeMiniApp.title}
          url={activeMiniApp.url}
          botUsername={activeMiniApp.botUsername}
          token={active.token}
          onClose={() => setActiveMiniApp(null)}
        />
      )}

      {/* Right-Click Text Formatting Context Menu */}
      {formatMenu && (
        <div
          className="fixed inset-0 z-50"
          onClick={() => setFormatMenu(null)}
          onContextMenu={(e) => {
            e.preventDefault();
            setFormatMenu(null);
          }}
        >
          <div
            style={{ left: formatMenu.x, top: formatMenu.y }}
            onClick={(e) => e.stopPropagation()}
            className={`fixed z-50 w-56 rounded-2xl border p-1.5 shadow-2xl ${bgSurface}`}
          >
            <button
              type="button"
              onClick={() => setFormatMenu((prev) => (prev ? { ...prev, subOpen: !prev.subOpen } : null))}
              onMouseEnter={() => setFormatMenu((prev) => (prev ? { ...prev, subOpen: true } : null))}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold ${brandText} ${bgItem}`}
            >
              <span className="inline-flex items-center gap-2">
                <Bold className="h-3.5 w-3.5" />
                <span>Форматировать</span>
              </span>
              <ChevronRight className={`h-3.5 w-3.5 transition-transform ${formatMenu.subOpen ? 'rotate-90' : ''}`} />
            </button>

            {formatMenu.subOpen && (
              <div className={`my-1 space-y-0.5 border-y py-1 ${dividerBorder}`}>
                {(
                  [
                    ['bold', Bold, 'Жирный', '**…**'],
                    ['italic', Italic, 'Курсив', '*…*'],
                    ['strike', Strikethrough, 'Зачёркнутый', '~~…~~'],
                    ['code', Code, 'Моноширинный', '`…`'],
                    ['codeblock', Code, 'Блок кода', '```'],
                    ['spoiler', EyeOff, 'Скрытый (спойлер)', '||…||'],
                    ['clear', Eraser, 'Обычный текст', ''],
                  ] as const
                ).map(([kind, Icon, label, hint]) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => applyTextFormat(kind)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-xs ${bgItem}`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Icon className={`h-3.5 w-3.5 ${muted}`} />
                      <span>{label}</span>
                    </span>
                    {hint && <span className={`font-mono text-[10px] ${muted}`}>{hint}</span>}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                const sel = inputText.slice(formatMenu.start, formatMenu.end);
                navigator.clipboard?.writeText(sel);
                setFormatMenu(null);
              }}
              className={`flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-xs ${bgItem}`}
            >
              <Copy className={`h-3.5 w-3.5 ${muted}`} />
              <span>Копировать</span>
            </button>
          </div>
        </div>
      )}

      {channelSettingsOpen && selectedChannel && (
        <ChannelSettingsModal
          channel={selectedChannel}
          myUsername={active.username}
          token={active.token}
          dark={dark}
          accentColor={accentColor}
          isGlobalAdmin={userRole === 'admin'}
          onClose={() => setChannelSettingsOpen(false)}
          onAdminBannedChannel={(bannedSlug) => {
            setChannels((prev) =>
              prev.map((ch) =>
                ch.slug === bannedSlug
                  ? { ...ch, is_banned: 'true', title: 'Удаленный аккаунт', avatar_url: '', description: '' }
                  : ch
              )
            );
            setSelectedChannel(null);
            setChannelPosts([]);
          }}
          onUpdated={(upd) => {
            setSelectedChannel(upd);
            setChannels((prev) => prev.map((c) => (c.slug === upd.slug ? { ...c, ...upd } : c)));
          }}
          onDeleted={(delSlug) => {
            setChannels((prev) => prev.filter((c) => c.slug !== delSlug));
            setSubscribedChannels((prev) => prev.filter((s) => s !== delSlug));
            setSelectedChannel(null);
            setChannelPosts([]);
          }}
        />
      )}

      {chatSettingsOpen && selectedChat && (
        <ChatSettingsModal
          chat={selectedChat}
          displayTitle={getChatDisplayTitle(selectedChat, active.username)}
          myUsername={active.username}
          token={active.token}
          dark={dark}
          globalAccent={accentColor}
          onlineUsers={onlineUsers}
          isGlobalAdmin={userRole === 'admin'}
          chatMessages={messages}
          onClose={() => setChatSettingsOpen(false)}
          onJumpToDate={(ts) => {
            const target = messages.find((m) => Number(m.ts || 0) >= ts);
            if (target) jumpToMessage(target.id);
          }}
          onAdminBannedGroup={(bannedId) => {
            setChats((prev) =>
              prev.map((c) =>
                c.id === bannedId
                  ? { ...c, is_banned: 'true', title: 'Удаленный аккаунт', avatar_url: '', description: '' }
                  : c
              )
            );
            setSelectedChat(null);
            setMessages([]);
          }}
          onUpdated={(upd) => {
            setSelectedChat(upd);
            setChats((prev) => prev.map((c) => (c.id === upd.id ? { ...c, ...upd } : c)));
          }}
          onDeleted={(delId) => {
            if (delId.startsWith('saved_')) {
              setMessages([]);
            } else {
              setChats((prev) => prev.filter((c) => c.id !== delId));
              setSelectedChat(null);
            }
          }}
        />
      )}

      {createGroupOpen && (
        <CreateGroupModal
          token={active.token}
          myUsername={active.username}
          friendNames={friends
            .filter((f) => f.status === 'accepted')
            .map((f) => (f.user_name === active.username ? f.friend_name : f.user_name))}
          dark={dark}
          accentColor={accentColor}
          onClose={() => setCreateGroupOpen(false)}
          onCreated={(newGrp) => {
            setChats((prev) => (prev.some((c) => c.id === newGrp.id) ? prev : [newGrp, ...prev]));
            setSection('chats');
            setSelectedChat(newGrp);
          }}
        />
      )}

      {/* Pin Scope Choice Modal ("У всех" vs "Только у себя") */}
      {pinChoiceMsg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setPinChoiceMsg(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm rounded-2xl border p-5 shadow-2xl ${bgSurface}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Закрепить сообщение?</h3>
              <button type="button" onClick={() => setPinChoiceMsg(null)} className={`${muted} ${hoverText}`}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className={`mt-2 line-clamp-2 rounded-xl px-3 py-2 text-xs ${dark ? 'bg-[#202B36] text-[#DCE3EB]' : 'bg-[#F4F6F9] text-[#555555]'}`}>
              {getMessagePreviewText(pinChoiceMsg.text)}
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                style={{ backgroundColor: accentColor }}
                onClick={() => {
                  const target = pinChoiceMsg;
                  setPinChoiceMsg(null);
                  handlePinMessage(target, 'all');
                }}
                className="btn-tactile w-full rounded-full py-2.5 text-xs font-semibold text-white"
              >
                Закрепить для всех
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pinChoiceMsg;
                  setPinChoiceMsg(null);
                  handlePinMessage(target, 'self');
                }}
                className={`btn-tactile w-full rounded-full border py-2.5 text-xs font-semibold transition-colors ${
                  dark
                    ? 'border-[#2E3C4E] bg-[#1F2C39] text-[#F5F7FA] hover:border-[#2AABEE]'
                    : 'border-[#D8DDE3] bg-white text-[#222222] hover:border-[#0088CC] hover:text-[#0088CC]'
                }`}
              >
                Закрепить только у себя
              </button>
              <button
                type="button"
                onClick={() => setPinChoiceMsg(null)}
                className={`mt-0.5 py-1.5 text-xs ${muted} ${hoverText}`}
              >
                Отмена
              </button>
            </div>
          </div>
        </div>
      )}

      {/* All Pinned Messages List Modal */}
      {allPinsModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setAllPinsModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`flex max-h-[75vh] w-full max-w-md flex-col rounded-2xl border p-5 shadow-2xl ${bgSurface}`}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold">
                Закреплённые сообщения ({pinnedEntriesRef.current.length})
              </h3>
              <button type="button" onClick={() => setAllPinsModalOpen(false)} className={`${muted} ${hoverText}`}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
              {pinnedEntriesRef.current
                .slice()
                .reverse()
                .map((entry, revIdx) => {
                  const origIdx = pinnedEntriesRef.current.length - 1 - revIdx;
                  return (
                    <div
                      key={entry.msg.id}
                      className={`flex items-start justify-between gap-2 rounded-xl border p-3 ${dividerBorder} ${bgItem}`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActivePinIdx(origIdx);
                          setAllPinsModalOpen(false);
                          jumpToMessage(entry.msg.id);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <span className={`font-semibold ${brandText}`}>@{entry.msg.author}</span>
                          <span className={muted}>{fmtTime(entry.msg.ts)}</span>
                          <span
                            className={`rounded-full px-1.5 py-0.2 text-[9px] font-medium ${
                              entry.scope === 'self'
                                ? dark
                                  ? 'bg-amber-500/15 text-amber-300'
                                  : 'bg-amber-50 text-amber-700'
                                : dark
                                  ? 'bg-[#2AABEE]/15 text-[#2AABEE]'
                                  : 'bg-[#E8F6FE] text-[#0088CC]'
                            }`}
                          >
                            {entry.scope === 'self' ? 'только у вас' : 'у всех'}
                          </span>
                        </div>
                        <div className="mt-1 line-clamp-2 text-xs">{getMessagePreviewText(entry.msg.text)}</div>
                      </button>
                      <button
                        type="button"
                        title="Открепить"
                        onClick={() => handlePinMessage(entry.msg)}
                        className={`shrink-0 rounded-lg p-1 ${muted} hover:text-red-500`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {profileUsername && (
        <UserProfileModal
          username={profileUsername}
          myUsername={active.username}
          token={active.token}
          dark={dark}
          accentColor={accentColor}
          isOnline={onlineUsers.includes(profileUsername)}
          lastSeenMs={lastSeenMap[profileUsername]}
          isFriend={friends.some(
            (f) =>
              f.status === 'accepted' &&
              (f.user_name === profileUsername || f.friend_name === profileUsername)
          )}
          onClose={() => setProfileUsername(null)}
          onMessage={(u) => handleOpenDirectChat(u)}
          onCall={async (u, withVideo) => {
            await handleOpenDirectChat(u);
            setTimeout(() => handleStartChatCall({ withVideo }), 120);
          }}
          onAddFriend={async (u) => {
            const res = await fetch(`${API_BASE}/api/friends/request`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ token: active.token, friend_username: u }),
            });
            const d = await res.json();
            if (d.error) toast.error(d.message);
            else toast.success(`Заявка отправлена @${u}`);
          }}
          onOpenSettings={() => onNavigate('/settings')}
          onOpenUser={(u) => setProfileUsername(u)}
        />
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
            {createModal === 'channel' && (
              <div className="mt-3 space-y-1.5">
                <div className={`text-[11px] font-medium ${muted}`}>Тип канала</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewChannelPrivate(false)}
                    className={`btn-tactile flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                      !newChannelPrivate
                        ? dark
                          ? 'border-[#2AABEE] bg-[#2AABEE]/15 text-[#2AABEE]'
                          : 'border-[#0088CC] bg-[#E8F6FE] text-[#0088CC]'
                        : `${dividerBorder} ${muted}`
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>Публичный</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewChannelPrivate(true)}
                    className={`btn-tactile flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                      newChannelPrivate
                        ? dark
                          ? 'border-[#2AABEE] bg-[#2AABEE]/15 text-[#2AABEE]'
                          : 'border-[#0088CC] bg-[#E8F6FE] text-[#0088CC]'
                        : `${dividerBorder} ${muted}`
                    }`}
                  >
                    <Lock className="h-3.5 w-3.5" />
                    <span>Приватный</span>
                  </button>
                </div>
                <p className={`text-[11px] ${muted}`}>
                  {newChannelPrivate
                    ? 'Вход только по заявке (заявки приходят вам в системный бот Вондик).'
                    : 'Открытый канал — любой может найти и подписаться сразу.'}
                </p>
              </div>
            )}
            {createModal === 'call' && (
              <div className="mt-3 space-y-2.5">
                <div className="rounded-xl border border-[#2AABEE]/25 bg-[#2AABEE]/10 px-3 py-2 text-[11px] text-[#8ECAF8]">
                  Запись звонка (● REC) автоматически сохраняется в «Избранное» того, кто начал звонок.
                </div>
                <div>
                  <div className={`mb-1.5 text-[11px] font-medium ${muted}`}>
                    Кому скинуть приглашение в чат (опционально):
                  </div>
                  <div className="max-h-36 space-y-1 overflow-y-auto rounded-xl border border-white/10 p-1.5">
                    {chats
                      .filter((c) => !c.id.startsWith('saved_') && !isChatBanned(c))
                      .slice(0, 20)
                      .map((c) => {
                        const checked = callInviteChatIds.includes(c.id);
                        const label = getChatDisplayTitle(c, active.username);
                        return (
                          <label
                            key={c.id}
                            className={`flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs ${
                              checked ? 'bg-[#0077FF]/20' : 'hover:bg-white/[0.05]'
                            }`}
                          >
                            <span className="truncate">{label}</span>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                setCallInviteChatIds((prev) =>
                                  e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id)
                                );
                              }}
                            />
                          </label>
                        );
                      })}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCreateCallRoom(modalValue, true)}
                  className="btn-tactile flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#2AABEE]/40 bg-[#2AABEE]/15 py-2.5 text-xs font-semibold text-[#2AABEE] hover:bg-[#2AABEE]/25"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>
                    Создать и скинуть приглашение в чат
                    {callInviteChatIds.length > 0 ? ` (${callInviteChatIds.length})` : ''}
                  </span>
                </button>
              </div>
            )}
            <button
              type="submit"
              style={{ backgroundColor: accentColor }}
              className="btn-tactile mt-3 w-full rounded-xl py-2.5 text-sm font-medium text-white"
            >
              Создать
            </button>
          </form>
        </div>
      )}
      </div>

      {/* Mobile Native Bottom Tab Bar (matches PWA mockup: Chats / Channels / News / Calls / Profile) */}
      {showMobileBottomNav && (
        <nav
          aria-label="Основная навигация"
          className={`mobile-tab-bar z-30 flex shrink-0 items-center justify-around border-t px-1 pt-1.5 backdrop-blur-md md:hidden ${
            themeMode === 'midnight'
              ? 'border-[#1E243B] bg-[#111524]/95'
              : dark
                ? 'border-[#232E3C] bg-[#17212B]/95'
                : 'border-[#EAECEF] bg-white/95'
          }`}
        >
          {(
            [
              ['chats', MessageCircle, 'Чаты'],
              ['news', Newspaper, 'Новости'],
              ['calls', Phone, 'Звонки'],
            ] as const
          ).map(([key, Icon, label]) => {
            const isActive = section === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setSection(key);
                  setSelectedChat(null);
                  setSelectedChannel(null);
                  if (key === 'news') {
                    setNewsReplayMode(false);
                    setNewsScrolledToEnd(false);
                    loadNewsFeed({ reset: true, replay: false });
                  }
                }}
                className={`btn-tactile relative flex flex-1 flex-col items-center justify-center gap-0.5 py-1 transition-colors ${
                  isActive ? brandText : muted
                }`}
              >
                <span className="relative">
                  <Icon className="h-[22px] w-[22px]" strokeWidth={isActive ? 2.2 : 1.8} />
                  {key === 'chats' && totalUnread > 0 && (
                    <span
                      style={{ backgroundColor: accentColor }}
                      className="absolute -right-2.5 -top-1.5 inline-flex min-w-[16px] items-center justify-center rounded-full px-1 py-0.2 text-[9px] font-bold leading-tight text-white"
                    >
                      {totalUnread > 99 ? '99+' : totalUnread}
                    </span>
                  )}
                  {key === 'calls' && activeCall && (
                    <span className="absolute -right-1 -top-0.5 h-2 w-2 animate-pulse rounded-full bg-[#22A06B]" />
                  )}
                </span>
                <span className="text-[10px] font-medium leading-tight">{label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => onNavigate('/settings')}
            className={`btn-tactile flex flex-1 flex-col items-center justify-center gap-0.5 py-1 transition-colors ${muted}`}
          >
            <UserCircle className="h-[22px] w-[22px]" strokeWidth={1.8} />
            <span className="text-[10px] font-medium leading-tight">Профиль</span>
          </button>
        </nav>
      )}

      {callHistoryOpen && (
        <CallHistoryModal
          token={active.token}
          myUsername={active.username}
          dark={dark}
          onClose={() => setCallHistoryOpen(false)}
          onCallPeer={async (peer, withVid, isGrp) => {
            try {
              const createdRes = await fetch(`${API_BASE}/api/calls/create`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  token: active.token,
                  title: isGrp ? peer : `Звонок с @${peer}`,
                  is_group: isGrp ? 'true' : 'false',
                  with_video: withVid ? 'true' : 'false',
                }),
              });
              const room = await createdRes.json();
              if (room?.id) {
                if (!isGrp) {
                  await fetch(`${API_BASE}/api/calls/invite`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      token: active.token,
                      peer_username: peer,
                      room_id: room.id,
                      title: `Звонок с @${active.username}`,
                      with_video: withVid ? 'true' : 'false',
                    }),
                  });
                }
                await handleJoinCall(room, { withVideo: withVid });
              }
            } catch {
              toast.error('Не удалось начать звонок');
            }
          }}
        />
      )}

      {globalAudio && (
        <div className="fixed left-0 right-0 top-0 z-50">
          <GlobalAudioPlayerBar track={globalAudio} dark={dark} onClose={() => setGlobalAudio(null)} />
        </div>
      )}

      {photoEditorFile && (
        <PhotoEditorModal
          file={photoEditorFile}
          dark={dark}
          onCancel={() => setPhotoEditorFile(null)}
          onSend={async (res) => {
            setPhotoEditorFile(null);
            setUploading(true);
            notifyTyping('uploading');
            try {
              const ext = res.asUncompressedFile
                ? res.filename.split('.').pop()?.toLowerCase() || 'png'
                : 'webp';
              const up = await uploadSingleBlob(res.blob, ext, res.filename);
              if (up?.url) {
                if (res.asUncompressedFile) {
                  await sendToActiveTarget(`[file:${up.url}|${res.filename}|${res.blob.size}]`);
                } else if (res.asSpoiler) {
                  await sendToActiveTarget(
                    res.caption ? `[image_spoiler:${up.url}|${res.caption}]` : `[image_spoiler:${up.url}]`
                  );
                } else {
                  await sendToActiveTarget(
                    res.caption ? `[image:${up.url}|${res.caption}]` : `[image:${up.url}]`
                  );
                }
              }
            } finally {
              setUploading(false);
              notifyTyping('stop');
            }
          }}
        />
      )}

      {checklistModalOpen && (
        <CreateChecklistModal
          dark={dark}
          onClose={() => setChecklistModalOpen(false)}
          onCreate={(encoded) => void sendToActiveTarget(encoded)}
        />
      )}

      {contactModalOpen && (
        <ShareContactModal
          friends={friends
            .filter((f) => f.status === 'accepted')
            .map((f) => (f.user_name === active.username ? f.friend_name : f.user_name))}
          dark={dark}
          onClose={() => setContactModalOpen(false)}
          onSelect={(payload) => void sendToActiveTarget(payload)}
        />
      )}

      {appLocked && <AppPasscodeLockOverlay onUnlocked={() => setAppLocked(false)} />}

      <CommandPaletteModal
        open={commandPaletteOpen}
        dark={dark}
        chats={chats.map((c) => ({
          id: c.id,
          title: getChatDisplayTitle(c, active.username),
          isGroup: c.is_group === 't' || c.is_group === 'true',
          isBanned: isChatBanned(c),
        }))}
        channels={channels.map((ch) => ({ slug: ch.slug, title: ch.title }))}
        onClose={() => setCommandPaletteOpen(false)}
        onSelectChat={(cid) => {
          const found = chats.find((c) => c.id === cid);
          if (!found) return;
          if (isChatBanned(found)) {
            toast.error('Удаленный аккаунт — вход в чат недоступен');
            return;
          }
          setSection('chats');
          setSelectedChannel(null);
          setSelectedChat(found);
        }}
        onSelectChannel={(slug) => {
          const found = channels.find((ch) => ch.slug === slug);
          if (found) {
            setSection('chats');
            setSelectedChat(null);
            setSelectedChannel(found);
          }
        }}
        onOpenSaved={() => {
          setSection('chats');
          setSelectedChannel(null);
          setSelectedChat({
            id: `saved_${active.username}`,
            title: 'Избранное',
            is_group: 'false',
            members: `,${active.username},`,
          });
        }}
        onToggleArchive={() => setShowArchive((v) => !v)}
        onOpenNewGroup={() => setCreateGroupOpen(true)}
        onToggleTheme={() => {
          const next = dark ? 'light' : 'dark';
          localStorage.setItem('vondic_theme', next);
          setThemeMode(next);
        }}
        onNavigate={onNavigate}
      />

      {albumFiles && (
        <AlbumComposerModal
          files={albumFiles}
          dark={dark}
          onCancel={() => setAlbumFiles(null)}
          onSend={async (selectedFiles, cap) => {
            setAlbumFiles(null);
            setUploading(true);
            notifyTyping('uploading');
            try {
              const urls: string[] = [];
              for (const f of selectedFiles.slice(0, 10)) {
                if (isImageFileName(f.name)) {
                  const { blob, ext } = await compressImageToWebp(f, 1920, 0.82);
                  const up = await uploadSingleBlob(blob, ext, f.name);
                  if (up?.url) urls.push(up.url);
                } else if (isVideoFileName(f.name)) {
                  const { blob, ext } = await compressVideoToWebm(f, 1280, 850_000);
                  const up = await uploadSingleBlob(blob, ext, f.name);
                  if (up?.url) urls.push(up.url);
                }
              }
              const cleanCap = cap.replace(/[|\]]/g, '').trim();
              if (urls.length > 1) {
                await sendToActiveTarget(cleanCap ? `[album:${urls.join(',')}|${cleanCap}]` : `[album:${urls.join(',')}]`);
              } else if (urls.length === 1) {
                await sendToActiveTarget(cleanCap ? `[image:${urls[0]}|${cleanCap}]` : `[image:${urls[0]}]`);
              }
            } finally {
              setUploading(false);
              notifyTyping('stop');
            }
          }}
        />
      )}

      {liveRoomModalOpen && activeLiveRoom && (
        <LiveRoomModal
          room={activeLiveRoom}
          token={active.token}
          me={active.username}
          isGlobalAdmin={userRole === 'admin'}
          dark={dark}
          onClose={() => setLiveRoomModalOpen(false)}
          onRoomUpdated={(r) => setActiveLiveRoom(r)}
          onEnded={() => setActiveLiveRoom(null)}
        />
      )}

      <SavedRemindersModal
        open={remindersOpen}
        token={active.token}
        dark={dark}
        onClose={() => setRemindersOpen(false)}
      />

      {/* Invite to Active Call Modal (Скинуть приглашение в чат) */}
      {callInviteModalOpen && activeCall && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          onClick={() => setCallInviteModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm rounded-2xl border p-5 shadow-2xl ${bgSurface}`}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-[#2AABEE]" />
                <h3 className="text-sm font-semibold">Скинуть приглашение в чат</h3>
              </div>
              <button type="button" onClick={() => setCallInviteModalOpen(false)} className={muted}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className={`mb-3 text-[11px] ${muted}`}>
              Выберите чат или собеседника, чтобы отправить приглашение в созвон «{activeCall.title}».
            </p>
            <div className="max-h-64 space-y-1.5 overflow-y-auto">
              {chats
                .filter((c) => !c.id.startsWith('saved_') && !isChatBanned(c))
                .map((c) => {
                  const lbl = getChatDisplayTitle(c, active.username);
                  return (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-xs"
                    >
                      <span className="truncate font-medium">{lbl}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await sendCallInviteToChats(activeCall.id, activeCall.title, [c.id]);
                        }}
                        className="shrink-0 rounded-lg bg-[#0077FF] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0066DD]"
                      >
                        Пригласить
                      </button>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* Right-click / Three-dots Context Menu for Channel List (works on Deleted Channels too!) */}
      {channelListMenu && (() => {
        const mch = channelListMenu.channel;
        const isArch = archivedChannelSlugs.includes(mch.slug);
        const isBan = isChannelBanned(mch);
        const isOwner = mch.owner === active.username;
        const titleLabel = isBan ? 'Удаленный аккаунт' : mch.title;
        return (
          <div
            className="fixed inset-0 z-[95]"
            onClick={() => setChannelListMenu(null)}
            onContextMenu={(e) => {
              e.preventDefault();
              setChannelListMenu(null);
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{ left: channelListMenu.x, top: channelListMenu.y }}
              className={`fixed w-56 overflow-hidden rounded-2xl border p-1.5 text-xs shadow-2xl ${bgSurface}`}
            >
              <button
                type="button"
                onClick={async () => {
                  const nextArch = !isArch;
                  setChannelListMenu(null);
                  const r = await fetch(`${API_BASE}/api/channels/archive`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ token: active.token, slug: mch.slug, archived: nextArch ? 'true' : 'false' }),
                  });
                  const d = await r.json();
                  if (d.error) {
                    toast.error(d.message || 'Не удалось обновить архив');
                    return;
                  }
                  setArchivedChannelSlugs((prev) =>
                    nextArch ? (prev.includes(mch.slug) ? prev : [...prev, mch.slug]) : prev.filter((s) => s !== mch.slug)
                  );
                  toast.success(nextArch ? `«${titleLabel}» убран в архив` : `«${titleLabel}» возвращён из архива`);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-medium hover:bg-white/[0.08]"
              >
                <Archive className="h-4 w-4 text-[#2AABEE]" />
                <span>{isArch ? 'Вернуть из архива' : 'Убрать в архив'}</span>
              </button>

              {!isBan && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const key = `ch:${mch.slug}`;
                      const mutedNow = isItemMuted(mutedMap, key);
                      const next = setItemMute(active.username, key, mutedNow ? 'off' : 'forever');
                      setMutedMap(next);
                      setChannelListMenu(null);
                      toast.info(mutedNow ? 'Уведомления канала включены' : 'Канал переведён в режим «Без звука»');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-medium hover:bg-white/[0.08]"
                  >
                    <BellOff className="h-4 w-4 text-amber-400" />
                    <span>{isItemMuted(mutedMap, `ch:${mch.slug}`) ? 'Включить звук' : 'Без звука'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setChannelListMenu(null);
                      setQrModal({
                        title: mch.title,
                        subtitle: `Публичная страница канала @${mch.slug}`,
                        url: `${window.location.origin}/@${mch.slug}`,
                      });
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-medium hover:bg-white/[0.08]"
                  >
                    <QrCode className="h-4 w-4 text-[#2AABEE]" />
                    <span>QR-код канала</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setChannelListMenu(null);
                      setReportTarget({ kind: 'channel', id: mch.slug, label: `${mch.title} (@${mch.slug})` });
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-medium text-red-400 hover:bg-red-500/10"
                  >
                    <Flag className="h-4 w-4" />
                    <span>Пожаловаться</span>
                  </button>
                <button
                  type="button"
                  onClick={() => {
                    setChannelListMenu(null);
                    setSelectedChat(null);
                    setSelectedChannel(mch);
                    setChannelSettingsOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-medium hover:bg-white/[0.08]"
                >
                  <SlidersHorizontal className="h-4 w-4 text-[#4F9EFF]" />
                  <span>Настройки канала</span>
                </button>
                </>
              )}

              {!isOwner && (
                <button
                  type="button"
                  onClick={async () => {
                    setChannelListMenu(null);
                    await fetch(`${API_BASE}/api/channels/unsubscribe`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ token: active.token, slug: mch.slug }),
                    }).catch(() => {});
                    setSubscribedChannels((prev) => prev.filter((s) => s !== mch.slug));
                    setArchivedChannelSlugs((prev) => prev.filter((s) => s !== mch.slug));
                    if (selectedChannel?.slug === mch.slug) {
                      setSelectedChannel(null);
                      setChannelPosts([]);
                    }
                    toast.info(isBan ? 'Канал убран из списка' : `Вы отписались от «${mch.title}»`);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-medium text-amber-400 hover:bg-amber-500/10"
                >
                  <LogOut className="h-4 w-4" />
                  <span>{isBan ? 'Убрать из списка' : 'Отписаться от канала'}</span>
                </button>
              )}

              {userRole === 'admin' && !isBan && (
                <button
                  type="button"
                  onClick={async () => {
                    setChannelListMenu(null);
                    const ok = window.confirm(
                      `Заблокировать канал «${mch.title}» (@${mch.slug})?\n\nВсе посты будут удалены, канал станет «Удаленный аккаунт» и вход в него будет закрыт.`
                    );
                    if (!ok) return;
                    const r = await fetch(`${API_BASE}/api/admin/ban`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        token: active.token,
                        target_type: 'channel',
                        target_id: mch.slug,
                        reason: 'Заблокировано администратором',
                      }),
                    });
                    const d = await r.json();
                    if (d.error) toast.error(d.message || 'Не удалось заблокировать канал');
                    else {
                      setChannels((prev) =>
                        prev.map((x) =>
                          x.slug === mch.slug
                            ? { ...x, is_banned: 'true', title: 'Удаленный аккаунт', avatar_url: '', description: '' }
                            : x
                        )
                      );
                      if (selectedChannel?.slug === mch.slug) {
                        setSelectedChannel(null);
                        setChannelPosts([]);
                      }
                      toast.success('Канал заблокирован → Удаленный аккаунт');
                    }
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-medium text-red-400 hover:bg-red-500/15"
                >
                  <UserX className="h-4 w-4" />
                  <span>Заблокировать канал</span>
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {/* Right-click / Three-dots Context Menu for Chat List (works on Deleted Accounts too!) */}
      {chatListMenu && (() => {
        const mc = chatListMenu.chat;
        const isArch = mc.archived === 't' || mc.archived === 'true';
        const isBan = isChatBanned(mc);
        const titleLabel = getChatDisplayTitle(mc, active.username);
        return (
          <div
            className="fixed inset-0 z-[95]"
            onClick={() => setChatListMenu(null)}
            onContextMenu={(e) => {
              e.preventDefault();
              setChatListMenu(null);
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{ left: chatListMenu.x, top: chatListMenu.y }}
              className={`fixed w-52 overflow-hidden rounded-2xl border p-1.5 text-xs shadow-2xl ${bgSurface}`}
            >
              <button
                type="button"
                onClick={async () => {
                  const nextArch = !isArch;
                  setChatListMenu(null);
                  const r = await fetch(`${API_BASE}/api/chats/archive`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ token: active.token, chat_id: mc.id, archived: nextArch ? 'true' : 'false' }),
                  });
                  const d = await r.json();
                  if (d.error) {
                    toast.error(d.message || 'Не удалось обновить архив');
                    return;
                  }
                  setChats((prev) => prev.map((x) => (x.id === mc.id ? { ...x, archived: nextArch ? 'true' : 'false' } : x)));
                  toast.success(nextArch ? `«${titleLabel}» убран в архив` : `«${titleLabel}» возвращён из архива`);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-medium hover:bg-white/[0.08]"
              >
                <Archive className="h-4 w-4 text-[#2AABEE]" />
                <span>{isArch ? 'Вернуть из архива' : 'Убрать в архив'}</span>
              </button>

              {!isBan && (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      const nextPin = !(mc.pinned === 't' || mc.pinned === 'true');
                      if (nextPin) {
                        const pinnedCount = chats.filter((x) => x.pinned === 't' || x.pinned === 'true').length;
                        if (pinnedCount >= 5) {
                          setChatListMenu(null);
                          toast.error('Можно закрепить не более 5 чатов');
                          return;
                        }
                      }
                      setChatListMenu(null);
                      await fetch(`${API_BASE}/api/chats/update`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          token: active.token,
                          chat_id: mc.id,
                          title: mc.title,
                          description: mc.description || '',
                          avatar_url: mc.avatar_url || '',
                          wallpaper: mc.wallpaper || 'default',
                          accent_color: mc.accent_color || '',
                          pinned: nextPin ? 'true' : 'false',
                          muted: mc.muted || 'false',
                        }),
                      }).catch(() => {});
                      setChats((prev) => prev.map((x) => (x.id === mc.id ? { ...x, pinned: nextPin ? 'true' : 'false' } : x)));
                      toast.info(nextPin ? 'Чат закреплён' : 'Чат откреплён');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-medium hover:bg-white/[0.08]"
                  >
                    <Pin className="h-4 w-4 text-[#4F9EFF]" />
                    <span>{mc.pinned === 't' || mc.pinned === 'true' ? 'Открепить' : 'Закрепить'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      const nextMute = !(mc.muted === 't' || mc.muted === 'true');
                      setChatListMenu(null);
                      await fetch(`${API_BASE}/api/chats/update`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          token: active.token,
                          chat_id: mc.id,
                          title: mc.title,
                          description: mc.description || '',
                          avatar_url: mc.avatar_url || '',
                          wallpaper: mc.wallpaper || 'default',
                          accent_color: mc.accent_color || '',
                          pinned: mc.pinned || 'false',
                          muted: nextMute ? 'true' : 'false',
                        }),
                      }).catch(() => {});
                      setChats((prev) => prev.map((x) => (x.id === mc.id ? { ...x, muted: nextMute ? 'true' : 'false' } : x)));
                      toast.info(nextMute ? 'Уведомления выключены' : 'Уведомления включены');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-medium hover:bg-white/[0.08]"
                  >
                    <BellOff className="h-4 w-4 text-amber-400" />
                    <span>{mc.muted === 't' || mc.muted === 'true' ? 'Включить звук' : 'Выключить звук'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      const nextUnread = !(mc.marked_unread === 't' || mc.marked_unread === 'true');
                      setChatListMenu(null);
                      await fetch(`${API_BASE}/api/chats/mark-unread`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ token: active.token, chat_id: mc.id, unread: nextUnread ? 'true' : 'false' }),
                      }).catch(() => {});
                      setChats((prev) => prev.map((x) => (x.id === mc.id ? { ...x, marked_unread: nextUnread ? 'true' : 'false' } : x)));
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-medium hover:bg-white/[0.08]"
                  >
                    <MessageCircle className="h-4 w-4 text-emerald-400" />
                    <span>{mc.marked_unread === 't' || mc.marked_unread === 'true' ? 'Пометить прочитанным' : 'Пометить непрочитанным'}</span>
                  </button>

                  <div className="my-1 flex items-center justify-between gap-1 px-2 text-[10px] opacity-75">
                    <span>Без звука:</span>
                    {(['1h', '8h', 'forever'] as const).map((dur) => (
                      <button
                        key={dur}
                        type="button"
                        onClick={() => {
                          setMutedMap(setItemMute(active.username, mc.id, dur));
                          setChatListMenu(null);
                          toast.info(dur === '1h' ? 'Без звука на 1 ч' : dur === '8h' ? 'Без звука на 8 ч' : 'Без звука навсегда');
                        }}
                        className="rounded-md bg-white/[0.08] px-1.5 py-0.5 hover:bg-white/[0.16]"
                      >
                        {dur === '1h' ? '1ч' : dur === '8h' ? '8ч' : '∞'}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setChatListMenu(null);
                      const isGrp = mc.is_group === 't' || mc.is_group === 'true';
                      setReportTarget({ kind: isGrp ? 'group' : 'user', id: mc.id, label: titleLabel });
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-medium text-red-400 hover:bg-red-500/10"
                  >
                    <Flag className="h-4 w-4" />
                    <span>Пожаловаться</span>
                  </button>
                </>
              )}
            </div>
          </div>
        );
      })()}

      {activeCall && callCollapsed && (
        <CallMiniPiPWindow
          title={activeCall.title}
          durationText={`${String(Math.floor(callSec / 60)).padStart(2, '0')}:${String(callSec % 60).padStart(2, '0')}`}
          muted={micMuted}
          e2eeActive={callE2eeActive}
          recording={callRecording}
          onToggleMute={handleToggleMic}
          onExpand={() => setCallCollapsed(false)}
          onHangup={handleLeaveCall}
        />
      )}

      <SharedMediaModal
        open={sharedMediaOpen}
        title={
          selectedChannel
            ? selectedChannel.title
            : selectedChat
              ? getChatDisplayTitle(selectedChat, active.username)
              : 'Чат'
        }
        messages={
          selectedChannel
            ? channelPosts.map((p) => ({ id: p.id, author: p.author, text: p.text, ts: p.created_at }))
            : messages.map((m) => ({ id: m.id, author: m.author, text: m.text, ts: m.ts }))
        }
        dark={dark}
        onClose={() => setSharedMediaOpen(false)}
      />

      <QrCodeModal
        open={Boolean(qrModal)}
        title={qrModal?.title || 'Vondic'}
        subtitle={qrModal?.subtitle}
        url={qrModal?.url || window.location.origin}
        dark={dark}
        onClose={() => setQrModal(null)}
      />

      <ReportModal
        target={reportTarget}
        token={active.token}
        username={active.username}
        dark={dark}
        onClose={() => setReportTarget(null)}
      />
    </div>
  );
}
