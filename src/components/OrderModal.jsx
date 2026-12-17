import React, { useState, useEffect, useRef } from 'react';
import {
  Phone,
  X,
  Copy,
  Check,
  Trash2,
  Plus,
  Minus,
  ArrowUpRight,
  ShoppingBag,
  Navigation,
  Send,
  Gift,
  PhoneCall,
  CheckCircle2,
  Clock,
  Star,
  MapPin
} from 'lucide-react';
import { locales } from './locales.js';
import { useCart } from './CartContext.jsx';
import branchesInfo from '../data/branches_info.json';
import menuData from '../data/menu.json';
import { useBranchStatus } from '../utils/businessHours.js';
import { mediaUrl } from '../utils/mediaUrl.js';
import { copyTextToClipboard } from '../utils/clipboard.js';
import { trackEvent } from '../utils/analytics.js';
import { LOYALTY_CONFIG } from '../lib/loyaltyConfig';
import { getItemName, getItemDesc, formatPrice, formatPoints } from '../utils/menuLocale.js';

const ORDERED_MODAL_BRANCH_IDS = ['oran', 'kouba', 'sidiyahia', 'batna', 'mostaganem'];
const PROFILE_STORAGE_KEY = 'mopizza_customer_profile';
const ACTIVE_ORDER_STORAGE_KEY = 'mopizza_active_order';
const CLUB_CODE_STORAGE_KEY = 'mopizza_club_code';
const LIVE_ORDER_STATUSES = new Set(['pending', 'calling', 'accepted']);
const TERMINAL_ORDER_STATUSES = new Set(['completed', 'rejected']);
const ACTIVE_ORDER_MAX_AGE_MS = 6 * 60 * 60 * 1000;

export function isLiveActiveOrder(order, nowMs = Date.now()) {
  if (!order || !order.orderCode || !order.statusToken) return false;
  if (!LIVE_ORDER_STATUSES.has(order.status)) return false;
  if (order.createdAt) {
    const createdMs = Date.parse(order.createdAt);
    if (Number.isFinite(createdMs) && nowMs - createdMs > ACTIVE_ORDER_MAX_AGE_MS) {
      return false;
    }
  }
  return true;
}

