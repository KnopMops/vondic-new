import { useEffect, useState } from 'react';
import {
  X,
  Copy,
  Check,
  MessageCircle,
  Phone,
  Video,
  UserPlus,
  Bot as BotIcon,
  ShieldCheck,
  Loader2,
  Calendar,
  Settings,
  Terminal,
} from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE } from '../lib/config';
import { useSecureMedia } from '../lib/mediaLoader';
import { VondicLogo } from './VondicLogo';

export interface PublicUserProfile {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_url: string;
  created_at?: string;
  is_bot?: string;
  is_system?: string;
  bot_owner?: string;
  bot_commands?: string;
  hide_online?: string;
}

function ProfileAvatar({
  url,
  alt,
  isVondicSystem,
  isBot,
  accentColor,
}: {
  url: string;
  alt: string;
  isVondicSystem: boolean;
  isBot: boolean;
  accentColor: string;
}) {
  const isStaticLocal = url.startsWith('/logo') || url.startsWith('/icon');
  const secured = useSecureMedia(isStaticLocal ? '' : url);
  const src = isStaticLocal ? url : secured;

  if (isVondicSystem) {
    return (
      <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full shadow-lg ring-4 ring-[#0088CC]/20">
        <VondicLogo size={80} />
      </div>
    );
  }
  if (src) {
    return (
      <img
        src={src}
        alt={alt}
        className="h-20 w-20 rounded-full object-cover shadow-lg ring-4 ring-white/10"
      />
    );
  }
  return (
    <div
      style={{ backgroundColor: isBot ? '#2AABEE' : accentColor }}
      className="flex h-20 w-20 items-center justify-center rounded-full text-2xl font-bold text-white shadow-lg ring-4 ring-white/10"
    >
      {isBot ? <BotIcon className="h-9 w-9" /> : alt[0]?.toUpperCase()}
    </div>
  );
}

export function UserProfileModal({
  username,
  myUsername,
  token,
  dark,
  accentColor,
  isOnline,
  lastSeenMs,
  isFriend,
  onClose,
  onMessage,
  onCall,
  onAddFriend,
  onOpenSettings,
  onOpenUser,
}: {
  username: string;
  myUsername: string;
  token: string;
  dark: boolean;
  accentColor: string;
  isOnline: boolean;
  lastSeenMs?: number;
  isFriend: boolean;
  onClose: () => void;
  onMessage: (username: string) => void;
  onCall?: (username: string, withVideo: boolean) => void;
  onAddFriend?: (username: string) => void;
  onOpenSettings?: () => void;
  onOpenUser?: (username: string) => void;
}) {
  const [profile, setProfile] = useState<PublicUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`${API_BASE}/api/users/${encodeURIComponent(username)}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) {
          if (d && !d.error) setProfile(d);
          else setProfile(null);
        }
      })
      .catch(() => {
        if (!cancelled) setProfile(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [username, token]);

  const surface = dark
    ? 'bg-[#17212B] border-[#232E3C] text-[#F5F7FA]'
    : 'bg-white border-[#EAECEF] text-[#222222]';
  const card = dark ? 'bg-[#202B36] border-[#2B3947]' : 'bg-[#F5F7FA] border-[#EAECEF]';
  const muted = dark ? 'text-[#7F91A4]' : 'text-[#8C95A2]';
  const brand = dark ? 'text-[#2AABEE]' : 'text-[#0088CC]';

  const isMe = username.toLowerCase() === myUsername.toLowerCase();
  const isVondicSystem = username.toLowerCase() === 'vondic';
  const isSystem = profile?.is_system === 'true' || isVondicSystem || username.toLowerCase() === 'botfather';
  const isBot =
    profile?.is_bot === 'true' ||
    isSystem ||
    username.toLowerCase().endsWith('_bot') ||
    username.toLowerCase().endsWith('bot');

  const displayName = profile?.display_name || (isVondicSystem ? 'Вондик' : username);

  function copyUsername() {
    navigator.clipboard?.writeText(`@${username}`);
    setCopied(true);
    toast.success(`@${username} скопирован`);
    setTimeout(() => setCopied(false), 1600);
  }

  const createdDate =
    profile?.created_at && Number(profile.created_at) > 1000
      ? new Date(Number(profile.created_at)).toLocaleDateString('ru-RU', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })
      : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-sm overflow-hidden rounded-3xl border shadow-2xl ${surface}`}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <span className={`text-xs font-semibold uppercase tracking-wider ${muted}`}>
            {isSystem ? 'Системный аккаунт' : isBot ? 'Профиль бота' : 'Профиль'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className={`btn-tactile rounded-full p-1.5 ${muted} ${dark ? 'hover:bg-white/10 hover:text-white' : 'hover:bg-black/5 hover:text-black'}`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <div className={`flex flex-col items-center justify-center gap-2 py-14 text-xs ${muted}`}>
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>Загрузка профиля…</span>
          </div>
        ) : !profile ? (
          <div className={`px-6 py-12 text-center text-sm ${muted}`}>
            Пользователь @{username} не найден
          </div>
        ) : (
          <div className="px-5 pb-5">
            {/* Avatar + Name + Online */}
            <div className="flex flex-col items-center text-center">
              <ProfileAvatar
                url={profile.avatar_url || ''}
                alt={displayName}
                isVondicSystem={isVondicSystem}
                isBot={isBot}
                accentColor={accentColor}
              />
              <div className="mt-3 flex items-center justify-center gap-1.5">
                <h3 className="text-lg font-bold tracking-tight">{displayName}</h3>
                {isSystem ? (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-[#0088CC]/20 px-2 py-0.5 text-[10px] font-bold text-[#2AABEE]">
                    <ShieldCheck className="h-3 w-3" />
                    СИСТЕМА
                  </span>
                ) : isBot ? (
                  <span className="rounded-full bg-[#2AABEE]/20 px-2 py-0.5 text-[10px] font-bold text-[#2AABEE]">
                    BOT
                  </span>
                ) : null}
              </div>
              <div className={`mt-0.5 text-xs ${isOnline && !isBot && profile.hide_online !== 'true' ? 'text-[#22A06B] font-medium' : muted}`}>
                {isSystem
                  ? 'Официальные уведомления Vondic'
                  : isBot
                    ? 'бот'
                    : profile.hide_online === 'true'
                      ? 'Был(а) недавно'
                      : isOnline
                        ? 'В сети'
                        : lastSeenMs
                          ? `Был(а) в сети в ${new Date(lastSeenMs).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`
                          : 'Не в сети'}
              </div>
            </div>

            {/* Info cards */}
            <div className="mt-4 space-y-2.5">
              {/* Username */}
              <div className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 ${card}`}>
                <div className="min-w-0">
                  <div className={`text-[10px] font-medium uppercase tracking-wide ${muted}`}>Имя пользователя</div>
                  <div className={`truncate text-sm font-semibold ${brand}`}>@{profile.username}</div>
                </div>
                <button
                  type="button"
                  onClick={copyUsername}
                  title="Копировать @username"
                  className={`btn-tactile flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${muted} ${dark ? 'hover:bg-white/10 hover:text-white' : 'hover:bg-black/5 hover:text-black'}`}
                >
                  {copied ? <Check className="h-4 w-4 text-[#22A06B]" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>

              {/* Bio / Description */}
              <div className={`rounded-2xl border px-3.5 py-2.5 ${card}`}>
                <div className={`text-[10px] font-medium uppercase tracking-wide ${muted}`}>
                  {isBot ? 'Описание' : 'О себе'}
                </div>
                <div className="mt-0.5 whitespace-pre-wrap text-xs leading-relaxed">
                  {profile.bio ? profile.bio : <span className={muted}>Информация не заполнена</span>}
                </div>
              </div>

              {/* Bot commands if configured via BotFather /mod */}
              {isBot && profile.bot_commands && (
                <div className={`rounded-2xl border px-3.5 py-2.5 ${card}`}>
                  <div className={`flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide ${muted}`}>
                    <Terminal className="h-3 w-3" />
                    <span>Команды бота</span>
                  </div>
                  <div className="mt-1 whitespace-pre-wrap font-mono text-[11px] leading-relaxed">
                    {profile.bot_commands}
                  </div>
                </div>
              )}

              {/* Owner or join date */}
              {(profile.bot_owner || createdDate) && (
                <div className={`flex items-center justify-between px-1 text-[11px] ${muted}`}>
                  {profile.bot_owner ? (
                    <button
                      type="button"
                      onClick={() => onOpenUser && onOpenUser(profile.bot_owner!)}
                      className={`hover:underline ${brand}`}
                    >
                      Создатель: @{profile.bot_owner}
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      <span>В Vondic с {createdDate}</span>
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Action buttons */}
            <div className="mt-5 flex flex-wrap gap-2">
              {isMe ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSettings?.();
                  }}
                  style={{ backgroundColor: accentColor }}
                  className="btn-tactile flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-semibold text-white"
                >
                  <Settings className="h-4 w-4" />
                  <span>Редактировать профиль</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onMessage(profile.username);
                    }}
                    style={{ backgroundColor: accentColor }}
                    className="btn-tactile flex flex-1 items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-semibold text-white"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Написать</span>
                  </button>
                  {!isBot && onCall && (
                    <>
                      <button
                        type="button"
                        title="Голосовой звонок"
                        onClick={() => {
                          onClose();
                          onCall(profile.username, false);
                        }}
                        className="btn-tactile flex h-10 w-10 items-center justify-center rounded-2xl bg-[#22A06B]/15 text-[#22A06B] hover:bg-[#22A06B] hover:text-white"
                      >
                        <Phone className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        title="Видеозвонок"
                        onClick={() => {
                          onClose();
                          onCall(profile.username, true);
                        }}
                        className="btn-tactile flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0088CC]/15 text-[#2AABEE] hover:bg-[#0088CC] hover:text-white"
                      >
                        <Video className="h-4 w-4" />
                      </button>
                    </>
                  )}
                  {!isBot && !isFriend && onAddFriend && (
                    <button
                      type="button"
                      onClick={() => onAddFriend(profile.username)}
                      className={`btn-tactile flex w-full items-center justify-center gap-1.5 rounded-2xl border py-2 text-xs font-medium ${card}`}
                    >
                      <UserPlus className="h-3.5 w-3.5 text-[#22A06B]" />
                      <span>Добавить в контакты</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
