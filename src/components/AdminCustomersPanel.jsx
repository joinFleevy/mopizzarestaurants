import React, { useState, useEffect, useCallback } from 'react';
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
  SlidersHorizontal
} from 'lucide-react';
import branchesInfo from '../data/branches_info.json';
import { LOYALTY_CONFIG } from '../lib/loyaltyConfig';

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
      return { label: 'Terminée', className: 'bg-emerald-300 text-black' };
    case 'rejected':
      return { label: 'Refusée', className: 'bg-rose-200 text-black' };
    case 'accepted':
      return { label: 'Livraison', className: 'bg-mo-orange text-black' };
    case 'calling':
      return { label: 'En appel', className: 'bg-mo-yellow text-black' };
    default:
      return { label: 'En attente', className: 'bg-[#FFF8E7] text-black' };
  }
}

function formatTxType(txType) {
  switch (txType) {
    case 'welcome':
      return { label: 'Bienvenue', className: 'bg-mo-yellow text-black' };
    case 'earn':
      return { label: 'Gain', className: 'bg-emerald-300 text-black' };
    case 'redeem':
      return { label: 'Échange', className: 'bg-mo-orange text-black' };
    default:
      return { label: 'Ajustement', className: 'bg-[#FFF8E7] text-black' };
  }
}