function clearStoredActiveOrder() {
  try {
    localStorage.removeItem(ACTIVE_ORDER_STORAGE_KEY);
  } catch {
    // Ignore storage error
  }
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function isLikelyDzPhone(raw) {
  const clean = String(raw || '').trim().replace(/[\s().-]+/g, '');
  return /^(\+?213|00213|0)?[567]\d{8}$/.test(clean);
}

export const OrderModal = ({
  isOpen,
  onClose,
  selectedItem,
  onPromoteToCart,
  preferredBranchId,
  onSelectBranch,
  lang = 'fr'
}) => {
  const [copiedBranchId, setCopiedBranchId] = useState(null);
  const [activeBranchId, setActiveBranchId] = useState(preferredBranchId || 'oran');

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [showNoteField, setShowNoteField] = useState(false);
  const [clubOptIn, setClubOptIn] = useState(true);
  const [step, setStep] = useState('form');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [isLocating, setIsLocating] = useState(false);
  const [locateNotice, setLocateNotice] = useState('');
  const [trackedOrder, setTrackedOrder] = useState(null);

  const branchCopyTimeoutRef = useRef(null);
  const closeBtnRef = useRef(null);
  const previousFocusRef = useRef(null);
  const wasOpenRef = useRef(false);
  const isTrackerOpenRef = useRef(false);
  isTrackerOpenRef.current = isOpen && step === 'tracker';

  const { cart, totalPrice, updateQuantity, clearCart, addToCart, getItemQuantity } = useCart();
  const t = locales[lang] || locales.fr;
  const flowT = t.orderFlow || locales.fr.orderFlow;
  const isRtl = lang === 'ar';
  const numLocale = lang === 'fr' ? 'fr-FR' : 'en-US';
  const itemUnit =
    lang === 'ar'
      ? t.menu?.items || 'عناصر'
      : lang === 'en'
      ? cart.length === 1
        ? 'item'
        : 'items'
      : cart.length === 1
      ? 'article'
      : 'articles';
  const { isOpen: isBranchOpen } = useBranchStatus();
  const statusLabels = t.menu?.status || {};

  const upsellItems = [
    ...(menuData.drinks || []).slice(0, 2),
    ...(menuData.sides || []).slice(0, 2),
    ...(menuData.desserts || []).slice(0, 1)
  ];

  const isCartMode = !selectedItem && cart.length > 0;
  const hasOrderItems = Boolean(selectedItem) || cart.length > 0;
  const orderLines = selectedItem ? [{ item: selectedItem, quantity: 1 }] : cart;
  const effectiveTotal = selectedItem ? selectedItem.priceNum || 0 : totalPrice;
  const minOrderRemaining = Math.max(0, LOYALTY_CONFIG.minDeliveryOrderDzd - effectiveTotal);
  const canSubmitDelivery = isBranchOpen && minOrderRemaining === 0;

  const selectedItemDesc = selectedItem ? getItemDesc(selectedItem, lang) : '';

  useEffect(() => {
    let cancelled = false;
    let verifyTarget = null;

    try {
      const savedProfile = localStorage.getItem(PROFILE_STORAGE_KEY);
      if (savedProfile) {
        const parsed = JSON.parse(savedProfile);
        if (parsed.name) setCustomerName(parsed.name);
        if (parsed.phone) setCustomerPhone(parsed.phone);
        if (parsed.address) setCustomerAddress(parsed.address);
      }

      const savedOrder = localStorage.getItem(ACTIVE_ORDER_STORAGE_KEY);
      if (savedOrder) {
        const parsedOrder = JSON.parse(savedOrder);
        if (isLiveActiveOrder(parsedOrder)) {
          setTrackedOrder(parsedOrder);
          verifyTarget = parsedOrder;
        } else {
          clearStoredActiveOrder();
        }
      }
    } catch {
      // Ignore storage read errors
    }

    if (verifyTarget) {
      fetch(
        `/api/orders/status?code=${encodeURIComponent(verifyTarget.orderCode)}&token=${encodeURIComponent(
          verifyTarget.statusToken
        )}`,
        { cache: 'no-store' }
      )
        .then(async (res) => {
          if (cancelled) return;
          if (res.status === 404 || res.status === 403) {
            clearStoredActiveOrder();
            setTrackedOrder(null);
            return;
          }
          if (!res.ok) return;
          const data = await res.json();
          if (cancelled) return;

          if (data.clubMemberCode) {
            try {
              localStorage.setItem(CLUB_CODE_STORAGE_KEY, data.clubMemberCode);
              window.dispatchEvent(
                new CustomEvent('mo-club-updated', { detail: { code: data.clubMemberCode } })
              );
            } catch {
              // Ignore storage error
            }
          }

          const updated = { ...data, statusToken: verifyTarget.statusToken };
          if (TERMINAL_ORDER_STATUSES.has(data.status) || !isLiveActiveOrder(updated)) {
            clearStoredActiveOrder();
            if (!isTrackerOpenRef.current) {
              setTrackedOrder(null);
            } else {
              setTrackedOrder(updated);
            }
          } else {
            setTrackedOrder(updated);
            try {
              localStorage.setItem(ACTIVE_ORDER_STORAGE_KEY, JSON.stringify(updated));
            } catch {
              // Ignore storage error
            }
          }
        })
        .catch(() => {
          // Ignore transient network error during mount verification
        });
    }

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setStep('form');
    if (trackedOrder && !isLiveActiveOrder(trackedOrder)) {
      setTrackedOrder(null);
      clearStoredActiveOrder();
    }
    if (preferredBranchId && branchesInfo.some((b) => b.id === preferredBranchId)) {
      setActiveBranchId(preferredBranchId);
    }
  }, [preferredBranchId, isOpen]);

  useEffect(() => {
    if (
      step === 'tracker' &&
      trackedOrder?.branchId &&
      branchesInfo.some((b) => b.id === trackedOrder.branchId)
    ) {
      setActiveBranchId(trackedOrder.branchId);
    }
  }, [step, trackedOrder?.branchId]);

  useEffect(() => {
    if (!isOpen || step !== 'tracker' || !trackedOrder?.orderCode || !trackedOrder?.statusToken) {
      return;
    }

    let stopped = false;

    const fetchStatus = async () => {
      try {
        const res = await fetch(
          `/api/orders/status?code=${encodeURIComponent(trackedOrder.orderCode)}&token=${encodeURIComponent(
            trackedOrder.statusToken
          )}`,
          { cache: 'no-store' }
        );
        if (stopped) return;
        if (res.status === 404 || res.status === 403) {
          clearStoredActiveOrder();
          setTrackedOrder(null);
          setStep('form');
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        if (stopped) return;
        const updated = { ...data, statusToken: trackedOrder.statusToken };
        setTrackedOrder(updated);
        try {
          if (TERMINAL_ORDER_STATUSES.has(data.status)) {
            clearStoredActiveOrder();
          } else {
            localStorage.setItem(ACTIVE_ORDER_STORAGE_KEY, JSON.stringify(updated));
          }
          if (data.clubMemberCode) {
            localStorage.setItem(CLUB_CODE_STORAGE_KEY, data.clubMemberCode);
            window.dispatchEvent(
              new CustomEvent('mo-club-updated', { detail: { code: data.clubMemberCode } })
            );
          }
        } catch {
          // Ignore storage error
        }
      } catch {
        // Ignore transient network poll error
      }
    };

    fetchStatus();
    if (TERMINAL_ORDER_STATUSES.has(trackedOrder.status)) return;

    const timer = setInterval(fetchStatus, 5000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [isOpen, step, trackedOrder?.orderCode, trackedOrder?.statusToken, trackedOrder?.status]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      previousFocusRef.current = document.activeElement;
      requestAnimationFrame(() => closeBtnRef.current?.focus());
    } else if (!isOpen && wasOpenRef.current) {
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
      previousFocusRef.current = null;
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
      setCopiedBranchId(null);
      setFormError('');
      setStep('form');
      if (!customerNote.trim()) setShowNoteField(false);
      if (trackedOrder && !isLiveActiveOrder(trackedOrder)) {
        setTrackedOrder(null);
        clearStoredActiveOrder();
      }
      if (branchCopyTimeoutRef.current) clearTimeout(branchCopyTimeoutRef.current);
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  useEffect(() => {
    return () => {
      clearTimeout(branchCopyTimeoutRef.current);
    };
  }, []);

  if (!isOpen) return null;

  const branches = ORDERED_MODAL_BRANCH_IDS
    .map((id) => branchesInfo.find((b) => b.id === id))
    .filter(Boolean)
    .map((b) => {
      const city = t.locations?.cities?.[b.id] || b.city;
      const sub = t.locations?.subs?.[b.id] || b.name;
      return {
        id: b.id,
        city,
        sub,
        tabLabel: b.id === 'kouba' || b.id === 'sidiyahia' ? sub : city,
        phone: b.phone,
        link: b.mapsUrl,
        lat: b.lat,
        lng: b.lng
      };
    });

  const activeBranch = branches.find((b) => b.id === activeBranchId) || branches[0];

  const handleAutoLocate = () => {
    if (isLocating) return;
    setLocateNotice('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocateNotice(flowT.locationError);
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        let closest = branches[0];
        let minDist = Infinity;
        for (const b of branches) {
          const d = haversineKm(latitude, longitude, b.lat, b.lng);
          if (d < minDist) {
            minDist = d;
            closest = b;
          }
        }

        setActiveBranchId(closest.id);
        onSelectBranch?.(closest.id);
        setLocateNotice(`${flowT.locatedPrefix} ${closest.tabLabel} (${Math.round(minDist)} km)`);
        trackEvent('order_auto_locate', { branch: closest.id, distance_km: Math.round(minDist) });

        if (!customerAddress.trim()) {
          try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 3500);
            const geoRes = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&zoom=16&addressdetails=1`,
              { signal: controller.signal }
            );
            clearTimeout(timer);
            if (geoRes.ok) {
              const geoData = await geoRes.json();
              const addr = geoData.address || {};
              const shortParts = [
                addr.neighbourhood || addr.suburb || addr.quarter || addr.road,
                addr.city || addr.town || addr.village || addr.state
              ].filter(Boolean);
              if (shortParts.length > 0) {
                setCustomerAddress(shortParts.slice(0, 2).join(', ').slice(0, 120));
              }
            }
          } catch {
            // Silent fallback
          }
        }
        setIsLocating(false);
      },
      () => {
        setLocateNotice(flowT.locationError);
        setIsLocating(false);
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 120000 }
    );
  };

  const handleUpsellAdd = (upsellItem) => {
    const fromMode = selectedItem ? 'single' : 'cart';
    if (selectedItem) {
      if (getItemQuantity(selectedItem.id) === 0) addToCart(selectedItem, 1);
      addToCart(upsellItem, 1);
      onPromoteToCart?.();
    } else {
      addToCart(upsellItem, 1);
    }
    trackEvent('upsell_add', { item_id: upsellItem.id, from_mode: fromMode });
  };

  const handleFirstClickOrder = () => {
    setFormError('');
    if (!hasOrderItems) return;
    if (!isBranchOpen) {
      setFormError(
        flowT.closedNotice || 'Nos agences sont actuellement fermées (horaires : 11h30 – 01h00).'
      );
      return;
    }
    if (minOrderRemaining > 0) {
      setFormError(
        (
          flowT.minOrderNotice ||
          'Commande minimum livraison : 450 DA (ajoutez {remaining} DA).'
        ).replace('{remaining}', minOrderRemaining.toLocaleString())
      );
      return;
    }

    if (customerName.trim().length < 2) {
      setFormError(flowT.invalidName);
      const el = document.getElementById('order-customer-name');
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el?.focus();
      return;
    }
    if (!isLikelyDzPhone(customerPhone)) {
      setFormError(flowT.invalidPhone);
      const el = document.getElementById('order-customer-phone');
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el?.focus();
      return;
    }
    if (customerAddress.trim().length < 3) {
      setFormError(flowT.invalidAddress);
      const el = document.getElementById('order-customer-address');
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el?.focus();
      return;
    }

    setStep('confirm');
  };

  const handleConfirmSendOrder = async () => {
    if (isSubmitting || !hasOrderItems) return;
    setFormError('');
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/orders/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branchId: activeBranch.id,
          customerName: customerName.trim(),
          phone: customerPhone.trim(),
          address: customerAddress.trim(),
          note: customerNote.trim() || undefined,
          items: orderLines.map((e) => ({ id: e.item.id, quantity: e.quantity })),
          clubOptIn
        })
      });

      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || flowT.submitError || 'Erreur lors de l’envoi.');
        setStep('form');
        return;
      }

      try {
        localStorage.setItem(
          PROFILE_STORAGE_KEY,
          JSON.stringify({
            name: customerName.trim(),
            phone: customerPhone.trim(),
            address: customerAddress.trim()
          })
        );
        localStorage.setItem(ACTIVE_ORDER_STORAGE_KEY, JSON.stringify(data));
      } catch {
        // Ignore storage error
      }

      trackEvent('order_submitted', {
        branch: activeBranch.id,
        total_dzd: effectiveTotal,
        items_count: orderLines.length
      });

      if (isCartMode) clearCart();
      else if (selectedItem) onPromoteToCart?.();

      setTrackedOrder(data);
      setStep('tracker');
    } catch {
      setFormError(flowT.networkError || 'Erreur réseau. Appelez directement l’agence ci-dessous.');
      setStep('form');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartNewOrder = () => {
    setTrackedOrder(null);
    setStep('form');
    try {
      localStorage.removeItem(ACTIVE_ORDER_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
  };

  const handleCopyBranchPhone = async (branchId, phone) => {
    onSelectBranch?.(branchId);
    trackEvent('branch_copy_phone', { branch: branchId, source: 'modal' });
    const ok = await copyTextToClipboard(phone);
    if (!ok) return;
    if (branchCopyTimeoutRef.current) clearTimeout(branchCopyTimeoutRef.current);
    setCopiedBranchId(branchId);
    branchCopyTimeoutRef.current = setTimeout(() => setCopiedBranchId(null), 2000);
  };

  const renderUpsellStrip = () => (
    <div className="mb-4" data-upsell-strip="true">
      <div className="text-[13px] font-semibold uppercase tracking-wider text-[#625B51] mb-2 flex items-center justify-between gap-2">
        <span>{t.menu?.upsell?.title || 'Ajouter une boisson ou un accompagnement ?'}</span>
      </div>

      <div className="flex items-center gap-2.5 overflow-x-auto hide-scrollbar pb-1">
        {upsellItems.map((item) => {
          const itemName = getItemName(item, lang);
          return (
            <div
              key={item.id}
              className="flex-shrink-0 bg-white border border-[#171411]/12 rounded-xl p-2 flex items-center gap-2.5 min-w-[205px] max-w-[235px]"
            >
              <img
                src={mediaUrl(item.image)}
                alt={itemName}
                className="w-10 h-10 rounded-lg object-cover bg-[#F7F4EE] shrink-0"
                width="40"
                height="40"
              />
              <div className="min-w-0 flex-1">
                <h3 className="font-bold uppercase text-sm text-[#171411] truncate leading-tight">
                  {itemName}
                </h3>
                <div className="font-mono text-xs font-bold text-[#B8440A]" dir={isRtl ? 'rtl' : 'ltr'}>
                  {formatPrice(item, lang)}
                </div>
              </div>
              <button
                type="button"
                data-upsell-add={item.id}
                onClick={() => handleUpsellAdd(item)}
                className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-[4px] bg-[#171411] hover:bg-[#C4490B] text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                title={`${t.menu?.addShort || 'Ajouter'} ${itemName}`}
                aria-label={`${t.menu?.addShort || 'Ajouter'} ${itemName}`}
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );

  const renderBranchTabs = () => (
    <div className="relative">
      <div
        className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pb-1 pe-7 sm:pe-0"
        data-modal-city-tabs="true"
      >
        {branches.map((branch) => {
          const isActive = branch.id === activeBranch.id;
          const isPref = branch.id === preferredBranchId;
          return (
            <button
              key={branch.id}
              type="button"
              data-modal-city-tab={branch.id}
              aria-pressed={isActive}
              onClick={() => {
                setActiveBranchId(branch.id);
                onSelectBranch?.(branch.id);
              }}
              className={`shrink-0 min-h-[44px] px-3 py-1.5 rounded-[4px] border text-xs sm:text-[13px] uppercase font-bold whitespace-nowrap inline-flex items-center gap-1 transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#171411] text-white border-[#171411]'
                  : 'bg-[#FBFAF7] text-[#171411] border-[#171411]/14 hover:bg-[#F1EEE7]'
              }`}
            >
              {isPref && <Star className="w-3 h-3 fill-current text-[#F4BC2E] shrink-0" aria-hidden="true" />}
              <span>{branch.tabLabel}</span>
            </button>
          );
        })}
      </div>
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 end-0 w-7 sm:hidden ${
          isRtl ? 'bg-gradient-to-r' : 'bg-gradient-to-l'
        } from-white to-transparent`}
      />
    </div>
  );

  const trackerBranch = branches.find((b) => b.id === trackedOrder?.branchId) || activeBranch;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <div
        onClick={onClose}
        className="mo-backdrop-in fixed inset-0 bg-[#15110D]/70 backdrop-blur-sm cursor-pointer"
        aria-hidden="true"
      />

      <div
        className="mo-modal-up relative w-full max-w-xl bg-[#FBFAF7] border border-[#171411]/12 rounded-t-2xl sm:rounded-2xl z-10 max-h-[92vh] flex flex-col overflow-hidden p-0 shadow-[0_28px_72px_rgba(23,20,17,0.28)] text-[#171411]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        {/* Top Header */}
        <div className="shrink-0 px-5 sm:px-7 py-3.5 border-b border-[#171411]/10 bg-white flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <h2
              id="modal-title"
              className="text-xl sm:text-2xl font-black uppercase tracking-tight text-[#171411] truncate"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {step === 'tracker' && trackedOrder
                ? `${flowT.trackerTitle} #${trackedOrder.orderCode?.replace(/^MO-/, '')}`
                : selectedItem
                ? getItemName(selectedItem, lang)
                : isCartMode
                ? t.menu?.orderTray || 'Panier de Commande'
                : t.menu?.callToOrder || t.mobileBar?.order || 'Commander'}
            </h2>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase ${
                  isBranchOpen ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${isBranchOpen ? 'bg-emerald-600' : 'bg-rose-500'}`}
                  aria-hidden="true"
                />
                {isBranchOpen ? statusLabels.open || 'Ouvert' : statusLabels.closed || 'Fermé'}
              </span>
              <span className="text-xs font-mono text-[#625B51]">
                {statusLabels.hoursCompact || '11h30 – 01h00'}
              </span>
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label={t.menu?.close || 'Close'}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center bg-[#FBFAF7] hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/12 rounded-[4px] transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Middle Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-7 pt-4 pb-6 space-y-4">
          {step === 'tracker' && trackedOrder ? (
            <div data-order-tracker="true" className="space-y-4">
              <div className="rounded-2xl bg-white border border-[#171411]/10 p-5 shadow-[0_8px_24px_rgba(23,20,17,0.05)] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[13px] font-bold uppercase text-[#625B51]" dir="ltr">
                    {trackedOrder.orderCode} • {trackerBranch.tabLabel}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-mono text-[13px] font-bold uppercase ${
                      trackedOrder.status === 'calling'
                        ? 'bg-[#F1EEE7] text-[#B8440A]'
                        : trackedOrder.status === 'accepted' || trackedOrder.status === 'completed'
                        ? 'bg-emerald-50 text-emerald-800'
                        : trackedOrder.status === 'rejected'
                        ? 'bg-rose-50 text-rose-800'
                        : 'bg-[#F1EEE7] text-[#171411]'
                    }`}
                  >
                    {trackedOrder.status === 'calling' ? (
                      <PhoneCall className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    ) : trackedOrder.status === 'accepted' || trackedOrder.status === 'completed' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{flowT.statuses?.[trackedOrder.status] || trackedOrder.status}</span>
                  </span>
                </div>

                {trackedOrder.rejectionReason && (
                  <p className="text-sm font-semibold text-rose-700">
                    {trackedOrder.rejectionReason}
                  </p>
                )}

                <div className="rounded-xl bg-[#FBFAF7] border border-[#171411]/10 p-3.5 space-y-2 text-sm">
                  {Array.isArray(trackedOrder.items) &&
                    trackedOrder.items.map((line) => (
                      <div key={line.id} className="flex items-center justify-between font-semibold text-[#171411]">
                        <span>
                          {line.quantity}x {line.name}
                        </span>
                        <span className="font-mono" dir={isRtl ? 'rtl' : 'ltr'}>
                          {formatPrice(line.priceNum * line.quantity, lang)}
                        </span>
                      </div>
                    ))}
                  <div className="pt-2 border-t border-[#171411]/10 flex items-center justify-between font-bold text-sm sm:text-base text-[#171411]">
                    <span>{t.menu?.total || 'Total'}</span>
                    <span className="font-mono text-[#B8440A]" dir={isRtl ? 'rtl' : 'ltr'}>
                      {formatPrice(Number(trackedOrder.totalDzd || 0), lang)}
                    </span>
                  </div>
                </div>

                {trackedOrder.pointsAwarded > 0 && (
                  <div className="rounded-xl bg-[#15110D] text-[#F4BC2E] px-4 py-3 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-mono text-[13px] font-bold uppercase">
                      <Gift className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {formatPoints(trackedOrder.pointsAwarded, lang, { signed: true })} MO CLUB
                      </span>
                    </span>
                    {trackedOrder.clubMemberCode && (
                      <a
                        href="#club"
                        onClick={onClose}
                        className="font-mono text-[13px] font-bold underline underline-offset-4 text-white hover:text-[#ED732D]"
                        dir="ltr"
                      >
                        {trackedOrder.clubMemberCode}
                      </a>
                    )}
                  </div>
                )}

                {isLiveActiveOrder(trackedOrder) ? (
                  <button
                    type="button"
                    data-tracker-back-btn="true"
                    onClick={() => setStep('form')}
                    className="w-full min-h-[44px] rounded-[4px] bg-white hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/15 font-sans text-[13px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                  >
                    {flowT.backToOrder || 'Retour'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStartNewOrder}
                    className="w-full min-h-[44px] rounded-[4px] bg-white hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/15 font-sans text-[13px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                  >
                    {flowT.trackerNewOrder}
                  </button>
                )}
              </div>
            </div>
          ) : step === 'confirm' && hasOrderItems ? (
            <div data-order-confirm-panel="true" className="space-y-4">
              <div className="rounded-2xl bg-white border border-[#171411]/10 p-5 space-y-4">
                <div>
                  <h3
                    className="text-2xl font-black uppercase text-[#171411] leading-none"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {flowT.confirmTitle}
                  </h3>
                  <p className="text-sm text-[#3C372F] mt-1.5 leading-relaxed">
                    {flowT.confirmSubtitle}
                  </p>
                </div>

                <div className="divide-y divide-[#171411]/10 rounded-xl bg-[#FBFAF7] border border-[#171411]/10 px-4 py-1 text-sm">
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="font-mono text-[13px] font-semibold uppercase text-[#625B51]">
                      {flowT.confirmBranch}
                    </span>
                    <span className="font-sans font-bold text-[#171411]">
                      MO PIZZA — {activeBranch.tabLabel}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="font-mono text-[13px] font-semibold uppercase text-[#625B51]">
                      {flowT.phoneLabel}
                    </span>
                    <span className="font-mono font-bold text-[#171411]" dir="ltr">
                      {customerPhone}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-start justify-between gap-3">
                    <span className="font-mono text-[13px] font-semibold uppercase text-[#625B51] shrink-0">
                      {flowT.confirmAddress}
                    </span>
                    <span className="font-sans font-semibold text-[#171411] text-end break-words">
                      {customerAddress}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="font-mono text-[13px] font-semibold uppercase text-[#625B51]">
                      {t.menu?.total || 'Total'}
                    </span>
                    <span className="font-mono font-bold text-lg text-[#B8440A]" dir={isRtl ? 'rtl' : 'ltr'}>
                      {formatPrice(effectiveTotal, lang)}
                    </span>
                  </div>
                  {clubOptIn && (
                    <div className="py-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-mono text-[13px] font-semibold uppercase text-[#625B51]">
                          {flowT.confirmClub}
                        </span>
                        <span className="font-mono font-bold text-emerald-700" dir={isRtl ? 'rtl' : 'ltr'}>
                          {formatPoints(effectiveTotal, lang, { signed: true })}
                        </span>
                      </div>
                      <p className="text-xs text-[#625B51]">{flowT.clubInStoreRedeemNote}</p>
                    </div>
                  )}
                </div>

                {formError && (
                  <div
                    role="alert"
                    className="rounded-lg bg-rose-50 border border-rose-300 px-3.5 py-2.5 text-sm font-semibold text-rose-900"
                  >
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setStep('form')}
                    disabled={isSubmitting}
                    className="min-h-[48px] px-4 py-2.5 rounded-[4px] bg-white hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/15 font-sans font-bold text-[13px] uppercase tracking-wider cursor-pointer transition-colors"
                  >
                    {flowT.editBtn}
                  </button>
                  <button
                    type="button"
                    data-order-confirm-submit="true"
                    onClick={handleConfirmSendOrder}
                    disabled={isSubmitting}
                    className="sm:col-span-2 min-h-[48px] px-5 py-3 rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] disabled:opacity-60 text-white font-sans font-bold text-sm uppercase tracking-[0.08em] flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{isSubmitting ? flowT.sendingBtn : flowT.confirmBtn}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              {isCartMode && (
                <div>
                  <div className="flex items-center justify-between mb-2 text-[13px] font-mono text-[#625B51] uppercase font-bold">
                    <span>
                      {cart.length} {itemUnit} •{' '}
                      <bdi dir={isRtl ? 'rtl' : 'ltr'} className="text-[#171411]">
                        {formatPrice(totalPrice, lang)}
                      </bdi>
                    </span>
                    <button
                      type="button"
                      onClick={clearCart}
                      className="inline-flex items-center justify-end gap-1 min-w-[44px] min-h-[44px] px-2 -my-2 text-rose-700 hover:text-rose-800 transition-colors cursor-pointer font-semibold"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.menu?.clear || 'Vider'}</span>
                    </button>
                  </div>

                  <div className="divide-y divide-[#171411]/8 rounded-xl bg-white border border-[#171411]/10 p-3">
                    {cart.map((entry) => {
                      const unitPrice = entry.item.priceNum || 0;
                      const lineTotal = unitPrice * entry.quantity;
                      const entryName = getItemName(entry.item, lang);
                      return (
                        <div key={entry.item.id} className="py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <img
                              src={mediaUrl(entry.item.image || '/images/menu/margarita.webp')}
                              alt={entryName}
                              className="w-10 h-10 rounded-lg object-cover shrink-0 bg-[#F7F4EE]"
                            />
                            <div className="min-w-0 flex-1">
                              <h3 className="font-bold uppercase text-sm text-[#171411] truncate">
                                {entryName}
                              </h3>
                              <div className="font-mono text-xs font-bold text-[#B8440A] tabular-nums" dir={isRtl ? 'rtl' : 'ltr'}>
                                {formatPrice(lineTotal, lang)}
                                {entry.quantity > 1 && (
                                  <span className="text-[#625B51] font-medium ms-1.5" dir="ltr">
                                    ({entry.quantity} × {unitPrice.toLocaleString(numLocale)})
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center bg-[#FBFAF7] border border-[#171411]/12 rounded-[4px] shrink-0">
                            <button
                              type="button"
                              onClick={() => updateQuantity(entry.item.id, -1)}
                              className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#171411] hover:bg-[#F1EEE7] cursor-pointer transition-colors"
                              aria-label="Decrease"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="font-mono font-bold text-sm px-1.5 text-[#171411] tabular-nums">
                              {entry.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQuantity(entry.item.id, 1)}
                              className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#171411] hover:bg-[#F1EEE7] cursor-pointer transition-colors"
                              aria-label="Increase"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {selectedItem && (
                <div className="flex items-center gap-3 p-3 bg-white border border-[#171411]/10 rounded-xl">
                  <div className="w-14 h-14 rounded-lg overflow-hidden shrink-0 bg-[#F7F4EE]">
                    <img
                      src={mediaUrl(selectedItem.image || '/images/menu/margarita.webp')}
                      alt={getItemName(selectedItem, lang)}
                      className="w-full h-full object-cover"
                      width="56"
                      height="56"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold uppercase text-[15px] text-[#171411] truncate">
                        {getItemName(selectedItem, lang)}
                      </h3>
                      <span
                        className="font-mono text-sm font-bold text-[#B8440A] shrink-0"
                        dir={isRtl ? 'rtl' : 'ltr'}
                      >
                        {formatPrice(selectedItem, lang)}
                      </span>
                    </div>
                    <p className="text-sm text-[#625B51] line-clamp-1 mt-0.5">{selectedItemDesc}</p>
                  </div>
                </div>
              )}

              {!hasOrderItems && (
                <div className="space-y-3">
                  <div className="text-center py-6 px-4 bg-white border border-[#171411]/10 rounded-xl">
                    <ShoppingBag className="w-8 h-8 text-[#ED732D] mx-auto mb-2" aria-hidden="true" />
                    <h3 className="font-bold uppercase text-base text-[#171411] mb-1">
                      {t.menu?.emptyCart || 'Votre panier est vide'}
                    </h3>
                    <p className="text-sm text-[#625B51] max-w-xs mx-auto">
                      {t.menu?.emptyCartSub || 'Appelez directement votre agence ci-dessous pour commander !'}
                    </p>
                    <button
                      type="button"
                      data-modal-browse-menu="true"
                      onClick={() => {
                        onClose?.();
                        if (typeof window !== 'undefined') {
                          window.requestAnimationFrame(() => {
                            (
                              document.getElementById('carte') || document.getElementById('menu')
                            )?.scrollIntoView({ behavior: 'smooth' });
                          });
                        }
                      }}
                      className="mt-4 min-h-[44px] px-4 py-2 rounded-[4px] bg-[#15110D] hover:bg-[#C4490B] text-white font-sans text-[13px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                    >
                      {t.menu?.browseMenu || 'Voir le menu'}
                    </button>
                  </div>

                  {isLiveActiveOrder(trackedOrder) && (
                    <div
                      data-live-order-banner="true"
                      className="rounded-xl bg-[#15110D] text-[#FBFAF7] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0"
                            aria-hidden="true"
                          />
                          <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#F4BC2E]">
                            {flowT.liveOrderBanner || 'Commande en cours'} · {trackedOrder.orderCode}
                          </span>
                        </div>
                        <p className="text-xs text-white/80 mt-0.5 truncate">
                          {flowT.statuses?.[trackedOrder.status] || trackedOrder.status}
                        </p>
                      </div>

                      <button
                        type="button"
                        data-track-live-order="true"
                        onClick={() => setStep('tracker')}
                        className="min-h-[44px] px-3.5 py-2 rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] text-white font-sans text-[13px] font-bold uppercase tracking-wider shrink-0 cursor-pointer transition-colors"
                      >
                        {flowT.trackLiveOrder || 'Suivre en direct'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {hasOrderItems && (
                <div
                  data-order-delivery-form="true"
                  className="rounded-xl bg-white border border-[#171411]/10 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[13px] font-bold uppercase tracking-wider text-[#171411]">
                      <MapPin className="w-4 h-4 text-[#B8440A] shrink-0" aria-hidden="true" />
                      <span>{flowT.sectionTitle}</span>
                    </span>

                    <button
                      type="button"
                      data-order-locate="true"
                      onClick={handleAutoLocate}
                      disabled={isLocating}
                      className="min-h-[44px] px-3 py-1.5 rounded-[4px] bg-[#FBFAF7] hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/15 font-sans text-[13px] font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                    >
                      <Navigation className="w-3.5 h-3.5 text-[#B8440A] shrink-0" aria-hidden="true" />
                      <span>{isLocating ? flowT.locating : flowT.locateMe}</span>
                    </button>
                  </div>

                  {renderBranchTabs()}

                  {locateNotice && (
                    <p className="text-[13px] font-medium text-[#3C372F] bg-[#F1EEE7] rounded-lg px-3 py-2">
                      {locateNotice}
                    </p>
                  )}

                  {formError && (
                    <div
                      role="alert"
                      className="rounded-lg bg-rose-50 border border-rose-300 px-3.5 py-2 text-sm font-semibold text-rose-900"
                    >
                      {formError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="order-customer-name"
                        className="block text-xs font-semibold uppercase tracking-wider text-[#3C372F] mb-1"
                      >
                        {flowT.nameLabel}
                      </label>
                      <input
                        id="order-customer-name"
                        type="text"
                        required
                        maxLength={60}
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder={flowT.namePlaceholder}
                        className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border border-[#171411]/16 font-sans text-base sm:text-[15px] font-medium focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="order-customer-phone"
                        className="block text-xs font-semibold uppercase tracking-wider text-[#3C372F] mb-1"
                      >
                        {flowT.phoneLabel}
                      </label>
                      <input
                        id="order-customer-phone"
                        type="tel"
                        required
                        dir="ltr"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder={flowT.phonePlaceholder}
                        className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border border-[#171411]/16 font-mono text-base sm:text-[15px] font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="order-customer-address"
                      className="block text-xs font-semibold uppercase tracking-wider text-[#3C372F] mb-1"
                    >
                      {flowT.addressLabel}
                    </label>
                    <input
                      id="order-customer-address"
                      type="text"
                      required
                      maxLength={140}
                      value={customerAddress}
                      onChange={(e) => setCustomerAddress(e.target.value)}
                      placeholder={flowT.addressPlaceholder}
                      className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border border-[#171411]/16 font-sans text-base sm:text-[15px] font-medium focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
                    />
                  </div>

                  {!showNoteField && !customerNote ? (
                    <button
                      type="button"
                      data-order-add-note="true"
                      onClick={() => setShowNoteField(true)}
                      className="min-h-[44px] inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#625B51] hover:text-[#171411] cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{flowT.addNoteBtn || flowT.noteLabel}</span>
                    </button>
                  ) : (
                    <div>
                      <label
                        htmlFor="order-customer-note"
                        className="block text-xs font-semibold uppercase tracking-wider text-[#625B51] mb-1"
                      >
                        {flowT.noteLabel}
                      </label>
                      <input
                        id="order-customer-note"
                        type="text"
                        maxLength={140}
                        value={customerNote}
                        onChange={(e) => setCustomerNote(e.target.value)}
                        placeholder={flowT.notePlaceholder}
                        className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border border-[#171411]/12 font-sans text-base sm:text-[15px] font-medium focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
                      />
                    </div>
                  )}

                  <label className="flex items-start gap-2.5 min-h-[44px] cursor-pointer select-none pt-0.5">
                    <input
                      type="checkbox"
                      checked={clubOptIn}
                      onChange={(e) => setClubOptIn(e.target.checked)}
                      className="mt-1 w-4 h-4 accent-[#C4490B] rounded cursor-pointer shrink-0"
                    />
                    <span className="block">
                      <span className="block text-[13px] font-bold text-[#171411] leading-snug">
                        {(flowT.clubOptInShort || 'Gagner +{pts} pts MO CLUB').replace(
                          '{pts}',
                          effectiveTotal.toLocaleString(numLocale)
                        )}
                      </span>
                      <span className="block text-xs text-[#625B51] leading-snug mt-0.5">
                        {flowT.clubOptInHint || flowT.clubInStoreRedeemNote}
                      </span>
                    </span>
                  </label>
                </div>
              )}

              {hasOrderItems && renderUpsellStrip()}
            </>
          )}
        </div>

        {/* Sticky Bottom Branch & Action Dock */}
        {step !== 'confirm' && (
          <div
            data-active-branch-card={activeBranch.id}
            className="shrink-0 px-5 sm:px-7 pt-3 pb-4 sm:pb-5 border-t border-[#171411]/10 bg-white"
          >
            {hasOrderItems && step === 'form' ? (
              <>
                {!isBranchOpen ? (
                  <p
                    role="status"
                    data-order-closed-notice="true"
                    className="mb-2 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-[13px] font-semibold text-rose-900"
                  >
                    {flowT.closedNotice || 'Nos agences sont actuellement fermées (horaires : 11h30 – 01h00).'}
                  </p>
                ) : minOrderRemaining > 0 ? (
                  <p
                    role="status"
                    data-order-min-notice="true"
                    className="mb-2 rounded-lg bg-[#F1EEE7] border border-[#171411]/12 px-3 py-2 text-[13px] font-semibold text-[#171411]"
                  >
                    {(
                      flowT.minOrderNotice ||
                      'Commande minimum livraison : 450 DA (ajoutez {remaining} DA).'
                    ).replace('{remaining}', minOrderRemaining.toLocaleString(numLocale))}
                  </p>
                ) : null}

                <button
                  type="button"
                  data-modal-order-submit="true"
                  disabled={!canSubmitDelivery}
                  onClick={handleFirstClickOrder}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 bg-[#C4490B] hover:bg-[#A83D08] disabled:opacity-50 disabled:cursor-not-allowed text-white font-sans font-bold px-4 py-3 rounded-[4px] text-sm uppercase tracking-[0.08em] transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {flowT.primaryOrderBtn} — {activeBranch.tabLabel} ·{' '}
                    <bdi dir={isRtl ? 'rtl' : 'ltr'}>{formatPrice(effectiveTotal, lang)}</bdi>
                  </span>
                </button>

                <a
                  href={`tel:${activeBranch.phone.replace(/\s+/g, '')}`}
                  data-modal-primary-call="true"
                  onClick={() => {
                    onSelectBranch?.(activeBranch.id);
                    trackEvent('branch_call', {
                      branch: activeBranch.id,
                      source: 'modal',
                      cart_total: effectiveTotal
                    });
                  }}
                  className="w-full min-h-[44px] mt-1 inline-flex items-center justify-center gap-1.5 text-[13px] font-semibold text-[#3C372F] hover:text-[#B8440A] transition-colors"
                >
                  <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {flowT.orCallPrefix} {activeBranch.tabLabel} ·{' '}
                    <bdi dir="ltr" className="font-mono font-bold text-[#171411]">
                      {activeBranch.phone}
                    </bdi>
                  </span>
                </a>
              </>
            ) : (
              <>
                <div className="mb-2.5">{renderBranchTabs()}</div>

                <a
                  href={`tel:${activeBranch.phone.replace(/\s+/g, '')}`}
                  data-modal-primary-call="true"
                  onClick={() => {
                    onSelectBranch?.(activeBranch.id);
                    trackEvent('branch_call', {
                      branch: activeBranch.id,
                      source: 'modal',
                      cart_total: effectiveTotal
                    });
                  }}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 font-sans font-bold px-4 py-2.5 rounded-[4px] text-[13px] uppercase tracking-wider border border-transparent bg-[#C4490B] hover:bg-[#A83D08] text-white transition-colors"
                >
                  <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {t.menu?.callBranchBtn || 'Appeler'} {activeBranch.tabLabel} —{' '}
                    <bdi dir="ltr">{activeBranch.phone}</bdi>
                  </span>
                </a>

                <div className="grid grid-cols-2 gap-2 mt-2">
                  <button
                    type="button"
                    data-modal-copy-branch={activeBranch.id}
                    onClick={() => handleCopyBranchPhone(activeBranch.id, activeBranch.phone)}
                    className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 border rounded-[4px] font-sans text-[13px] font-semibold uppercase transition-colors cursor-pointer ${
                      copiedBranchId === activeBranch.id
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : 'bg-[#FBFAF7] hover:bg-[#F1EEE7] border-[#171411]/12 text-[#171411]'
                    }`}
                  >
                    {copiedBranchId === activeBranch.id ? (
                      <Check className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                    ) : (
                      <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                    )}
                    <span className="truncate">
                      {copiedBranchId === activeBranch.id
                        ? t.locations?.copiedPhone || 'Copié !'
                        : t.locations?.copyPhone || 'Copier le numéro'}
                    </span>
                  </button>

                  <a
                    href={activeBranch.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      onSelectBranch?.(activeBranch.id);
                      trackEvent('branch_directions', { branch: activeBranch.id, source: 'modal' });
                    }}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#FBFAF7] hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/12 rounded-[4px] font-sans text-[13px] font-semibold uppercase transition-colors"
                  >
                    <span>{t.menu?.directions || 'Itinéraire'}</span>
                    <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </a>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
