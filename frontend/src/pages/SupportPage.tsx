import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  LifeBuoy,
  Bot as BotIcon,
  ShieldCheck,
  Send,
  Sun,
  Moon,
  Plus,
  Globe,
  Unlock,
  Mail,
  KeyRound,
  CloudOff,
  Crown,
  CheckCircle2,
  XCircle,
  Loader2,
  AlertTriangle,
  MessageSquare,
  RefreshCw,
  UserCheck,
  Ban,
  Search,
  X,
  Users as UsersIcon,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { VondicLogo } from '../components/VondicLogo';
import { getActiveAccount } from '../lib/accounts';
import { API_BASE, WS_URL } from '../lib/config';

interface SupportTicket {
  id: string;
  username: string;
  guest_key: string;
  category: string;
  status: string;
  bot_step: string;
  ip: string;
  country: string;
  city: string;
  subject: string;
  created_at: string;
  updated_at: string;
}

interface SupportMessage {
  id: string;
  ticket_id: string;
  sender: string;
  sender_role: 'user' | 'bot' | 'admin' | 'system' | string;
  text: string;
  created_at: string;
}

interface TargetUserInfo {
  username: string;
  display_name: string;
  email: string;
  role: string;
  registration_ip: string;
  two_fa_enabled: string;
  two_fa_mode: string;
  has_cloud_password: string;
  ip_banned: string;
}

