import { useState, useRef, FormEvent, ChangeEvent } from 'react';
import { X, Users, ImagePlus, Loader2, Check } from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE, resolveMediaUrl } from '../lib/config';
import type { EditableChat } from './ChatSettingsModal';

interface CreateGroupModalProps {
  token: string;
  myUsername: string;
  friendNames: string[];
  dark: boolean;
  accentColor: string;
  onClose: () => void;
  onCreated: (chat: EditableChat) => void;
}

export function CreateGroupModal({
  token,
  friendNames,
  dark,
  accentColor,
  onClose,
  onCreated,
}: CreateGroupModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [extraUsers, setExtraUsers] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const surface = dark
    ? 'border-[#262932] bg-[#17191E] text-[#E1E3E6]'
    : 'border-[#DCE1E6] bg-white text-[#111317]';
  const inputCls = dark
    ? 'border-white/[0.08] bg-[#0E1117] text-white placeholder-[#6D7686]'
    : 'border-[#DCE1E6] bg-[#F2F4F7] text-black placeholder-[#6B7685]';
  const mutedTxt = dark ? 'text-[#7C8594]' : 'text-[#6B7685]';

  function toggleFriend(name: string) {
    setSelectedFriends((prev) =>
      prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]
    );
  }

  async function handleAvatarUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) {
      toast.error('Поддерживаются только PNG/JPG/WEBP/GIF');
      return;
    }
    setUploading(true);
    try {
      const res = await fetch(`${API_BASE}/api/media/upload?ext=${encodeURIComponent(ext)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: file,
      });
      const d = await res.json();
      if (d.url) setAvatarUrl(d.url);
      else toast.error(d.message || 'Ошибка загрузки');
    } catch {
      toast.error('Не удалось загрузить фото');
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      const manual = extraUsers
        .split(',')
        .map((s) => s.replace('@', '').trim())
        .filter(Boolean);
      const allMembers = Array.from(new Set([...selectedFriends, ...manual])).join(',');

      const res = await fetch(`${API_BASE}/api/chats`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          title: title.trim(),
          description: description.trim(),
          avatar_url: avatarUrl.trim(),
          is_group: 'true',
          members: allMembers,
        }),
      });
      const data = await res.json();
      if (data.error) {
        toast.error(data.message || 'Не удалось создать группу');
      } else if (data.id) {
        toast.success(`Группа «${data.title}» создана`);
        onCreated(data);
        onClose();
      }
    } catch {
      toast.error('Ошибка сети при создании группы');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[86vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border shadow-2xl ${surface}`}
      >
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div
              style={{ backgroundColor: accentColor }}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-white"
            >
              <Users className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">Новая группа</h3>
              <p className={`text-[11px] ${mutedTxt}`}>Название, фото и участники</p>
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

        <div className="min-h-0 flex-1 overflow-y-auto p-5 space-y-4">
          <div className="flex items-center gap-3.5">
            <input ref={fileRef} type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              title="Загрузить аватарку группы"
              className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/15 bg-white/[0.05] text-[#4F9EFF] hover:bg-white/[0.1]"
            >
              {avatarUrl ? (
                <img src={resolveMediaUrl(avatarUrl)} alt="Аватар" className="h-full w-full object-cover" />
              ) : uploading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <ImagePlus className="h-5 w-5" />
              )}
            </button>
            <input
              type="text"
              autoFocus
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Название группы (например: Команда продукта)"
              className={`flex-1 rounded-xl border px-3.5 py-2.5 text-sm focus:border-[#0077FF] focus:outline-none ${inputCls}`}
            />
          </div>

          <div>
            <label className={`mb-1.5 block text-xs font-medium ${mutedTxt}`}>Описание (необязательно)</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="О чём эта группа..."
              className={`w-full rounded-xl border px-3.5 py-2 text-xs focus:border-[#0077FF] focus:outline-none ${inputCls}`}
            />
          </div>

          {friendNames.length > 0 && (
            <div>
              <div className={`mb-2 text-xs font-medium ${mutedTxt}`}>
                Выберите друзей ({selectedFriends.length} выбрано)
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                {friendNames.map((fname) => {
                  const checked = selectedFriends.includes(fname);
                  return (
                    <button
                      key={fname}
                      type="button"
                      onClick={() => toggleFriend(fname)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs transition-colors ${
                        checked
                          ? 'border-[#0077FF]/50 bg-[#0077FF]/15 text-white'
                          : 'border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.05]'
                      }`}
                    >
                      <span className="font-medium">@{fname}</span>
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                          checked ? 'border-[#0077FF] bg-[#0077FF] text-white' : 'border-white/20'
                        }`}
                      >
                        {checked && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className={`mb-1.5 block text-xs font-medium ${mutedTxt}`}>
              Или введите @username участников через запятую
            </label>
            <input
              type="text"
              value={extraUsers}
              onChange={(e) => setExtraUsers(e.target.value)}
              placeholder="@alex, @marina"
              className={`w-full rounded-xl border px-3.5 py-2 text-xs focus:border-[#0077FF] focus:outline-none ${inputCls}`}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-white/[0.07] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className={`rounded-xl px-4 py-2 text-xs font-medium ${mutedTxt} hover:bg-white/[0.06]`}
          >
            Отмена
          </button>
          <button
            type="submit"
            disabled={submitting}
            style={{ backgroundColor: accentColor }}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-semibold text-white"
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>Создать группу</span>
          </button>
        </div>
      </form>
    </div>
  );
}
