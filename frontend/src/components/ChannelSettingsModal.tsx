import { useRef, useState, FormEvent, ChangeEvent } from 'react';
import { X, Upload, Trash2, Loader2, Hash, Check, AlertTriangle, Lock, Globe } from 'lucide-react';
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
  onClose,
  onUpdated,
  onDeleted,
}: {
  channel: EditableChannel;
  myUsername: string;
  token: string;
  dark: boolean;
  accentColor: string;
  onClose: () => void;
  onUpdated: (updated: EditableChannel) => void;
  onDeleted: (slug: string) => void;
}) {
  const isOwner = !channel.owner || channel.owner === myUsername;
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
  const fileRef = useRef<HTMLInputElement | null>(null);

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
        <div className="mb-4 flex items-center justify-between">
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
