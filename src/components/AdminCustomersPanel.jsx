import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Search,
  Phone,
  Copy,
  Check,
  Crown,
  MapPin,
  Clock,
  ShoppingBag,
  ArrowLeft,
  X,
  Wallet,
  ChevronRight,
  Gift,
  UserRound,
  SlidersHorizontal,
  Plus,
  Minus,
  Trash2,
  AlertTriangle
} from 'lucide-react';
import branchesInfo from '../data/branches_info.json';
import { LOYALTY_CONFIG } from '../lib/loyaltyConfig';
import { adminLocales } from './adminLocales.js';

const SEGMENT_OPTIONS = [
  { id: 'all', label: 'Tous' },
  { id: 'club', label: 'MO CLUB' },
  { id: 'non_club', label: 'Sans carte' },
  { id: 'reward_ready', label: `≥ ${LOYALTY_CONFIG.classicRewardPts.toLocaleString('fr-FR')} pts` }
];

function createAdjustKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `adj-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const SORT_OPTIONS = [
  { id: 'recent', label: 'Activité récente' },
  { id: 'spent', label: 'Total dépensé' },
  { id: 'points', label: 'Points MO CLUB' },
  { id: 'orders', label: 'Nb commandes' }
];

function getBranchName(id) {
  return branchesInfo.find((b) => b.id === id)?.name || id;
}

function formatDateTimeFr(iso) {
  if (!iso) return '—';
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return '—';
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(parsed));
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

function formatShortDateFr(iso) {
  if (!iso) return '—';
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return '—';
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }).format(new Date(parsed));
  } catch {
    return iso.slice(0, 10);
  }
}

function formatActivityAgo(iso) {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  const mins = Math.floor(diffSec / 60);
  if (mins < 1) return "À l'instant";
  if (mins < 60) return `Il y a ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Il y a ${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `Il y a ${days}j`;
  return formatShortDateFr(iso);
}

function formatOrderStatus(status) {
  switch (status) {
    case 'completed':
      return { label: 'Terminée', className: 'bg-emerald-50 text-emerald-800 border border-emerald-200' };
    case 'rejected':
      return { label: 'Refusée', className: 'bg-rose-50 text-rose-800 border border-rose-200' };
    case 'accepted':
      return { label: 'Livraison', className: 'bg-[#F1EEE7] text-[#B8440A] border border-[#C4490B]/20' };
    case 'calling':
      return { label: 'En appel', className: 'bg-amber-50 text-amber-900 border border-amber-200' };
    default:
      return { label: 'En attente', className: 'bg-[#F1EEE7] text-[#3C372F] border border-[#171411]/12' };
  }
}

function formatTxType(txType) {
  switch (txType) {
    case 'welcome':
      return { label: 'Bienvenue', className: 'bg-amber-50 text-amber-900 border border-amber-200' };
    case 'earn':
      return { label: 'Gain', className: 'bg-emerald-50 text-emerald-800 border border-emerald-200' };
    case 'redeem':
      return { label: 'Échange', className: 'bg-[#F1EEE7] text-[#B8440A] border border-[#C4490B]/20' };
    default:
      return { label: 'Ajustement', className: 'bg-[#F1EEE7] text-[#3C372F] border border-[#171411]/12' };
  }
}

