import { useEffect, useRef, useState, FormEvent, ChangeEvent } from 'react';
import { X, Upload, Trash2, Loader2, Hash, Check, AlertTriangle, Lock, Globe, BarChart3, Clock, Bot, Send, Ban } from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE } from '../lib/config';
import { useSecureMedia } from '../lib/mediaLoader';
import { compressImageToWebp } from '../lib/mediaCompress';

export interface EditableChannel {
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

function SecureChannelPreview({ url, alt }: { url: string; alt: string }) {
  const src = useSecureMedia(url);
  if (!src) return null;
  return <img src={src} alt={alt} className="h-full w-full object-cover" />;
}

export function ChannelSettingsModal({
  channel,
  myUsername,
  token,
  dark,
  accentColor,
  isGlobalAdmin = false,
  onClose,
  onUpdated,
  onDeleted,
  onAdminBannedChannel,
}: {
  channel: EditableChannel;
  myUsername: string;
  token: string;
  dark: boolean;
  accentColor: string;
  isGlobalAdmin?: boolean;
  onClose: () => void;
  onUpdated: (updated: EditableChannel) => void;
  onDeleted: (slug: string) => void;
  onAdminBannedChannel?: (slug: string) => void;
}) {
  const isOwner = !channel.owner || channel.owner === myUsername;
  const [banningChannel, setBanningChannel] = useState(false);
  const [title, setTitle] = useState(channel.title || '');
  const [description, setDescription] = useState(channel.description || '');
  const [avatarUrl, setAvatarUrl] = useState(channel.avatar_url || '');
  const [isPrivate, setIsPrivate] = useState(
    channel.is_private === 't' || channel.is_private === 'true'
  );
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [modalTab, setModalTab] = useState<'settings' | 'analytics' | 'scheduled'>('settings');
  const [analytics, setAnalytics] = useState<{
    subscribers: number;
    total_posts: number;
    scheduled_posts: number;
    total_views: number;
    total_reactions: number;
    total_comments: number;
    er_percent: number;
    daily: Array<{ day_key: string; views: string; new_subs: string; unsubs: string; reactions: string; comments: string }>;
  } | null>(null);
  const [scheduledPosts, setScheduledPosts] = useState<Array<{ id: string; text: string; scheduled_at: string }>>([]);
  const [botUsername, setBotUsername] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOwner) return;
    if (modalTab === 'analytics') {
      fetch(`${API_BASE}/api/channels/analytics`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, slug: channel.slug }),
      })
        .then((r) => r.json())
        .then((d) => {
          if (!d.error) setAnalytics(d);
        })
        .catch(() => {});
    }
    if (modalTab === 'scheduled') {
      fetch(`${API_BASE}/api/channels/posts/scheduled`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, slug: channel.slug }),
      })
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d)) setScheduledPosts(d);
        })
        .catch(() => {});
    }
  }, [modalTab, isOwner, channel.slug, token]);

  const surface = dark ? 'bg-[#17212B] border-[#232E3C] text-[#F5F7FA]' : 'bg-white border-[#EAECEF] text-[#222222]';
  const inputCls = dark
    ? 'bg-[#242F3D] border-[#2E3C4E] text-[#F5F7FA] placeholder-[#7F91A4]'
    : 'bg-[#F4F6F9] border-[#EAECEF] text-[#222222] placeholder-[#8C95A2]';
  const muted = dark ? 'text-[#7F91A4]' : 'text-[#8C95A2]';
  const divider = dark ? 'border-[#232E3C]' : 'border-[#EAECEF]';

  async function handleAvatarUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const { blob: webpBlob } = await compressImageToWebp(file, 512, 0.85);
      const res = await fetch(`${API_BASE}/api/media/upload?ext=webp`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'image/webp',
        },
        body: webpBlob,
      });
      const d = await res.json();
      if (d.error || !d.url) {
        toast.error(d.message || 'Не удалось загрузить аватарку');
      } else {
        setAvatarUrl(d.url);
        toast.success('Аватарка загружена — нажмите «Сохранить»');
      }
    } catch {
      toast.error('Ошибка при загрузке изображения');
    } finally {
      setUploading(false);
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!isOwner || !title.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE}/api/channels/update`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          slug: channel.slug,
          title: title.trim(),
          description: description.trim(),
          avatar_url: avatarUrl.trim(),
          is_private: isPrivate ? 'true' : 'false',
        }),
      });
      const d = await res.json();
      if (d.error) {
        toast.error(d.message || 'Не удалось сохранить настройки канала');
      } else {
        onUpdated({
          ...channel,
          title: d.title || title.trim(),
          description: d.description ?? description.trim(),
          avatar_url: d.avatar_url ?? avatarUrl.trim(),
          is_private: d.is_private ?? (isPrivate ? 'true' : 'false'),
        });
        toast.success('Настройки канала сохранены');
        onClose();
      }
    } catch {
      toast.error('Ошибка сети');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!isOwner) return;
    setDeleting(true);
    try {
      const res = await fetch(`${API_BASE}/api/channels`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, slug: channel.slug }),
      });
      const d = await res.json();
      if (d.error) {
        toast.error(d.message || 'Не удалось удалить канал');
      } else {
        toast.success(`Канал «${channel.title}» удалён`);
        onDeleted(channel.slug);
        onClose();
      }
    } catch {
      toast.error('Ошибка сети');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md rounded-2xl border p-5 shadow-2xl ${surface}`}
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold">
              {isOwner ? 'Настройки канала' : 'Информация о канале'}
            </h3>
            <p className={`text-[11px] ${muted}`}>
              @{channel.slug} · {channel.subscribers} подписчиков
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`rounded-full p-1.5 ${muted} ${dark ? 'hover:text-white' : 'hover:text-[#222222]'}`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isOwner && (
          <div className={`mb-4 flex gap-1 rounded-xl border p-1 text-xs ${divider}`}>
            {(
              [
                ['settings', Hash, 'Основное'],
                ['analytics', BarChart3, 'Аналитика'],
                ['scheduled', Clock, 'Отложенные'],
              ] as const
            ).map(([k, Icon, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setModalTab(k)}
                className={`flex flex-1 items-center justify-center gap-1 rounded-lg py-1.5 font-medium transition-colors ${
                  modalTab === k ? 'bg-[#0077FF]/20 text-[#4F9EFF]' : muted
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        )}

        {modalTab === 'analytics' && isOwner && (
          <div className="space-y-3">
            {!analytics ? (
              <div className={`py-8 text-center text-xs ${muted}`}>Загрузка статистики…</div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    ['Подписчики', analytics.subscribers],
                    ['Просмотры', analytics.total_views],
                    ['ER %', `${analytics.er_percent}%`],
                    ['Постов', analytics.total_posts],
                    ['Реакций', analytics.total_reactions],
                    ['Коммент.', analytics.total_comments],
                  ].map(([lbl, val]) => (
                    <div key={String(lbl)} className={`rounded-xl border p-2.5 text-center ${divider}`}>
                      <div className="text-base font-bold">{val}</div>
                      <div className={`text-[10px] ${muted}`}>{lbl}</div>
                    </div>
                  ))}
                </div>
                <div>
                  <div className={`mb-1.5 text-[11px] font-medium ${muted}`}>Активность за последние дни</div>
                  {analytics.daily && analytics.daily.length > 0 ? (
                    <div className="flex h-24 items-end gap-1.5 rounded-xl border border-white/10 bg-black/15 p-2.5">
                      {analytics.daily
                        .slice()
                        .reverse()
                        .map((d) => {
                          const v = Math.max(1, Number(d.views || 0) + Number(d.reactions || 0) + Number(d.comments || 0));
                          const h = Math.min(100, Math.max(12, v * 12));
                          return (
                            <div key={d.day_key} className="flex flex-1 flex-col items-center justify-end gap-1">
                              <div
                                style={{ height: `${h}%`, backgroundColor: accentColor }}
                                title={`Просмотры: ${d.views}, +подп: ${d.new_subs}, реакции: ${d.reactions}, коммент: ${d.comments}`}
                                className="w-full rounded-t-md opacity-85"
                              />
                            </div>
                          );
                        })}
                    </div>
                  ) : (
                    <div className={`text-xs ${muted}`}>Пока недостаточно данных по дням</div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {modalTab === 'scheduled' && isOwner && (
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {scheduledPosts.length === 0 ? (
              <div className={`py-8 text-center text-xs ${muted}`}>Нет отложенных постов</div>
            ) : (
              scheduledPosts.map((sp) => (
                <div key={sp.id} className={`rounded-xl border p-3 text-xs ${divider}`}>
                  <div className="line-clamp-2 font-medium">{sp.text}</div>
                  <div className="mt-2 flex items-center justify-between">
                    <span className={`text-[10px] ${muted}`}>
                      📅 {new Date(Number(sp.scheduled_at)).toLocaleString('ru-RU')}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch(`${API_BASE}/api/channels/posts/publish-now`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ token, post_id: sp.id }),
                        });
                        const d = await r.json();
                        if (!d.error) {
                          setScheduledPosts((prev) => prev.filter((x) => x.id !== sp.id));
                          toast.success('Пост опубликован!');
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0077FF] px-2.5 py-1 text-[10px] font-medium text-white"
                    >
                      <Send className="h-3 w-3" />
                      <span>Опубликовать</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {modalTab === 'settings' && (
        <form onSubmit={handleSave} className="space-y-4">
          {/* Avatar */}
          <div className="flex items-center gap-4">
            <div
              style={{ backgroundColor: accentColor }}
              className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full text-lg font-semibold text-white"
            >
              {avatarUrl ? (
                <SecureChannelPreview url={avatarUrl} alt={title || channel.title} />
              ) : (
                <Hash className="h-7 w-7" />
              )}
            </div>
            {isOwner ? (
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileRef.current?.click()}
                  className={`btn-tactile inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium ${
                    dark
                      ? 'border-[#2E3C4E] bg-[#1F2C39] text-[#F5F7FA] hover:border-[#2AABEE]'
                      : 'border-[#D8DDE3] bg-white text-[#222222] hover:border-[#0088CC] hover:text-[#0088CC]'
                  }`}
                >
                  {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                  <span>{uploading ? 'Загрузка…' : 'Загрузить фото'}</span>
                </button>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => setAvatarUrl('')}
                    className="rounded-full px-2.5 py-1.5 text-xs text-red-500 hover:bg-red-500/10"
                  >
                    Убрать
                  </button>
                )}
              </div>
            ) : (
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{channel.title}</div>
                {channel.owner && <div className={`text-xs ${muted}`}>Владелец: @{channel.owner}</div>}
              </div>
            )}
          </div>

          {/* Title */}
          <div>
            <label className={`mb-1 block text-xs font-medium ${muted}`}>Название канала</label>
            <input
              type="text"
              required
              disabled={!isOwner}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Название канала"
              className={`w-full rounded-xl border px-3.5 py-2 text-sm focus:outline-none disabled:opacity-70 ${inputCls}`}
            />
          </div>

          {/* Description */}
          <div>
            <label className={`mb-1 block text-xs font-medium ${muted}`}>Описание</label>
            <textarea
              rows={3}
              disabled={!isOwner}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={isOwner ? 'О чём этот канал…' : 'Описание не указано'}
              className={`w-full resize-none rounded-xl border px-3.5 py-2 text-sm focus:outline-none disabled:opacity-70 ${inputCls}`}
            />
          </div>

          {/* Public / Private channel toggle */}
          <div>
            <label className={`mb-1.5 block text-xs font-medium ${muted}`}>Тип канала</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!isOwner}
                onClick={() => setIsPrivate(false)}
                className={`btn-tactile flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors disabled:opacity-70 ${
                  !isPrivate
                    ? dark
                      ? 'border-[#2AABEE] bg-[#2AABEE]/15 text-[#2AABEE]'
                      : 'border-[#0088CC] bg-[#E8F6FE] text-[#0088CC]'
                    : inputCls
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                <span>Публичный</span>
              </button>
              <button
                type="button"
                disabled={!isOwner}
                onClick={() => setIsPrivate(true)}
                className={`btn-tactile flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors disabled:opacity-70 ${
                  isPrivate
                    ? dark
                      ? 'border-[#2AABEE] bg-[#2AABEE]/15 text-[#2AABEE]'
                      : 'border-[#0088CC] bg-[#E8F6FE] text-[#0088CC]'
                    : inputCls
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Приватный (заявки)</span>
              </button>
            </div>
            <p className={`mt-1 text-[11px] ${muted}`}>
              {isPrivate
                ? 'Новые подписчики подают заявку, которая приходит вам в системный бот Вондик.'
                : 'Любой пользователь может найти канал и сразу подписаться.'}
            </p>
          </div>

          {isOwner && (
            <button
              type="submit"
              disabled={saving || !title.trim()}
              style={{ backgroundColor: accentColor }}
              className="btn-tactile flex w-full items-center justify-center gap-1.5 rounded-full py-2.5 text-sm font-medium text-white disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              <span>{saving ? 'Сохранение…' : 'Сохранить изменения'}</span>
            </button>
          )}
        </form>
        )}

        {modalTab === 'settings' && isOwner && (
          <div className={`mt-4 border-t pt-3 ${divider}`}>
            <label className={`mb-1.5 flex items-center gap-1.5 text-xs font-medium ${muted}`}>
              <Bot className="h-3.5 w-3.5 text-[#4F9EFF]" />
              <span>Добавить бота в канал (для автопостинга)</span>
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={botUsername}
                onChange={(e) => setBotUsername(e.target.value)}
                placeholder="@my_news_bot"
                className={`flex-1 rounded-xl border px-3 py-1.5 text-xs ${inputCls}`}
              />
              <button
                type="button"
                onClick={async () => {
                  if (!botUsername.trim()) return;
                  const res = await fetch(`${API_BASE}/api/bots/add-to-channel`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ token, channel_slug: channel.slug, bot_username: botUsername.trim() }),
                  });
                  const d = await res.json();
                  if (d.error) toast.error(d.message);
                  else {
                    toast.success(`Бот @${d.bot_username} добавлен в канал!`);
                    setBotUsername('');
                  }
                }}
                className="rounded-xl bg-[#0077FF] px-3 py-1.5 text-xs font-medium text-white"
              >
                Добавить
              </button>
            </div>

            <div className="mt-3.5 border-t border-white/10 pt-3">
              <div className={`mb-1.5 text-xs font-medium ${muted}`}>
                Чат обсуждений канала: {channel.discussion_chat_id ? `привязан (${channel.discussion_chat_id})` : 'не привязан'}
              </div>
              <button
                type="button"
                onClick={async () => {
                  const res = await fetch(`${API_BASE}/api/channels/discussion`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ token, slug: channel.slug, auto_create: 'true' }),
                  });
                  const d = await res.json();
                  if (d.error) toast.error(d.message);
                  else {
                    onUpdated({ ...channel, discussion_chat_id: d.discussion_chat_id });
                    toast.success('Группа обсуждений создана и привязана к каналу!');
                  }
                }}
                className="w-full rounded-xl bg-[#10B981]/20 py-2 text-xs font-semibold text-[#34D399] hover:bg-[#10B981]/30"
              >
                {channel.discussion_chat_id ? 'Пересоздать группу обсуждений' : 'Создать и привязать чат обсуждений'}
              </button>
            </div>
          </div>
        )}

        {/* Global Admin Moderation: Ban Channel -> Удаленный аккаунт */}
        {isGlobalAdmin && (
          <div className="mt-4 rounded-2xl border border-red-500/35 bg-red-500/10 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-red-400">
              <Ban className="h-4 w-4" />
              <span>Модерация администратора Vondic</span>
            </div>
            <p className="mt-1 text-[11px] opacity-80">
              Заблокирует канал навсегда: название станет «Удаленный аккаунт», все посты и комментарии будут удалены, а вход в канал будет закрыт.
            </p>
            <button
              type="button"
              disabled={banningChannel}
              onClick={async () => {
                const ok = window.confirm(
                  `Заблокировать канал «${channel.title}» (@${channel.slug})?\n\nВсе посты будут удалены, канал станет «Удаленный аккаунт» и вход в него будет закрыт.`
                );
                if (!ok) return;
                setBanningChannel(true);
                try {
                  const res = await fetch(`${API_BASE}/api/admin/ban`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      token,
                      target_type: 'channel',
                      target_id: channel.slug,
                      reason: 'Заблокировано администратором из инфо канала',
                    }),
                  });
                  const d = await res.json();
                  if (d.error) {
                    toast.error(d.message || 'Не удалось заблокировать канал');
                  } else {
                    toast.success('Канал заблокирован → Удаленный аккаунт');
                    onAdminBannedChannel?.(channel.slug);
                    onClose();
                  }
                } finally {
                  setBanningChannel(false);
                }
              }}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
            >
              {banningChannel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Ban className="h-3.5 w-3.5" />}
              <span>Заблокировать канал (Удаленный аккаунт)</span>
            </button>
          </div>
        )}

        {/* Danger Zone: Delete Channel */}
        {isOwner && (
          <div className={`mt-5 border-t pt-4 ${divider}`}>
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="flex w-full items-center justify-center gap-1.5 rounded-full border border-red-500/30 py-2 text-xs font-medium text-red-500 transition-colors hover:bg-red-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Удалить канал</span>
              </button>
            ) : (
              <div className="space-y-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-red-500">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>Удалить «{channel.title}» и все его посты?</span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleDelete}
                    className="btn-tactile flex-1 rounded-full bg-red-500 py-1.5 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-50"
                  >
                    {deleting ? 'Удаление…' : 'Да, удалить навсегда'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium ${muted}`}
                  >
                    Отмена
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