export const AdminCustomersPanel = ({
  user,
  branchFilter,
  onBranchFilterChange,
  refreshNonce,
  onLoadingChange,
  onSessionExpired
}) => {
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

  const handleSelectCustomer = useCallback((customer) => {
    setSelectedPhone(customer.phoneE164);
    setAdjustOpen(false);
    setAdjustError('');
    setAdjustToast('');
    setAdjustPointsInput('');
    setAdjustNote('');
    if (customer.ordersCount === 0 && customer.isClubMember) {
      setDetailTab('club');
    } else {
      setDetailTab('orders');
    }
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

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
            className={`shrink-0 min-h-[44px] px-3.5 py-2 rounded-xl border-2 border-black font-mono text-xs font-black uppercase cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black ${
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
              onClick={() => onBranchFilterChange?.(b.id)}
              className={`shrink-0 min-h-[44px] px-3.5 py-2 rounded-xl border-2 border-black font-mono text-xs font-black uppercase cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black ${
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

      {/* Flat 4-Column Summary Strip */}
      <div
        className={`rounded-2xl border-2 border-black bg-black/15 overflow-hidden ${
          selectedPhone ? 'hidden lg:grid' : 'grid'
        } grid-cols-2 sm:grid-cols-4 gap-px`}
      >
        <div className="bg-white p-3.5">
          <span className="block font-mono text-[11px] font-bold uppercase text-[#333333]">
            Clients
          </span>
          <span className="font-display text-3xl text-mo-orange" dir="ltr">
            {summary.totalCustomers.toLocaleString('fr-FR')}
          </span>
        </div>
        <div className="bg-white p-3.5">
          <span className="block font-mono text-[11px] font-bold uppercase text-[#333333]">
            Membres MO CLUB
          </span>
          <span className="font-display text-3xl text-black" dir="ltr">
            {summary.clubMembersCount.toLocaleString('fr-FR')}
          </span>
        </div>
        <div className="bg-white p-3.5">
          <span className="block font-mono text-[11px] font-bold uppercase text-[#333333]">
            Pizza gratuite prête
          </span>
          <span className="font-display text-3xl text-emerald-700" dir="ltr">
            {summary.rewardReadyCount.toLocaleString('fr-FR')}
          </span>
        </div>
        <div className="bg-white p-3.5">
          <span className="block font-mono text-[11px] font-bold uppercase text-[#333333]">
            CA Livraison
          </span>
          <span className="font-display text-3xl text-black" dir="ltr">
            {Number(summary.totalOrdersRevenueDzd || 0).toLocaleString('fr-FR')} DA
          </span>
        </div>
      </div>

      {/* Search, Segment & Sort Toolbar */}
      <section
        aria-label="Recherche et filtres clients"
        className={`${
          selectedPhone ? 'hidden lg:block' : 'block'
        } rounded-2xl border-2 border-black bg-white p-3.5 space-y-3`}
      >
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 text-[#444444] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              data-customers-search="true"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Nom, téléphone ou code MO-..."
              aria-label="Rechercher un client"
              className="w-full min-h-[44px] pl-10 pr-11 py-2 rounded-xl bg-[#FFFDF5] text-black placeholder:text-[#555555] border-2 border-black font-sans text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mo-orange"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setSearchQuery('');
                }}
                aria-label="Effacer la recherche"
                className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 rounded-lg hover:bg-mo-yellow text-black flex items-center justify-center cursor-pointer transition-colors duration-150"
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
            className="sm:w-52 min-h-[44px] px-3 py-2 rounded-xl bg-[#FFF8E7] text-black border-2 border-black font-mono text-xs font-black uppercase cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mo-orange"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                Trier : {opt.label}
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
                className={`min-h-[44px] px-3.5 py-2 rounded-xl border-2 border-black font-mono text-xs font-black uppercase cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black ${
                  active
                    ? 'bg-black text-mo-yellow'
                    : 'bg-[#FFFDF5] hover:bg-mo-yellow text-black'
                }`}
              >
                {seg.label}
              </button>
            );
          })}
        </div>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-100 border-2 border-black px-4 py-3 text-xs font-black text-black flex flex-wrap items-center justify-between gap-3"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setListRetryTick((t) => t + 1)}
            className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-white hover:bg-mo-yellow text-black border-2 border-black font-mono text-xs font-black uppercase cursor-pointer transition-colors duration-150"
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
            <h2 className="font-display uppercase text-2xl sm:text-3xl text-black leading-none">
              Répertoire Clients ({totalMatched})
            </h2>
            {totalMatched > customers.length && (
              <span className="font-mono text-[11px] font-bold text-[#444444]">
                {customers.length} affichés sur {totalMatched}
              </span>
            )}
          </div>

          {isTruncated && (
            <p className="rounded-xl bg-[#FFF8E7] border border-black/30 px-3 py-2 text-[11px] font-mono font-bold text-[#333333]">
              Mode aperçu limité aux 1 000 derniers membres et 1 500 dernières commandes.
            </p>
          )}

          {isLoading && customers.length === 0 ? (
            <div
              aria-busy="true"
              aria-label="Chargement des clients"
              className="rounded-2xl border-2 border-black bg-white shadow-[4px_4px_0px_#000] overflow-hidden divide-y divide-black/15"
            >
              {[0, 1, 2, 3, 4].map((idx) => (
                <div key={idx} className="px-4 py-3.5 flex items-center justify-between gap-3 animate-pulse">
                  <div className="flex-1 space-y-2">
                    <div className="h-5 w-44 rounded bg-[#FFF8E7] border border-black/10" />
                    <div className="h-3.5 w-60 rounded bg-[#FFFDF5] border border-black/10" />
                  </div>
                  <div className="h-9 w-24 rounded-xl bg-[#FFF8E7] border border-black/10" />
                </div>
              ))}
            </div>
          ) : summary.totalCustomers === 0 && !errorMsg ? (
            <div className="rounded-2xl border-2 border-dashed border-black/35 bg-white/80 px-5 py-10 text-center space-y-2">
              <UserRound className="w-8 h-8 text-mo-orange mx-auto" aria-hidden="true" />
              <p className="font-display uppercase text-2xl text-black">
                Aucun client enregistré
              </p>
              <p className="text-xs font-medium text-[#333333] max-w-md mx-auto">
                Les fiches clients apparaissent automatiquement dès la première commande en ligne ou inscription MO CLUB.
              </p>
            </div>
          ) : customers.length === 0 && !errorMsg ? (
            <div className="rounded-2xl border-2 border-dashed border-black/35 bg-white/80 px-5 py-8 text-center space-y-3">
              <p className="text-sm font-bold text-[#111111]">
                Aucun client ne correspond à ces filtres.
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-mo-yellow hover:bg-mo-orange text-black border-2 border-black font-mono text-xs font-black uppercase cursor-pointer transition-colors duration-150"
                >
                  Réinitialiser les filtres
                </button>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border-2 border-black bg-white shadow-[4px_4px_0px_#000] overflow-hidden divide-y divide-black/15">
              {customers.map((customer) => {
                const isSelected = selectedPhone === customer.phoneE164;
                const rewardReady =
                  customer.isClubMember && customer.pointsBalance >= LOYALTY_CONFIG.classicRewardPts;
                const inStoreVisits = Math.max(
                  0,
                  (customer.visitsCount || 0) - (customer.completedOrdersCount || 0)
                );

                return (
                  <div
                    key={customer.phoneE164}
                    data-customer-row={customer.phoneE164}
                    className={`flex items-stretch justify-between gap-2 transition-colors duration-150 ${
                      isSelected ? 'bg-[#FFF8E7]' : 'bg-white hover:bg-[#FFFDF5]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectCustomer(customer)}
                      aria-current={isSelected ? 'true' : undefined}
                      className="flex-1 min-w-0 text-left px-4 py-3.5 cursor-pointer space-y-1.5 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-black"
                    >
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="font-display uppercase text-xl text-black leading-none truncate">
                          {customer.name}
                        </span>

                        {customer.isClubMember ? (
                          <span
                            dir="ltr"
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-black font-mono text-[11px] font-black shrink-0 ${
                              rewardReady
                                ? 'bg-emerald-300 text-black'
                                : 'bg-mo-yellow text-black'
                            }`}
                          >
                            <Crown className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>
                              {customer.memberCode} · {customer.pointsBalance.toLocaleString('fr-FR')} pts
                            </span>
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-[#FFF8E7] text-[#333333] border border-black/30 font-mono text-[10px] font-bold uppercase shrink-0">
                            Livraison
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                        <span className="font-mono font-bold text-[#111111]" dir="ltr">
                          {customer.phoneE164}
                        </span>

                        {user?.role === 'super_admin' && branchFilter === 'all' && (
                          <span className="px-1.5 py-0.5 rounded bg-[#FFF8E7] border border-black/40 font-mono text-[10px] font-bold text-black">
                            {getBranchName(customer.primaryBranch)}
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#444444]">
                          <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>{formatActivityAgo(customer.lastActivityAt)}</span>
                        </span>
                      </div>

                      {customer.lastAddress && (
                        <div className="flex items-center gap-1.5 text-xs font-medium text-[#444444] min-w-0">
                          <MapPin className="w-3.5 h-3.5 text-mo-orange shrink-0" aria-hidden="true" />
                          <span className="truncate">{customer.lastAddress}</span>
                        </div>
                      )}
                    </button>

                    <div className="pr-3 py-3 flex items-center gap-2 shrink-0">
                      <div className="text-right" dir="ltr">
                        <span
                          className={`block font-mono text-xs font-black ${
                            customer.totalSpentDzd > 0 ? 'text-mo-orange' : 'text-[#444444]'
                          }`}
                        >
                          {customer.totalSpentDzd.toLocaleString('fr-FR')} DA
                        </span>
                        <span className="block font-mono text-[11px] font-bold text-[#333333]">
                          {customer.completedOrdersCount} livr.
                          {inStoreVisits > 0 ? ` · ${inStoreVisits} caisse` : ''}
                        </span>
                      </div>

                      <a
                        href={`tel:${customer.phoneE164}`}
                        aria-label={`Appeler ${customer.name}`}
                        title={`Appeler ${customer.phoneE164}`}
                        className="min-h-[44px] min-w-[44px] rounded-xl bg-[#FFF8E7] hover:bg-mo-yellow text-black border-2 border-black inline-flex items-center justify-center transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
                      >
                        <Phone className="w-4 h-4 text-mo-orange" aria-hidden="true" />
                      </a>

                      <span
                        aria-hidden="true"
                        className={`hidden sm:inline-flex w-7 h-7 rounded-lg items-center justify-center transition-colors duration-150 ${
                          isSelected ? 'bg-black text-mo-yellow' : 'text-[#444444]'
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
              className="lg:hidden mb-3 min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-mo-yellow text-black border-2 border-black font-mono text-xs font-black uppercase inline-flex items-center gap-2 cursor-pointer transition-colors duration-150"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Retour aux clients</span>
            </button>
          )}

          {!selectedPhone ? (
            <div className="rounded-2xl border-2 border-dashed border-black/35 bg-white/80 p-6 text-center space-y-2.5">
              <div className="w-11 h-11 rounded-xl bg-mo-yellow border-2 border-black flex items-center justify-center mx-auto">
                <UserRound className="w-5 h-5 text-black" aria-hidden="true" />
              </div>
              <h3 className="font-display uppercase text-2xl text-black leading-none">
                Fiche Client
              </h3>
              <p className="text-xs font-medium text-[#333333] max-w-xs mx-auto">
                Sélectionnez un client dans la liste pour consulter ses commandes, adresses connues et mouvements MO CLUB.
              </p>
            </div>
          ) : detailLoading && !detailCustomer ? (
            <div
              aria-busy="true"
              aria-label="Chargement de la fiche client"
              className="rounded-2xl border-2 border-black bg-white p-5 shadow-[4px_4px_0px_#000] space-y-4 animate-pulse"
            >
              <div className="space-y-2">
                <div className="h-7 w-48 rounded bg-[#FFF8E7]" />
                <div className="h-4 w-36 rounded bg-[#FFFDF5]" />
              </div>
              <div className="h-24 rounded-2xl bg-[#111111]/15" />
              <div className="grid grid-cols-3 gap-2">
                <div className="h-14 rounded-xl bg-[#FFF8E7]" />
                <div className="h-14 rounded-xl bg-[#FFF8E7]" />
                <div className="h-14 rounded-xl bg-[#FFF8E7]" />
              </div>
              <div className="h-32 rounded-xl bg-[#FFFDF5]" />
            </div>
          ) : detailError ? (
            <div
              role="alert"
              className="rounded-2xl border-2 border-black bg-rose-100 p-5 shadow-[4px_4px_0px_#000] space-y-3"
            >
              <p className="text-xs font-black text-black">{detailError}</p>
              <button
                type="button"
                onClick={() => setDetailRetryTick((t) => t + 1)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-mo-yellow text-black border-2 border-black font-mono text-xs font-black uppercase cursor-pointer transition-colors duration-150"
              >
                Réessayer
              </button>
            </div>
          ) : detailCustomer ? (
            <div
              data-customer-detail-panel="true"
              className="rounded-2xl border-2 border-black bg-white p-4 sm:p-5 shadow-[4px_4px_0px_#000] space-y-4"
            >
              {/* Profile Header */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-display uppercase text-3xl text-black leading-none break-words">
                      {detailCustomer.name}
                    </h3>
                    <span
                      className="block font-mono text-xs font-black text-[#111111] mt-1"
                      dir="ltr"
                    >
                      {detailCustomer.phoneE164}
                    </span>
                  </div>

                  {detailCustomer.hasGoogleWallet && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFF8E7] border border-black font-mono text-[10px] font-black uppercase text-black shrink-0">
                      <Wallet className="w-3 h-3 text-mo-orange" aria-hidden="true" />
                      <span>Google Wallet</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono font-bold text-[#333333]">
                  {detailCustomer.branches.map((bId) => (
                    <span
                      key={bId}
                      className="px-2 py-0.5 rounded-md bg-[#FFF8E7] border border-black/40 text-black"
                    >
                      {getBranchName(bId)}
                    </span>
                  ))}
                  <span className="text-[#444444]">
                    • Client depuis le {formatShortDateFr(detailCustomer.createdAt)}
                  </span>
                </div>
              </div>

              {/* Direct Phone Actions */}
              <div className="flex items-center gap-2">
                <a
                  href={`tel:${detailCustomer.phoneE164}`}
                  className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-mo-orange hover:bg-mo-yellow text-black border-2 border-black shadow-[3px_3px_0px_#000] font-sans font-black text-xs uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
                >
                  <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Appeler</span>
                </a>

                <button
                  type="button"
                  onClick={() => handleCopyPhone(detailCustomer.phoneE164)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-mo-yellow text-black border-2 border-black font-mono text-xs font-black uppercase inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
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
                <div className="rounded-2xl bg-[#111111] text-[#FFFDF5] border-2 border-black p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span
                        className="inline-flex items-center gap-1.5 font-mono text-xs font-black text-mo-yellow"
                        dir="ltr"
                      >
                        <Crown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{detailCustomer.memberCode}</span>
                      </span>
                      <span className="block font-mono text-[11px] font-bold text-[#FFFDF5]/80 mt-0.5">
                        {detailCustomer.visitsCount} crédit(s) (caisse + livraison) ·{' '}
                        {detailCustomer.lifetimePoints.toLocaleString('fr-FR')} pts cumulés
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="block font-mono text-[10px] font-bold uppercase text-[#FFFDF5]/75">
                        Solde actuel
                      </span>
                      <span
                        className="font-display text-3xl text-mo-yellow leading-none"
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
                      className="h-2.5 w-full rounded-full bg-white/15 overflow-hidden border border-white/20"
                    >
                      <div
                        className={`h-full transition-[width] duration-200 ${
                          detailCustomer.pointsBalance >= LOYALTY_CONFIG.classicRewardPts
                            ? 'bg-emerald-300'
                            : 'bg-mo-yellow'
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
                    <p className="font-mono text-[11px] font-bold text-[#FFFDF5]/90">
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
                <div className="rounded-xl bg-[#FFF8E7] border border-black/25 px-3.5 py-2.5 text-xs font-bold text-[#333333]">
                  Ce client n'a pas encore de carte MO CLUB.
                </div>
              )}

              {/* Super-Admin HQ Points Adjustment */}
              {user?.role === 'super_admin' && detailCustomer.isClubMember && detailCustomer.memberId && (
                <div className="space-y-2">
                  {adjustToast && (
                    <div
                      role="status"
                      className="rounded-xl bg-emerald-300 border-2 border-black px-3 py-2 text-xs font-black text-black flex items-center gap-1.5"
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
                    className="min-h-[44px] w-full px-3.5 py-2 rounded-xl bg-[#FFF8E7] hover:bg-mo-yellow text-black border-2 border-black font-mono text-xs font-black uppercase flex items-center justify-between gap-2 cursor-pointer transition-colors duration-150"
                  >
                    <span className="inline-flex items-center gap-2">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-mo-orange shrink-0" aria-hidden="true" />
                      <span>Ajuster points (HQ)</span>
                    </span>
                    <span>{adjustOpen ? '−' : '+'}</span>
                  </button>

                  {adjustOpen && (
                    <form
                      onSubmit={handleAdjustSubmit}
                      data-customer-adjust-form="true"
                      className="rounded-2xl bg-[#FFFDF5] border-2 border-black p-3.5 space-y-2.5"
                    >
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setAdjustSign(1)}
                          className={`min-h-[44px] rounded-xl border-2 border-black font-mono text-xs font-black uppercase cursor-pointer transition-colors ${
                            adjustSign === 1
                              ? 'bg-emerald-300 text-black'
                              : 'bg-white hover:bg-mo-yellow text-black'
                          }`}
                        >
                          + Ajouter
                        </button>
                        <button
                          type="button"
                          onClick={() => setAdjustSign(-1)}
                          className={`min-h-[44px] rounded-xl border-2 border-black font-mono text-xs font-black uppercase cursor-pointer transition-colors ${
                            adjustSign === -1
                              ? 'bg-rose-200 text-black'
                              : 'bg-white hover:bg-mo-yellow text-black'
                          }`}
                        >
                          − Retirer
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
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white text-black placeholder:text-[#555555] border-2 border-black font-mono text-sm font-bold"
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
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white text-black placeholder:text-[#555555] border-2 border-black font-sans text-xs font-semibold"
                      />

                      {adjustError && (
                        <p
                          role="alert"
                          className="rounded-xl bg-rose-100 border border-black px-3 py-2 text-xs font-bold text-black"
                        >
                          {adjustError}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={adjustBusy}
                        className="w-full min-h-[44px] rounded-xl bg-black hover:bg-mo-orange disabled:opacity-50 text-mo-yellow hover:text-black border-2 border-black font-mono text-xs font-black uppercase cursor-pointer transition-colors"
                      >
                        {adjustBusy ? 'Application...' : "Appliquer l'ajustement"}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* Compact Order Metrics */}
              <div className="rounded-xl border-2 border-black bg-black/15 overflow-hidden grid grid-cols-3 gap-px">
                <div className="bg-[#FFFDF5] p-2.5">
                  <span className="block font-mono text-[10px] font-bold uppercase text-[#333333]">
                    Livrées
                  </span>
                  <span className="font-display text-2xl text-emerald-700" dir="ltr">
                    {detailCustomer.completedOrdersCount}
                  </span>
                </div>
                <div className="bg-[#FFFDF5] p-2.5">
                  <span className="block font-mono text-[10px] font-bold uppercase text-[#333333]">
                    Total (DA)
                  </span>
                  <span className="font-display text-2xl text-black" dir="ltr">
                    {detailCustomer.totalSpentDzd.toLocaleString('fr-FR')}
                  </span>
                </div>
                <div className="bg-[#FFFDF5] p-2.5">
                  <span className="block font-mono text-[10px] font-bold uppercase text-[#333333]">
                    Refusées
                  </span>
                  <span className="font-display text-2xl text-black" dir="ltr">
                    {detailCustomer.rejectedOrdersCount}
                  </span>
                </div>
              </div>

              {/* Known Addresses */}
              {detailCustomer.addresses.length > 0 && (
                <div className="space-y-1.5">
                  <span className="block font-mono text-[11px] font-black uppercase text-[#333333]">
                    Adresses connues ({detailCustomer.addresses.length})
                  </span>
                  <ul className="space-y-1">
                    {detailCustomer.addresses.map((addr) => (
                      <li
                        key={addr}
                        className="flex items-start gap-2 rounded-xl bg-[#FFF8E7] border border-black/20 px-3 py-2 text-xs font-bold text-[#111111]"
                      >
                        <MapPin className="w-3.5 h-3.5 text-mo-orange shrink-0 mt-0.5" aria-hidden="true" />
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
                    className={`min-h-[44px] px-3 py-2 rounded-xl border-2 border-black font-mono text-xs font-black uppercase inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-150 ${
                      detailTab === 'orders'
                        ? 'bg-black text-mo-yellow'
                        : 'bg-[#FFFDF5] hover:bg-mo-yellow text-black'
                    }`}
                  >
                    <ShoppingBag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Commandes ({detailOrders.length})</span>
                  </button>

                  <button
                    type="button"
                    data-detail-tab="club"
                    aria-pressed={detailTab === 'club'}
                    onClick={() => setDetailTab('club')}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border-2 border-black font-mono text-xs font-black uppercase inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-150 ${
                      detailTab === 'club'
                        ? 'bg-black text-mo-yellow'
                        : 'bg-[#FFFDF5] hover:bg-mo-yellow text-black'
                    }`}
                  >
                    <Gift className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>MO CLUB ({detailTransactions.length})</span>
                  </button>
                </div>

                {detailTab === 'orders' ? (
                  detailOrders.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-black/30 bg-[#FFFDF5] px-4 py-5 text-center text-xs font-bold text-[#444444]">
                      Aucune commande en ligne enregistrée.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-96 overflow-y-auto pr-0.5">
                      {detailOrders.map((ord) => {
                        const statusMeta = formatOrderStatus(ord.status);
                        const itemsLine = Array.isArray(ord.items)
                          ? ord.items.map((item) => `${item.quantity}x ${item.name}`).join(', ')
                          : '';

                        return (
                          <div
                            key={ord.id}
                            className="rounded-xl border-2 border-black bg-[#FFFDF5] p-3 space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  dir="ltr"
                                  className="font-mono text-[11px] font-black px-2 py-0.5 rounded bg-[#111111] text-mo-yellow"
                                >
                                  {ord.order_code}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full border border-black font-mono text-[10px] font-black uppercase ${statusMeta.className}`}
                                >
                                  {statusMeta.label}
                                </span>
                                {user?.role === 'super_admin' && (
                                  <span className="font-mono text-[10px] font-bold text-[#333333]">
                                    {getBranchName(ord.branch_id)}
                                  </span>
                                )}
                              </div>

                              <span className="font-mono text-xs font-black text-black" dir="ltr">
                                {Number(ord.total_dzd || 0).toLocaleString('fr-FR')} DA
                              </span>
                            </div>

                            {itemsLine && (
                              <p className="text-xs font-bold text-[#111111] leading-snug">
                                {itemsLine}
                              </p>
                            )}

                            {ord.customer_address && (
                              <p className="flex items-start gap-1.5 text-[11px] font-medium text-[#333333]">
                                <MapPin className="w-3 h-3 text-mo-orange shrink-0 mt-0.5" aria-hidden="true" />
                                <span className="break-words min-w-0">{ord.customer_address}</span>
                              </p>
                            )}

                            {ord.customer_note && (
                              <p className="text-[11px] font-medium text-[#333333] bg-[#FFF8E7] border border-black/15 rounded-lg px-2 py-1">
                                Note : {ord.customer_note}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#444444]">
                              <span>{formatDateTimeFr(ord.created_at)}</span>
                              {ord.points_awarded > 0 && (
                                <span className="font-black text-emerald-700" dir="ltr">
                                  +{ord.points_awarded.toLocaleString('fr-FR')} pts
                                </span>
                              )}
                            </div>

                            {ord.rejection_reason && (
                              <p className="text-[11px] font-bold text-black bg-rose-100 border border-black/25 rounded-lg px-2 py-1">
                                Motif : {ord.rejection_reason}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : detailTransactions.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-black/30 bg-[#FFFDF5] px-4 py-5 text-center text-xs font-bold text-[#444444]">
                    Aucun mouvement MO CLUB pour ce client.
                  </div>
                ) : (
                  <div className="divide-y divide-black/15 rounded-xl border-2 border-black bg-[#FFF8E7] max-h-96 overflow-y-auto">
                    {detailTransactions.map((tx) => {
                      const txMeta = formatTxType(tx.tx_type);
                      return (
                        <div
                          key={tx.id}
                          className="px-3 py-2.5 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded-full border border-black font-mono text-[10px] font-black uppercase ${txMeta.className}`}
                              >
                                {txMeta.label}
                              </span>
                              {user?.role === 'super_admin' && (
                                <span className="font-mono text-[10px] font-bold text-[#333333]">
                                  {getBranchName(tx.branch_id)}
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-bold text-[#111111] break-words">
                              {tx.note || txMeta.label}
                            </p>
                            <span className="block font-mono text-[10px] font-bold text-[#444444]">
                              {formatDateTimeFr(tx.created_at)}
                            </span>
                          </div>

                          <span
                            dir="ltr"
                            className={`font-mono text-xs font-black shrink-0 ${
                              tx.points_delta >= 0 ? 'text-emerald-700' : 'text-mo-orange'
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
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
};