export const AdminCustomersPanel = ({
  user,
  lang = 'fr',
  branchFilter,
  onBranchFilterChange,
  refreshNonce,
  onLoadingChange,
  onSessionExpired,
  onCustomerDeleted
}) => {
  const custT = (adminLocales[lang] || adminLocales.fr).customers;
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [segment, setSegment] = useState('all');
  const [sort, setSort] = useState('recent');

  const [customers, setCustomers] = useState([]);
  const [summary, setSummary] = useState({
    totalCustomers: 0,
    clubMembersCount: 0,
    rewardReadyCount: 0,
    totalOrdersRevenueDzd: 0
  });
  const [totalMatched, setTotalMatched] = useState(0);
  const [isTruncated, setIsTruncated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [listRetryTick, setListRetryTick] = useState(0);

  const [selectedPhone, setSelectedPhone] = useState(null);
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [detailTab, setDetailTab] = useState('orders');
  const [detailRetryTick, setDetailRetryTick] = useState(0);

  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustSign, setAdjustSign] = useState(1);
  const [adjustPointsInput, setAdjustPointsInput] = useState('');
  const [adjustNote, setAdjustNote] = useState('');
  const [adjustBusy, setAdjustBusy] = useState(false);
  const [adjustError, setAdjustError] = useState('');
  const [adjustToast, setAdjustToast] = useState('');

  const [panelToast, setPanelToast] = useState('');
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [pendingDeletePhone, setPendingDeletePhone] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const deleteConfirmRef = useRef(null);

  const [copiedPhone, setCopiedPhone] = useState(null);

  // Debounce search input; clear immediately when emptied
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (!trimmed) {
      setSearchQuery('');
      return undefined;
    }
    const timer = setTimeout(() => {
      setSearchQuery(trimmed);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Clear inspected customer when super_admin switches branch scope
  useEffect(() => {
    setSelectedPhone(null);
    setDetailData(null);
    setDetailError('');
    setDeleteConfirmOpen(false);
    setPendingDeletePhone(null);
    setDeleteError('');
    setDeleteBusy(false);
  }, [branchFilter, user?.userId]);

  const branchQueryParam =
    user?.role === 'super_admin' && branchFilter && branchFilter !== 'all'
      ? branchFilter
      : null;

  // Fetch customer directory list
  useEffect(() => {
    if (!user) return undefined;
    const controller = new AbortController();

    const params = new URLSearchParams();
    if (branchQueryParam) params.set('branch', branchQueryParam);
    if (searchQuery) params.set('q', searchQuery);
    if (segment !== 'all') params.set('segment', segment);
    if (sort !== 'recent') params.set('sort', sort);

    setIsLoading(true);
    onLoadingChange?.(true);
    setErrorMsg('');

    fetch(`/api/admin/customers${params.toString() ? `?${params.toString()}` : ''}`, {
      cache: 'no-store',
      signal: controller.signal
    })
      .then(async (res) => {
        if (res.status === 401) {
          onSessionExpired?.();
          return null;
        }
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Impossible de charger le répertoire clients.');
        }
        return data;
      })
      .then((data) => {
        if (!data) return;
        setCustomers(Array.isArray(data.customers) ? data.customers : []);
        if (data.summary) setSummary(data.summary);
        setTotalMatched(typeof data.totalMatched === 'number' ? data.totalMatched : 0);
        setIsTruncated(Boolean(data.isTruncated));
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setErrorMsg(err?.message || 'Erreur réseau lors du chargement des clients.');
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
          onLoadingChange?.(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [
    user?.userId,
    user?.role,
    branchQueryParam,
    searchQuery,
    segment,
    sort,
    refreshNonce,
    listRetryTick
  ]);

  // Fetch selected customer detail
  useEffect(() => {
    if (!user || !selectedPhone) {
      setDetailData(null);
      setDetailError('');
      setDetailLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    const params = new URLSearchParams({ phone: selectedPhone });
    if (branchQueryParam) params.set('branch', branchQueryParam);

    setDetailLoading(true);
    setDetailError('');

    fetch(`/api/admin/customers/detail?${params.toString()}`, {
      cache: 'no-store',
      signal: controller.signal
    })
      .then(async (res) => {
        if (res.status === 401) {
          onSessionExpired?.();
          return null;
        }
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Impossible de charger la fiche client.');
        }
        return data;
      })
      .then((data) => {
        if (!data) return;
        setDetailData(data);
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setDetailError(err?.message || 'Erreur réseau lors du chargement du détail client.');
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setDetailLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [user?.userId, user?.role, selectedPhone, branchQueryParam, refreshNonce, detailRetryTick]);

  // Open inline delete confirmation automatically after shortcut row click finishes loading detail
  useEffect(() => {
    if (detailError && pendingDeletePhone) {
      setPendingDeletePhone(null);
      return;
    }
    if (
      pendingDeletePhone &&
      !detailLoading &&
      detailData?.customer?.phoneE164 === pendingDeletePhone
    ) {
      setPendingDeletePhone(null);
      if (detailData.canDelete !== false) {
        setDeleteConfirmOpen(true);
        setDeleteError('');
        if (typeof window !== 'undefined') {
          window.requestAnimationFrame(() => {
            deleteConfirmRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          });
        }
      }
    }
  }, [pendingDeletePhone, detailData, detailLoading, detailError]);

  const handleSelectCustomer = useCallback((customer) => {
    setSelectedPhone(customer.phoneE164);
    setAdjustOpen(false);
    setAdjustError('');
    setAdjustToast('');
    setAdjustPointsInput('');
    setAdjustNote('');
    setDeleteConfirmOpen(false);
    setPendingDeletePhone(null);
    setDeleteError('');
    setDeleteBusy(false);
    if (customer.ordersCount === 0 && customer.isClubMember) {
      setDetailTab('club');
    } else {
      setDetailTab('orders');
    }
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const handleRowDeleteShortcut = useCallback(
    (customer) => {
      if (
        selectedPhone === customer.phoneE164 &&
        !detailLoading &&
        detailData?.customer?.phoneE164 === customer.phoneE164
      ) {
        if (detailData.canDelete !== false) {
          setDeleteConfirmOpen(true);
          setDeleteError('');
          if (typeof window !== 'undefined') {
            window.requestAnimationFrame(() => {
              deleteConfirmRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            });
          }
        }
        return;
      }

      handleSelectCustomer(customer);
      setPendingDeletePhone(customer.phoneE164);
    },
    [selectedPhone, detailLoading, detailData, handleSelectCustomer]
  );

  const handleConfirmDelete = async () => {
    if (!detailCustomer?.phoneE164 || deleteBusy) return;
    setDeleteBusy(true);
    setDeleteError('');
    setPanelToast('');

    try {
      const res = await fetch('/api/admin/customers/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: detailCustomer.phoneE164 })
      });
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setDeleteError(data.error || 'Suppression impossible.');
        return;
      }

      const deletedParts = [];
      if (data.deletedMember) deletedParts.push('carte MO CLUB');
      if (data.deletedOrdersCount > 0) {
        deletedParts.push(
          `${data.deletedOrdersCount} commande${data.deletedOrdersCount > 1 ? 's' : ''}`
        );
      }

      setPanelToast(
        `Client « ${data.customerName || detailCustomer.name} » supprimé définitivement${
          deletedParts.length ? ` (${deletedParts.join(' + ')})` : ''
        }.`
      );
      setSelectedPhone(null);
      setDetailData(null);
      setDeleteConfirmOpen(false);
      setPendingDeletePhone(null);
      setDeleteError('');
      setListRetryTick((t) => t + 1);
      onCustomerDeleted?.();
    } catch {
      setDeleteError('Erreur réseau lors de la suppression.');
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    if (!detailCustomer?.memberId || adjustBusy) return;
    const rawVal = parseInt(adjustPointsInput, 10);
    if (!Number.isFinite(rawVal) || rawVal < 1 || rawVal > LOYALTY_CONFIG.maxAdjustPts) {
      setAdjustError(
        `Entrez un nombre de points entre 1 et ${LOYALTY_CONFIG.maxAdjustPts.toLocaleString('fr-FR')}.`
      );
      return;
    }
    const cleanNote = adjustNote.trim();
    if (cleanNote.length < 4) {
      setAdjustError('Motif obligatoire (min 4 caractères).');
      return;
    }

    const signedDelta = adjustSign * rawVal;
    if (signedDelta < 0 && detailCustomer.pointsBalance + signedDelta < 0) {
      setAdjustError(
        `Solde insuffisant (${detailCustomer.pointsBalance.toLocaleString('fr-FR')} pts disponibles).`
      );
      return;
    }

    setAdjustBusy(true);
    setAdjustError('');
    setAdjustToast('');

    try {
      const res = await fetch('/api/club/staff/transaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'adjust',
          memberId: detailCustomer.memberId,
          pointsDelta: signedDelta,
          note: cleanNote,
          idempotencyKey: createAdjustKey()
        })
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) onSessionExpired?.();
        setAdjustError(data.error || 'Ajustement impossible.');
        return;
      }

      setAdjustPointsInput('');
      setAdjustNote('');
      setAdjustOpen(false);
      setAdjustToast(
        `Solde ajusté (${signedDelta > 0 ? `+${signedDelta.toLocaleString('fr-FR')}` : signedDelta.toLocaleString('fr-FR')} pts).`
      );
      setDetailRetryTick((t) => t + 1);
      setListRetryTick((t) => t + 1);
    } catch {
      setAdjustError('Erreur réseau lors de l’ajustement.');
    } finally {
      setAdjustBusy(false);
    }
  };

  const handleCopyPhone = useCallback(async (phone) => {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedPhone(phone);
      setTimeout(() => {
        setCopiedPhone((current) => (current === phone ? null : current));
      }, 1800);
    } catch {
      // Ignore clipboard failure
    }
  }, []);

  const handleResetFilters = useCallback(() => {
    setSearchInput('');
    setSearchQuery('');
    setSegment('all');
    setSort('recent');
  }, []);

  const hasActiveFilters = Boolean(searchQuery) || segment !== 'all' || sort !== 'recent';
  const detailCustomer = detailData?.customer || null;
  const detailOrders = Array.isArray(detailData?.orders) ? detailData.orders : [];
  const detailTransactions = Array.isArray(detailData?.transactions)
    ? detailData.transactions
    : [];

  return (
    <div className="space-y-5" data-admin-customers-panel="true">
      {/* Super-Admin Branch Filter Strip */}
      {user?.role === 'super_admin' && (
        <div
          className={`${
            selectedPhone ? 'hidden lg:flex' : 'flex'
          } items-center gap-2 overflow-x-auto hide-scrollbar pb-1`}
        >
          <button
            type="button"
            onClick={() => onBranchFilterChange?.('all')}
            className={`shrink-0 min-h-[44px] px-3.5 py-2 rounded-[4px] font-sans text-[13px] font-bold uppercase tracking-wider cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15110D] ${
              branchFilter === 'all'
                ? 'bg-[#15110D] text-white'
                : 'bg-white hover:bg-[#F1EEE7] text-[#3C372F] border border-[#171411]/12'
            }`}
          >
            {custT.allBranches}
          </button>
          {branchesInfo.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => onBranchFilterChange?.(b.id)}
              className={`shrink-0 min-h-[44px] px-3.5 py-2 rounded-[4px] font-sans text-[13px] font-bold uppercase tracking-wider cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15110D] ${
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

      {/* Flat 4-Column Summary Strip */}
      <div
        className={`rounded-2xl border border-[#171411]/12 bg-white shadow-[0_4px_16px_rgba(23,20,17,0.04)] overflow-hidden ${
          selectedPhone ? 'hidden lg:grid' : 'grid'
        } grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#171411]/10`}
      >
        <div className="p-4">
          <span className="block text-xs font-semibold uppercase tracking-wider text-[#625B51]">
            {custT.kpi.total}
          </span>
          <span className="font-display font-black text-3xl text-[#B8440A] tabular-nums" dir="ltr">
            {summary.totalCustomers.toLocaleString('fr-FR')}
          </span>
        </div>
        <div className="p-4">
          <span className="block text-xs font-semibold uppercase tracking-wider text-[#625B51]">
            {custT.kpi.members}
          </span>
          <span className="font-display font-black text-3xl text-[#171411] tabular-nums" dir="ltr">
            {summary.clubMembersCount.toLocaleString('fr-FR')}
          </span>
        </div>
        <div className="p-4">
          <span className="block text-xs font-semibold uppercase tracking-wider text-[#625B51]">
            {custT.kpi.rewardReady}
          </span>
          <span className="font-display font-black text-3xl text-emerald-700 tabular-nums" dir="ltr">
            {summary.rewardReadyCount.toLocaleString('fr-FR')}
          </span>
        </div>
        <div className="p-4">
          <span className="block text-xs font-semibold uppercase tracking-wider text-[#625B51]">
            {custT.kpi.revenue}
          </span>
          <span className="font-display font-black text-3xl text-[#171411] tabular-nums" dir="ltr">
            {Number(summary.totalOrdersRevenueDzd || 0).toLocaleString('fr-FR')} DA
          </span>
        </div>
      </div>

      {/* Search, Segment & Sort Toolbar */}
      <section
        aria-label="Recherche et filtres clients"
        className={`${
          selectedPhone ? 'hidden lg:block' : 'block'
        } rounded-2xl border border-[#171411]/12 bg-white p-4 shadow-[0_4px_16px_rgba(23,20,17,0.04)] space-y-3`}
      >
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 text-[#625B51] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              data-customers-search="true"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={custT.searchPlaceholder}
              aria-label={custT.searchPlaceholder}
              className="w-full min-h-[44px] pl-10 pr-12 py-2 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border border-[#171411]/16 font-sans text-base sm:text-[15px] font-medium focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setSearchQuery('');
                }}
                aria-label="Effacer la recherche"
                className="absolute right-0.5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-[4px] hover:bg-[#F1EEE7] text-[#171411] flex items-center justify-center cursor-pointer transition-colors duration-150"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label="Trier les clients"
            data-customers-sort="true"
            className="sm:w-56 min-h-[44px] px-3 py-2 rounded-lg bg-[#FBFAF7] text-[#171411] border border-[#171411]/16 font-sans text-sm font-semibold cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {custT.sorts?.[opt.id] || opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {SEGMENT_OPTIONS.map((seg) => {
            const active = segment === seg.id;
            return (
              <button
                key={seg.id}
                type="button"
                aria-pressed={active}
                data-customers-segment={seg.id}
                onClick={() => setSegment(seg.id)}
                className={`min-h-[44px] px-3.5 py-2 rounded-[4px] font-sans text-[13px] font-bold uppercase tracking-wider cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15110D] ${
                  active
                    ? 'bg-[#15110D] text-white'
                    : 'bg-[#FBFAF7] hover:bg-[#F1EEE7] text-[#3C372F] border border-[#171411]/12'
                }`}
              >
                {custT.segments?.[seg.id] || seg.label}
              </button>
            );
          })}
        </div>
      </section>

      {panelToast && (
        <div
          role="status"
          data-customers-toast="true"
          className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-semibold text-emerald-900 flex items-center justify-between gap-3"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <Check className="w-4 h-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span className="break-words">{panelToast}</span>
          </span>
          <button
            type="button"
            onClick={() => setPanelToast('')}
            aria-label="Fermer la notification"
            className="min-h-[44px] min-w-[44px] rounded-[4px] hover:bg-emerald-100 text-emerald-900 inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15110D]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-semibold text-rose-900 flex flex-wrap items-center justify-between gap-3"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setListRetryTick((t) => t + 1)}
            className="min-h-[44px] px-3.5 py-1.5 rounded-[4px] bg-white hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/15 font-sans text-[13px] font-bold uppercase tracking-wider cursor-pointer transition-colors duration-150"
          >
            Réessayer
          </button>
        </div>
      )}

      {/* Master-Detail Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Directory */}
        <section
          aria-label="Répertoire des clients"
          className={`lg:col-span-7 space-y-3 ${selectedPhone ? 'hidden lg:block' : 'block'}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-black uppercase text-2xl sm:text-3xl tracking-[-0.02em] text-[#171411] leading-none">
              Répertoire Clients ({totalMatched})
            </h2>
            {totalMatched > customers.length && (
              <span className="font-mono text-xs font-semibold text-[#625B51]">
                {customers.length} affichés sur {totalMatched}
              </span>
            )}
          </div>

          {isTruncated && (
            <p className="rounded-xl bg-[#F1EEE7] border border-[#171411]/10 px-3.5 py-2.5 text-xs font-mono font-semibold text-[#4F483F]">
              Mode aperçu limité aux 1 000 derniers membres et 1 500 dernières commandes.
            </p>
          )}

          {isLoading && customers.length === 0 ? (
            <div
              aria-busy="true"
              aria-label="Chargement des clients"
              className="rounded-2xl border border-[#171411]/12 bg-white shadow-[0_6px_20px_rgba(23,20,17,0.05)] overflow-hidden divide-y divide-[#171411]/10"
            >
              {[0, 1, 2, 3, 4].map((idx) => (
                <div key={idx} className="px-4 py-3.5 flex items-center justify-between gap-3 animate-pulse">
                  <div className="flex-1 space-y-2">
                    <div className="h-5 w-44 rounded bg-[#F1EEE7]" />
                    <div className="h-3.5 w-60 rounded bg-[#FBFAF7]" />
                  </div>
                  <div className="h-9 w-24 rounded-lg bg-[#F1EEE7]" />
                </div>
              ))}
            </div>
          ) : summary.totalCustomers === 0 && !errorMsg ? (
            <div className="rounded-2xl border border-dashed border-[#171411]/20 bg-white px-5 py-10 text-center space-y-2">
              <UserRound className="w-8 h-8 text-[#B8440A] mx-auto" aria-hidden="true" />
              <p className="font-display font-black uppercase text-2xl text-[#171411]">
                Aucun client enregistré
              </p>
              <p className="text-sm text-[#4F483F] max-w-md mx-auto">
                Les fiches clients apparaissent automatiquement dès la première commande en ligne ou inscription MO CLUB.
              </p>
            </div>
          ) : customers.length === 0 && !errorMsg ? (
            <div className="rounded-2xl border border-dashed border-[#171411]/20 bg-white px-5 py-8 text-center space-y-3">
              <p className="text-sm font-semibold text-[#3C372F]">
                Aucun client ne correspond à ces filtres.
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="min-h-[44px] px-4 py-2 rounded-[4px] bg-[#15110D] hover:bg-[#C4490B] text-white font-sans text-[13px] font-bold uppercase tracking-wider cursor-pointer transition-colors duration-150"
                >
                  Réinitialiser les filtres
                </button>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-[#171411]/12 bg-white shadow-[0_6px_20px_rgba(23,20,17,0.05)] overflow-hidden divide-y divide-[#171411]/10">
              {customers.map((customer) => {
                const isSelected = selectedPhone === customer.phoneE164;
                const rewardReady =
                  customer.isClubMember && customer.pointsBalance >= LOYALTY_CONFIG.classicRewardPts;
                const inStoreVisits = Math.max(
                  0,
                  (customer.visitsCount || 0) - (customer.completedOrdersCount || 0)
                );
                const isRowMultiBranchForBranch =
                  user?.role === 'branch' &&
                  ((Array.isArray(customer.branches) &&
                    customer.branches.some((b) => b !== user.branchId)) ||
                    (customer.primaryBranch && customer.primaryBranch !== user.branchId));

                return (
                  <div
                    key={customer.phoneE164}
                    data-customer-row={customer.phoneE164}
                    className={`flex items-stretch justify-between gap-2 transition-colors duration-150 ${
                      isSelected
                        ? 'bg-[#F1EEE7]/80 border-s-3 border-s-[#C4490B]'
                        : 'bg-white hover:bg-[#FBFAF7]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectCustomer(customer)}
                      aria-current={isSelected ? 'true' : undefined}
                      className="flex-1 min-w-0 text-left px-4 py-3.5 cursor-pointer space-y-1.5 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#15110D]"
                    >
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="font-display font-black uppercase text-lg sm:text-xl text-[#171411] leading-none truncate">
                          {customer.name}
                        </span>

                        {customer.isClubMember ? (
                          <span
                            dir="ltr"
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-mono text-xs font-bold shrink-0 ${
                              rewardReady
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-amber-50 text-amber-900 border border-amber-200'
                            }`}
                          >
                            <Crown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              {customer.memberCode} · {customer.pointsBalance.toLocaleString('fr-FR')} pts
                            </span>
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#F1EEE7] text-[#3C372F] font-mono text-xs font-semibold uppercase shrink-0">
                            Livraison
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="font-mono text-sm font-semibold text-[#171411]" dir="ltr">
                          {customer.phoneE164}
                        </span>

                        {user?.role === 'super_admin' && branchFilter === 'all' && (
                          <span className="px-2 py-0.5 rounded-md bg-[#F1EEE7] font-mono text-xs font-bold text-[#3C372F]">
                            {getBranchName(customer.primaryBranch)}
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1 font-mono text-xs text-[#625B51]">
                          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{formatActivityAgo(customer.lastActivityAt)}</span>
                        </span>
                      </div>

                      {customer.lastAddress && (
                        <div className="flex items-center gap-1.5 text-sm text-[#4F483F] min-w-0">
                          <MapPin className="w-4 h-4 text-[#B8440A] shrink-0" aria-hidden="true" />
                          <span className="truncate">{customer.lastAddress}</span>
                        </div>
                      )}
                    </button>

                    <div className="pe-3 py-3 flex items-center gap-2 shrink-0">
                      <div className="text-right" dir="ltr">
                        <span
                          className={`block font-mono text-sm font-bold tabular-nums ${
                            customer.totalSpentDzd > 0 ? 'text-[#B8440A]' : 'text-[#625B51]'
                          }`}
                        >
                          {customer.totalSpentDzd.toLocaleString('fr-FR')} DA
                        </span>
                        <span className="block font-mono text-xs text-[#625B51]">
                          {customer.completedOrdersCount} livr.
                          {inStoreVisits > 0 ? ` · ${inStoreVisits} caisse` : ''}
                        </span>
                      </div>

                      <a
                        href={`tel:${customer.phoneE164}`}
                        aria-label={`Appeler ${customer.name}`}
                        title={`Appeler ${customer.phoneE164}`}
                        className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-[4px] bg-[#FBFAF7] hover:bg-[#F1EEE7] text-[#B8440A] border border-[#171411]/15 inline-flex items-center justify-center transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15110D]"
                      >
                        <Phone className="w-4 h-4" aria-hidden="true" />
                      </a>

                      {!isRowMultiBranchForBranch && (
                        <button
                          type="button"
                          onClick={() => handleRowDeleteShortcut(customer)}
                          data-customer-row-delete={customer.phoneE164}
                          aria-label={`Supprimer ${customer.name}`}
                          title={`Supprimer ${customer.name}`}
                          className="hidden sm:inline-flex w-11 h-11 min-h-[44px] min-w-[44px] rounded-[4px] bg-[#FBFAF7] hover:bg-rose-50 text-[#625B51] hover:text-rose-700 border border-[#171411]/15 hover:border-rose-200 items-center justify-center cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15110D]"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}

                      <span
                        aria-hidden="true"
                        className={`hidden sm:inline-flex w-7 h-7 rounded-[4px] items-center justify-center transition-colors duration-150 ${
                          isSelected ? 'bg-[#15110D] text-white' : 'text-[#625B51]'
                        }`}
                      >
                        <ChevronRight className="w-4 h-4" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Detail Inspector */}
        <aside
          aria-label="Détail du client"
          className={`lg:col-span-5 lg:sticky lg:top-24 ${selectedPhone ? 'block' : 'hidden lg:block'}`}
        >
          {selectedPhone && (
            <button
              type="button"
              onClick={() => setSelectedPhone(null)}
              data-customers-back-btn="true"
              className="lg:hidden mb-3 min-h-[44px] px-3.5 py-2 rounded-[4px] bg-white hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/15 font-sans text-[13px] font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors duration-150"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Retour aux clients</span>
            </button>
          )}

          {!selectedPhone ? (
            <div className="rounded-2xl border border-dashed border-[#171411]/20 bg-white p-6 text-center space-y-2.5">
              <div className="w-11 h-11 rounded-xl bg-[#15110D] text-[#F4BC2E] flex items-center justify-center mx-auto">
                <UserRound className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="font-display font-black uppercase text-2xl text-[#171411] leading-none">
                Fiche Client
              </h3>
              <p className="text-sm text-[#4F483F] max-w-xs mx-auto leading-relaxed">
                Sélectionnez un client dans la liste pour consulter ses commandes, adresses connues et mouvements MO CLUB.
              </p>
            </div>
          ) : detailLoading && !detailCustomer ? (
            <div
              aria-busy="true"
              aria-label="Chargement de la fiche client"
              className="rounded-2xl border border-[#171411]/12 bg-white p-5 shadow-[0_10px_30px_rgba(23,20,17,0.06)] space-y-4 animate-pulse"
            >
              <div className="space-y-2">
                <div className="h-7 w-48 rounded bg-[#F1EEE7]" />
                <div className="h-4 w-36 rounded bg-[#FBFAF7]" />
              </div>
              <div className="h-24 rounded-2xl bg-[#15110D]/10" />
              <div className="grid grid-cols-3 gap-2">
                <div className="h-14 rounded-xl bg-[#F1EEE7]" />
                <div className="h-14 rounded-xl bg-[#F1EEE7]" />
                <div className="h-14 rounded-xl bg-[#F1EEE7]" />
              </div>
              <div className="h-32 rounded-xl bg-[#FBFAF7]" />
            </div>
          ) : detailError ? (
            <div
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50 p-5 space-y-3"
            >
              <p className="text-sm font-semibold text-rose-900">{detailError}</p>
              <button
                type="button"
                onClick={() => setDetailRetryTick((t) => t + 1)}
                className="min-h-[44px] px-4 py-2 rounded-[4px] bg-white hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/15 font-sans text-[13px] font-bold uppercase tracking-wider cursor-pointer transition-colors duration-150"
              >
                Réessayer
              </button>
            </div>
          ) : detailCustomer ? (
            <div
              data-customer-detail-panel="true"
              className="rounded-2xl border border-[#171411]/12 bg-white p-5 shadow-[0_10px_30px_rgba(23,20,17,0.06)] space-y-4"
            >
              {/* Profile Header */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-display font-black uppercase text-2xl sm:text-3xl tracking-[-0.02em] text-[#171411] leading-none break-words">
                      {detailCustomer.name}
                    </h3>
                    <span
                      className="block font-mono text-sm font-bold text-[#3C372F] mt-1.5"
                      dir="ltr"
                    >
                      {detailCustomer.phoneE164}
                    </span>
                  </div>

                  {detailCustomer.hasGoogleWallet && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F1EEE7] border border-[#171411]/12 font-mono text-xs font-bold uppercase text-[#171411] shrink-0">
                      <Wallet className="w-3.5 h-3.5 text-[#B8440A]" aria-hidden="true" />
                      <span>Google Wallet</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono font-semibold text-[#625B51]">
                  {detailCustomer.branches.map((bId) => (
                    <span
                      key={bId}
                      className="px-2 py-0.5 rounded-md bg-[#F1EEE7] text-[#3C372F]"
                    >
                      {getBranchName(bId)}
                    </span>
                  ))}
                  <span>
                    • Client depuis le {formatShortDateFr(detailCustomer.createdAt)}
                  </span>
                </div>
              </div>

              {/* Direct Phone Actions */}
              <div className="flex items-center gap-2">
                <a
                  href={`tel:${detailCustomer.phoneE164}`}
                  className="flex-1 min-h-[44px] px-4 py-2 rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] text-white font-sans font-bold text-[13px] uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15110D]"
                >
                  <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Appeler</span>
                </a>

                <button
                  type="button"
                  onClick={() => handleCopyPhone(detailCustomer.phoneE164)}
                  className="min-h-[44px] px-4 py-2 rounded-[4px] bg-white hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/15 font-sans text-[13px] font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15110D]"
                >
                  {copiedPhone === detailCustomer.phoneE164 ? (
                    <Check className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                  ) : (
                    <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{copiedPhone === detailCustomer.phoneE164 ? 'Copié' : 'Copier'}</span>
                </button>
              </div>

              {/* MO CLUB Loyalty Card or Status */}
              {detailCustomer.isClubMember ? (
                <div className="rounded-2xl bg-[#15110D] text-[#FBFAF7] p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <span
                        className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[#F4BC2E]"
                        dir="ltr"
                      >
                        <Crown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{detailCustomer.memberCode}</span>
                      </span>
                      <span className="block font-mono text-xs text-white/75 mt-1 leading-snug">
                        {detailCustomer.visitsCount} crédit(s) (caisse + livraison) ·{' '}
                        {detailCustomer.lifetimePoints.toLocaleString('fr-FR')} pts cumulés
                      </span>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="block font-mono text-xs font-semibold uppercase text-white/75">
                        Solde actuel
                      </span>
                      <span
                        className="font-display font-black text-2xl sm:text-3xl text-[#F4BC2E] leading-none whitespace-nowrap"
                        dir="ltr"
                      >
                        {detailCustomer.pointsBalance.toLocaleString('fr-FR')} PTS
                      </span>
                    </div>
                  </div>

                  {/* Reward Progress Bar */}
                  <div className="space-y-1.5">
                    <div
                      role="progressbar"
                      aria-label="Progression récompense MO CLUB"
                      aria-valuemin={0}
                      aria-valuemax={LOYALTY_CONFIG.vipRewardPts}
                      aria-valuenow={Math.min(
                        LOYALTY_CONFIG.vipRewardPts,
                        detailCustomer.pointsBalance
                      )}
                      className="h-2.5 w-full rounded-full bg-white/15 overflow-hidden"
                    >
                      <div
                        className={`h-full transition-[width] duration-200 ${
                          detailCustomer.pointsBalance >= LOYALTY_CONFIG.classicRewardPts
                            ? 'bg-emerald-400'
                            : 'bg-[#ED732D]'
                        }`}
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round(
                              (detailCustomer.pointsBalance / LOYALTY_CONFIG.vipRewardPts) * 100
                            )
                          )}%`
                        }}
                      />
                    </div>
                    <p className="font-mono text-xs text-white/85">
                      {detailCustomer.pointsBalance >= LOYALTY_CONFIG.vipRewardPts
                        ? 'Pizza VIP (ou Classique) gratuite prête !'
                        : detailCustomer.pointsBalance >= LOYALTY_CONFIG.classicRewardPts
                        ? `Pizza Classique prête · encore ${(
                            LOYALTY_CONFIG.vipRewardPts - detailCustomer.pointsBalance
                          ).toLocaleString('fr-FR')} pts pour la VIP`
                        : `Plus que ${(
                            LOYALTY_CONFIG.classicRewardPts - detailCustomer.pointsBalance
                          ).toLocaleString('fr-FR')} pts pour une Pizza Classique gratuite`}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-[#F1EEE7] border border-[#171411]/10 px-3.5 py-2.5 text-sm font-medium text-[#3C372F]">
                  Ce client n'a pas encore de carte MO CLUB.
                </div>
              )}

              {/* Super-Admin HQ Points Adjustment */}
              {user?.role === 'super_admin' && detailCustomer.isClubMember && detailCustomer.memberId && (
                <div className="space-y-2">
                  {adjustToast && (
                    <div
                      role="status"
                      className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-sm font-semibold text-emerald-900 flex items-center gap-2"
                    >
                      <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{adjustToast}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    data-customer-adjust-toggle="true"
                    onClick={() => {
                      setAdjustOpen((v) => !v);
                      setAdjustError('');
                    }}
                    className="min-h-[44px] w-full px-3.5 py-2 rounded-[4px] bg-[#FBFAF7] hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/15 font-sans text-[13px] font-bold uppercase tracking-wider flex items-center justify-between gap-2 cursor-pointer transition-colors duration-150"
                  >
                    <span className="inline-flex items-center gap-2">
                      <SlidersHorizontal className="w-4 h-4 text-[#B8440A] shrink-0" aria-hidden="true" />
                      <span>Ajuster points (HQ)</span>
                    </span>
                    {adjustOpen ? (
                      <Minus className="w-4 h-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                    )}
                  </button>

                  {adjustOpen && (
                    <form
                      onSubmit={handleAdjustSubmit}
                      data-customer-adjust-form="true"
                      className="rounded-xl bg-[#FBFAF7] border border-[#171411]/12 p-3.5 space-y-2.5"
                    >
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setAdjustSign(1)}
                          className={`min-h-[44px] rounded-[4px] font-sans text-[13px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                            adjustSign === 1
                              ? 'bg-emerald-700 text-white'
                              : 'bg-white hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/15'
                          }`}
                        >
                          + Ajouter
                        </button>
                        <button
                          type="button"
                          onClick={() => setAdjustSign(-1)}
                          className={`min-h-[44px] rounded-[4px] font-sans text-[13px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                            adjustSign === -1
                              ? 'bg-rose-700 text-white'
                              : 'bg-white hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/15'
                          }`}
                        >
                          - Retirer
                        </button>
                      </div>

                      <input
                        type="number"
                        min="1"
                        max={LOYALTY_CONFIG.maxAdjustPts}
                        required
                        dir="ltr"
                        value={adjustPointsInput}
                        onChange={(e) => setAdjustPointsInput(e.target.value)}
                        placeholder="Nombre de points (ex : 500)"
                        aria-label="Nombre de points à ajuster"
                        className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-white text-[#171411] placeholder:text-[#625B51] border border-[#171411]/16 font-mono text-base sm:text-[15px] font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
                      />

                      <input
                        type="text"
                        required
                        minLength={4}
                        maxLength={120}
                        value={adjustNote}
                        onChange={(e) => setAdjustNote(e.target.value)}
                        placeholder="Motif obligatoire (ex : Erreur saisie caisse)"
                        aria-label="Motif de l'ajustement"
                        className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-white text-[#171411] placeholder:text-[#625B51] border border-[#171411]/16 font-sans text-base sm:text-[15px] font-medium focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
                      />

                      {adjustError && (
                        <p
                          role="alert"
                          className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-900"
                        >
                          {adjustError}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={adjustBusy}
                        className="w-full min-h-[44px] rounded-[4px] bg-[#15110D] hover:bg-[#C4490B] disabled:opacity-50 text-white font-sans text-[13px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                      >
                        {adjustBusy ? 'Application...' : "Appliquer l'ajustement"}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* Compact Order Metrics */}
              <div className="rounded-xl border border-[#171411]/10 bg-[#FBFAF7] overflow-hidden grid grid-cols-3 divide-x divide-[#171411]/10">
                <div className="p-3">
                  <span className="block text-xs font-semibold uppercase text-[#625B51]">
                    Livrées
                  </span>
                  <span className="font-display font-black text-2xl text-emerald-700 tabular-nums" dir="ltr">
                    {detailCustomer.completedOrdersCount}
                  </span>
                </div>
                <div className="p-3">
                  <span className="block text-xs font-semibold uppercase text-[#625B51]">
                    Total (DA)
                  </span>
                  <span className="font-display font-black text-2xl text-[#171411] tabular-nums" dir="ltr">
                    {detailCustomer.totalSpentDzd.toLocaleString('fr-FR')}
                  </span>
                </div>
                <div className="p-3">
                  <span className="block text-xs font-semibold uppercase text-[#625B51]">
                    Refusées
                  </span>
                  <span className="font-display font-black text-2xl text-[#171411] tabular-nums" dir="ltr">
                    {detailCustomer.rejectedOrdersCount}
                  </span>
                </div>
              </div>

              {/* Known Addresses */}
              {detailCustomer.addresses.length > 0 && (
                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold uppercase tracking-wider text-[#625B51]">
                    Adresses connues ({detailCustomer.addresses.length})
                  </span>
                  <ul className="space-y-1.5">
                    {detailCustomer.addresses.map((addr) => (
                      <li
                        key={addr}
                        className="flex items-start gap-2 rounded-xl bg-[#FBFAF7] border border-[#171411]/10 px-3 py-2 text-sm font-medium text-[#171411]"
                      >
                        <MapPin className="w-4 h-4 text-[#B8440A] shrink-0 mt-0.5" aria-hidden="true" />
                        <span className="break-words min-w-0">{addr}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Segmented History Switcher */}
              <div className="pt-1 space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-detail-tab="orders"
                    aria-pressed={detailTab === 'orders'}
                    onClick={() => setDetailTab('orders')}
                    className={`min-h-[44px] px-3 py-2 rounded-[4px] font-sans text-[13px] font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-150 ${
                      detailTab === 'orders'
                        ? 'bg-[#15110D] text-white'
                        : 'bg-[#FBFAF7] hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/12'
                    }`}
                  >
                    <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Commandes ({detailOrders.length})</span>
                  </button>

                  <button
                    type="button"
                    data-detail-tab="club"
                    aria-pressed={detailTab === 'club'}
                    onClick={() => setDetailTab('club')}
                    className={`min-h-[44px] px-3 py-2 rounded-[4px] font-sans text-[13px] font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-150 ${
                      detailTab === 'club'
                        ? 'bg-[#15110D] text-white'
                        : 'bg-[#FBFAF7] hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/12'
                    }`}
                  >
                    <Gift className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>MO CLUB ({detailTransactions.length})</span>
                  </button>
                </div>

                {detailTab === 'orders' ? (
                  detailOrders.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#171411]/20 bg-[#FBFAF7] px-4 py-5 text-center text-sm font-medium text-[#4F483F]">
                      Aucune commande en ligne enregistrée.
                    </div>
                  ) : (
                    <div className="space-y-2.5 max-h-96 overflow-y-auto pe-0.5">
                      {detailOrders.map((ord) => {
                        const statusMeta = formatOrderStatus(ord.status);
                        const itemsLine = Array.isArray(ord.items)
                          ? ord.items.map((item) => `${item.quantity}x ${item.name}`).join(', ')
                          : '';

                        return (
                          <div
                            key={ord.id}
                            className="rounded-xl border border-[#171411]/10 bg-[#FBFAF7] p-3.5 space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  dir="ltr"
                                  className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#15110D] text-[#F4BC2E]"
                                >
                                  {ord.order_code}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full font-mono text-xs font-bold uppercase ${statusMeta.className}`}
                                >
                                  {statusMeta.label}
                                </span>
                                {user?.role === 'super_admin' && (
                                  <span className="font-mono text-xs font-semibold text-[#625B51]">
                                    {getBranchName(ord.branch_id)}
                                  </span>
                                )}
                              </div>

                              <span className="font-mono text-sm font-bold text-[#171411] tabular-nums" dir="ltr">
                                {Number(ord.total_dzd || 0).toLocaleString('fr-FR')} DA
                              </span>
                            </div>

                            {itemsLine && (
                              <p className="text-sm font-medium text-[#171411] leading-snug">
                                {itemsLine}
                              </p>
                            )}

                            {ord.customer_address && (
                              <p className="flex items-start gap-1.5 text-xs text-[#4F483F]">
                                <MapPin className="w-3.5 h-3.5 text-[#B8440A] shrink-0 mt-0.5" aria-hidden="true" />
                                <span className="break-words min-w-0">{ord.customer_address}</span>
                              </p>
                            )}

                            {ord.customer_note && (
                              <p className="text-xs text-[#3C372F] bg-[#F1EEE7] rounded-lg px-2.5 py-1.5">
                                Note : {ord.customer_note}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#625B51]">
                              <span>{formatDateTimeFr(ord.created_at)}</span>
                              {ord.points_awarded > 0 && (
                                <span className="font-bold text-emerald-700" dir="ltr">
                                  +{ord.points_awarded.toLocaleString('fr-FR')} pts
                                </span>
                              )}
                            </div>

                            {ord.rejection_reason && (
                              <p className="text-xs font-semibold text-rose-900 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                                Motif : {ord.rejection_reason}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : detailTransactions.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#171411]/20 bg-[#FBFAF7] px-4 py-5 text-center text-sm font-medium text-[#4F483F]">
                    Aucun mouvement MO CLUB pour ce client.
                  </div>
                ) : (
                  <div className="divide-y divide-[#171411]/10 rounded-xl border border-[#171411]/10 bg-[#FBFAF7] max-h-96 overflow-y-auto">
                    {detailTransactions.map((tx) => {
                      const txMeta = formatTxType(tx.tx_type);
                      return (
                        <div
                          key={tx.id}
                          className="px-3.5 py-3 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded-full font-mono text-xs font-bold uppercase ${txMeta.className}`}
                              >
                                {txMeta.label}
                              </span>
                              {user?.role === 'super_admin' && (
                                <span className="font-mono text-xs font-semibold text-[#625B51]">
                                  {getBranchName(tx.branch_id)}
                                </span>
                              )}
                            </div>
                            <p className="text-sm font-semibold text-[#171411] break-words">
                              {tx.note || txMeta.label}
                            </p>
                            <span className="block font-mono text-xs text-[#625B51]">
                              {formatDateTimeFr(tx.created_at)}
                            </span>
                          </div>

                          <span
                            dir="ltr"
                            className={`font-mono text-sm font-bold shrink-0 ${
                              tx.points_delta >= 0 ? 'text-emerald-700' : 'text-[#B8440A]'
                            }`}
                          >
                            {tx.points_delta >= 0
                              ? `+${tx.points_delta.toLocaleString('fr-FR')}`
                              : tx.points_delta.toLocaleString('fr-FR')}{' '}
                            pts
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Permanent Customer Removal */}
              <div className="pt-3 border-t border-[#171411]/10 space-y-2.5">
                {detailData?.canDelete === false ? (
                  <p
                    data-customer-delete-blocked="true"
                    className="rounded-xl bg-[#F1EEE7] border border-[#171411]/10 px-3.5 py-2.5 text-xs font-medium text-[#4F483F]"
                  >
                    {detailData.deleteBlockedReason ||
                      "Ce client a de l'activité dans plusieurs agences. Seul le Super-Admin HQ peut le supprimer."}
                  </p>
                ) : !deleteConfirmOpen ? (
                  <button
                    type="button"
                    data-customer-delete-toggle="true"
                    onClick={() => {
                      setDeleteConfirmOpen(true);
                      setDeleteError('');
                    }}
                    className="min-h-[44px] w-full px-3.5 py-2 rounded-[4px] bg-white hover:bg-rose-50 text-rose-800 border border-rose-200 font-sans text-[13px] font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15110D]"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Supprimer ce client</span>
                  </button>
                ) : (
                  <div
                    ref={deleteConfirmRef}
                    data-customer-delete-confirm="true"
                    className="rounded-xl bg-rose-50 border border-rose-200 p-4 space-y-3"
                  >
                    <div className="flex items-start gap-2">
                      <AlertTriangle
                        className="w-4 h-4 text-rose-700 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <p className="text-sm font-bold text-rose-950 leading-snug">
                        Supprimer définitivement <bdi>{detailCustomer.name}</bdi> ?
                      </p>
                    </div>

                    <div className="text-xs text-rose-900 space-y-1">
                      {detailCustomer.isClubMember && (
                        <p>
                          • Carte MO CLUB ({detailCustomer.memberCode} ·{' '}
                          {detailCustomer.pointsBalance.toLocaleString('fr-FR')} pts) et son historique de points
                        </p>
                      )}
                      {detailCustomer.ordersCount > 0 && (
                        <p>
                          • {detailCustomer.ordersCount} commande(s) de livraison (
                          {detailCustomer.totalSpentDzd.toLocaleString('fr-FR')} DA)
                        </p>
                      )}
                      {detailCustomer.activeOrdersCount > 0 && (
                        <p className="font-bold">
                          Attention : {detailCustomer.activeOrdersCount} commande(s) en cours seront aussi supprimées.
                        </p>
                      )}
                      <p>Cette action est définitive et irréversible.</p>
                    </div>

                    {deleteError && (
                      <p
                        role="alert"
                        className="rounded-lg bg-white border border-rose-300 px-3 py-2 text-sm font-semibold text-rose-900"
                      >
                        {deleteError}
                      </p>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={deleteBusy}
                        onClick={() => {
                          setDeleteConfirmOpen(false);
                          setDeleteError('');
                        }}
                        className="min-h-[44px] px-3.5 py-2 rounded-[4px] bg-white hover:bg-[#F1EEE7] disabled:opacity-50 text-[#171411] border border-[#171411]/15 font-sans text-[13px] font-bold uppercase tracking-wider cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15110D]"
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        data-customer-delete-submit="true"
                        disabled={deleteBusy}
                        onClick={handleConfirmDelete}
                        className="min-h-[44px] px-3.5 py-2 rounded-[4px] bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white font-sans text-[13px] font-bold uppercase tracking-wider cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15110D]"
                      >
                        {deleteBusy ? 'Suppression...' : 'Confirmer la suppression'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
};
