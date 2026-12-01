import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Bell,
  Volume2,
  VolumeX,
  PhoneCall,
  Phone,
  Check,
  X,
  Clock,
  MapPin,
  Copy,
  LogOut,
  Lock,
  Users,
  QrCode,
  ClipboardList,
  RefreshCw,
  ArrowLeft,
  Crown,
  KeyRound,
  ChevronDown,
  ChevronUp,
  Contact
} from 'lucide-react';
import branchesInfo from '../data/branches_info.json';
import { StaffScanner } from './StaffScanner.jsx';
import { AdminCustomersPanel } from './AdminCustomersPanel.jsx';

const SOUND_PREF_KEY = 'mopizza_dispatch_sound';
const FILTER_BRANCH_KEY = 'mopizza_dispatch_branch_filter';
const REJECT_PRESETS = ['Injoignable', 'Annulée client', 'Fausse commande'];

function getBranchName(id) {
  return branchesInfo.find((b) => b.id === id)?.name || id;
}

function formatWaitLabel(createdIso, nowMs) {
  const createdMs = Date.parse(createdIso);
  if (!Number.isFinite(createdMs)) return { label: '—', minutes: 0, urgency: 'normal' };
  const diffSec = Math.max(0, Math.floor((nowMs - createdMs) / 1000));
  const minutes = Math.floor(diffSec / 60);

  let label = "À l'instant";
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const remMin = minutes % 60;
    label = `Il y a ${hours}h${String(remMin).padStart(2, '0')}`;
  } else if (minutes >= 1) {
    label = `Il y a ${minutes} min`;
  } else if (diffSec >= 20) {
    label = `Il y a ${diffSec}s`;
  }

  let urgency = 'fresh';
  if (minutes >= 7) urgency = 'critical';
  else if (minutes >= 3) urgency = 'warn';

  return { label, minutes, urgency };
}

