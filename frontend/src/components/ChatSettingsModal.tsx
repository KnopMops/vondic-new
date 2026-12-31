import { useEffect, useState, useRef, ChangeEvent } from 'react';
import {
  X,
  Palette,
  Info,
  Users,
  Pin,
  BellOff,
  Trash2,
  UserPlus,
  Check,
  ImagePlus,
  Loader2,
  Sparkles,
  Link2,
  Shield,
  Ban,
  Download,
  Clock,
  FileText,
  Copy,
  Bot,
  Lock,
} from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE, resolveMediaUrl } from '../lib/config';
import { getSafetyFingerprint } from '../lib/e2ee';
import { qrToSvgDataUrl } from '../lib/qrCode';
import { exportChatHistory } from './EcosystemOverlays';
import { useSecureMedia, downloadSecureMedia } from '../lib/mediaLoader';
import { compressImageToWebp, isImageFileName } from '../lib/mediaCompress';

function SecureThumb({ rawUrl, className }: { rawUrl: string; className: string }) {
  const src = useSecureMedia(rawUrl);
  if (!src) return <div className={`${className} bg-white/5`} />;
  return <img src={src} alt="" className={className} />;
}

export interface EditableChat {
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

export const CHAT_WALLPAPERS: { id: string; label: string; style: string }[] = [
  { id: 'default', label: 'Стандарт', style: '' },
  {
    id: 'aurora',
    label: 'Сияние',
    style:
      'radial-gradient(circle at 18% 15%, rgba(0, 119, 255, 0.24), transparent 48%), radial-gradient(circle at 82% 80%, rgba(16, 185, 129, 0.22), transparent 52%), #0B1018',
  },
  {
    id: 'midnight',
    label: 'Полночь',
    style:
      'radial-gradient(circle at 25% 20%, rgba(124, 58, 237, 0.26), transparent 46%), radial-gradient(circle at 80% 75%, rgba(99, 102, 241, 0.22), transparent 50%), #090A14',
  },
  {
    id: 'ocean',
    label: 'Океан',
    style:
      'radial-gradient(circle at 15% 85%, rgba(6, 182, 212, 0.25), transparent 50%), radial-gradient(circle at 85% 20%, rgba(37, 99, 235, 0.24), transparent 50%), #08121C',
  },
  {
    id: 'sunset',
    label: 'Закат',
    style:
      'radial-gradient(circle at 20% 25%, rgba(236, 72, 153, 0.22), transparent 48%), radial-gradient(circle at 80% 80%, rgba(245, 158, 11, 0.2), transparent 52%), #140B12',
  },
  {
    id: 'emerald',
    label: 'Изумруд',
    style:
      'radial-gradient(circle at 30% 20%, rgba(16, 185, 129, 0.22), transparent 50%), radial-gradient(circle at 80% 85%, rgba(6, 95, 70, 0.28), transparent 55%), #081410',
  },
];

const CHAT_ACCENTS = [
  '',
  '#0077FF',
  '#7C3AED',
  '#EC4899',
  '#10B981',
  '#F59E0B',
  '#06B6D4',
  '#EF4444',
  '#6366F1',
];

export function getWallpaperCss(wallpaper?: string): string | undefined {
  if (!wallpaper || wallpaper === 'default') return undefined;
  const preset = CHAT_WALLPAPERS.find((w) => w.id === wallpaper);
  if (preset && preset.style) return preset.style;
  if (wallpaper.startsWith('http://') || wallpaper.startsWith('https://') || wallpaper.startsWith('/media/')) {
    return `linear-gradient(rgba(10,12,18,0.62), rgba(10,12,18,0.62)), url("${resolveMediaUrl(wallpaper)}") center/cover no-repeat`;
  }
  return undefined;
}

interface ChatSettingsModalProps {
  chat: EditableChat;
  displayTitle: string;
  myUsername: string;
  token: string;
  dark: boolean;
  globalAccent: string;
  onlineUsers: string[];
  isGlobalAdmin?: boolean;
  chatMessages?: Array<{ id: string; author: string; text: string; ts: string }>;
  onClose: () => void;
  onUpdated: (updated: EditableChat) => void;
  onDeleted: (chatId: string) => void;
  onJumpToDate?: (ts: number) => void;
  onAdminBannedGroup?: (chatId: string) => void;
}

export function ChatSettingsModal({
  chat,
  displayTitle,
  myUsername,
  token,
  dark,
  globalAccent,
  onlineUsers,
  isGlobalAdmin = false,
  chatMessages = [],
  onClose,
  onUpdated,
  onDeleted,
  onJumpToDate,
  onAdminBannedGroup,
}: ChatSettingsModalProps) {
  const isGroup = chat.is_group === 't' || chat.is_group === 'true';
  const isSaved = chat.id.startsWith('saved_');
  const isSecret = chat.is_secret === 't' || chat.is_secret === 'true' || chat.id.startsWith('sec_');
  const [tab, setTab] = useState<'info' | 'appearance' | 'media' | 'members'>('info');
  const [mediaSubTab, setMediaSubTab] = useState<'media' | 'files' | 'voice' | 'links' | 'calendar'>('media');
  const [antispam, setAntispam] = useState<{
    stop_words: string;
    newcomer_no_links: boolean;
    newcomer_no_media: boolean;
    captcha_required: boolean;
  }>(() => {
    try {
      const a = JSON.parse(chat.antispam_json || '{}');
      return {
        stop_words: typeof a.stop_words === 'string' ? a.stop_words : '',
        newcomer_no_links: a.newcomer_no_links === 'true',
        newcomer_no_media: a.newcomer_no_media === 'true',
        captcha_required: a.captcha_required === 'true',
      };
    } catch {
      return { stop_words: '', newcomer_no_links: false, newcomer_no_media: false, captcha_required: false };
    }
  });
  const [banningGroup, setBanningGroup] = useState(false);
  const [inviteCode, setInviteCode] = useState(chat.invite_code || '');
  const [publicSlug, setPublicSlug] = useState(chat.public_slug || '');
  const [slowModeSec, setSlowModeSec] = useState(Number(chat.slow_mode_sec || '0'));
  const [ttlSec, setTtlSec] = useState(Number(chat.ttl_seconds || '0'));

  const [title, setTitle] = useState(isGroup ? chat.title : displayTitle);
  const [description, setDescription] = useState(chat.description || '');
  const [avatarUrl, setAvatarUrl] = useState(chat.avatar_url || '');
  const [wallpaper, setWallpaper] = useState(chat.wallpaper || 'default');
  const [accentColor, setAccentColor] = useState(chat.accent_color || '');
  const [pinned, setPinned] = useState(chat.pinned === 't' || chat.pinned === 'true');
  const [muted, setMuted] = useState(chat.muted === 't' || chat.muted === 'true');

  const [newMember, setNewMember] = useState('');
  const [botUsername, setBotUsername] = useState('');
  const [botAsAdmin, setBotAsAdmin] = useState(true);
  const [safetyFp, setSafetyFp] = useState<{ emojis: string[]; hexBlocks: string[]; qrSvg: string } | null>(null);
  const [perms, setPerms] = useState<{ allow_media: boolean; allow_stickers: boolean; allow_links: boolean }>(() => {
    try {
      const p = JSON.parse(chat.permissions_json || '{}');
      return {
        allow_media: p.allow_media !== 'false',
        allow_stickers: p.allow_stickers !== 'false',
        allow_links: p.allow_links !== 'false',
      };
    } catch {
      return { allow_media: true, allow_stickers: true, allow_links: true };
    }
  });
  const [auditLogs, setAuditLogs] = useState<Array<{ id: string; actor: string; action: string; target: string; details: string; created_at: string }>>([]);
  const [muteTarget, setMuteTarget] = useState('');
  const [muteHours, setMuteHours] = useState(1);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const membersList = (chat.members || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  useEffect(() => {
    if (tab === 'members' && isGroup) {
      fetch(`${API_BASE}/api/chats/audit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, chat_id: chat.id }),
      })
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d)) setAuditLogs(d);
        })
        .catch(() => {});
    }
  }, [tab, isGroup, chat.id, token]);

  useEffect(() => {
    if (!isSecret) return;
    const peer = membersList.find((m) => m !== myUsername);
    if (!peer) return;
    getSafetyFingerprint(myUsername, peer, token)
      .then((fp) => {
        if (fp) {
          setSafetyFp({
            emojis: fp.emojis,
            hexBlocks: fp.hexBlocks,
            qrSvg: qrToSvgDataUrl(fp.qrPayload),
          });
        }
      })
      .catch(() => {});
  }, [isSecret, myUsername, token]);

  const previewAccent = accentColor || globalAccent;
  const surface = dark
    ? 'border-[#262932] bg-[#17191E] text-[#E1E3E6]'
    : 'border-[#DCE1E6] bg-white text-[#111317]';
  const inputCls = dark
    ? 'border-white/[0.08] bg-[#0E1117] text-white placeholder-[#6D7686]'
    : 'border-[#DCE1E6] bg-[#F2F4F7] text-black placeholder-[#6B7685]';
  const mutedTxt = dark ? 'text-[#7C8594]' : 'text-[#6B7685]';

  async function handleAvatarFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isImageFileName(file.name)) {
      toast.error('Поддерживаются только изображения (сохраняются в WebP)');
      return;
    }
    setUploadingAvatar(true);
    try {
      const { blob, ext } = await compressImageToWebp(file, 512, 0.84);
      const res = await fetch(`${API_BASE}/api/media/upload?ext=${encodeURIComponent(ext)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: blob,
      });
      const data = await res.json();
      if (data.url) {
        setAvatarUrl(data.url);
        toast.success('Изображение загружено — нажмите «Сохранить»');
      } else {
        toast.error(data.message || 'Ошибка загрузки');
      }
    } catch {
      toast.error('Не удалось загрузить файл');
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE}/api/chats/update`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          chat_id: chat.id,
          title: isGroup ? title.trim() : chat.title,
          description: description.trim(),
          avatar_url: avatarUrl.trim(),
          wallpaper,
          accent_color: accentColor,
          pinned: pinned ? 'true' : 'false',
          muted: muted ? 'true' : 'false',
        }),
      });
      const data = await res.json();
      if (data.error) {
        toast.error(data.message || 'Ошибка сохранения');
      } else {
        onUpdated({
          ...chat,
          ...data,
        });
        toast.success('Настройки чата сохранены');
        onClose();
      }
    } catch {
      toast.error('Не удалось сохранить настройки чата');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddMember() {
    const clean = newMember.replace('@', '').trim();
    if (!clean) return;
    const res = await fetch(`${API_BASE}/api/chats/members/add`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, chat_id: chat.id, username: clean }),
    });
    const data = await res.json();
    if (data.error) {
      toast.error(data.message || 'Не удалось добавить участника');
    } else {
      setNewMember('');
      onUpdated({ ...chat, members: data.members });
      toast.success(`@${clean} добавлен(а) в группу`);
    }
  }

  async function handleRemoveMember(uname: string) {
    const res = await fetch(`${API_BASE}/api/chats/members/remove`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, chat_id: chat.id, username: uname }),
    });
    const data = await res.json();
    if (data.error) {
      toast.error(data.message || 'Ошибка');
    } else {
      onUpdated({ ...chat, members: data.members });
      toast.success(uname === myUsername ? 'Вы покинули группу' : `@${uname} удалён(а)`);
      if (uname === myUsername) onClose();
    }
  }

  async function handleDeleteChat() {
    const res = await fetch(`${API_BASE}/api/chats`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, chat_id: chat.id }),
    });
    const data = await res.json();
    if (data.error) {
      toast.error(data.message || 'Не удалось удалить чат');
    } else {
      toast.success(isSaved ? 'История Избранного очищена' : 'Чат удалён');
      onDeleted(chat.id);
      onClose();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border shadow-2xl ${surface}`}
      >
        {/* Telegram-style Modal Header */}
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            {avatarUrl ? (
              <SecureThumb
                rawUrl={avatarUrl}
                className="h-11 w-11 shrink-0 rounded-full object-cover ring-2 ring-white/10"
              />
            ) : (
              <div
                style={{ backgroundColor: previewAccent }}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-base font-bold text-white"
              >
                {displayTitle[0]?.toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold">{displayTitle}</h3>
              <p className={`text-[11px] ${mutedTxt}`}>
                {isGroup
                  ? `Группа · ${membersList.length} уч.`
                  : isSaved
                    ? 'Личные заметки и облако'
                    : 'Личный чат · Персонализация'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`rounded-xl p-1.5 ${mutedTxt} hover:bg-white/[0.06] hover:text-white`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-white/[0.07] px-3 py-2">
          {(
            [
              ['info', Info, 'Основное'],
              ['appearance', Palette, 'Стиль'],
              ['media', FileText, 'Медиа'],
              ...(isGroup ? ([['members', Users, `Роли (${membersList.length})`]] as const) : []),
            ] as const
          ).map(([id, Icon, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium transition-colors ${
                tab === id
                  ? 'bg-[#0077FF]/18 text-[#4F9EFF]'
                  : `${mutedTxt} hover:bg-white/[0.05]`
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Scrollable Content */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'info' && (
            <>
              {isGroup && (
                <div>
                  <label className={`mb-1.5 block text-xs font-medium ${mutedTxt}`}>Название группы</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Название чата..."
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:border-[#0077FF] focus:outline-none ${inputCls}`}
                  />
                </div>
              )}

              <div>
                <label className={`mb-1.5 block text-xs font-medium ${mutedTxt}`}>
                  {isGroup ? 'Описание группы' : 'Заметка / описание чата'}
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="О чём этот чат..."
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:border-[#0077FF] focus:outline-none ${inputCls}`}
                />
              </div>

              {isGroup && (
                <div>
                  <label className={`mb-1.5 block text-xs font-medium ${mutedTxt}`}>Аватарка группы</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={avatarUrl}
                      onChange={(e) => setAvatarUrl(e.target.value)}
                      placeholder="https://... или загрузите файл"
                      className={`flex-1 rounded-xl border px-3 py-2 text-xs focus:border-[#0077FF] focus:outline-none ${inputCls}`}
                    />
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarFile}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={() => avatarInputRef.current?.click()}
                      className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-[#0077FF]/15 px-3 py-2 text-xs font-medium text-[#4F9EFF] hover:bg-[#0077FF]/25"
                    >
                      {uploadingAvatar ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
                      <span>Фото</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Telegram-style Quick Switches */}
              <div className="space-y-2 pt-1">
                {!isSaved && (
                  <button
                    type="button"
                    onClick={() => setPinned((v) => !v)}
                    className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-xs font-medium transition-colors ${
                      pinned ? 'border-[#0077FF]/40 bg-[#0077FF]/12 text-white' : `border-white/[0.07] ${mutedTxt}`
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Pin className="h-4 w-4 text-[#4F9EFF]" />
                      <span>Закрепить чат наверху</span>
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${pinned ? 'bg-[#0077FF] text-white' : 'bg-white/10'}`}>
                      {pinned ? 'Вкл' : 'Выкл'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setMuted((v) => !v)}
                  className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-xs font-medium transition-colors ${
                    muted ? 'border-amber-500/40 bg-amber-500/12 text-amber-200' : `border-white/[0.07] ${mutedTxt}`
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <BellOff className="h-4 w-4 text-amber-400" />
                    <span>Отключить уведомления</span>
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${muted ? 'bg-amber-500 text-black' : 'bg-white/10'}`}>
                    {muted ? 'Без звука' : 'Вкл'}
                  </span>
                </button>
              </div>

              {/* Disappearing Timer (TTL) + Chat Export + Block DM peer */}
              <div className="space-y-2.5 pt-2 border-t border-white/[0.07]">
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5">
                  <span className="inline-flex items-center gap-2 text-xs font-medium">
                    <Clock className="h-3.5 w-3.5 text-[#4F9EFF]" />
                    <span>{isSecret ? 'Таймер E2EE (самоуничтожение)' : 'Автоудаление сообщений'}</span>
                  </span>
                  <select
                    value={ttlSec}
                    onChange={async (e) => {
                      const val = Number(e.target.value);
                      setTtlSec(val);
                      await fetch(`${API_BASE}/api/chats/ttl`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ token, chat_id: chat.id, ttl_seconds: String(val) }),
                      });
                      onUpdated({ ...chat, ttl_seconds: String(val) });
                      toast.success(val > 0 ? `Таймер установлен: ${val} сек.` : 'Автоудаление выключено');
                    }}
                    className="rounded-lg border border-white/10 bg-[#0E1117] px-2 py-1 text-[11px] text-white"
                  >
                    <option value={0}>Выкл</option>
                    <option value={15}>15 сек</option>
                    <option value={60}>1 мин</option>
                    <option value={3600}>1 час</option>
                    <option value={86400}>24 часа</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch(`${API_BASE}/api/chats/export`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ token, chat_id: chat.id }),
                      });
                      const rows = await res.json();
                      exportChatHistory(displayTitle, Array.isArray(rows) ? rows : chatMessages, 'json');
                      toast.success('Экспорт JSON скачан');
                    }}
                    className="btn-tactile inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] py-2 text-xs font-medium text-white hover:bg-white/10"
                  >
                    <Download className="h-3.5 w-3.5 text-[#4F9EFF]" />
                    <span>Экспорт JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch(`${API_BASE}/api/chats/export`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ token, chat_id: chat.id }),
                      });
                      const rows = await res.json();
                      exportChatHistory(displayTitle, Array.isArray(rows) ? rows : chatMessages, 'html');
                      toast.success('Экспорт HTML скачан');
                    }}
                    className="btn-tactile inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] py-2 text-xs font-medium text-white hover:bg-white/10"
                  >
                    <Download className="h-3.5 w-3.5 text-[#34D399]" />
                    <span>Экспорт HTML</span>
                  </button>
                </div>

                {!isGroup && !isSaved && (
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`${API_BASE}/api/privacy/block`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ token, username: displayTitle }),
                      });
                      toast.success(`@${displayTitle} добавлен в чёрный список`);
                    }}
                    className="btn-tactile flex w-full items-center justify-center gap-2 rounded-2xl border border-red-500/25 bg-red-500/10 py-2 text-xs font-semibold text-red-400 hover:bg-red-500/20"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    <span>Заблокировать @{displayTitle}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleDeleteChat}
                  className="btn-tactile flex w-full items-center justify-center gap-2 rounded-2xl bg-red-500/12 py-2.5 text-xs font-semibold text-red-400 hover:bg-red-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{isSaved ? 'Очистить историю Избранного' : 'Удалить чат и переписку'}</span>
                </button>
              </div>
            </>
          )}

          {tab === 'appearance' && (
            <>
              {/* Live Chat Bubble & Wallpaper Preview */}
              <div
                style={{ background: getWallpaperCss(wallpaper) }}
                className="rounded-2xl border border-white/10 bg-[#0E1117] p-4 space-y-2"
              >
                <div className="flex justify-start">
                  <div className="rounded-2xl rounded-bl-md border border-white/10 bg-[#17191E]/95 px-3 py-1.5 text-xs text-white">
                    Как тебе новое оформление чата?
                  </div>
                </div>
                <div className="flex justify-end">
                  <div
                    style={{ backgroundColor: previewAccent }}
                    className="rounded-2xl rounded-br-md px-3 py-1.5 text-xs font-medium text-white shadow"
                  >
                    Выглядит отлично, как в Telegram!
                  </div>
                </div>
              </div>

              <div>
                <div className={`mb-2 flex items-center gap-1.5 text-xs font-medium ${mutedTxt}`}>
                  <Sparkles className="h-3.5 w-3.5 text-[#4F9EFF]" />
                  <span>Обои чата</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {CHAT_WALLPAPERS.map((wp) => (
                    <button
                      key={wp.id}
                      type="button"
                      onClick={() => setWallpaper(wp.id)}
                      style={wp.style ? { background: wp.style } : undefined}
                      className={`relative flex h-16 items-end rounded-xl border p-2 text-left text-[11px] font-medium transition-all ${
                        wallpaper === wp.id
                          ? 'border-[#0077FF] ring-2 ring-[#0077FF]/40 text-white'
                          : 'border-white/10 bg-[#0E1117] text-[#B5BAC1] hover:border-white/25'
                      }`}
                    >
                      <span>{wp.label}</span>
                      {wallpaper === wp.id && (
                        <Check className="absolute right-1.5 top-1.5 h-3.5 w-3.5 text-[#4F9EFF]" />
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className={`mb-2 text-xs font-medium ${mutedTxt}`}>Цвет сообщений в этом чате</div>
                <div className="flex flex-wrap gap-2">
                  {CHAT_ACCENTS.map((c) => {
                    const selected = accentColor === c;
                    return (
                      <button
                        key={c || 'default'}
                        type="button"
                        title={c ? c : 'Общий акцент'}
                        onClick={() => setAccentColor(c)}
                        style={{ backgroundColor: c || globalAccent }}
                        className={`flex h-8 w-8 items-center justify-center rounded-full border-2 transition-transform ${
                          selected ? 'scale-110 border-white' : 'border-transparent opacity-80 hover:opacity-100'
                        }`}
                      >
                        {selected ? (
                          <Check className="h-4 w-4 text-white" />
                        ) : !c ? (
                          <span className="text-[9px] font-bold text-white">Авто</span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {tab === 'media' && (() => {
            const imgs = chatMessages.filter((m) => m.text.startsWith('[image:') || m.text.startsWith('[video:') || m.text.startsWith('[album:'));
            const docs = chatMessages.filter((m) => m.text.startsWith('[file:'));
            const voices = chatMessages.filter((m) => m.text.startsWith('[audio:') || m.text.startsWith('[videonote:'));
            const links = chatMessages.filter((m) => /https?:\/\/[^\s]+/.test(m.text) && !m.text.startsWith('['));
            return (
              <div className="space-y-3">
                <div className="grid grid-cols-5 gap-1 rounded-xl bg-white/[0.04] p-1 text-[10px]">
                  {(
                    [
                      ['media', `Медиа (${imgs.length})`],
                      ['files', `Файлы (${docs.length})`],
                      ['voice', `Голос (${voices.length})`],
                      ['links', `Ссылки (${links.length})`],
                      ['calendar', 'Даты'],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setMediaSubTab(k)}
                      className={`rounded-lg py-1.5 font-medium ${mediaSubTab === k ? 'bg-[#0077FF] text-white' : mutedTxt}`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                {mediaSubTab === 'calendar' && (() => {
                  const byDay = new Map<string, { label: string; firstTs: number; count: number }>();
                  for (const m of chatMessages) {
                    const n = Number(m.ts || 0);
                    if (!n) continue;
                    const dt = new Date(n);
                    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
                    const cur = byDay.get(key);
                    if (!cur) {
                      byDay.set(key, {
                        label: dt.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }),
                        firstTs: n,
                        count: 1,
                      });
                    } else {
                      cur.count += 1;
                      if (n < cur.firstTs) cur.firstTs = n;
                    }
                  }
                  const days = Array.from(byDay.entries()).sort((a, b) => (a[0] < b[0] ? 1 : -1));
                  if (days.length === 0) {
                    return <div className={`py-8 text-center text-xs ${mutedTxt}`}>Нет сообщений для перехода по дате</div>;
                  }
                  return (
                    <div className="space-y-1.5">
                      <div className={`text-[11px] ${mutedTxt}`}>Нажмите на дату, чтобы перейти к сообщениям этого дня:</div>
                      <div className="max-h-60 space-y-1 overflow-y-auto">
                        {days.map(([k, info]) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => {
                              onJumpToDate?.(info.firstTs);
                              onClose();
                            }}
                            className="flex w-full items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2 text-left text-xs hover:bg-[#0077FF]/15"
                          >
                            <span className="font-medium">📅 {info.label}</span>
                            <span className="rounded-full bg-white/[0.08] px-2 py-0.5 text-[10px] text-[#4F9EFF]">
                              {info.count} сообщ.
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {mediaSubTab === 'media' && (
                  imgs.length === 0 ? (
                    <div className={`py-8 text-center text-xs ${mutedTxt}`}>Нет фото и видео</div>
                  ) : (() => {
                    const groups = new Map<string, typeof imgs>();
                    for (const m of imgs) {
                      const d = new Date(Number(m.ts || 0));
                      const label = Number.isFinite(d.getTime())
                        ? d.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })
                        : 'Медиа';
                      const arr = groups.get(label) || [];
                      arr.push(m);
                      groups.set(label, arr);
                    }
                    return (
                      <div className="space-y-3">
                        {Array.from(groups.entries()).map(([monthLabel, list]) => (
                          <div key={monthLabel}>
                            <div className={`mb-1.5 text-[10px] font-semibold uppercase tracking-wider ${mutedTxt}`}>
                              {monthLabel} ({list.length})
                            </div>
                            <div className="grid grid-cols-3 gap-1.5">
                              {list.map((m) => {
                                const raw = m.text.startsWith('[image:')
                                  ? m.text.slice(7, -1).split('|')[0]
                                  : m.text.startsWith('[album:')
                                    ? m.text.slice(7, -1).split('|')[0].split(',')[0]
                                    : '';
                                return raw ? (
                                  <button
                                    key={m.id}
                                    type="button"
                                    onClick={() => downloadSecureMedia(raw)}
                                    className="block overflow-hidden rounded-xl bg-black/30"
                                  >
                                    <SecureThumb rawUrl={raw} className="h-24 w-full object-cover" />
                                  </button>
                                ) : (
                                  <div key={m.id} className="flex h-24 items-center justify-center rounded-xl bg-white/5 text-[11px]">🎬 Видео</div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()
                )}

                {mediaSubTab === 'files' && (
                  docs.length === 0 ? (
                    <div className={`py-8 text-center text-xs ${mutedTxt}`}>Нет документов</div>
                  ) : (
                    <div className="space-y-1.5">
                      {docs.map((m) => {
                        const [u, nm] = m.text.slice(6, -1).split('|');
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => downloadSecureMedia(u || '', nm || 'document')}
                            className="flex w-full items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2 text-left text-xs hover:bg-white/[0.07]"
                          >
                            <span className="truncate font-medium">📎 {nm || 'Документ'}</span>
                            <Download className="h-3.5 w-3.5 text-[#4F9EFF]" />
                          </button>
                        );
                      })}
                    </div>
                  )
                )}

                {mediaSubTab === 'voice' && (
                  voices.length === 0 ? (
                    <div className={`py-8 text-center text-xs ${mutedTxt}`}>Нет голосовых и кружочков</div>
                  ) : (
                    <div className="space-y-1.5">
                      {voices.map((m) => (
                        <div key={m.id} className="rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2 text-xs">
                          <div className="text-[11px] font-semibold text-[#4F9EFF]">@{m.author}</div>
                          <div className={`text-[11px] ${mutedTxt}`}>{m.text.startsWith('[videonote:') ? '⚪ Видеокружочек' : '🎤 Голосовое сообщение'}</div>
                        </div>
                      ))}
                    </div>
                  )
                )}

                {mediaSubTab === 'links' && (
                  links.length === 0 ? (
                    <div className={`py-8 text-center text-xs ${mutedTxt}`}>Нет ссылок</div>
                  ) : (
                    <div className="space-y-1.5">
                      {links.map((m) => {
                        const url = m.text.match(/https?:\/\/[^\s]+/)?.[0] || '';
                        return (
                          <a
                            key={m.id}
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block truncate rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2 text-xs text-[#4F9EFF] hover:underline"
                          >
                            {url}
                          </a>
                        );
                      })}
                    </div>
                  )
                )}
              </div>
            );
          })()}

          {tab === 'members' && isGroup && (
            <>
              {/* Group Invite Link, Public @slug, Slow Mode */}
              <div className="space-y-2.5 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                    <Link2 className="h-3.5 w-3.5 text-[#4F9EFF]" />
                    <span>Инвайт-ссылка</span>
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch(`${API_BASE}/api/chats/invite/create`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ token, chat_id: chat.id }),
                      });
                      const d = await res.json();
                      if (d.invite_code) {
                        setInviteCode(d.invite_code);
                        onUpdated({ ...chat, invite_code: d.invite_code });
                        const link = `${window.location.origin}/join/${d.invite_code}`;
                        navigator.clipboard?.writeText(link);
                        toast.success('Инвайт-ссылка создана и скопирована');
                      }
                    }}
                    className="rounded-lg bg-[#0077FF]/20 px-2.5 py-1 text-[11px] font-medium text-[#4F9EFF]"
                  >
                    {inviteCode ? 'Обновить' : 'Создать ссылку'}
                  </button>
                </div>
                {inviteCode && (
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0E1117] px-3 py-1.5 text-[11px]">
                    <code className="truncate text-[#34D399]">{`${window.location.origin}/join/${inviteCode}`}</code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(`${window.location.origin}/join/${inviteCode}`);
                        toast.success('Ссылка скопирована');
                      }}
                      className="text-[#8A94A6] hover:text-white"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <div className={`mb-1 text-[10px] ${mutedTxt}`}>Slow Mode</div>
                    <select
                      value={slowModeSec}
                      onChange={async (e) => {
                        const sec = Number(e.target.value);
                        setSlowModeSec(sec);
                        await fetch(`${API_BASE}/api/chats/roles`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ token, chat_id: chat.id, action: 'slow_mode', slow_mode_sec: String(sec) }),
                        });
                        onUpdated({ ...chat, slow_mode_sec: String(sec) });
                        toast.success(sec > 0 ? `Slow Mode: 1 сообщ. / ${sec}с` : 'Slow Mode выключен');
                      }}
                      className="w-full rounded-lg border border-white/10 bg-[#0E1117] px-2 py-1.5 text-xs text-white"
                    >
                      <option value={0}>Выкл</option>
                      <option value={5}>5 сек</option>
                      <option value={15}>15 сек</option>
                      <option value={30}>30 сек</option>
                      <option value={60}>1 мин</option>
                    </select>
                  </div>
                  <div>
                    <div className={`mb-1 text-[10px] ${mutedTxt}`}>Публичный @slug</div>
                    <div className="flex gap-1">
                      <input
                        type="text"
                        value={publicSlug}
                        onChange={(e) => setPublicSlug(e.target.value)}
                        placeholder="my_group"
                        className="w-full min-w-0 rounded-lg border border-white/10 bg-[#0E1117] px-2 py-1.5 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`${API_BASE}/api/chats/roles`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ token, chat_id: chat.id, action: 'public_slug', public_slug: publicSlug }),
                          });
                          onUpdated({ ...chat, public_slug: publicSlug });
                          toast.success('Публичный slug сохранён');
                        }}
                        className="rounded-lg bg-[#0077FF]/20 px-2 text-xs text-[#4F9EFF]"
                      >
                        OK
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newMember}
                  onChange={(e) => setNewMember(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddMember()}
                  placeholder="Добавить @username..."
                  className={`flex-1 rounded-xl border px-3.5 py-2 text-xs focus:border-[#0077FF] focus:outline-none ${inputCls}`}
                />
                <button
                  type="button"
                  onClick={handleAddMember}
                  style={{ backgroundColor: previewAccent }}
                  className="btn-tactile inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-semibold text-white"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Добавить</span>
                </button>
              </div>

              <div className="space-y-1.5">
                {membersList.map((u) => {
                  const isOnline = onlineUsers.includes(u);
                  const isOwner = chat.created_by === u;
                  const isAdmin = (chat.admins || '').includes(`,${u},`);
                  const iAmOwner = chat.created_by === myUsername;
                  const iAmAdmin = iAmOwner || (chat.admins || '').includes(`,${myUsername},`);
                  const canKick = u === myUsername || iAmOwner;
                  return (
                    <div
                      key={u}
                      className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0077FF]/20 text-xs font-bold text-[#4F9EFF]">
                          {u[0]?.toUpperCase()}
                          {isOnline && (
                            <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#17191E] bg-[#4BB34B]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-semibold">
                            <span className="truncate">@{u}</span>
                            {isOwner && (
                              <span className="rounded bg-[#0077FF]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#4F9EFF]">
                                Владелец
                              </span>
                            )}
                            {!isOwner && isAdmin && (
                              <span className="rounded bg-[#10B981]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#34D399]">
                                Админ
                              </span>
                            )}
                          </div>
                          <div className={`text-[10px] ${isOnline ? 'text-[#4BB34B]' : mutedTxt}`}>
                            {isOnline ? 'Онлайн' : 'Не в сети'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        {iAmOwner && !isOwner && (
                          <button
                            type="button"
                            title={isAdmin ? 'Снять админа' : 'Назначить админом'}
                            onClick={async () => {
                              const act = isAdmin ? 'remove_admin' : 'add_admin';
                              const res = await fetch(`${API_BASE}/api/chats/roles`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ token, chat_id: chat.id, action: act, username: u }),
                              });
                              const d = await res.json();
                              if (!d.error) {
                                onUpdated({ ...chat, admins: d.admins });
                                toast.success(isAdmin ? `@${u} больше не админ` : `@${u} назначен админом`);
                              }
                            }}
                            className="rounded-lg p-1 text-[#4F9EFF] hover:bg-[#0077FF]/15"
                          >
                            <Shield className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {iAmAdmin && !isOwner && u !== myUsername && (
                          <button
                            type="button"
                            title="Забанить в группе"
                            onClick={async () => {
                              const res = await fetch(`${API_BASE}/api/chats/roles`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ token, chat_id: chat.id, action: 'ban', username: u }),
                              });
                              const d = await res.json();
                              if (!d.error) {
                                onUpdated({ ...chat, members: d.members, banned: d.banned });
                                toast.success(`@${u} забанен в группе`);
                              }
                            }}
                            className="rounded-lg p-1 text-amber-400 hover:bg-amber-500/15"
                          >
                            <Ban className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canKick && (
                          <button
                            type="button"
                            onClick={() => handleRemoveMember(u)}
                            className="rounded-lg px-2 py-1 text-[11px] text-red-400 hover:bg-red-500/15"
                          >
                            {u === myUsername ? 'Выйти' : 'Удалить'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {isGroup && (
                <div className="mt-4 rounded-2xl border border-white/[0.08] bg-black/15 p-3">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold">
                    <Bot className="h-3.5 w-3.5 text-[#4F9EFF]" />
                    <span>Добавить бота в группу</span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={botUsername}
                      onChange={(e) => setBotUsername(e.target.value)}
                      placeholder="@helper_bot"
                      className={`flex-1 rounded-xl border px-3 py-1.5 text-xs ${inputCls}`}
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!botUsername.trim()) return;
                        const res = await fetch(`${API_BASE}/api/bots/add-to-chat`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            token,
                            chat_id: chat.id,
                            bot_username: botUsername.trim(),
                            as_admin: botAsAdmin ? 'true' : 'false',
                          }),
                        });
                        const d = await res.json();
                        if (d.error) toast.error(d.message);
                        else {
                          toast.success(`Бот @${d.bot_username} добавлен в группу!`);
                          setBotUsername('');
                        }
                      }}
                      className="rounded-xl bg-[#0077FF] px-3 py-1.5 text-xs font-medium text-white"
                    >
                      Добавить
                    </button>
                  </div>
                  <label className="mt-2 flex items-center gap-1.5 text-[11px] opacity-80">
                    <input type="checkbox" checked={botAsAdmin} onChange={(e) => setBotAsAdmin(e.target.checked)} />
                    <span>Выдать права модератора (удаление сообщений / кик)</span>
                  </label>

                  {/* Granular Group Permissions */}
                  <div className="mt-3.5 space-y-1.5 border-t border-white/10 pt-3">
                    <div className="text-xs font-semibold">Права участников группы</div>
                    {(
                      [
                        ['allow_media', 'Отправка медиа и файлов'],
                        ['allow_stickers', 'Стикеры и GIF'],
                        ['allow_links', 'Отправка ссылок'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <label key={k} className="flex items-center justify-between text-[11px]">
                        <span>{lbl}</span>
                        <input
                          type="checkbox"
                          checked={perms[k]}
                          onChange={async (e) => {
                            const next = { ...perms, [k]: e.target.checked };
                            setPerms(next);
                            const payloadJson = JSON.stringify({
                              allow_media: next.allow_media ? 'true' : 'false',
                              allow_stickers: next.allow_stickers ? 'true' : 'false',
                              allow_links: next.allow_links ? 'true' : 'false',
                            });
                            await fetch(`${API_BASE}/api/chats/permissions`, {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ token, chat_id: chat.id, permissions_json: payloadJson }),
                            });
                            onUpdated({ ...chat, permissions_json: payloadJson });
                            toast.success('Права участников обновлены');
                          }}
                        />
                      </label>
                    ))}
                  </div>

                  {/* Temporary Mute */}
                  <div className="mt-3.5 space-y-2 border-t border-white/10 pt-3">
                    <div className="text-xs font-semibold">Временный мут участника</div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={muteTarget}
                        onChange={(e) => setMuteTarget(e.target.value)}
                        placeholder="@username"
                        className={`flex-1 rounded-xl border px-2.5 py-1.5 text-xs ${inputCls}`}
                      />
                      <select
                        value={muteHours}
                        onChange={(e) => setMuteHours(Number(e.target.value))}
                        className={`rounded-xl border px-2 py-1.5 text-xs ${inputCls}`}
                      >
                        <option value={1}>1 час</option>
                        <option value={24}>24 часа</option>
                        <option value={168}>7 дней</option>
                        <option value={0}>Снять мут</option>
                      </select>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!muteTarget.trim()) return;
                          const r = await fetch(`${API_BASE}/api/chats/mute`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              token,
                              chat_id: chat.id,
                              username: muteTarget.trim(),
                              duration_sec: String(muteHours * 3600),
                            }),
                          });
                          const d = await r.json();
                          if (d.error) toast.error(d.message);
                          else {
                            toast.success(muteHours > 0 ? `@${d.username} в муте на ${muteHours} ч.` : `Мут снят с @${d.username}`);
                            setMuteTarget('');
                          }
                        }}
                        className="rounded-xl bg-amber-500/20 px-2.5 py-1.5 text-xs font-medium text-amber-300"
                      >
                        OK
                      </button>
                    </div>
                  </div>

                  {/* Anti-Spam & Auto-Moderation */}
                  <div className="mt-3.5 space-y-2 border-t border-white/10 pt-3">
                    <div className="text-xs font-semibold">Антиспам и автомодерация</div>
                    <input
                      type="text"
                      value={antispam.stop_words}
                      onChange={(e) => setAntispam((prev) => ({ ...prev, stop_words: e.target.value }))}
                      placeholder="Стоп-слова через запятую (казино, спам, скам...)"
                      className={`w-full rounded-xl border px-2.5 py-1.5 text-xs ${inputCls}`}
                    />
                    <label className="flex items-center justify-between text-[11px]">
                      <span>Запрет ссылок новичкам (&lt;3 сообщ.)</span>
                      <input
                        type="checkbox"
                        checked={antispam.newcomer_no_links}
                        onChange={(e) => setAntispam((prev) => ({ ...prev, newcomer_no_links: e.target.checked }))}
                      />
                    </label>
                    <label className="flex items-center justify-between text-[11px]">
                      <span>Запрет медиа/файлов новичкам</span>
                      <input
                        type="checkbox"
                        checked={antispam.newcomer_no_media}
                        onChange={(e) => setAntispam((prev) => ({ ...prev, newcomer_no_media: e.target.checked }))}
                      />
                    </label>
                    <label className="flex items-center justify-between text-[11px]">
                      <span>Капча-кнопка «Я не бот» при входе</span>
                      <input
                        type="checkbox"
                        checked={antispam.captcha_required}
                        onChange={(e) => setAntispam((prev) => ({ ...prev, captcha_required: e.target.checked }))}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={async () => {
                        const payloadJson = JSON.stringify({
                          stop_words: antispam.stop_words.trim(),
                          newcomer_no_links: antispam.newcomer_no_links ? 'true' : 'false',
                          newcomer_no_media: antispam.newcomer_no_media ? 'true' : 'false',
                          captcha_required: antispam.captcha_required ? 'true' : 'false',
                        });
                        const r = await fetch(`${API_BASE}/api/chats/antispam`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ token, chat_id: chat.id, antispam_json: payloadJson }),
                        });
                        const d = await r.json();
                        if (d.error) toast.error(d.message);
                        else {
                          onUpdated({ ...chat, antispam_json: payloadJson });
                          toast.success('Правила антиспама сохранены');
                        }
                      }}
                      className="w-full rounded-xl bg-[#0077FF]/20 py-1.5 text-xs font-semibold text-[#4F9EFF] hover:bg-[#0077FF]/30"
                    >
                      Сохранить антиспам
                    </button>
                  </div>

                  {/* Recent Actions Audit Log */}
                  {auditLogs.length > 0 && (
                    <div className="mt-3.5 space-y-1.5 border-t border-white/10 pt-3">
                      <div className="text-xs font-semibold">Журнал действий админов (Recent Actions)</div>
                      <div className="max-h-32 space-y-1 overflow-y-auto text-[11px]">
                        {auditLogs.slice(0, 12).map((a) => (
                          <div key={a.id} className="rounded-lg bg-white/[0.04] px-2 py-1">
                            <span className="font-semibold text-[#4F9EFF]">@{a.actor}</span> · {a.action}
                            {a.target ? ` (@${a.target})` : ''} {a.details ? `— ${a.details}` : ''}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {tab === 'info' && !isSaved && (
            <div className="mt-3 space-y-2.5 rounded-2xl border border-white/[0.08] bg-black/15 p-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Clock className="h-3.5 w-3.5 text-[#4F9EFF]" />
                  <span>Автоудаление сообщений</span>
                </span>
                <select
                  value={ttlSec}
                  onChange={async (e) => {
                    const sec = Number(e.target.value);
                    setTtlSec(sec);
                    await fetch(`${API_BASE}/api/chats/ttl`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ token, chat_id: chat.id, ttl_seconds: String(sec) }),
                    });
                    onUpdated({ ...chat, ttl_seconds: String(sec) });
                    toast.success(sec > 0 ? 'Таймер автоудаления обновлён' : 'Автоудаление выключено');
                  }}
                  className={`rounded-lg border px-2 py-1 text-xs ${inputCls}`}
                >
                  <option value={0}>Выкл</option>
                  <option value={60}>1 мин (секрет)</option>
                  <option value={86400}>24 часа</option>
                  <option value={604800}>7 дней</option>
                  <option value={2592000}>30 дней</option>
                </select>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1 text-[11px]">
                <button
                  type="button"
                  onClick={async () => {
                    const nextArch = !(chat.archived === 't' || chat.archived === 'true');
                    await fetch(`${API_BASE}/api/chats/archive`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ token, chat_id: chat.id, archived: nextArch ? 'true' : 'false' }),
                    });
                    onUpdated({ ...chat, archived: nextArch ? 'true' : 'false' });
                    toast.success(nextArch ? 'Чат перенесён в Архив' : 'Чат возвращён из Архива');
                  }}
                  className="rounded-lg bg-white/[0.07] px-2.5 py-1.5 hover:bg-white/[0.12]"
                >
                  {chat.archived === 't' || chat.archived === 'true' ? 'Разархивировать' : 'В архив'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`${API_BASE}/api/chats/mark-unread`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ token, chat_id: chat.id, unread: 'true' }),
                    });
                    onUpdated({ ...chat, marked_unread: 'true' });
                    toast.info('Помечено как непрочитанное');
                  }}
                  className="rounded-lg bg-white/[0.07] px-2.5 py-1.5 hover:bg-white/[0.12]"
                >
                  Пометить непрочитанным
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`${API_BASE}/api/chats/clear-history`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ token, chat_id: chat.id }),
                    });
                    toast.success('История сообщений очищена');
                  }}
                  className="rounded-lg bg-red-500/15 px-2.5 py-1.5 text-red-400 hover:bg-red-500/25"
                >
                  Очистить историю
                </button>
              </div>
            </div>
          )}

          {tab === 'info' && isGroup && isGlobalAdmin && (
            <div className="mt-3 rounded-2xl border border-red-500/35 bg-red-500/10 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-red-400">
                <Ban className="h-4 w-4" />
                <span>Модерация администратора Vondic</span>
              </div>
              <p className="mt-1 text-[11px] opacity-80">
                Заблокирует эту группу навсегда: название станет «Удаленный аккаунт», вся переписка будет удалена, а вход в группу будет закрыт для всех участников.
              </p>
              <button
                type="button"
                disabled={banningGroup}
                onClick={async () => {
                  const ok = window.confirm(
                    `Заблокировать группу «${chat.title}»?\n\nВся переписка будет удалена, группа станет «Удаленный аккаунт» и вход в неё будет закрыт.`
                  );
                  if (!ok) return;
                  setBanningGroup(true);
                  try {
                    const res = await fetch(`${API_BASE}/api/admin/ban`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        token,
                        target_type: 'group',
                        target_id: chat.id,
                        reason: 'Заблокировано администратором из инфо группы',
                      }),
                    });
                    const d = await res.json();
                    if (d.error) {
                      toast.error(d.message || 'Не удалось заблокировать группу');
                    } else {
                      toast.success('Группа заблокирована и переведена в «Удаленный аккаунт»');
                      onAdminBannedGroup?.(chat.id);
                      onClose();
                    }
                  } finally {
                    setBanningGroup(false);
                  }
                }}
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
              >
                {banningGroup ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Ban className="h-3.5 w-3.5" />}
                <span>Заблокировать группу (Удаленный аккаунт)</span>
              </button>
            </div>
          )}

          {tab === 'info' && isSecret && safetyFp && (
            <div className="mt-4 rounded-2xl border border-[#10B981]/30 bg-[#10B981]/10 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#34D399]">
                <Lock className="h-3.5 w-3.5" />
                <span>Сверка ключей E2EE (Double Ratchet)</span>
              </div>
              <p className="mt-1 text-[11px] opacity-80">
                Сравните 4 эмодзи или QR-код с собеседником. Совпадение гарантирует отсутствие MITM-перехвата:
              </p>
              <div className="mt-2.5 flex items-center gap-3">
                <img src={safetyFp.qrSvg} alt="E2EE QR" className="h-20 w-20 rounded-xl bg-white p-1" />
                <div className="space-y-1.5">
                  <div className="text-2xl tracking-widest">{safetyFp.emojis.join(' ')}</div>
                  <div className="font-mono text-[10px] opacity-80">{safetyFp.hexBlocks.join(' ')}</div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Save Bar */}
        <div className="flex items-center justify-end gap-2 border-t border-white/[0.07] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className={`rounded-xl px-4 py-2 text-xs font-medium ${mutedTxt} hover:bg-white/[0.06]`}
          >
            Отмена
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            style={{ backgroundColor: previewAccent }}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-semibold text-white"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>Сохранить</span>
          </button>
        </div>
      </div>
    </div>
  );
}
