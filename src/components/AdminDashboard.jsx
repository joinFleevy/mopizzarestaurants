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
  Contact,
  Building2,
  Megaphone
} from 'lucide-react';
import branchesInfo from '../data/branches_info.json';
import { StaffScanner } from './StaffScanner.jsx';
import { AdminCustomersPanel } from './AdminCustomersPanel.jsx';
import { AdminFranchisesPanel } from './AdminFranchisesPanel.jsx';
import { AdminPushPanel } from './AdminPushPanel.jsx';
import { adminLocales } from './adminLocales.js';
import {
  SOUND_PRESETS,
  DEFAULT_SOUND_PRESET,
  isValidSoundPreset,
  getSoundPresetMeta,
  playDispatchSound
} from '../utils/dispatchAlertAudio.js';

const SOUND_PREF_KEY = 'mopizza_dispatch_sound';
const SOUND_PRESET_KEY = 'mopizza_dispatch_sound_preset';
const FILTER_BRANCH_KEY = 'mopizza_dispatch_branch_filter';
const URGENT_WAIT_MINUTES = 3;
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
  const [adminLang, setAdminLang] = useState('fr');
  const [activeTab, setActiveTab] = useState('orders'); // 'orders' | 'club' | 'customers' | 'franchises' | 'team'
  const [branchFilter, setBranchFilter] = useState('all');
  const [customersRefreshNonce, setCustomersRefreshNonce] = useState(0);
  const [franchisesRefreshNonce, setFranchisesRefreshNonce] = useState(0);
  const [pushRefreshNonce, setPushRefreshNonce] = useState(0);
  const [newFranchisesCount, setNewFranchisesCount] = useState(0);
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
  const [soundPreset, setSoundPreset] = useState(DEFAULT_SOUND_PRESET);
  const [soundMenuOpen, setSoundMenuOpen] = useState(false);
  const [audioLocked, setAudioLocked] = useState(false);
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
  const soundEnabledRef = useRef(true);
  const soundPresetRef = useRef(DEFAULT_SOUND_PRESET);
  const serverOffsetMsRef = useRef(0);
  const pendingOrdersRef = useRef([]);
  const soundMenuRef = useRef(null);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    soundPresetRef.current = soundPreset;
  }, [soundPreset]);

  useEffect(() => {
    serverOffsetMsRef.current = serverOffsetMs;
  }, [serverOffsetMs]);

  const ensureAudioContext = ({ attemptResume = true } = {}) => {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      const ctx = new AudioCtx();
      ctx.onstatechange = () => {
        setAudioLocked(ctx.state === 'suspended');
      };
      audioCtxRef.current = ctx;
    }

    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      setAudioLocked(true);
      if (attemptResume) {
        ctx
          .resume()
          .then(() => {
            setAudioLocked(ctx.state === 'suspended');
          })
          .catch(() => {
            setAudioLocked(true);
          });
      }
    } else {
      setAudioLocked(false);
    }
    return ctx;
  };

  const triggerAlert = ({ urgent = false, presetOverride = null } = {}) => {
    const activePreset = presetOverride || soundPresetRef.current;

    try {
      const ctx = ensureAudioContext({ attemptResume: true });
      if (ctx) {
        playDispatchSound(ctx, activePreset, { urgent });
        if (ctx.state === 'suspended') {
          setAudioLocked(true);
        }
      }
    } catch {
      // Ignore autoplay lock before first gesture
    }
  };

  // Restore sound & filter prefs
  useEffect(() => {
    try {
      const savedSound = localStorage.getItem(SOUND_PREF_KEY);
      if (savedSound === 'false') {
        setSoundEnabled(false);
        soundEnabledRef.current = false;
      }
      const savedPreset = localStorage.getItem(SOUND_PRESET_KEY);
      if (isValidSoundPreset(savedPreset)) {
        setSoundPreset(savedPreset);
        soundPresetRef.current = savedPreset;
      }
      const savedBranchFilter = localStorage.getItem(FILTER_BRANCH_KEY);
      if (savedBranchFilter) setBranchFilter(savedBranchFilter);
      const savedAdminLang = localStorage.getItem('mopizza_admin_lang');
      if (savedAdminLang === 'ar' || savedAdminLang === 'fr') setAdminLang(savedAdminLang);
    } catch {
      // Ignore storage error
    }
  }, []);

  const handleAdminLangChange = (nextLang) => {
    setAdminLang(nextLang);
    try {
      localStorage.setItem('mopizza_admin_lang', nextLang);
    } catch {
      // Ignore storage error
    }
  };

  // Probe autoplay state on cookie auto-login without stealing a gesture
  useEffect(() => {
    if (user && soundEnabled) {
      ensureAudioContext({ attemptResume: false });
    }
  }, [user, soundEnabled]);

  // Unlock suspended AudioContext on any pointer or keyboard interaction
  useEffect(() => {
    if (!audioLocked) return;
    const handleUnlockGesture = () => {
      ensureAudioContext({ attemptResume: true });
    };
    window.addEventListener('pointerdown', handleUnlockGesture);
    window.addEventListener('keydown', handleUnlockGesture);
    return () => {
      window.removeEventListener('pointerdown', handleUnlockGesture);
      window.removeEventListener('keydown', handleUnlockGesture);
    };
  }, [audioLocked]);

  // Close sound menu popover on outside click or Escape
  useEffect(() => {
    if (!soundMenuOpen) return;
    const handleOutside = (e) => {
      if (soundMenuRef.current && !soundMenuRef.current.contains(e.target)) {
        setSoundMenuOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setSoundMenuOpen(false);
    };
    document.addEventListener('pointerdown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [soundMenuOpen]);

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
      const nowLiveMs = Date.now() + serverOffsetMsRef.current;
      const hasUrgent = currentPending.some(
        (o) => formatWaitLabel(o.created_at, nowLiveMs).minutes >= URGENT_WAIT_MINUTES
      );

      // Sound + desktop notification logic (covers both live arrivals & returning while uncalled!)
      if (soundEnabledRef.current && currentPending.length > 0) {
        if (isInitialOrdersLoadRef.current || newArrivals.length > 0) {
          triggerAlert({ urgent: hasUrgent });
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

  const hasUrgentPending = useMemo(
    () =>
      pendingOrders.some(
        (o) => formatWaitLabel(o.created_at, nowMs).minutes >= URGENT_WAIT_MINUTES
      ),
    [pendingOrders, nowMs]
  );

  useEffect(() => {
    pendingOrdersRef.current = pendingOrders;
  }, [pendingOrders]);

  // Repeat alert chime every 10s (8s if >= 3 min waiting) while any order waits uncalled, plus tab badge
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title =
        pendingOrders.length > 0
          ? `(${pendingOrders.length}) Commandes • MO PIZZA`
          : baseTitleRef.current;
    }

    if (!user || !soundEnabled || pendingOrders.length === 0) {
      return;
    }

    const intervalMs = hasUrgentPending ? 8000 : 10000;
    const repeatTimer = setInterval(() => {
      triggerAlert({ urgent: hasUrgentPending });
    }, intervalMs);

    return () => clearInterval(repeatTimer);
  }, [user, soundEnabled, pendingOrders.length, hasUrgentPending]);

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
    setSoundMenuOpen(false);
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
    soundEnabledRef.current = next;
    setSoundEnabled(next);
    try {
      localStorage.setItem(SOUND_PREF_KEY, String(next));
    } catch {
      // Ignore storage error
    }
    if (next) {
      triggerAlert();
    }
  };

  const handleSelectPreset = (presetId) => {
    if (!isValidSoundPreset(presetId)) return;
    soundPresetRef.current = presetId;
    setSoundPreset(presetId);
    try {
      localStorage.setItem(SOUND_PRESET_KEY, presetId);
    } catch {
      // Ignore storage error
    }
    triggerAlert({ presetOverride: presetId });
  };

  const handleUnlockAudio = () => {
    ensureAudioContext({ attemptResume: true });
    triggerAlert();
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
        ? 'bg-rose-600 text-white animate-pulse'
        : waitInfo.urgency === 'warn'
        ? 'bg-amber-50 text-amber-900 border border-amber-200'
        : 'bg-emerald-50 text-emerald-800 border border-emerald-200';

    return (
      <article
        key={order.id}
        data-admin-order-card={order.order_code}
        className={`rounded-2xl border bg-white p-4 sm:p-5 space-y-3 shadow-[0_6px_20px_rgba(23,20,17,0.05)] ${
          mode === 'pending' && waitInfo.urgency === 'critical'
            ? 'border-rose-400 ring-1 ring-rose-300'
            : 'border-[#171411]/12'
        }`}
      >
        {/* Top Row: Code + Elapsed Timer + Branch + MO CLUB */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="font-mono text-xs font-bold px-2.5 py-1 rounded-md bg-[#15110D] text-[#F4BC2E]"
              dir="ltr"
            >
              {order.order_code}
            </span>

            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-mono text-xs font-bold ${urgencyClass}`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{mode === 'calling' ? `En appel · ${waitInfo.label}` : waitInfo.label}</span>
            </span>

            {user?.role === 'super_admin' && (
              <span className="px-2.5 py-1 rounded-md bg-[#F1EEE7] font-mono text-xs font-bold text-[#3C372F]">
                {getBranchName(order.branch_id)}
              </span>
            )}
          </div>

          {order.clubMember ? (
            <span
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-900 border border-amber-200 font-mono text-xs font-bold"
              dir="ltr"
            >
              <Crown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {order.clubMember.member_code} ·{' '}
                {order.clubMember.points_balance.toLocaleString('fr-FR')} pts
              </span>
            </span>
          ) : order.club_opt_in ? (
            <span className="px-2.5 py-1 rounded-full bg-[#F1EEE7] text-[#B8440A] font-mono text-xs font-bold uppercase">
              +MO CLUB à la livraison
            </span>
          ) : null}
        </div>

        {/* Customer Name + Phone + Total */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h3 className="font-display font-black uppercase text-xl sm:text-2xl tracking-[-0.02em] text-[#171411] leading-none truncate">
              {order.customer_name}
            </h3>
            {mode === 'calling' && (
              <span className="font-mono text-xs text-[#625B51] font-semibold">
                (reçue {createdInfo.label})
              </span>
            )}
          </div>

          <span className="font-mono text-lg font-bold text-[#B8440A] tabular-nums shrink-0" dir="ltr">
            {Number(order.total_dzd || 0).toLocaleString('fr-FR')} DA
          </span>
        </div>

        {/* Phone Actions + Compact 1-Line Address */}
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`tel:${order.customer_phone_e164}`}
            className="min-h-[44px] px-3 py-1.5 rounded-[4px] bg-[#FBFAF7] hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/15 font-mono text-[13px] font-bold inline-flex items-center gap-1.5 transition-colors"
            dir="ltr"
          >
            <Phone className="w-4 h-4 text-[#B8440A] shrink-0" aria-hidden="true" />
            <span>{order.customer_phone_e164}</span>
          </a>

          <button
            type="button"
            onClick={() => handleCopyPhone(order.id, order.customer_phone_e164)}
            className="min-h-[44px] px-3 py-1.5 rounded-[4px] bg-[#FBFAF7] hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/15 font-mono text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            {copiedPhoneId === order.id ? (
              <Check className="w-4 h-4 text-emerald-700" aria-hidden="true" />
            ) : (
              <Copy className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{copiedPhoneId === order.id ? 'Copié' : 'Copier'}</span>
          </button>

          <div className="flex-1 min-w-[180px] flex items-center gap-1.5 text-sm font-medium text-[#3C372F] truncate">
            <MapPin className="w-4 h-4 text-[#B8440A] shrink-0" aria-hidden="true" />
            <span className="truncate">{order.customer_address}</span>
          </div>
        </div>

        {order.customer_note && (
          <p className="text-sm text-[#3C372F] bg-[#F1EEE7] rounded-lg px-3 py-2">
            Note : {order.customer_note}
          </p>
        )}

        {/* Compact Items Summary */}
        <div className="rounded-xl bg-[#FBFAF7] border border-[#171411]/10 px-3.5 py-2.5 text-sm font-semibold text-[#171411]">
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
                className="flex-1 min-w-[160px] min-h-[44px] px-4 py-2 rounded-[4px] bg-[#15110D] hover:bg-[#C4490B] disabled:opacity-60 text-white font-sans font-bold text-[13px] uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <PhoneCall className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Appel en cours</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                data-order-action="accepted"
                onClick={() => handleOrderAction(order.id, 'accepted')}
                className="min-h-[44px] px-4 py-2 rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] disabled:opacity-60 text-white font-sans font-bold text-[13px] uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Accepter</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => setRejectingOrderId(isRejecting ? null : order.id)}
                className="min-h-[44px] px-3.5 py-2 rounded-[4px] bg-white hover:bg-rose-50 disabled:opacity-60 text-rose-800 border border-rose-300 font-sans font-bold text-[13px] uppercase tracking-wider inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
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
                className="flex-1 min-w-[160px] min-h-[44px] px-4 py-2 rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] disabled:opacity-60 text-white font-sans font-bold text-[13px] uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Accepter la commande</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => setRejectingOrderId(isRejecting ? null : order.id)}
                className="min-h-[44px] px-3.5 py-2 rounded-[4px] bg-white hover:bg-rose-50 disabled:opacity-60 text-rose-800 border border-rose-300 font-sans font-bold text-[13px] uppercase tracking-wider inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Refuser</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleOrderAction(order.id, 'pending')}
                className="min-h-[44px] px-3.5 py-2 rounded-[4px] bg-[#FBFAF7] hover:bg-[#F1EEE7] disabled:opacity-60 text-[#171411] border border-[#171411]/15 font-sans text-[13px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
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
                className="flex-1 min-w-[180px] min-h-[48px] px-4 py-2.5 rounded-[4px] bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-sans font-bold text-[13px] uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {order.club_opt_in
                    ? `Terminée / Payée (+${Number(order.total_dzd || 0).toLocaleString('fr-FR')} pts)`
                    : 'Terminée / Payée'}
                </span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => setRejectingOrderId(isRejecting ? null : order.id)}
                className="min-h-[48px] px-3.5 py-2 rounded-[4px] bg-white hover:bg-rose-50 disabled:opacity-60 text-rose-800 border border-rose-300 font-sans font-bold text-[13px] uppercase tracking-wider inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Annuler</span>
              </button>
            </>
          )}
        </div>

        {/* Inline Quick Rejection Presets */}
        {isRejecting && (
          <div className="pt-2.5 border-t border-[#171411]/10 flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold uppercase text-[#625B51]">
              Motif :
            </span>
            {REJECT_PRESETS.map((reason) => (
              <button
                key={reason}
                type="button"
                disabled={isBusy}
                onClick={() => handleOrderAction(order.id, 'rejected', reason)}
                className="min-h-[44px] px-3 py-1.5 rounded-[4px] bg-rose-50 hover:bg-rose-100 disabled:opacity-60 text-rose-900 border border-rose-200 font-sans text-[13px] font-semibold cursor-pointer transition-colors"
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
      <div className="min-h-screen bg-[#FBFAF7] flex items-center justify-center font-mono text-sm font-semibold text-[#3C372F]">
        Chargement de MO PIZZA Dispatch...
      </div>
    );
  }

  const activePresetMeta = getSoundPresetMeta(soundPreset);
  const t = adminLocales[adminLang] || adminLocales.fr;
  const isRtl = adminLang === 'ar';

  return (
    <div className="min-h-screen bg-[#FBFAF7] text-[#171411] font-sans" dir={isRtl ? 'rtl' : 'ltr'}>
      {/* Header Bar */}
      <header className="sticky top-0 z-40 bg-[#15110D] text-[#FBFAF7] border-b border-white/10 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <a
            href="/"
            className="w-11 h-11 rounded-[4px] bg-white/10 hover:bg-white/20 text-white border border-white/15 flex items-center justify-center shrink-0 transition-colors"
            aria-label="Retour au site"
            title="Retour au site"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </a>
          <div className="w-10 h-10 rounded-lg bg-[#ED732D] overflow-hidden shrink-0">
            <img
              src="/logo.svg"
              alt="MO PIZZA"
              width="40"
              height="40"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <h1 className="font-display font-black uppercase text-xl sm:text-2xl tracking-[-0.02em] leading-none text-white truncate">
              MO PIZZA <span className="text-[#ED732D]">DISPATCH</span>
            </h1>
            <span className="block font-mono text-xs font-medium text-white/70 truncate mt-0.5">
              {user ? `${user.displayName} (@${user.username})` : t.portalSub}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* FR / AR Language Toggle for Branch Staff */}
          <div
            role="group"
            aria-label="Admin language"
            className="flex items-center rounded-[4px] border border-white/15 bg-white/10 p-0.5"
          >
            {['fr', 'ar'].map((code) => (
              <button
                key={code}
                type="button"
                data-admin-lang={code}
                onClick={() => handleAdminLangChange(code)}
                aria-pressed={adminLang === code}
                className={`min-w-[38px] min-h-[38px] px-2 rounded-[3px] text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                  adminLang === code
                    ? 'bg-[#ED732D] text-white'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>

        {user && (
          <>
            <button
              type="button"
              data-sound-toggle="true"
              onClick={handleToggleSound}
              aria-pressed={soundEnabled}
              className={`min-h-[44px] px-3 py-2 rounded-[4px] font-sans text-[13px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                soundEnabled
                  ? 'bg-[#F4BC2E]/15 text-[#F4BC2E] border border-[#F4BC2E]/35 hover:bg-[#F4BC2E]/25'
                  : 'bg-white/10 text-white/75 border border-white/15 hover:bg-white/20'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{soundEnabled ? t.soundOn : t.soundOff}</span>
            </button>

            <div ref={soundMenuRef} className="relative">
              <button
                type="button"
                data-sound-menu-trigger="true"
                onClick={() => setSoundMenuOpen((open) => !open)}
                aria-haspopup="dialog"
                aria-expanded={soundMenuOpen}
                aria-label="Choisir le son d'alerte"
                className="min-h-[44px] px-3 py-2 rounded-[4px] bg-white/10 hover:bg-white/20 text-white border border-white/15 font-sans text-[13px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Bell className="w-4 h-4 shrink-0 text-[#F4BC2E]" aria-hidden="true" />
                <span className="hidden md:inline">{activePresetMeta.shortLabel}</span>
                <ChevronDown
                  className={`w-4 h-4 shrink-0 text-white/70 transition-transform ${
                    soundMenuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {soundMenuOpen && (
                <div
                  role="dialog"
                  aria-label="Paramètres d'alerte sonore"
                  data-sound-menu-panel="true"
                  className="fixed inset-x-4 top-[72px] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 z-50 rounded-xl bg-white text-[#171411] border border-[#171411]/12 shadow-[0_24px_60px_rgba(23,20,17,0.28)] p-4 space-y-3.5 text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-sans text-sm font-bold text-[#171411]">
                      Alerte sonore caisse
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSoundMenuOpen(false)}
                      aria-label="Fermer le menu son"
                      className="w-10 h-10 -my-1 -mr-1 rounded-[4px] hover:bg-[#F1EEE7] text-[#3C372F] flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div role="radiogroup" aria-label="Style d’alerte sonore" className="space-y-2">
                    {SOUND_PRESETS.map((preset) => {
                      const isSelected = soundPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          data-sound-preset={preset.id}
                          onClick={() => handleSelectPreset(preset.id)}
                          className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer flex items-start gap-2.5 ${
                            isSelected
                              ? 'bg-[#FBFAF7] border-[#C4490B]'
                              : 'bg-white border-[#171411]/12 hover:bg-[#FBFAF7]'
                          }`}
                        >
                          <span
                            className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                              isSelected
                                ? 'border-[#C4490B] bg-[#C4490B] text-white'
                                : 'border-[#171411]/30 bg-white'
                            }`}
                            aria-hidden="true"
                          >
                            {isSelected && <Check className="w-2.5 h-2.5" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-1.5">
                              <span className="font-sans text-sm font-bold text-[#171411]">
                                {preset.label}
                              </span>
                              {preset.recommended && (
                                <span className="px-1.5 py-0.5 rounded bg-[#FFF7ED] text-[#C4490B] border border-[#C4490B]/20 text-[11px] font-semibold">
                                  Recommandé
                                </span>
                              )}
                            </span>
                            <span className="block text-xs text-[#4F483F] mt-0.5 leading-snug">
                              {preset.description}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="rounded-lg bg-[#F1EEE7]/80 px-3 py-2 text-xs text-[#3C372F]">
                    Rappel auto toutes les 10s en attente · alerte urgente après 3 min.
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-sound-test-normal="true"
                      onClick={() => triggerAlert({ urgent: false })}
                      className="min-h-[44px] px-3 py-2 rounded-[4px] bg-[#15110D] hover:bg-[#C4490B] text-white font-sans text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors"
                    >
                      Tester
                    </button>
                    <button
                      type="button"
                      data-sound-test-urgent="true"
                      onClick={() => triggerAlert({ urgent: true })}
                      className="min-h-[44px] px-3 py-2 rounded-[4px] bg-white hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/15 font-sans text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors"
                    >
                      Tester urgent
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              data-sound-quick-test="true"
              onClick={() => triggerAlert()}
              aria-label="Tester le son"
              title="Tester le son"
              className="min-h-[44px] px-3 py-2 rounded-[4px] bg-white/10 hover:bg-white/20 text-white border border-white/15 font-sans text-[13px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Bell className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline">{t.testBtn}</span>
            </button>

            {notifPermission === 'default' && (
              <button
                type="button"
                onClick={handleRequestNotifications}
                className="min-h-[44px] px-3 py-2 rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] text-white font-sans text-[13px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
              >
                {t.enableAlerts}
              </button>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[44px] px-3 py-2 rounded-[4px] bg-white/10 hover:bg-[#C4490B] text-white border border-white/15 font-sans text-[13px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{t.logout}</span>
            </button>
          </>
        )}
        </div>
      </header>

      {!user ? (
        /* 6-User Login Gate */
        <main className="max-w-md mx-auto px-4 py-10 sm:py-16">
          <section className="rounded-2xl bg-white border border-[#171411]/12 p-6 sm:p-7 shadow-[0_20px_50px_rgba(23,20,17,0.08)] space-y-5">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-[#15110D] text-[#F4BC2E] flex items-center justify-center shrink-0">
                <Lock className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display font-black uppercase text-2xl sm:text-3xl tracking-[-0.02em] text-[#171411] leading-none">
                  {t.loginTitle}
                </h2>
                <p className="text-sm text-[#4F483F] mt-1">
                  {t.loginSubtitle}
                </p>
              </div>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-username"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#3C372F] mb-1.5"
                >
                  {t.usernameLabel}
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
                  className="w-full min-h-[48px] px-3.5 py-2.5 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border border-[#171411]/16 font-mono text-base sm:text-[15px] font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#3C372F] mb-1.5"
                >
                  {t.passwordLabel}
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
                  className="w-full min-h-[48px] px-3.5 py-2.5 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border border-[#171411]/16 font-mono text-base sm:text-[15px] font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
                />
              </div>

              {loginError && (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm font-semibold text-rose-900"
                >
                  {loginError}
                </div>
              )}

              <button
                type="submit"
                data-admin-login-btn="true"
                disabled={isLoggingIn}
                className="w-full min-h-[48px] rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] disabled:opacity-60 text-white font-sans font-bold text-sm uppercase tracking-[0.08em] cursor-pointer transition-colors"
              >
                {isLoggingIn ? t.loggingIn : t.loginBtn}
              </button>
            </form>
          </section>
        </main>
      ) : (
        /* Authenticated Workspace */
        <main data-admin-workspace="true" className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-5">
          {soundEnabled && audioLocked && (
            <div
              data-audio-locked-banner="true"
              role="status"
              className="rounded-xl bg-[#FFFBEB] border border-[#F4BC2E] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 text-sm font-medium text-[#171411]">
                <VolumeX className="w-4 h-4 text-[#C4490B] shrink-0" aria-hidden="true" />
                <span>
                  {t.audioLockedBanner}
                </span>
              </div>
              <button
                type="button"
                data-unlock-audio-btn="true"
                onClick={handleUnlockAudio}
                className="min-h-[44px] px-4 py-2 rounded-[4px] bg-[#15110D] hover:bg-[#C4490B] text-white font-sans text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors"
              >
                {t.unlockAudioBtn}
              </button>
            </div>
          )}

          {/* Primary Navigation Tabs + Refresh */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('orders')}
                className={`min-h-[44px] px-4 py-2 rounded-[4px] font-sans font-bold text-[13px] uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  activeTab === 'orders'
                    ? 'bg-[#15110D] text-white shadow-[0_4px_12px_rgba(23,20,17,0.14)]'
                    : 'bg-white hover:bg-[#F1EEE7] text-[#3C372F] hover:text-[#171411] border border-[#171411]/12'
                }`}
              >
                <ClipboardList className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t.tabs.orders}</span>
                {summary.pendingCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#C4490B] text-white font-mono text-xs font-bold">
                    {summary.pendingCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('club')}
                className={`min-h-[44px] px-4 py-2 rounded-[4px] font-sans font-bold text-[13px] uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  activeTab === 'club'
                    ? 'bg-[#15110D] text-white shadow-[0_4px_12px_rgba(23,20,17,0.14)]'
                    : 'bg-white hover:bg-[#F1EEE7] text-[#3C372F] hover:text-[#171411] border border-[#171411]/12'
                }`}
              >
                <QrCode className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t.tabs.club}</span>
              </button>

              <button
                type="button"
                data-admin-tab="customers"
                onClick={() => setActiveTab('customers')}
                className={`min-h-[44px] px-4 py-2 rounded-[4px] font-sans font-bold text-[13px] uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  activeTab === 'customers'
                    ? 'bg-[#15110D] text-white shadow-[0_4px_12px_rgba(23,20,17,0.14)]'
                    : 'bg-white hover:bg-[#F1EEE7] text-[#3C372F] hover:text-[#171411] border border-[#171411]/12'
                }`}
              >
                <Contact className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t.tabs.customers}</span>
              </button>

              {user.role === 'super_admin' && (
                <>
                  <button
                    type="button"
                    data-admin-tab="franchises"
                    onClick={() => setActiveTab('franchises')}
                    className={`min-h-[44px] px-4 py-2 rounded-[4px] font-sans font-bold text-[13px] uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors ${
                      activeTab === 'franchises'
                        ? 'bg-[#15110D] text-white shadow-[0_4px_12px_rgba(23,20,17,0.14)]'
                        : 'bg-white hover:bg-[#F1EEE7] text-[#3C372F] hover:text-[#171411] border border-[#171411]/12'
                    }`}
                  >
                    <Building2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{t.tabs.franchises}</span>
                    {newFranchisesCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-[#C4490B] text-white font-mono text-xs font-bold">
                        {newFranchisesCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    data-admin-tab="push"
                    onClick={() => setActiveTab('push')}
                    className={`min-h-[44px] px-4 py-2 rounded-[4px] font-sans font-bold text-[13px] uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors ${
                      activeTab === 'push'
                        ? 'bg-[#15110D] text-white shadow-[0_4px_12px_rgba(23,20,17,0.14)]'
                        : 'bg-white hover:bg-[#F1EEE7] text-[#3C372F] hover:text-[#171411] border border-[#171411]/12'
                    }`}
                  >
                    <Megaphone className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{t.tabs.push}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('team')}
                    className={`min-h-[44px] px-4 py-2 rounded-[4px] font-sans font-bold text-[13px] uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors ${
                      activeTab === 'team'
                        ? 'bg-[#15110D] text-white shadow-[0_4px_12px_rgba(23,20,17,0.14)]'
                        : 'bg-white hover:bg-[#F1EEE7] text-[#3C372F] hover:text-[#171411] border border-[#171411]/12'
                    }`}
                  >
                    <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{t.tabs.team}</span>
                  </button>
                </>
              )}
            </div>

            {(activeTab === 'orders' ||
              activeTab === 'customers' ||
              activeTab === 'franchises' ||
              activeTab === 'push') && (
              <button
                type="button"
                onClick={() =>
                  activeTab === 'orders'
                    ? fetchOrders(true)
                    : activeTab === 'customers'
                    ? setCustomersRefreshNonce((n) => n + 1)
                    : activeTab === 'franchises'
                    ? setFranchisesRefreshNonce((n) => n + 1)
                    : setPushRefreshNonce((n) => n + 1)
                }
                className="min-h-[44px] px-3.5 py-2 rounded-[4px] bg-white hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/15 font-sans text-[13px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <RefreshCw
                  className={`w-4 h-4 ${
                    (activeTab === 'orders' ? isLoadingOrders : isLoadingCustomers)
                      ? 'animate-spin'
                      : ''
                  }`}
                  aria-hidden="true"
                />
                <span>{t.refresh}</span>
              </button>
            )}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-semibold text-rose-900"
            >
              {errorMsg}
            </div>
          )}

          {toastMsg && (
            <div
              role="status"
              className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-semibold text-emerald-900 flex items-center gap-2"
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
                    className={`shrink-0 min-h-[44px] px-3.5 py-2 rounded-[4px] font-sans text-[13px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                      branchFilter === 'all'
                        ? 'bg-[#15110D] text-white'
                        : 'bg-white hover:bg-[#F1EEE7] text-[#3C372F] border border-[#171411]/12'
                    }`}
                  >
                    {t.allBranches}
                  </button>
                  {branchesInfo.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => handleBranchFilterChange(b.id)}
                      className={`shrink-0 min-h-[44px] px-3.5 py-2 rounded-[4px] font-sans text-[13px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                        branchFilter === b.id
                          ? 'bg-[#15110D] text-white'
                          : 'bg-white hover:bg-[#F1EEE7] text-[#3C372F] border border-[#171411]/12'
                      }`}
                    >
                      {b.name}
                    </button>
                  ))}
                </div>
              )}

              {/* Compact Flat Summary Bar */}
              <div className="rounded-2xl border border-[#171411]/12 bg-white shadow-[0_4px_16px_rgba(23,20,17,0.04)] grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#171411]/10">
                <div className="p-4">
                  <span className="block text-xs font-semibold uppercase tracking-wider text-[#625B51]">
                    {t.kpi.pending}
                  </span>
                  <span className="font-display font-black text-3xl text-[#B8440A] tabular-nums" dir="ltr">
                    {summary.pendingCount}
                  </span>
                </div>
                <div className="p-4">
                  <span className="block text-xs font-semibold uppercase tracking-wider text-[#625B51]">
                    {t.kpi.active}
                  </span>
                  <span className="font-display font-black text-3xl text-[#171411] tabular-nums" dir="ltr">
                    {summary.callingCount + summary.acceptedCount}
                  </span>
                </div>
                <div className="p-4">
                  <span className="block text-xs font-semibold uppercase tracking-wider text-[#625B51]">
                    {t.kpi.completed}
                  </span>
                  <span className="font-display font-black text-3xl text-emerald-700 tabular-nums" dir="ltr">
                    {summary.completed24hCount}
                  </span>
                </div>
                <div className="p-4">
                  <span className="block text-xs font-semibold uppercase tracking-wider text-[#625B51]">
                    {t.kpi.revenue}
                  </span>
                  <span className="font-display font-black text-3xl text-[#171411] tabular-nums" dir="ltr">
                    {Number(summary.revenue24hDzd || 0).toLocaleString('fr-FR')} DA
                  </span>
                </div>
              </div>

              {/* Priority Section 1: Pending Calls */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display font-black uppercase text-2xl sm:text-3xl tracking-[-0.02em] text-[#171411]">
                    {t.queues.pendingTitle} ({pendingOrders.length})
                  </h2>
                </div>

                {pendingOrders.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#171411]/20 bg-white px-5 py-8 text-center text-sm font-semibold text-[#4F483F]">
                    {t.queues.emptyPending}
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
                    <h2 className="font-display font-black uppercase text-2xl tracking-[-0.02em] text-[#171411]">
                      {t.queues.callingTitle} ({callingOrders.length})
                    </h2>
                    {callingOrders.length === 0 ? (
                      <p className="text-sm text-[#4F483F]">Aucun appel en cours.</p>
                    ) : (
                      <div className="space-y-3">
                        {callingOrders.map((order) => renderOrderCard(order, 'calling'))}
                      </div>
                    )}
                  </section>

                  <section className="space-y-3">
                    <h2 className="font-display font-black uppercase text-2xl tracking-[-0.02em] text-[#171411]">
                      {t.queues.acceptedTitle} ({acceptedOrders.length})
                    </h2>
                    {acceptedOrders.length === 0 ? (
                      <p className="text-sm text-[#4F483F]">Aucune livraison en cours.</p>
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
                  className="min-h-[44px] w-full flex items-center justify-between px-4 py-2.5 rounded-xl bg-white border border-[#171411]/12 font-sans text-[13px] font-bold uppercase tracking-wider text-[#171411] cursor-pointer hover:bg-[#F1EEE7] transition-colors"
                >
                  <span>{t.queues.historyTitle} ({historyOrders.length})</span>
                  {historyOpen ? (
                    <ChevronUp className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                </button>

                {historyOpen && historyOrders.length > 0 && (
                  <div className="mt-3 rounded-xl border border-[#171411]/12 bg-white divide-y divide-[#171411]/10">
                    {historyOrders.map((order) => (
                      <div
                        key={order.id}
                        className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-[#171411] me-2" dir="ltr">
                            {order.order_code}
                          </span>
                          <span className="font-semibold text-[#171411]">{order.customer_name}</span>
                          <span className="text-[#625B51] mx-2">•</span>
                          <span className="text-[#4F483F]">{order.customer_address}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-bold text-[#171411]" dir="ltr">
                            {Number(order.total_dzd || 0).toLocaleString('fr-FR')} DA
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-mono text-xs font-bold uppercase ${
                              order.status === 'completed'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-rose-50 text-rose-800 border border-rose-200'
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
                lang={adminLang}
              />
            </div>
          )}

          {/* TAB 3: UNIFIED CUSTOMERS DIRECTORY */}
          {activeTab === 'customers' && (
            <AdminCustomersPanel
              user={user}
              lang={adminLang}
              branchFilter={branchFilter}
              onBranchFilterChange={handleBranchFilterChange}
              refreshNonce={customersRefreshNonce}
              onLoadingChange={setIsLoadingCustomers}
              onSessionExpired={() => setUser(null)}
              onCustomerDeleted={() => fetchOrders(false)}
            />
          )}

          {/* TAB 4: HQ FRANCHISE APPLICATIONS */}
          {activeTab === 'franchises' && user.role === 'super_admin' && (
            <AdminFranchisesPanel
              lang={adminLang}
              refreshNonce={franchisesRefreshNonce}
              onNewCountChange={setNewFranchisesCount}
              onSessionExpired={() => setUser(null)}
            />
          )}

          {/* TAB 5: HQ GOOGLE WALLET PUSH BROADCAST */}
          {activeTab === 'push' && user.role === 'super_admin' && (
            <AdminPushPanel
              lang={adminLang}
              refreshNonce={pushRefreshNonce}
              onSessionExpired={() => setUser(null)}
            />
          )}

          {/* TAB 4: SUPER-ADMIN TEAM MANAGEMENT (6 ACCOUNTS) */}
          {activeTab === 'team' && user.role === 'super_admin' && (
            <section className="space-y-4">
              <h2 className="font-display font-black uppercase text-2xl sm:text-3xl tracking-[-0.02em] text-[#171411]">
                Comptes Agences &amp; HQ (6)
              </h2>

              {teamLoading ? (
                <p className="font-mono text-sm font-semibold text-[#4F483F]">Chargement...</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {teamUsers.map((u) => (
                    <div
                      key={u.id}
                      className="rounded-2xl border border-[#171411]/12 bg-white p-5 shadow-[0_6px_20px_rgba(23,20,17,0.05)] space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="font-mono text-xs font-bold uppercase text-[#B8440A] block">
                            @{u.username} • {u.role === 'super_admin' ? 'HQ Super-Admin' : 'Agence'}
                          </span>
                          <h3 className="font-display font-black text-xl uppercase text-[#171411] mt-0.5">
                            {u.display_name}
                          </h3>
                        </div>

                        {u.role !== 'super_admin' && (
                          <button
                            type="button"
                            disabled={savingUserId === u.id}
                            onClick={() => handleUpdateUser(u.id, { isActive: !u.is_active })}
                            className={`min-h-[44px] px-3.5 py-1.5 rounded-[4px] font-sans text-[13px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                              u.is_active
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                                : 'bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100'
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
                          className="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border border-[#171411]/16 font-mono text-base sm:text-[15px] font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
                        />
                        <button
                          type="button"
                          disabled={savingUserId === u.id || (passwordDrafts[u.id] || '').length < 6}
                          onClick={() =>
                            handleUpdateUser(u.id, { newPassword: passwordDrafts[u.id] })
                          }
                          className="min-h-[44px] px-3.5 py-2 rounded-[4px] bg-[#15110D] hover:bg-[#C4490B] text-white disabled:opacity-40 font-sans text-[13px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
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