function getOrCreateGuestKey(): string {
  const k = 'vondic_support_guest_key';
  let val = localStorage.getItem(k) || '';
  if (!val) {
    val = `gk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(k, val);
  }
  return val;
}

function fmtShortTime(ts: string | number): string {
  const n = Number(ts);
  if (!n) return '';
  return new Date(n).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SupportPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const active = getActiveAccount();
  const [guestKey, setGuestKey] = useState<string>(() => getOrCreateGuestKey());
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    localStorage.getItem('vondic_theme') === 'light' ? 'light' : 'dark'
  );
  const dark = theme === 'dark';

  const [role, setRole] = useState<'admin' | 'user'>('user');
  const [adminMode, setAdminMode] = useState<'admin' | 'user'>('admin');
  const isAdminView = role === 'admin' && adminMode === 'admin';
  const [myIp, setMyIp] = useState('');
  const [myLocation, setMyLocation] = useState('');
  const [vpnWarning, setVpnWarning] = useState(false);
  const [ipBanned, setIpBanned] = useState(false);

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [filter, setFilter] = useState<'all' | 'open' | 'custom' | 'bot' | 'closed'>('all');
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const selectedTicketRef = useRef<SupportTicket | null>(null);
  useEffect(() => {
    selectedTicketRef.current = selectedTicket;
  }, [selectedTicket]);

  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [targetUser, setTargetUser] = useState<TargetUserInfo | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingChat, setLoadingChat] = useState(false);
  const [creating, setCreating] = useState(false);
  const [sending, setSending] = useState(false);

  // User new custom ticket form ("Я не нашёл своей причины")
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customUsername, setCustomUsername] = useState(active?.username || '');
  const [customMessage, setCustomMessage] = useState('');

  // Admin Search & Ban Modal (Users, Bots, Groups -> "Удаленный аккаунт")
  const [banModalOpen, setBanModalOpen] = useState(false);
  const [banQuery, setBanQuery] = useState('');
  const [banReason, setBanReason] = useState('');
  const [banSearching, setBanSearching] = useState(false);
  const [banResults, setBanResults] = useState<{
    users: Array<{ username: string; display_name: string; email: string; role: string; is_banned: string }>;
    bots: Array<{ username: string; display_name: string; owner: string; is_banned: string }>;
    groups: Array<{ id: string; title: string; public_slug: string; created_by: string; is_banned: string }>;
    channels: Array<{ slug: string; title: string; owner: string; subscribers: string; is_banned: string }>;
  }>({ users: [], bots: [], groups: [], channels: [] });

  async function runAdminSearch(q = banQuery) {
    if (!active?.token) return;
    setBanSearching(true);
    try {
      const res = await fetch(`${API_BASE}/api/admin/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: active.token, q: q.trim() }),
      });
      const d = await res.json();
      if (d.error) {
        toast.error(d.message || 'Ошибка поиска');
      } else {
        setBanResults({
          users: Array.isArray(d.users) ? d.users : [],
          bots: Array.isArray(d.bots) ? d.bots : [],
          groups: Array.isArray(d.groups) ? d.groups : [],
          channels: Array.isArray(d.channels) ? d.channels : [],
        });
      }
    } finally {
      setBanSearching(false);
    }
  }

  async function handleAdminBan(targetType: 'user' | 'bot' | 'group' | 'channel', targetId: string, label: string) {
    if (!active?.token) return;
    const ok = window.confirm(
      `Заблокировать ${label}?\n\nПереписка будет удалена, сущность станет «Удаленный аккаунт», и вход в чат будет закрыт.`
    );
    if (!ok) return;
    const res = await fetch(`${API_BASE}/api/admin/ban`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: active.token,
        target_type: targetType,
        target_id: targetId,
        reason: banReason.trim() || 'Заблокировано администратором',
      }),
    });
    const d = await res.json();
    if (d.error) {
      toast.error(d.message || 'Не удалось заблокировать');
    } else {
      toast.success(`${label} заблокирован → Удаленный аккаунт`);
      void runAdminSearch(banQuery);
    }
  }

  // Bot interactive recovery form fields inside ticket
  const [botUsername, setBotUsername] = useState(active?.username || '');
  const [botEmail, setBotEmail] = useState('');
  const [botCode, setBotCode] = useState('');
  const [botNewPass, setBotNewPass] = useState('');
  const [botNewCloudPass, setBotNewCloudPass] = useState('');
  const [botBusy, setBotBusy] = useState(false);

  // Chat reply input (for human chat / admin)
  const [replyText, setReplyText] = useState('');

  // Admin quick action inputs
  const [adminActionsOpen, setAdminActionsOpen] = useState(true);
  const [adminBindUser, setAdminBindUser] = useState('');
  const [adminEmailInput, setAdminEmailInput] = useState('');
  const [adminPassInput, setAdminPassInput] = useState('');
  const [adminBusy, setAdminBusy] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  function toggleTheme() {
    const next = dark ? 'light' : 'dark';
    setTheme(next);
    localStorage.setItem('vondic_theme', next);
  }

  async function loadTickets(keepSelection = true) {
    setLoadingList(true);
    try {
      const res = await fetch(`${API_BASE}/api/support/tickets/list`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: active?.token || '',
          guest_key: guestKey,
        }),
      });
      const d = await res.json();
      if (d && !d.error) {
        setRole(d.role === 'admin' ? 'admin' : 'user');
        setMyIp(d.ip || '');
        setMyLocation([d.city, d.country].filter(Boolean).join(', '));
        setVpnWarning(d.vpn_warning === 'true');
        setIpBanned(d.is_banned === 'true');
        const list: SupportTicket[] = Array.isArray(d.tickets) ? d.tickets : [];
        setTickets(list);
        if (keepSelection && selectedTicketRef.current) {
          const updated = list.find((t) => t.id === selectedTicketRef.current?.id);
          if (updated) setSelectedTicket(updated);
        }
      }
    } catch {
      // ignore
    } finally {
      setLoadingList(false);
    }
  }

  async function loadTicketDetails(ticketId: string) {
    setLoadingChat(true);
    try {
      const res = await fetch(`${API_BASE}/api/support/tickets/get`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: active?.token || '',
          guest_key: guestKey,
          ticket_id: ticketId,
        }),
      });
      const d = await res.json();
      if (d && !d.error) {
        if (d.ticket) setSelectedTicket(d.ticket);
        if (Array.isArray(d.messages)) setMessages(d.messages);
        setTargetUser(d.target_user || null);
        if (d.target_user?.email) setAdminEmailInput(d.target_user.email);
      }
    } catch {
      // ignore
    } finally {
      setLoadingChat(false);
    }
  }

  useEffect(() => {
    loadTickets(false);
  }, [active?.token, guestKey]);

  useEffect(() => {
    if (selectedTicket?.id) {
      loadTicketDetails(selectedTicket.id);
    } else {
      setMessages([]);
      setTargetUser(null);
    }
  }, [selectedTicket?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedTicket?.bot_step]);

  // Realtime WebSocket subscription for support tickets & messages
  useEffect(() => {
    const wsUser = active?.username || `guest_${guestKey.slice(0, 12)}`;
    const sep = WS_URL.includes('?') ? '&' : '?';
    let closed = false;
    let ws: WebSocket | null = null;
    let timer: number | null = null;

    const connect = () => {
      if (closed) return;
      try {
        ws = new WebSocket(`${WS_URL}${sep}user=${encodeURIComponent(wsUser)}`);
        ws.onmessage = (ev) => {
          try {
            const parsed = JSON.parse(ev.data);
            if (parsed.event === 'support.ticket_new' && parsed.data) {
              const nt: SupportTicket = parsed.data;
              setTickets((prev) => (prev.some((x) => x.id === nt.id) ? prev : [nt, ...prev]));
              if (role === 'admin') {
                toast.info(`Новая заявка в поддержку: ${nt.subject}`);
              }
            }
            if (parsed.event === 'support.ticket_updated' && parsed.data) {
              const ut: SupportTicket = parsed.data;
              setTickets((prev) => {
                const exists = prev.some((x) => x.id === ut.id);
                if (!exists) return prev;
                return [ut, ...prev.filter((x) => x.id !== ut.id)];
              });
              if (selectedTicketRef.current?.id === ut.id) {
                setSelectedTicket(ut);
              }
            }
            if (parsed.event === 'support.message_new' && parsed.data) {
              const nm: SupportMessage = parsed.data;
              if (selectedTicketRef.current?.id === nm.ticket_id) {
                setMessages((prev) => (prev.some((m) => m.id === nm.id) ? prev : [...prev, nm]));
              }
            }
          } catch {
            // ignore
          }
        };
        ws.onclose = () => {
          if (!closed) timer = window.setTimeout(connect, 3500);
        };
      } catch {
        if (!closed) timer = window.setTimeout(connect, 4500);
      }
    };
    connect();
    return () => {
      closed = true;
      if (timer) window.clearTimeout(timer);
      try {
        ws?.close();
      } catch {
        // ignore
      }
    };
  }, [active?.username, guestKey, role]);

  async function createTicket(category: 'recovery_vpn_ip' | 'custom', firstMsg = '') {
    setCreating(true);
    try {
      const res = await fetch(`${API_BASE}/api/support/tickets/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: active?.token || '',
          guest_key: guestKey,
          category,
          username: (active?.username || customUsername).replace('@', '').trim(),
          message: firstMsg.trim(),
        }),
      });
      const d = await res.json();
      if (d.error) {
        toast.error(d.message || 'Не удалось создать обращение');
        return;
      }
      if (d.guest_key && d.guest_key !== guestKey) {
        localStorage.setItem('vondic_support_guest_key', d.guest_key);
        setGuestKey(d.guest_key);
      }
      if (d.ticket?.id) {
        setTickets((prev) => [d.ticket, ...prev.filter((x) => x.id !== d.ticket.id)]);
        setSelectedTicket(d.ticket);
        setShowCustomForm(false);
        setCustomMessage('');
      }
    } catch {
      toast.error('Ошибка сети');
    } finally {
      setCreating(false);
    }
  }

  async function handleSendReply(e: FormEvent) {
    e.preventDefault();
    if (!selectedTicket || !replyText.trim() || sending) return;
    setSending(true);
    const txt = replyText.trim();
    setReplyText('');
    try {
      const res = await fetch(`${API_BASE}/api/support/tickets/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: active?.token || '',
          guest_key: guestKey,
          ticket_id: selectedTicket.id,
          text: txt,
        }),
      });
      const d = await res.json();
      if (d.error) {
        toast.error(d.message || 'Не удалось отправить сообщение');
        setReplyText(txt);
      } else if (d.id) {
        setMessages((prev) => (prev.some((m) => m.id === d.id) ? prev : [...prev, d]));
      }
    } catch {
      toast.error('Ошибка сети');
      setReplyText(txt);
    } finally {
      setSending(false);
    }
  }

  async function runBotStep(action: 'verify_identity' | 'verify_code' | 'complete_reset') {
    if (!selectedTicket || botBusy) return;
    setBotBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/support/bot/step`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: active?.token || '',
          guest_key: guestKey,
          ticket_id: selectedTicket.id,
          action,
          username: botUsername.replace('@', '').trim(),
          email: botEmail.trim(),
          code: botCode.trim(),
          new_password: botNewPass.trim(),
          new_cloud_password: botNewCloudPass.trim(),
        }),
      });
      const d = await res.json();
      if (d.error) {
        toast.error(d.message || 'Ошибка шага');
      } else {
        if (d.ticket) setSelectedTicket(d.ticket);
        if (action === 'verify_identity') toast.success('Код отправлен на вашу прошлую почту 2FA');
        if (action === 'verify_code') toast.success('Код подтверждён — задайте новый пароль');
        if (action === 'complete_reset') {
          toast.success('IP обновлён, 2FA и пароль восстановлены!');
          setIpBanned(false);
          setBotNewPass('');
          setBotNewCloudPass('');
        }
        await loadTicketDetails(selectedTicket.id);
      }
    } catch {
      toast.error('Ошибка сети');
    } finally {
      setBotBusy(false);
    }
  }

  async function runAdminAction(action: string, value = '', value2 = '') {
    if (!active || !selectedTicket || adminBusy) return;
    setAdminBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/support/admin/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: active.token,
          ticket_id: selectedTicket.id,
          action,
          value,
          value2,
        }),
      });
      const d = await res.json();
      if (d.error) {
        toast.error(d.message || 'Не удалось выполнить действие');
      } else {
        toast.success('Действие выполнено');
        if (action === 'bind_user') setAdminBindUser('');
        if (action === 'reset_password') setAdminPassInput('');
        await loadTicketDetails(selectedTicket.id);
        await loadTickets(true);
      }
    } catch {
      toast.error('Ошибка сети');
    } finally {
      setAdminBusy(false);
    }
  }

  const baseTickets = isAdminView
    ? tickets
    : tickets.filter(
        (t) =>
          (active?.username && t.username.toLowerCase() === active.username.toLowerCase()) ||
          (guestKey && t.guest_key === guestKey)
      );

  const filteredTickets = baseTickets.filter((t) => {
    if (!isAdminView) return true;
    if (filter === 'open') return t.status === 'open';
    if (filter === 'closed') return t.status === 'closed' || t.status === 'resolved';
    if (filter === 'custom') return t.category === 'custom';
    if (filter === 'bot') return t.category === 'recovery_vpn_ip';
    return true;
  });

  const openCount = baseTickets.filter((t) => t.status === 'open').length;

  const bgMain = dark ? 'bg-[#0E1621] text-[#F5F7FA]' : 'bg-[#F4F6F9] text-[#222222]';
  const surface = dark ? 'bg-[#17212B] border-[#232E3C]' : 'bg-white border-[#EAECEF]';
  const card = dark ? 'bg-[#1E2A37] border-[#2A394A]' : 'bg-[#F8FAFC] border-[#E2E8F0]';
  const inputCls = dark
    ? 'border-[#2E3C4E] bg-[#242F3D] text-[#F5F7FA] placeholder-[#7F91A4] focus:border-[#2AABEE]'
    : 'border-[#D8DDE3] bg-white text-[#222222] placeholder-[#9CA6B2] focus:border-[#0088CC]';
  const muted = dark ? 'text-[#8B9EB0]' : 'text-[#6B7685]';
  const brand = dark ? 'text-[#2AABEE]' : 'text-[#0088CC]';

  return (
    <div className={`app-dvh flex w-full flex-col overflow-hidden ${bgMain}`}>
      <Toaster theme={dark ? 'dark' : 'light'} position="top-center" />

      {/* Top Header */}
      <header className={`safe-top flex min-h-[56px] shrink-0 items-center justify-between gap-2 border-b px-3.5 py-2 sm:px-5 ${surface}`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => onNavigate(active ? '/web' : '/login')}
            className={`btn-tactile flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${muted} ${dark ? 'hover:bg-white/10' : 'hover:bg-black/5'}`}
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <VondicLogo size={28} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-bold sm:text-base">Поддержка Vondic</h1>
              {role === 'admin' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#22A06B]/20 px-2 py-0.5 text-[10px] font-bold text-[#34D399]">
                  <Crown className="h-3 w-3" />
                  ADMIN
                </span>
              )}
            </div>
            {myIp && (
              <div className={`truncate text-[11px] ${muted}`}>
                Ваш IP: {myIp}{myLocation ? ` · ${myLocation}` : ''}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {role === 'admin' && (
            <div className={`inline-flex items-center rounded-full border p-0.5 text-[11px] font-semibold ${dark ? 'border-white/10 bg-[#0E1621]' : 'border-[#D8DDE3] bg-[#F0F2F5]'}`}>
              <button
                type="button"
                onClick={() => {
                  setAdminMode('user');
                  setSelectedTicket(null);
                  setShowCustomForm(false);
                }}
                className={`rounded-full px-2.5 py-1 transition-colors ${
                  !isAdminView ? 'bg-[#0088CC] text-white' : muted
                }`}
              >
                Обычный
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdminMode('admin');
                  setSelectedTicket(null);
                }}
                className={`rounded-full px-2.5 py-1 transition-colors ${
                  isAdminView ? 'bg-[#22A06B] text-white' : muted
                }`}
              >
                Администрирование
              </button>
            </div>
          )}
          {isAdminView && (
            <button
              type="button"
              onClick={() => {
                setBanModalOpen(true);
                void runAdminSearch('');
              }}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-full bg-red-600/90 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
            >
              <Ban className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Блокировки</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => loadTickets(true)}
            title="Обновить"
            className={`btn-tactile flex h-9 w-9 items-center justify-center rounded-full ${muted} ${dark ? 'hover:bg-white/10' : 'hover:bg-black/5'}`}
          >
            <RefreshCw className={`h-4 w-4 ${loadingList ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className={`btn-tactile flex h-9 w-9 items-center justify-center rounded-full ${muted} ${dark ? 'hover:bg-white/10' : 'hover:bg-black/5'}`}
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Informational Ban / VPN Banners (support always works even under IP ban!) */}
      {(ipBanned || vpnWarning) && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-amber-500/25 bg-amber-500/10 px-4 py-2 text-xs text-amber-300">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              {ipBanned
                ? 'На вашем IP действует 15-минутное ограничение входа — техподдержка и бот восстановления полностью доступны.'
                : 'Похоже, у вас включён VPN. Отключите его, чтобы бот записал ваш реальный IP регистрации.'}
            </span>
          </div>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Sidebar: Tickets List */}
        <aside
          className={`${selectedTicket ? 'hidden md:flex' : 'flex'} w-full shrink-0 flex-col border-r md:w-80 lg:w-96 ${surface}`}
        >
          <div className="flex items-center justify-between gap-2 px-4 py-3">
            <div className="flex items-center gap-2">
              <LifeBuoy className={`h-4 w-4 ${brand}`} />
              <span className="text-sm font-bold">
                {isAdminView ? `Все заявки (${openCount} откр.)` : `Мои обращения (${baseTickets.length})`}
              </span>
            </div>
            {!isAdminView && (
              <button
                type="button"
                onClick={() => {
                  setSelectedTicket(null);
                  setShowCustomForm(false);
                }}
                className="btn-tactile inline-flex items-center gap-1 rounded-full bg-[#0088CC] px-3 py-1 text-xs font-medium text-white hover:bg-[#0077B5]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Новое</span>
              </button>
            )}
          </div>

          {isAdminView && (
            <div className="scrollbar-none flex items-center gap-1 overflow-x-auto border-b border-white/[0.06] px-3 pb-2.5">
              {(
                [
                  ['all', 'Все'],
                  ['open', 'Открытые'],
                  ['custom', 'Живые'],
                  ['bot', 'Бот'],
                  ['closed', 'Закрытые'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilter(k)}
                  className={`btn-tactile shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    filter === k
                      ? 'bg-[#0088CC] text-white'
                      : `${muted} ${dark ? 'hover:bg-white/[0.06]' : 'hover:bg-black/5'}`
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}

          <div className="scroll-contain min-h-0 flex-1 overflow-y-auto p-2.5 space-y-1.5">
            {filteredTickets.length === 0 ? (
              <div className={`px-4 py-10 text-center text-xs ${muted}`}>
                {isAdminView ? 'Заявок в этой категории пока нет' : 'У вас пока нет обращений — выберите причину справа'}
              </div>
            ) : (
              filteredTickets.map((t) => {
                const isBotCat = t.category === 'recovery_vpn_ip';
                const isSelected = selectedTicket?.id === t.id;
                const statusBadge =
                  t.status === 'resolved'
                    ? 'bg-[#22A06B]/20 text-[#34D399]'
                    : t.status === 'closed'
                      ? 'bg-white/10 text-[#8B9EB0]'
                      : 'bg-[#0088CC]/20 text-[#2AABEE]';
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTicket(t)}
                    className={`btn-tactile flex w-full flex-col gap-1.5 rounded-2xl border p-3 text-left transition-colors ${
                      isSelected
                        ? dark
                          ? 'border-[#2AABEE]/50 bg-[#2B5278]/30'
                          : 'border-[#0088CC]/40 bg-[#E8F6FE]'
                        : `${card} ${dark ? 'hover:bg-[#22303F]' : 'hover:bg-[#EEF2F6]'}`
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 truncate text-xs font-semibold">
                        {isBotCat ? (
                          <BotIcon className={`h-3.5 w-3.5 shrink-0 ${brand}`} />
                        ) : (
                          <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[#22A06B]" />
                        )}
                        <span className="truncate">{t.username ? `@${t.username}` : 'Гость'}</span>
                      </span>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusBadge}`}>
                        {t.status === 'resolved' ? 'Решено' : t.status === 'closed' ? 'Закрыто' : 'Открыто'}
                      </span>
                    </div>
                    <div className="truncate text-xs opacity-90">{t.subject}</div>
                    <div className={`flex items-center justify-between text-[10px] ${muted}`}>
                      <span className="truncate">
                        {t.ip || 'IP —'}{t.city ? ` · ${t.city}` : ''}
                      </span>
                      <span className="shrink-0">{fmtShortTime(t.updated_at || t.created_at)}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Area: Either User Template Picker OR Selected Ticket Chat + Admin Tools */}
        <main className={`${selectedTicket || !isAdminView ? 'flex' : 'hidden md:flex'} min-h-0 min-w-0 flex-1 flex-col`}>
          {!selectedTicket ? (
            isAdminView ? (
              <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
                <div className={`rounded-3xl border p-8 max-w-md ${surface}`}>
                  <LifeBuoy className={`mx-auto mb-3 h-10 w-10 ${brand}`} />
                  <h2 className="text-base font-bold">Панель администратора поддержки</h2>
                  <p className={`mt-1.5 text-xs leading-relaxed ${muted}`}>
                    Выберите заявку слева, чтобы открыть чат с пользователем, сменить IP регистрации, снять бан IP, восстановить 2FA или сбросить пароль.
                  </p>
                </div>
              </div>
            ) : (
              /* User Support Template Picker (clean & focused) */
              <div className="scroll-contain min-h-0 flex-1 overflow-y-auto p-4 sm:p-8">
                <div className="mx-auto max-w-xl space-y-5">
                  <div className="text-center">
                    <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0088CC]/15 text-[#2AABEE]">
                      <LifeBuoy className="h-7 w-7" />
                    </div>
                    <h2 className="text-xl font-bold tracking-tight">Чем мы можем помочь?</h2>
                    <p className={`mt-1 text-xs sm:text-sm ${muted}`}>
                      Выберите автоматическое восстановление через бота или напишите реальному администратору
                    </p>
                  </div>

                  {/* Option 1: Single automated Bot Template (Change Reg IP + Restore Account / Lost Session Access) */}
                  <div className={`rounded-3xl border p-5 shadow-xs ${surface}`}>
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0088CC]/15 text-[#2AABEE]">
                        <BotIcon className="h-6 w-6" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold sm:text-base">
                            Поменять IP регистрации и восстановить аккаунт
                          </h3>
                          <span className="rounded-full bg-[#0088CC]/15 px-2 py-0.5 text-[10px] font-bold text-[#2AABEE]">
                            БОТ · МГНОВЕННО
                          </span>
                        </div>
                        <p className={`mt-1 text-xs leading-relaxed ${muted}`}>
                          Подходит, если вы случайно регистрировались с VPN, не удаётся восстановить аккаунт или потерян доступ к сессии. Бот подтвердит прошлую почту 2FA, обновит ваш IP на реальный, снимет 15-минутный бан, вернёт почту с 2FA и откроет сброс пароля.
                        </p>
                        <button
                          type="button"
                          disabled={creating}
                          onClick={() => createTicket('recovery_vpn_ip')}
                          className="btn-tactile mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0088CC] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0077B5] disabled:opacity-50 sm:w-auto"
                        >
                          {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                          <span>Восстановить через бота</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Option 2: "Я не нашёл своей причины" -> Direct Chat with Real Admin */}
                  <div className={`rounded-3xl border p-5 shadow-xs ${surface}`}>
                    {!showCustomForm ? (
                      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                        <div>
                          <h3 className="text-sm font-bold">Я не нашёл своей причины</h3>
                          <p className={`mt-0.5 text-xs ${muted}`}>
                            Открыть прямой чат с реальным администратором Vondic
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowCustomForm(true)}
                          className={`btn-tactile shrink-0 rounded-full border px-4 py-2 text-xs font-semibold ${
                            dark
                              ? 'border-[#2E3C4E] bg-[#1F2C39] text-[#F5F7FA] hover:border-[#2AABEE]'
                              : 'border-[#D8DDE3] bg-white text-[#222222] hover:border-[#0088CC]'
                          }`}
                        >
                          Написать администратору
                        </button>
                      </div>
                    ) : (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!customMessage.trim()) {
                            toast.error('Опишите вашу проблему');
                            return;
                          }
                          createTicket('custom', customMessage);
                        }}
                        className="space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-bold">Чат с реальным администратором</h3>
                          <button
                            type="button"
                            onClick={() => setShowCustomForm(false)}
                            className={`text-xs ${muted} hover:underline`}
                          >
                            Свернуть
                          </button>
                        </div>
                        {!active && (
                          <input
                            type="text"
                            value={customUsername}
                            onChange={(e) => setCustomUsername(e.target.value)}
                            placeholder="Ваш @username (если есть)"
                            className={`w-full rounded-xl border px-3.5 py-2 text-sm focus:outline-none ${inputCls}`}
                          />
                        )}
                        <textarea
                          rows={3}
                          required
                          value={customMessage}
                          onChange={(e) => setCustomMessage(e.target.value)}
                          placeholder="Опишите проблему подробно — ответит живой администратор..."
                          className={`w-full resize-none rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none ${inputCls}`}
                        />
                        <button
                          type="submit"
                          disabled={creating}
                          className="btn-tactile inline-flex items-center gap-2 rounded-full bg-[#22A06B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#1E8E5E] disabled:opacity-50"
                        >
                          {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                          <span>Отправить заявку администратору</span>
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              </div>
            )
          ) : (
            /* Active Ticket Chat View */
            <>
              <div className={`flex shrink-0 items-center justify-between gap-2 border-b px-3.5 py-2.5 sm:px-5 ${surface}`}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedTicket(null)}
                    className={`btn-tactile flex h-8 w-8 shrink-0 items-center justify-center rounded-full md:hidden ${muted}`}
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-bold">{selectedTicket.subject}</span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          selectedTicket.status === 'resolved'
                            ? 'bg-[#22A06B]/20 text-[#34D399]'
                            : selectedTicket.status === 'closed'
                              ? 'bg-white/10 text-[#8B9EB0]'
                              : 'bg-[#0088CC]/20 text-[#2AABEE]'
                        }`}
                      >
                        {selectedTicket.status === 'resolved'
                          ? 'Решено'
                          : selectedTicket.status === 'closed'
                            ? 'Закрыто'
                            : 'Открыто'}
                      </span>
                    </div>
                    <div className={`truncate text-[11px] ${muted}`}>
                      {selectedTicket.username ? `@${selectedTicket.username}` : 'Гость'} · IP: {selectedTicket.ip || '—'}
                      {selectedTicket.city ? ` (${selectedTicket.city}, ${selectedTicket.country})` : ''}
                    </div>
                  </div>
                </div>

                {isAdminView && (
                  <button
                    type="button"
                    onClick={() => setAdminActionsOpen((v) => !v)}
                    className={`btn-tactile shrink-0 rounded-full border px-3 py-1 text-xs font-medium ${
                      adminActionsOpen
                        ? 'border-[#2AABEE]/40 bg-[#2AABEE]/15 text-[#2AABEE]'
                        : `${card} ${muted}`
                    }`}
                  >
                    Инструменты
                  </button>
                )}
              </div>

              {/* Admin Action Bar (same actions as Bot + Admin controls!) */}
              {isAdminView && adminActionsOpen && (
                <div className={`shrink-0 border-b px-4 py-3 text-xs space-y-2.5 ${dark ? 'border-[#232E3C] bg-[#131C26]' : 'border-[#EAECEF] bg-[#F8FAFC]'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span>
                        Аккаунт:{' '}
                        <b className={brand}>
                          {targetUser ? `@${targetUser.username} (${targetUser.role})` : selectedTicket.username ? `@${selectedTicket.username}` : 'не привязан'}
                        </b>
                      </span>
                      {targetUser && (
                        <>
                          <span className={muted}>
                            IP рег.: <b className={dark ? 'text-white' : 'text-black'}>{targetUser.registration_ip || '—'}</b>
                          </span>
                          <span className={muted}>
                            Почта: <b className={dark ? 'text-white' : 'text-black'}>{targetUser.email || 'нет'}</b>
                          </span>
                          <span className={muted}>
                            2FA: <b className={dark ? 'text-white' : 'text-black'}>{targetUser.two_fa_enabled === 't' || targetUser.two_fa_enabled === 'true' ? targetUser.two_fa_mode || 'email' : 'выкл'}</b>
                          </span>
                          {targetUser.ip_banned === 'true' && (
                            <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-bold text-red-400">
                              IP В БАНЕ
                            </span>
                          )}
                        </>
                      )}
                    </div>

                    {!selectedTicket.username && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={adminBindUser}
                          onChange={(e) => setAdminBindUser(e.target.value)}
                          placeholder="@username"
                          className={`w-32 rounded-lg border px-2 py-1 text-xs focus:outline-none ${inputCls}`}
                        />
                        <button
                          type="button"
                          disabled={adminBusy || !adminBindUser.trim()}
                          onClick={() => runAdminAction('bind_user', adminBindUser)}
                          className="btn-tactile rounded-lg bg-[#0088CC] px-2.5 py-1 text-[11px] font-semibold text-white"
                        >
                          Привязать
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Quick 1-click actions (same interactive tools as Bot + direct admin controls) */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={adminBusy}
                      onClick={() => runAdminAction('send_identity_form')}
                      title="Отправить пользователю форму подтверждения @username и почты 2FA (как шаг 1 бота)"
                      className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-medium text-sky-300 hover:bg-sky-500/25 disabled:opacity-40"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>Запросить почту/логин</span>
                    </button>
                    <button
                      type="button"
                      disabled={adminBusy || !selectedTicket.username}
                      onClick={() => runAdminAction('send_email_code', adminEmailInput)}
                      title="Отправить 6-значный код на почту 2FA и открыть поле ввода кода (как шаг 2 бота)"
                      className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-cyan-500/15 px-2.5 py-1.5 text-[11px] font-medium text-cyan-300 hover:bg-cyan-500/25 disabled:opacity-40"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      <span>Отправить код на почту</span>
                    </button>
                    <button
                      type="button"
                      disabled={adminBusy || !selectedTicket.username}
                      onClick={() => runAdminAction('send_reset_form', adminEmailInput)}
                      title="Открыть пользователю форму сброса пароля прямо в чате (как шаг 3 бота)"
                      className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-40"
                    >
                      <BotIcon className="h-3.5 w-3.5" />
                      <span>Открыть форму сброса</span>
                    </button>
                    <button
                      type="button"
                      disabled={adminBusy || !selectedTicket.username}
                      onClick={() => runAdminAction('full_recovery', adminEmailInput)}
                      title="Как бот в 1 клик: сменить IP регистрации, снять бан, вернуть почту + 2FA и открыть форму пароля"
                      className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-[#0088CC] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0077B5] disabled:opacity-40"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>Полное восстановление</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={adminBusy || !selectedTicket.username}
                      onClick={() => runAdminAction('update_reg_ip', selectedTicket.ip)}
                      className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-[#0088CC]/15 px-2.5 py-1.5 text-[11px] font-medium text-[#2AABEE] hover:bg-[#0088CC]/25 disabled:opacity-40"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      <span>Обновить IP рег. → {selectedTicket.ip || 'IP'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={adminBusy || !selectedTicket.ip}
                      onClick={() => runAdminAction('unban_ip', selectedTicket.ip)}
                      className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-[#22A06B]/15 px-2.5 py-1.5 text-[11px] font-medium text-[#34D399] hover:bg-[#22A06B]/25 disabled:opacity-40"
                    >
                      <Unlock className="h-3.5 w-3.5" />
                      <span>Снять бан IP</span>
                    </button>
                    <button
                      type="button"
                      disabled={adminBusy || !selectedTicket.username}
                      onClick={() => runAdminAction('restore_2fa_email', adminEmailInput)}
                      className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-indigo-500/15 px-2.5 py-1.5 text-[11px] font-medium text-indigo-300 hover:bg-indigo-500/25 disabled:opacity-40"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      <span>Вернуть 2FA на почту</span>
                    </button>
                    <button
                      type="button"
                      disabled={adminBusy || !selectedTicket.username}
                      onClick={() => runAdminAction('reset_password', adminPassInput)}
                      className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-medium text-amber-300 hover:bg-amber-500/25 disabled:opacity-40"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Сбросить пароль</span>
                    </button>
                    <button
                      type="button"
                      disabled={adminBusy || !selectedTicket.username}
                      onClick={() => runAdminAction('clear_cloud_password')}
                      className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-medium text-rose-300 hover:bg-rose-500/25 disabled:opacity-40"
                    >
                      <CloudOff className="h-3.5 w-3.5" />
                      <span>Сбросить облачный</span>
                    </button>
                    <button
                      type="button"
                      disabled={adminBusy}
                      onClick={() =>
                        runAdminAction('set_status', selectedTicket.status === 'open' ? 'resolved' : 'open')
                      }
                      className={`btn-tactile ml-auto inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold ${
                        selectedTicket.status === 'open'
                          ? 'bg-[#22A06B] text-white'
                          : 'bg-white/10 text-white'
                      }`}
                    >
                      {selectedTicket.status === 'open' ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Решено</span>
                        </>
                      ) : (
                        <>
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Открыть снова</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Optional override inputs for admin email / password */}
                  {selectedTicket.username && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="email"
                        value={adminEmailInput}
                        onChange={(e) => setAdminEmailInput(e.target.value)}
                        placeholder="Почта для «Вернуть 2FA на почту» (опционально)"
                        className={`rounded-xl border px-3 py-1.5 text-xs focus:outline-none ${inputCls}`}
                      />
                      <input
                        type="text"
                        value={adminPassInput}
                        onChange={(e) => setAdminPassInput(e.target.value)}
                        placeholder="Свой пароль для «Сбросить пароль» (пусто = случайный)"
                        className={`rounded-xl border px-3 py-1.5 text-xs focus:outline-none ${inputCls}`}
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Messages Stream */}
              <div className="scroll-contain min-h-0 flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-2.5">
                {loadingChat ? (
                  <div className={`flex items-center justify-center gap-2 py-10 text-xs ${muted}`}>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Загрузка диалога…</span>
                  </div>
                ) : (
                  messages.map((m) => {
                    if (m.sender_role === 'system') {
                      return (
                        <div key={m.id} className="flex justify-center">
                          <div
                            className={`max-w-lg rounded-2xl border px-3.5 py-1.5 text-center text-[11px] ${
                              dark
                                ? 'border-white/[0.08] bg-white/[0.04] text-[#9FB0C3]'
                                : 'border-[#EAECEF] bg-white text-[#6B7685]'
                            }`}
                          >
                            {m.text}
                          </div>
                        </div>
                      );
                    }
                    const isMine =
                      (isAdminView && m.sender_role === 'admin') ||
                      (!isAdminView && m.sender_role === 'user');
                    return (
                      <div key={m.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                        <div
                          className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed shadow-xs whitespace-pre-wrap [overflow-wrap:anywhere] ${
                            isMine
                              ? 'rounded-br-md bg-[#0088CC] text-white'
                              : dark
                                ? 'rounded-bl-md border border-[#232E3C] bg-[#17212B] text-[#F5F7FA]'
                                : 'rounded-bl-md border border-[#EAECEF] bg-white text-[#222222]'
                          }`}
                        >
                          {!isMine && (
                            <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold">
                              <span className={m.sender_role === 'admin' ? 'text-[#34D399]' : brand}>
                                {m.sender}
                              </span>
                              {m.sender_role === 'bot' && (
                                <span className="rounded bg-[#0088CC]/20 px-1.5 py-0.2 text-[9px] font-bold text-[#2AABEE]">
                                  БОТ
                                </span>
                              )}
                              {m.sender_role === 'admin' && (
                                <span className="rounded bg-[#22A06B]/20 px-1.5 py-0.2 text-[9px] font-bold text-[#34D399]">
                                  АДМИН
                                </span>
                              )}
                            </div>
                          )}
                          <div>{m.text}</div>
                          <div className={`mt-1 text-right text-[10px] ${isMine ? 'text-white/70' : muted}`}>
                            {fmtShortTime(m.created_at)}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {/* Interactive Recovery Forms (shown in Bot template OR whenever Admin triggers an interactive step!) */}
              {!isAdminView &&
                (selectedTicket.category === 'recovery_vpn_ip' ||
                  selectedTicket.bot_step === 'await_identity' ||
                  selectedTicket.bot_step === 'await_code' ||
                  selectedTicket.bot_step === 'await_reset' ||
                  selectedTicket.bot_step === 'done') && (
                <div className={`safe-bottom-pad shrink-0 border-t p-3.5 sm:p-4 ${surface}`}>
                  {selectedTicket.bot_step === 'await_identity' && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        runBotStep('verify_identity');
                      }}
                      className="mx-auto max-w-xl space-y-2.5"
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        <UserCheck className={`h-4 w-4 ${brand}`} />
                        <span>Шаг 1 из 3 — Подтвердите аккаунт и прошлую почту 2FA</span>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          required
                          value={botUsername}
                          onChange={(e) => setBotUsername(e.target.value)}
                          placeholder="@username"
                          className={`rounded-xl border px-3.5 py-2 text-sm focus:outline-none ${inputCls}`}
                        />
                        <input
                          type="email"
                          required
                          value={botEmail}
                          onChange={(e) => setBotEmail(e.target.value)}
                          placeholder="Прошлая почта (2FA)"
                          className={`rounded-xl border px-3.5 py-2 text-sm focus:outline-none ${inputCls}`}
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={botBusy}
                        className="btn-tactile flex w-full items-center justify-center gap-2 rounded-full bg-[#0088CC] py-2.5 text-xs font-semibold text-white hover:bg-[#0077B5] disabled:opacity-50"
                      >
                        {botBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                        <span>Отправить 6-значный код на прошлую почту</span>
                      </button>
                    </form>
                  )}

                  {selectedTicket.bot_step === 'await_code' && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        runBotStep('verify_code');
                      }}
                      className="mx-auto max-w-md space-y-2.5"
                    >
                      <div className="text-xs font-semibold">Шаг 2 из 3 — Введите 6-значный код из письма</div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          required
                          value={botCode}
                          onChange={(e) => setBotCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="000000"
                          className={`flex-1 rounded-xl border px-3.5 py-2.5 text-center font-mono text-base tracking-[0.35em] focus:outline-none ${inputCls}`}
                        />
                        <button
                          type="submit"
                          disabled={botBusy || botCode.length < 6}
                          className="btn-tactile rounded-xl bg-[#0088CC] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          {botBusy ? '…' : 'Подтвердить'}
                        </button>
                      </div>
                    </form>
                  )}

                  {selectedTicket.bot_step === 'await_reset' && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        runBotStep('complete_reset');
                      }}
                      className="mx-auto max-w-xl space-y-2.5"
                    >
                      <div className="text-xs font-semibold">
                        Шаг 3 из 3 — Новый пароль (IP обновится на {myIp || selectedTicket.ip}, почта и 2FA вернутся)
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={botNewPass}
                          onChange={(e) => setBotNewPass(e.target.value)}
                          placeholder="Новый пароль аккаунта (мин. 6)"
                          className={`rounded-xl border px-3.5 py-2 text-sm focus:outline-none ${inputCls}`}
                        />
                        <input
                          type="password"
                          value={botNewCloudPass}
                          onChange={(e) => setBotNewCloudPass(e.target.value)}
                          placeholder="Новый облачный пароль (опционально)"
                          className={`rounded-xl border px-3.5 py-2 text-sm focus:outline-none ${inputCls}`}
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={botBusy}
                        className="btn-tactile flex w-full items-center justify-center gap-2 rounded-full bg-[#22A06B] py-2.5 text-xs font-semibold text-white hover:bg-[#1E8E5E] disabled:opacity-50"
                      >
                        {botBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                        <span>Обновить IP, включить 2FA и сбросить пароль</span>
                      </button>
                    </form>
                  )}

                  {selectedTicket.bot_step === 'done' && (
                    <div className="mx-auto flex max-w-md items-center justify-between gap-3">
                      <span className="text-xs font-medium text-[#34D399]">
                        Восстановление завершено!
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate('/login')}
                        className="btn-tactile rounded-full bg-[#0088CC] px-5 py-2 text-xs font-semibold text-white"
                      >
                        Войти в аккаунт
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Direct Chat Input (for Admin OR User in "custom" live-admin ticket) */}
              {(isAdminView || selectedTicket.category === 'custom') && (
                <form
                  onSubmit={handleSendReply}
                  className={`safe-bottom-pad flex shrink-0 items-center gap-2 border-t px-3 pt-2.5 sm:px-4 ${surface}`}
                >
                  <input
                    type="text"
                    enterKeyHint="send"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={
                      isAdminView ? 'Ответить пользователю…' : 'Написать администратору…'
                    }
                    className={`min-w-0 flex-1 rounded-full border px-4 py-2.5 text-sm focus:outline-none ${inputCls}`}
                  />
                  <button
                    type="submit"
                    disabled={sending || !replyText.trim()}
                    className="btn-tactile flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0088CC] text-white disabled:opacity-40"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              )}
            </>
          )}
        </main>
      </div>

      {/* Admin Search & Ban Modal (Users, Bots, Groups -> Удаленный аккаунт) */}
      {isAdminView && banModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setBanModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`flex max-h-[88vh] w-full max-w-2xl flex-col rounded-2xl border p-5 shadow-2xl ${surface}`}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Ban className="h-4 w-4 text-red-400" />
                <h3 className="text-sm font-bold">Поиск и блокировка (Аккаунты · Боты · Группы · Каналы)</h3>
              </div>
              <button type="button" onClick={() => setBanModalOpen(false)} className="rounded-full p-1 text-[#8A94A6] hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              <div className="flex items-center gap-1.5 sm:col-span-2">
                <input
                  type="text"
                  value={banQuery}
                  onChange={(e) => setBanQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void runAdminSearch(banQuery);
                  }}
                  placeholder="Поиск по @username, названию группы/канала, slug или email…"
                  className={`flex-1 rounded-xl border px-3 py-2 text-xs focus:outline-none ${inputCls}`}
                />
                <button
                  type="button"
                  onClick={() => void runAdminSearch(banQuery)}
                  disabled={banSearching}
                  className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-[#0088CC] px-3.5 py-2 text-xs font-semibold text-white"
                >
                  {banSearching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                  <span>Найти</span>
                </button>
              </div>
              <input
                type="text"
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                placeholder="Причина (опционально)"
                className={`rounded-xl border px-3 py-2 text-xs focus:outline-none ${inputCls}`}
              />
            </div>

            <div className="mt-4 flex-1 space-y-4 overflow-y-auto pr-1 text-xs">
              {/* Users */}
              <div>
                <div className={`mb-1.5 flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[11px] ${muted}`}>
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>Пользователи ({banResults.users.length})</span>
                </div>
                {banResults.users.length === 0 ? (
                  <div className={`py-2 text-[11px] ${muted}`}>Пользователи не найдены</div>
                ) : (
                  <div className="space-y-1.5">
                    {banResults.users.map((u) => {
                      const banned = u.is_banned === 't' || u.is_banned === 'true';
                      return (
                        <div key={u.username} className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2">
                          <div className="min-w-0">
                            <div className="truncate font-semibold">
                              {banned ? 'Удаленный аккаунт' : u.display_name || `@${u.username}`}{' '}
                              <span className={muted}>@{u.username}</span>
                              {u.role === 'admin' && <span className="ml-1.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">ADMIN</span>}
                            </div>
                            {u.email && <div className={`truncate text-[10px] ${muted}`}>{u.email}</div>}
                          </div>
                          {banned ? (
                            <span className="shrink-0 rounded-lg bg-red-500/15 px-2.5 py-1 text-[10px] font-semibold text-red-400">
                              Заблокирован
                            </span>
                          ) : u.role !== 'admin' ? (
                            <button
                              type="button"
                              onClick={() => void handleAdminBan('user', u.username, `аккаунт @${u.username}`)}
                              className="shrink-0 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-500"
                            >
                              Заблокировать
                            </button>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Bots */}
              <div>
                <div className={`mb-1.5 flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[11px] ${muted}`}>
                  <BotIcon className="h-3.5 w-3.5" />
                  <span>Боты ({banResults.bots.length})</span>
                </div>
                {banResults.bots.length === 0 ? (
                  <div className={`py-2 text-[11px] ${muted}`}>Боты не найдены</div>
                ) : (
                  <div className="space-y-1.5">
                    {banResults.bots.map((b) => {
                      const banned = b.is_banned === 't' || b.is_banned === 'true';
                      return (
                        <div key={b.username} className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2">
                          <div className="min-w-0">
                            <div className="truncate font-semibold">
                              {banned ? 'Удаленный аккаунт' : b.display_name || `@${b.username}`}{' '}
                              <span className={muted}>@{b.username}</span>
                            </div>
                            <div className={`text-[10px] ${muted}`}>Владелец: @{b.owner}</div>
                          </div>
                          {banned ? (
                            <span className="shrink-0 rounded-lg bg-red-500/15 px-2.5 py-1 text-[10px] font-semibold text-red-400">
                              Заблокирован
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleAdminBan('bot', b.username, `бота @${b.username}`)}
                              className="shrink-0 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-500"
                            >
                              Заблокировать
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Groups */}
              <div>
                <div className={`mb-1.5 flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[11px] ${muted}`}>
                  <UsersIcon className="h-3.5 w-3.5" />
                  <span>Группы ({banResults.groups.length})</span>
                </div>
                {banResults.groups.length === 0 ? (
                  <div className={`py-2 text-[11px] ${muted}`}>Группы не найдены</div>
                ) : (
                  <div className="space-y-1.5">
                    {banResults.groups.map((g) => {
                      const banned = g.is_banned === 't' || g.is_banned === 'true';
                      return (
                        <div key={g.id} className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2">
                          <div className="min-w-0">
                            <div className="truncate font-semibold">
                              {banned ? 'Удаленный аккаунт' : g.title}{' '}
                              {g.public_slug && <span className={muted}>@{g.public_slug}</span>}
                            </div>
                            <div className={`text-[10px] ${muted}`}>ID: {g.id} · Создатель: @{g.created_by}</div>
                          </div>
                          {banned ? (
                            <span className="shrink-0 rounded-lg bg-red-500/15 px-2.5 py-1 text-[10px] font-semibold text-red-400">
                              Заблокирована
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleAdminBan('group', g.id, `группу «${g.title}»`)}
                              className="shrink-0 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-500"
                            >
                              Заблокировать
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              {/* Channels */}
              <div>
                <div className={`mb-1.5 flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[11px] ${muted}`}>
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>Каналы ({banResults.channels.length})</span>
                </div>
                {banResults.channels.length === 0 ? (
                  <div className={`py-2 text-[11px] ${muted}`}>Каналы не найдены</div>
                ) : (
                  <div className="space-y-1.5">
                    {banResults.channels.map((ch) => {
                      const banned = ch.is_banned === 't' || ch.is_banned === 'true';
                      return (
                        <div key={ch.slug} className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2">
                          <div className="min-w-0">
                            <div className="truncate font-semibold">
                              {banned ? 'Удаленный аккаунт' : ch.title}{' '}
                              <span className={muted}>@{ch.slug}</span>
                            </div>
                            <div className={`text-[10px] ${muted}`}>Владелец: @{ch.owner} · Подписчиков: {ch.subscribers}</div>
                          </div>
                          {banned ? (
                            <span className="shrink-0 rounded-lg bg-red-500/15 px-2.5 py-1 text-[10px] font-semibold text-red-400">
                              Заблокирован
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleAdminBan('channel', ch.slug, `канал «${ch.title}» (@${ch.slug})`)}
                              className="shrink-0 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-500"
                            >
                              Заблокировать
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