export const AdminDashboard = () => {
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState(null);

  // Login form state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Workspace tabs & filter state
  const [activeTab, setActiveTab] = useState('orders'); // 'orders' | 'club' | 'customers' | 'team'
  const [branchFilter, setBranchFilter] = useState('all');
  const [customersRefreshNonce, setCustomersRefreshNonce] = useState(0);
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false);

  // Orders & polling state
  const [orders, setOrders] = useState([]);
  const [summary, setSummary] = useState({
    pendingCount: 0,
    callingCount: 0,
    acceptedCount: 0,
    completed24hCount: 0,
    revenue24hDzd: 0
  });
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(Date.now());
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState(null);
  const [rejectingOrderId, setRejectingOrderId] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [copiedPhoneId, setCopiedPhoneId] = useState(null);
  const [toastMsg, setToastMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Sound & desktop notifications
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [notifPermission, setNotifPermission] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  // Team (6 users) state for super_admin
  const [teamUsers, setTeamUsers] = useState([]);
  const [passwordDrafts, setPasswordDrafts] = useState({});
  const [teamLoading, setTeamLoading] = useState(false);
  const [savingUserId, setSavingUserId] = useState(null);

  const audioCtxRef = useRef(null);
  const seenPendingIdsRef = useRef(new Set());
  const isInitialOrdersLoadRef = useRef(true);
  const baseTitleRef = useRef('MO PIZZA Dispatch | Commandes & Caisse');

  const ensureAudioContext = () => {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  };

  const playChime = () => {
    try {
      const ctx = ensureAudioContext();
      if (!ctx) return;

      const t0 = ctx.currentTime + 0.02;
      const playTone = (freq, start, duration) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.28, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + duration + 0.02);
      };

      // Distinct dual-tone kitchen dispatch chime
      playTone(880, t0, 0.22);
      playTone(1318.5, t0 + 0.19, 0.34);
    } catch {
      // Ignore autoplay lock before first gesture
    }
  };

  // Restore sound & filter prefs
  useEffect(() => {
    try {
      const savedSound = localStorage.getItem(SOUND_PREF_KEY);
      if (savedSound === 'false') setSoundEnabled(false);
      const savedBranchFilter = localStorage.getItem(FILTER_BRANCH_KEY);
      if (savedBranchFilter) setBranchFilter(savedBranchFilter);
    } catch {
      // Ignore storage error
    }
  }, []);

  // Unlock AudioContext on first user interaction anywhere on /admin (handles cookie auto-login)
  useEffect(() => {
    const handleFirstGesture = () => {
      ensureAudioContext();
    };
    window.addEventListener('pointerdown', handleFirstGesture, { once: true });
    window.addEventListener('keydown', handleFirstGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };
  }, []);

  // Check active session cookie on load
  useEffect(() => {
    fetch('/api/admin/auth/me', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return null;
        return res.json();
      })
      .then((data) => {
        if (data?.user) {
          setUser(data.user);
        }
      })
      .catch(() => {})
      .finally(() => {
        setAuthChecked(true);
      });
  }, []);

  const fetchOrders = async (showSpinner = false) => {
    if (!user) return;
    if (showSpinner) setIsLoadingOrders(true);
    try {
      const query =
        user.role === 'super_admin' && branchFilter !== 'all'
          ? `?branch=${encodeURIComponent(branchFilter)}`
          : '';
      const res = await fetch(`/api/admin/orders${query}`, { cache: 'no-store' });
      if (res.status === 401) {
        setUser(null);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Impossible de charger les commandes.');
        return;
      }

      setErrorMsg('');
      if (data.serverNow) {
        const parsedServer = Date.parse(data.serverNow);
        if (Number.isFinite(parsedServer)) {
          const offset = parsedServer - Date.now();
          setServerOffsetMs(offset);
          setNowMs(Date.now() + offset);
        }
      }

      const incoming = Array.isArray(data.orders) ? data.orders : [];
      setOrders(incoming);
      if (data.summary) setSummary(data.summary);

      const currentPending = incoming.filter((o) => o.status === 'pending');
      const prevIds = seenPendingIdsRef.current;
      const newArrivals = currentPending.filter((o) => !prevIds.has(o.id));
      seenPendingIdsRef.current = new Set(currentPending.map((o) => o.id));

      // Sound + desktop notification logic (covers both live arrivals & returning while uncalled!)
      if (soundEnabled && currentPending.length > 0) {
        if (isInitialOrdersLoadRef.current || newArrivals.length > 0) {
          playChime();
        }
      }

      if (
        !isInitialOrdersLoadRef.current &&
        newArrivals.length > 0 &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        const latest = newArrivals[0];
        try {
          new Notification(`Nouvelle commande ${latest.order_code} (${getBranchName(latest.branch_id)})`, {
            body: `${latest.customer_name} • ${latest.total_dzd.toLocaleString()} DA • ${latest.customer_address}`,
            tag: latest.id
          });
        } catch {
          // Ignore notification construction failure
        }
      }

      isInitialOrdersLoadRef.current = false;
    } catch {
      // Preserve existing state on transient outage
    } finally {
      if (showSpinner) setIsLoadingOrders(false);
    }
  };

  // Poll every 5s + instant sync on tab focus
  useEffect(() => {
    if (!user) return;
    isInitialOrdersLoadRef.current = true;
    fetchOrders(true);

    const pollId = setInterval(() => fetchOrders(false), 5000);
    const handleFocus = () => fetchOrders(false);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') fetchOrders(false);
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      clearInterval(pollId);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [user?.userId, branchFilter]);

  // 1-second local clock tick for live elapsed wait badges
  useEffect(() => {
    if (!user) return;
    const tickId = setInterval(() => {
      setNowMs(Date.now() + serverOffsetMs);
    }, 1000);
    return () => clearInterval(tickId);
  }, [user, serverOffsetMs]);

  const pendingOrders = useMemo(
    () => orders.filter((o) => o.status === 'pending'),
    [orders]
  );
  const callingOrders = useMemo(
    () => orders.filter((o) => o.status === 'calling'),
    [orders]
  );
  const acceptedOrders = useMemo(
    () => orders.filter((o) => o.status === 'accepted'),
    [orders]
  );
  const historyOrders = useMemo(
    () => orders.filter((o) => o.status === 'completed' || o.status === 'rejected'),
    [orders]
  );

  // Repeat alert chime every 20s while any order waits uncalled, plus tab badge
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title =
        pendingOrders.length > 0
          ? `(${pendingOrders.length}) Commandes • MO PIZZA`
          : baseTitleRef.current;
    }

    if (!user || !soundEnabled || pendingOrders.length === 0) return;

    const repeatTimer = setInterval(() => {
      playChime();
    }, 20000);

    return () => clearInterval(repeatTimer);
  }, [user, soundEnabled, pendingOrders.length]);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.title = baseTitleRef.current;
      }
    };
  }, []);

  const loadTeamUsers = async () => {
    if (user?.role !== 'super_admin') return;
    setTeamLoading(true);
    try {
      const res = await fetch('/api/admin/users', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && Array.isArray(data.users)) {
        setTeamUsers(data.users);
      }
    } catch {
      // Ignore error
    } finally {
      setTeamLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'team' && user?.role === 'super_admin') {
      loadTeamUsers();
    }
  }, [activeTab, user?.role]);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (isLoggingIn) return;
    ensureAudioContext();
    setLoginError('');
    setIsLoggingIn(true);

    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim().toLowerCase(),
          password
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || 'Identifiants incorrects.');
        return;
      }

      setUser(data.user);
      setPassword('');
    } catch {
      setLoginError('Erreur réseau lors de la connexion.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/admin/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout error
    }
    setUser(null);
    setOrders([]);
    setActiveTab('orders');
    seenPendingIdsRef.current = new Set();
  };

  const handleBranchFilterChange = (nextBranch) => {
    setBranchFilter(nextBranch);
    try {
      localStorage.setItem(FILTER_BRANCH_KEY, nextBranch);
    } catch {
      // Ignore storage error
    }
  };

  const handleOrderAction = async (orderId, nextStatus, rejectionReason) => {
    if (busyOrderId) return;
    setBusyOrderId(orderId);
    setErrorMsg('');
    setToastMsg('');

    try {
      const res = await fetch('/api/admin/orders/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, nextStatus, rejectionReason })
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) setUser(null);
        setErrorMsg(data.error || 'Action impossible.');
        return;
      }

      setRejectingOrderId(null);
      if (nextStatus === 'completed') {
        const pts = data.order?.points_awarded || 0;
        const walletMsg = data.walletSync?.synced ? ' · Google Wallet synchronisé' : '';
        const newCardMsg = data.autoEnrolled
          ? ' (+250 pts bienvenue · nouvelle carte MO CLUB activée)'
          : '';
        setToastMsg(
          pts > 0
            ? `${data.order.order_code} terminée · +${pts.toLocaleString()} pts MO CLUB${newCardMsg}${walletMsg}`
            : `${data.order.order_code} marquée terminée.`
        );
      } else if (nextStatus === 'calling') {
        setToastMsg(`Appel démarré pour ${data.order.order_code}.`);
      } else if (nextStatus === 'accepted') {
        setToastMsg(`${data.order.order_code} acceptée !`);
      }

      await fetchOrders(false);
    } catch {
      setErrorMsg('Erreur réseau lors de la mise à jour.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleCopyPhone = async (orderId, phone) => {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedPhoneId(orderId);
      setTimeout(() => setCopiedPhoneId(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    try {
      localStorage.setItem(SOUND_PREF_KEY, String(next));
    } catch {
      // Ignore storage error
    }
    if (next) {
      ensureAudioContext();
      playChime();
    }
  };

  const handleRequestNotifications = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
    } catch {
      // Ignore error
    }
  };

  const handleUpdateUser = async (targetUserId, payload) => {
    setSavingUserId(targetUserId);
    setErrorMsg('');
    setToastMsg('');

    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: targetUserId, ...payload })
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Mise à jour impossible.');
        return;
      }

      setTeamUsers((prev) => prev.map((u) => (u.id === targetUserId ? data.user : u)));
      setPasswordDrafts((prev) => ({ ...prev, [targetUserId]: '' }));
      setToastMsg(`Compte ${data.user.username} mis à jour.`);
    } catch {
      setErrorMsg('Erreur réseau.');
    } finally {
      setSavingUserId(null);
    }
  };

  const renderOrderCard = (order, mode) => {
    const elapsedSource =
      mode === 'calling' && order.calling_started_at ? order.calling_started_at : order.created_at;
    const waitInfo = formatWaitLabel(elapsedSource, nowMs);
    const createdInfo = formatWaitLabel(order.created_at, nowMs);
    const itemsSummary = Array.isArray(order.items)
      ? order.items.map((line) => `${line.quantity}x ${line.name}`).join(', ')
      : '';
    const isBusy = busyOrderId === order.id;
    const isRejecting = rejectingOrderId === order.id;

    const urgencyClass =
      waitInfo.urgency === 'critical'
        ? 'bg-rose-500 text-white animate-pulse'
        : waitInfo.urgency === 'warn'
        ? 'bg-mo-yellow text-black'
        : 'bg-emerald-300 text-black';

    return (
      <article
        key={order.id}
        data-admin-order-card={order.order_code}
        className={`rounded-2xl border-2 border-black bg-white p-4 space-y-2.5 shadow-[4px_4px_0px_#000] ${
          mode === 'pending' && waitInfo.urgency === 'critical' ? 'ring-2 ring-rose-500' : ''
        }`}
      >
        {/* Top Row: Code + Elapsed Timer + Branch + MO CLUB */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-black px-2.5 py-1 rounded-lg bg-[#111111] text-mo-yellow border border-black" dir="ltr">
              {order.order_code}
            </span>

            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-black font-mono text-[11px] font-black ${urgencyClass}`}
            >
              <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{mode === 'calling' ? `En appel · ${waitInfo.label}` : waitInfo.label}</span>
            </span>

            {user?.role === 'super_admin' && (
              <span className="px-2 py-0.5 rounded-md bg-[#FFF8E7] border border-black font-mono text-[11px] font-bold text-black">
                {getBranchName(order.branch_id)}
              </span>
            )}
          </div>

          {order.clubMember ? (
            <span
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-mo-yellow text-black border border-black font-mono text-[11px] font-black"
              dir="ltr"
            >
              <Crown className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>
                {order.clubMember.member_code} · {order.clubMember.points_balance.toLocaleString()} pts
              </span>
            </span>
          ) : order.club_opt_in ? (
            <span className="px-2 py-0.5 rounded-full bg-[#FFF8E7] text-[#333333] border border-black/30 font-mono text-[10px] font-bold uppercase">
              +MO CLUB à la livraison
            </span>
          ) : null}
        </div>

        {/* Customer Name + Phone + Total */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h3 className="font-display uppercase text-2xl text-black leading-none truncate">
              {order.customer_name}
            </h3>
            {mode === 'calling' && (
              <span className="font-mono text-[11px] text-[#333333] font-bold">
                (reçue {createdInfo.label})
              </span>
            )}
          </div>

          <span className="font-mono text-lg font-black text-mo-orange shrink-0" dir="ltr">
            {Number(order.total_dzd || 0).toLocaleString()} DA
          </span>
        </div>

        {/* Phone Actions + Compact 1-Line Address */}
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`tel:${order.customer_phone_e164}`}
            className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[#FFF8E7] hover:bg-mo-yellow text-black border-2 border-black font-mono text-xs font-black inline-flex items-center gap-1.5 transition-colors"
            dir="ltr"
          >
            <Phone className="w-3.5 h-3.5 text-mo-orange shrink-0" aria-hidden="true" />
            <span>{order.customer_phone_e164}</span>
          </a>

          <button
            type="button"
            onClick={() => handleCopyPhone(order.id, order.customer_phone_e164)}
            className="min-h-[44px] px-3 py-1.5 rounded-xl bg-white hover:bg-mo-yellow text-black border-2 border-black font-mono text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            {copiedPhoneId === order.id ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{copiedPhoneId === order.id ? 'Copié' : 'Copier'}</span>
          </button>

          <div className="flex-1 min-w-[180px] flex items-center gap-1.5 text-xs font-bold text-[#111111] truncate">
            <MapPin className="w-4 h-4 text-mo-orange shrink-0" aria-hidden="true" />
            <span className="truncate">{order.customer_address}</span>
          </div>
        </div>

        {order.customer_note && (
          <p className="text-xs font-medium text-[#333333] bg-[#FFF8E7] border border-black/15 rounded-lg px-2.5 py-1">
            Note : {order.customer_note}
          </p>
        )}

        {/* Compact Items Summary */}
        <div className="rounded-xl bg-[#FFFDF5] border border-black/20 px-3 py-2 text-xs font-bold text-black">
          {itemsSummary}
        </div>

        {/* Action Buttons */}
        <div className="pt-1 flex flex-wrap items-center gap-2">
          {mode === 'pending' && (
            <>
              <button
                type="button"
                disabled={isBusy}
                data-order-action="calling"
                onClick={() => handleOrderAction(order.id, 'calling')}
                className="flex-1 min-w-[160px] min-h-[44px] px-4 py-2 rounded-xl bg-[#111111] hover:bg-mo-yellow text-mo-yellow hover:text-black border-2 border-black font-sans font-black text-xs uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <PhoneCall className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Appel en cours</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                data-order-action="accepted"
                onClick={() => handleOrderAction(order.id, 'accepted')}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-mo-orange hover:bg-mo-yellow text-black border-2 border-black font-sans font-black text-xs uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Accepter</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => setRejectingOrderId(isRejecting ? null : order.id)}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-rose-200 text-black border-2 border-black font-sans font-black text-xs uppercase tracking-wider inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Refuser</span>
              </button>
            </>
          )}

          {mode === 'calling' && (
            <>
              <button
                type="button"
                disabled={isBusy}
                data-order-action="accepted"
                onClick={() => handleOrderAction(order.id, 'accepted')}
                className="flex-1 min-w-[160px] min-h-[44px] px-4 py-2 rounded-xl bg-mo-orange hover:bg-mo-yellow text-black border-2 border-black font-sans font-black text-xs uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Accepter la commande</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => setRejectingOrderId(isRejecting ? null : order.id)}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-rose-200 text-black border-2 border-black font-sans font-black text-xs uppercase tracking-wider inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Refuser</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleOrderAction(order.id, 'pending')}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#FFF8E7] hover:bg-mo-yellow text-black border-2 border-black font-mono text-[11px] font-black uppercase cursor-pointer transition-colors"
              >
                Remettre en attente
              </button>
            </>
          )}

          {mode === 'accepted' && (
            <>
              <button
                type="button"
                disabled={isBusy}
                data-order-action="completed"
                onClick={() => handleOrderAction(order.id, 'completed')}
                className="flex-1 min-w-[180px] min-h-[48px] px-4 py-2.5 rounded-xl bg-emerald-300 hover:bg-mo-yellow text-black border-2 border-black shadow-[3px_3px_0px_#000] font-sans font-black text-xs uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {order.club_opt_in
                    ? `Terminée / Payée (+${Number(order.total_dzd || 0).toLocaleString()} pts)`
                    : 'Terminée / Payée'}
                </span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => setRejectingOrderId(isRejecting ? null : order.id)}
                className="min-h-[48px] px-3.5 py-2 rounded-xl bg-white hover:bg-rose-200 text-black border-2 border-black font-sans font-black text-xs uppercase tracking-wider inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Annuler</span>
              </button>
            </>
          )}
        </div>

        {/* Inline Quick Rejection Presets */}
        {isRejecting && (
          <div className="pt-2 border-t border-black/15 flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-black uppercase text-[#333333]">
              Motif :
            </span>
            {REJECT_PRESETS.map((reason) => (
              <button
                key={reason}
                type="button"
                disabled={isBusy}
                onClick={() => handleOrderAction(order.id, 'rejected', reason)}
                className="min-h-[44px] px-3 py-1.5 rounded-xl bg-rose-100 hover:bg-rose-300 text-black border-2 border-black font-mono text-xs font-black cursor-pointer transition-colors"
              >
                {reason}
              </button>
            ))}
          </div>
        )}
      </article>
    );
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#FFFDF5] flex items-center justify-center font-mono text-sm font-black text-black">
        Chargement de MO PIZZA Dispatch...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FFFDF5] text-[#111111] font-sans">
      {/* Header Bar */}
      <header className="sticky top-0 z-40 bg-[#111111] text-[#FFFDF5] border-b-3 border-black px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <a
            href="/"
            className="w-11 h-11 rounded-xl bg-white hover:bg-mo-yellow text-black border-2 border-black flex items-center justify-center shrink-0 transition-colors"
            aria-label="Retour au site"
            title="Retour au site"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </a>
          <div className="min-w-0">
            <h1 className="font-display uppercase text-2xl sm:text-3xl leading-none text-mo-yellow truncate">
              MO PIZZA DISPATCH
            </h1>
            <span className="block font-mono text-[11px] font-bold text-[#FFFDF5]/80 truncate">
              {user ? `${user.displayName} (@${user.username})` : 'Portail Agences & HQ'}
            </span>
          </div>
        </div>

        {user && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleSound}
              aria-pressed={soundEnabled}
              className={`min-h-[44px] px-3 py-2 rounded-xl border-2 border-black font-mono text-xs font-black uppercase inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                soundEnabled
                  ? 'bg-mo-yellow text-black hover:bg-mo-orange'
                  : 'bg-white/15 text-[#FFFDF5] hover:bg-white/25'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{soundEnabled ? 'Son ON' : 'Son OFF'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                ensureAudioContext();
                playChime();
              }}
              className="min-h-[44px] px-3 py-2 rounded-xl bg-white hover:bg-mo-yellow text-black border-2 border-black font-mono text-xs font-black uppercase inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Bell className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Tester son</span>
            </button>

            {notifPermission === 'default' && (
              <button
                type="button"
                onClick={handleRequestNotifications}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-mo-orange hover:bg-mo-yellow text-black border-2 border-black font-mono text-xs font-black uppercase cursor-pointer transition-colors"
              >
                Activer alertes PC
              </button>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[44px] px-3 py-2 rounded-xl bg-mo-orange hover:bg-mo-yellow text-black border-2 border-black font-mono text-xs font-black uppercase inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Déconnexion</span>
            </button>
          </div>
        )}
      </header>

      {!user ? (
        /* 6-User Login Gate */
        <main className="max-w-md mx-auto px-4 py-10 sm:py-16">
          <section className="rounded-3xl bg-white border-3 border-black p-6 shadow-[6px_6px_0px_#000] space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-mo-yellow border-2 border-black flex items-center justify-center shrink-0">
                <Lock className="w-6 h-6 text-black" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display uppercase text-3xl text-black leading-none">
                  Connexion Agence
                </h2>
                <p className="text-xs text-[#333333] font-medium mt-1">
                  Accès réservé aux équipes MO PIZZA.
                </p>
              </div>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-username"
                  className="block text-xs font-mono font-black uppercase text-[#111111] mb-1.5"
                >
                  Identifiant
                </label>
                <input
                  id="admin-username"
                  data-admin-username="true"
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Votre identifiant"
                  className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-[#FFFDF5] text-black placeholder:text-[#555555] border-2 border-black font-mono text-sm font-bold"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-mono font-black uppercase text-[#111111] mb-1.5"
                >
                  Mot de passe
                </label>
                <input
                  id="admin-password"
                  data-admin-password="true"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-[#FFFDF5] text-black placeholder:text-[#555555] border-2 border-black font-mono text-sm font-bold"
                />
              </div>

              {loginError && (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-100 border-2 border-black px-3.5 py-2.5 text-xs font-bold text-black"
                >
                  {loginError}
                </div>
              )}

              <button
                type="submit"
                data-admin-login-btn="true"
                disabled={isLoggingIn}
                className="w-full min-h-[52px] rounded-2xl bg-mo-orange hover:bg-mo-yellow disabled:opacity-60 text-black font-sans font-black text-sm uppercase tracking-wider border-2 border-black shadow-[4px_4px_0px_#000] cursor-pointer transition-colors"
              >
                {isLoggingIn ? 'Connexion...' : 'Ouvrir le poste'}
              </button>
            </form>
          </section>
        </main>
      ) : (
        /* Authenticated Workspace */
        <main data-admin-workspace="true" className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-5">
          {/* Primary Navigation Tabs + Refresh */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('orders')}
                className={`min-h-[44px] px-4 py-2 rounded-xl border-2 border-black font-sans font-black text-xs uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  activeTab === 'orders'
                    ? 'bg-mo-orange text-black shadow-[3px_3px_0px_#000]'
                    : 'bg-white hover:bg-mo-yellow text-black'
                }`}
              >
                <ClipboardList className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Commandes</span>
                {summary.pendingCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-black text-mo-yellow font-mono text-[11px] font-black">
                    {summary.pendingCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('club')}
                className={`min-h-[44px] px-4 py-2 rounded-xl border-2 border-black font-sans font-black text-xs uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  activeTab === 'club'
                    ? 'bg-mo-orange text-black shadow-[3px_3px_0px_#000]'
                    : 'bg-white hover:bg-mo-yellow text-black'
                }`}
              >
                <QrCode className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Caisse MO CLUB</span>
              </button>

              <button
                type="button"
                data-admin-tab="customers"
                onClick={() => setActiveTab('customers')}
                className={`min-h-[44px] px-4 py-2 rounded-xl border-2 border-black font-sans font-black text-xs uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  activeTab === 'customers'
                    ? 'bg-mo-orange text-black shadow-[3px_3px_0px_#000]'
                    : 'bg-white hover:bg-mo-yellow text-black'
                }`}
              >
                <Contact className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Clients</span>
              </button>

              {user.role === 'super_admin' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('team')}
                  className={`min-h-[44px] px-4 py-2 rounded-xl border-2 border-black font-sans font-black text-xs uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors ${
                    activeTab === 'team'
                      ? 'bg-mo-orange text-black shadow-[3px_3px_0px_#000]'
                      : 'bg-white hover:bg-mo-yellow text-black'
                  }`}
                >
                  <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Équipe (6)</span>
                </button>
              )}
            </div>

            {(activeTab === 'orders' || activeTab === 'customers') && (
              <button
                type="button"
                onClick={() =>
                  activeTab === 'orders'
                    ? fetchOrders(true)
                    : setCustomersRefreshNonce((n) => n + 1)
                }
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-mo-yellow text-black border-2 border-black font-mono text-xs font-black uppercase inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    (activeTab === 'orders' ? isLoadingOrders : isLoadingCustomers)
                      ? 'animate-spin'
                      : ''
                  }`}
                  aria-hidden="true"
                />
                <span>Actualiser</span>
              </button>
            )}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-2xl bg-rose-100 border-2 border-black px-4 py-3 text-xs font-black text-black"
            >
              {errorMsg}
            </div>
          )}

          {toastMsg && (
            <div
              role="status"
              className="rounded-2xl bg-emerald-300 border-2 border-black px-4 py-3 text-xs font-black text-black flex items-center gap-2 shadow-[3px_3px_0px_#000]"
            >
              <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{toastMsg}</span>
            </div>
          )}

          {/* TAB 1: ORDERS DISPATCH */}
          {activeTab === 'orders' && (
            <div className="space-y-6">
              {/* Super-Admin Branch Filter Strip */}
              {user.role === 'super_admin' && (
                <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar pb-1">
                  <button
                    type="button"
                    onClick={() => handleBranchFilterChange('all')}
                    className={`shrink-0 min-h-[44px] px-3.5 py-2 rounded-xl border-2 border-black font-mono text-xs font-black uppercase cursor-pointer transition-colors ${
                      branchFilter === 'all'
                        ? 'bg-black text-mo-yellow'
                        : 'bg-white hover:bg-mo-yellow text-black'
                    }`}
                  >
                    Toutes (5)
                  </button>
                  {branchesInfo.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => handleBranchFilterChange(b.id)}
                      className={`shrink-0 min-h-[44px] px-3.5 py-2 rounded-xl border-2 border-black font-mono text-xs font-black uppercase cursor-pointer transition-colors ${
                        branchFilter === b.id
                          ? 'bg-black text-mo-yellow'
                          : 'bg-white hover:bg-mo-yellow text-black'
                      }`}
                    >
                      {b.name}
                    </button>
                  ))}
                </div>
              )}

              {/* Compact Flat Summary Bar */}
              <div className="rounded-2xl border-2 border-black bg-white grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-black/15">
                <div className="p-3.5">
                  <span className="block font-mono text-[11px] font-bold uppercase text-[#333333]">
                    À appeler
                  </span>
                  <span className="font-display text-3xl text-mo-orange" dir="ltr">
                    {summary.pendingCount}
                  </span>
                </div>
                <div className="p-3.5">
                  <span className="block font-mono text-[11px] font-bold uppercase text-[#333333]">
                    Appel / Livraison
                  </span>
                  <span className="font-display text-3xl text-black" dir="ltr">
                    {summary.callingCount + summary.acceptedCount}
                  </span>
                </div>
                <div className="p-3.5">
                  <span className="block font-mono text-[11px] font-bold uppercase text-[#333333]">
                    Terminées (24h)
                  </span>
                  <span className="font-display text-3xl text-emerald-700" dir="ltr">
                    {summary.completed24hCount}
                  </span>
                </div>
                <div className="p-3.5">
                  <span className="block font-mono text-[11px] font-bold uppercase text-[#333333]">
                    Total (24h)
                  </span>
                  <span className="font-display text-3xl text-black" dir="ltr">
                    {Number(summary.revenue24hDzd || 0).toLocaleString()} DA
                  </span>
                </div>
              </div>

              {/* Priority Section 1: Pending Calls */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display uppercase text-2xl sm:text-3xl text-black">
                    En attente d'appel ({pendingOrders.length})
                  </h2>
                </div>

                {pendingOrders.length === 0 ? (
                  <div className="rounded-2xl border-2 border-dashed border-black/30 bg-white/70 px-5 py-8 text-center text-sm font-bold text-[#333333]">
                    Aucune commande en attente d'appel pour le moment.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {pendingOrders.map((order) => renderOrderCard(order, 'pending'))}
                  </div>
                )}
              </section>

              {/* Section 2: Active Calls + Delivery Queue */}
              {(callingOrders.length > 0 || acceptedOrders.length > 0) && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <section className="space-y-3">
                    <h2 className="font-display uppercase text-2xl text-black">
                      Appel en cours ({callingOrders.length})
                    </h2>
                    {callingOrders.length === 0 ? (
                      <p className="text-xs font-mono text-[#444444]">Aucun appel en cours.</p>
                    ) : (
                      <div className="space-y-3">
                        {callingOrders.map((order) => renderOrderCard(order, 'calling'))}
                      </div>
                    )}
                  </section>

                  <section className="space-y-3">
                    <h2 className="font-display uppercase text-2xl text-black">
                      Acceptées / En livraison ({acceptedOrders.length})
                    </h2>
                    {acceptedOrders.length === 0 ? (
                      <p className="text-xs font-mono text-[#444444]">Aucune livraison en cours.</p>
                    ) : (
                      <div className="space-y-3">
                        {acceptedOrders.map((order) => renderOrderCard(order, 'accepted'))}
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* Section 3: Collapsible 24h History */}
              <section className="pt-2">
                <button
                  type="button"
                  onClick={() => setHistoryOpen((v) => !v)}
                  className="min-h-[44px] w-full flex items-center justify-between px-4 py-2.5 rounded-2xl bg-white border-2 border-black font-mono text-xs font-black uppercase text-black cursor-pointer hover:bg-mo-yellow transition-colors"
                >
                  <span>Historique des dernières 24h ({historyOrders.length})</span>
                  {historyOpen ? (
                    <ChevronUp className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                </button>

                {historyOpen && historyOrders.length > 0 && (
                  <div className="mt-3 rounded-2xl border-2 border-black bg-white divide-y divide-black/15">
                    {historyOrders.map((order) => (
                      <div
                        key={order.id}
                        className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-black text-black me-2" dir="ltr">
                            {order.order_code}
                          </span>
                          <span className="font-bold text-black">{order.customer_name}</span>
                          <span className="text-[#444444] mx-2">•</span>
                          <span className="text-[#444444]">{order.customer_address}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-black text-black" dir="ltr">
                            {Number(order.total_dzd || 0).toLocaleString()} DA
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full border border-black font-mono text-[10px] font-black uppercase ${
                              order.status === 'completed'
                                ? 'bg-emerald-300 text-black'
                                : 'bg-rose-200 text-black'
                            }`}
                          >
                            {order.status === 'completed' ? 'Terminée' : 'Refusée'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 2: EMBEDDED WALK-IN MO CLUB SCANNER */}
          {activeTab === 'club' && (
            <div className="pt-1">
              <StaffScanner
                sessionMode={true}
                lockedBranchId={user.role === 'branch' ? user.branchId : null}
              />
            </div>
          )}

          {/* TAB 3: UNIFIED CUSTOMERS DIRECTORY */}
          {activeTab === 'customers' && (
            <AdminCustomersPanel
              user={user}
              branchFilter={branchFilter}
              onBranchFilterChange={handleBranchFilterChange}
              refreshNonce={customersRefreshNonce}
              onLoadingChange={setIsLoadingCustomers}
              onSessionExpired={() => setUser(null)}
            />
          )}

          {/* TAB 4: SUPER-ADMIN TEAM MANAGEMENT (6 ACCOUNTS) */}
          {activeTab === 'team' && user.role === 'super_admin' && (
            <section className="space-y-4">
              <h2 className="font-display uppercase text-3xl text-black">
                Comptes Agences &amp; HQ (6)
              </h2>

              {teamLoading ? (
                <p className="font-mono text-xs font-bold text-[#333333]">Chargement...</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {teamUsers.map((u) => (
                    <div
                      key={u.id}
                      className="rounded-2xl border-2 border-black bg-white p-4 shadow-[4px_4px_0px_#000] space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="font-mono text-xs font-black uppercase text-mo-orange block">
                            @{u.username} • {u.role === 'super_admin' ? 'HQ Super-Admin' : 'Agence'}
                          </span>
                          <h3 className="font-display text-xl uppercase text-black">
                            {u.display_name}
                          </h3>
                        </div>

                        {u.role !== 'super_admin' && (
                          <button
                            type="button"
                            disabled={savingUserId === u.id}
                            onClick={() => handleUpdateUser(u.id, { isActive: !u.is_active })}
                            className={`min-h-[44px] px-3 py-1.5 rounded-xl border-2 border-black font-mono text-xs font-black uppercase cursor-pointer transition-colors ${
                              u.is_active ? 'bg-emerald-300 text-black' : 'bg-rose-200 text-black'
                            }`}
                          >
                            {u.is_active ? 'Actif' : 'Désactivé'}
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="password"
                          value={passwordDrafts[u.id] || ''}
                          onChange={(e) =>
                            setPasswordDrafts((prev) => ({ ...prev, [u.id]: e.target.value }))
                          }
                          placeholder="Nouveau mot de passe (min 6)"
                          aria-label={`Nouveau mot de passe pour ${u.username}`}
                          className="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-xl bg-[#FFFDF5] text-black placeholder:text-[#555555] border-2 border-black font-mono text-xs font-bold"
                        />
                        <button
                          type="button"
                          disabled={savingUserId === u.id || (passwordDrafts[u.id] || '').length < 6}
                          onClick={() =>
                            handleUpdateUser(u.id, { newPassword: passwordDrafts[u.id] })
                          }
                          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-black hover:bg-mo-orange text-mo-yellow hover:text-black disabled:opacity-40 border-2 border-black font-mono text-xs font-black uppercase inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
                        >
                          <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Changer</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </main>
      )}
    </div>
  );
};
