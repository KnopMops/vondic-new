import { ExternalLink, FileText, Image as ImageIcon, Link2, Mic, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { API_BASE } from '../lib/config';

export interface SharedMsgItem {
  id: string;
  author: string;
  text: string;
  ts?: number | string;
}

type TabKey = 'media' | 'files' | 'links' | 'voice';

export function SharedMediaModal({
  open,
  title,
  messages,
  dark = true,
  onClose,
}: {
  open: boolean;
  title: string;
  messages: SharedMsgItem[];
  dark?: boolean;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<TabKey>('media');

  const extracted = useMemo(() => {
    const media: { id: string; url: string; kind: 'image' | 'video'; author: string }[] = [];
    const files: { id: string; url: string; name: string; author: string }[] = [];
    const links: { id: string; url: string; author: string }[] = [];
    const voice: { id: string; url: string; author: string }[] = [];

    const tagRe = /\[(image|video|videonote|audio|document):([^|\]]+)(?:\|([^\]]*))?\]/gi;
    const urlRe = /https?:\/\/[^\s<>"')\]]+/gi;

    for (const m of messages) {
      const txt = m.text || '';
      let match: RegExpExecArray | null;
      tagRe.lastIndex = 0;
      while ((match = tagRe.exec(txt)) !== null) {
        const kind = match[1].toLowerCase();
        const rawUrl = match[2].trim();
        const fullUrl = rawUrl.startsWith('http') ? rawUrl : `${API_BASE}${rawUrl}`;
        const label = (match[3] || rawUrl.split('/').pop() || 'Файл').trim();
        if (kind === 'image') media.push({ id: `${m.id}-${media.length}`, url: fullUrl, kind: 'image', author: m.author });
        else if (kind === 'video') media.push({ id: `${m.id}-${media.length}`, url: fullUrl, kind: 'video', author: m.author });
        else if (kind === 'document') files.push({ id: `${m.id}-${files.length}`, url: fullUrl, name: label, author: m.author });
        else if (kind === 'audio' || kind === 'videonote') voice.push({ id: `${m.id}-${voice.length}`, url: fullUrl, author: m.author });
      }
      urlRe.lastIndex = 0;
      let um: RegExpExecArray | null;
      while ((um = urlRe.exec(txt)) !== null) {
        links.push({ id: `${m.id}-${links.length}`, url: um[0], author: m.author });
      }
    }
    return {
      media: media.reverse(),
      files: files.reverse(),
      links: links.reverse(),
      voice: voice.reverse(),
    };
  }, [messages]);

  if (!open) return null;

  const tabs: { key: TabKey; label: string; count: number; icon: typeof ImageIcon }[] = [
    { key: 'media', label: 'Медиа', count: extracted.media.length, icon: ImageIcon },
    { key: 'files', label: 'Файлы', count: extracted.files.length, icon: FileText },
    { key: 'links', label: 'Ссылки', count: extracted.links.length, icon: Link2 },
    { key: 'voice', label: 'Голосовые', count: extracted.voice.length, icon: Mic },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className={`flex max-h-[82vh] w-full max-w-lg flex-col rounded-2xl border shadow-2xl ${
          dark ? 'border-[#2E3C4E] bg-[#17212B] text-[#F5F7FA]' : 'border-[#EAECEF] bg-white text-[#222222]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`flex items-center justify-between border-b px-5 py-3.5 ${dark ? 'border-[#232E3C]' : 'border-[#EAECEF]'}`}>
          <div>
            <h3 className="text-sm font-semibold">Вложения чата</h3>
            <p className={`text-[11px] ${dark ? 'text-[#8B9EB0]' : 'text-[#666666]'}`}>{title}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-1 opacity-70 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className={`grid grid-cols-4 border-b text-xs ${dark ? 'border-[#232E3C]' : 'border-[#EAECEF]'}`}>
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`flex items-center justify-center gap-1 border-b-2 py-2.5 font-medium transition-colors ${
                tab === t.key
                  ? 'border-[#0088CC] text-[#2AABEE]'
                  : dark
                    ? 'border-transparent text-[#8B9EB0] hover:text-white'
                    : 'border-transparent text-[#666666] hover:text-[#222222]'
              }`}
            >
              <t.icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.label}</span>
              <span className="text-[10px] opacity-75">({t.count})</span>
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {tab === 'media' && (
            extracted.media.length === 0 ? (
              <p className="py-10 text-center text-xs opacity-60">В этом чате пока нет фото или видео</p>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {extracted.media.map((m) => (
                  <a
                    key={m.id}
                    href={m.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group relative aspect-square overflow-hidden rounded-xl bg-black/20"
                  >
                    {m.kind === 'image' ? (
                      <img src={m.url} alt="" className="h-full w-full object-cover transition-transform group-hover:scale-105" />
                    ) : (
                      <video src={m.url} className="h-full w-full object-cover" muted />
                    )}
                  </a>
                ))}
              </div>
            )
          )}

          {tab === 'files' && (
            extracted.files.length === 0 ? (
              <p className="py-10 text-center text-xs opacity-60">Документов и файлов пока нет</p>
            ) : (
              <div className="space-y-2">
                {extracted.files.map((f) => (
                  <a
                    key={f.id}
                    href={f.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs ${
                      dark ? 'border-[#232E3C] bg-[#0E1621]/60 hover:border-[#2AABEE]' : 'border-[#EAECEF] bg-[#F8FAFC] hover:border-[#0088CC]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <FileText className="h-4 w-4 shrink-0 text-[#0088CC]" />
                      <div className="min-w-0">
                        <div className="truncate font-medium">{f.name}</div>
                        <div className="text-[10px] opacity-60">@{f.author}</div>
                      </div>
                    </div>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-60" />
                  </a>
                ))}
              </div>
            )
          )}

          {tab === 'links' && (
            extracted.links.length === 0 ? (
              <p className="py-10 text-center text-xs opacity-60">Ссылок в переписке пока нет</p>
            ) : (
              <div className="space-y-2">
                {extracted.links.map((l) => (
                  <a
                    key={l.id}
                    href={l.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs ${
                      dark ? 'border-[#232E3C] bg-[#0E1621]/60 hover:border-[#2AABEE]' : 'border-[#EAECEF] bg-[#F8FAFC] hover:border-[#0088CC]'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="truncate font-medium text-[#2AABEE]">{l.url}</div>
                      <div className="text-[10px] opacity-60">@{l.author}</div>
                    </div>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-60" />
                  </a>
                ))}
              </div>
            )
          )}

          {tab === 'voice' && (
            extracted.voice.length === 0 ? (
              <p className="py-10 text-center text-xs opacity-60">Голосовых сообщений пока нет</p>
            ) : (
              <div className="space-y-2.5">
                {extracted.voice.map((v) => (
                  <div
                    key={v.id}
                    className={`rounded-xl border p-3 ${
                      dark ? 'border-[#232E3C] bg-[#0E1621]/60' : 'border-[#EAECEF] bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="mb-1.5 text-[11px] font-medium opacity-75">@{v.author}</div>
                    <audio controls src={v.url} className="h-8 w-full" />
                  </div>
                ))}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
