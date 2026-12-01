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
  Share2,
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
import { copyTextToClipboard } from '../utils/clipboard.js';
import { trackEvent } from '../utils/analytics.js';

const ORDERED_MODAL_BRANCH_IDS = ['oran', 'kouba', 'sidiyahia', 'batna', 'mostaganem'];
const PROFILE_STORAGE_KEY = 'mopizza_customer_profile';
const ACTIVE_ORDER_STORAGE_KEY = 'mopizza_active_order';
const CLUB_CODE_STORAGE_KEY = 'mopizza_club_code';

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
  const [copied, setCopied] = useState(false);
  const [shared, setShared] = useState(false);
  const [copiedBranchId, setCopiedBranchId] = useState(null);
  const [activeBranchId, setActiveBranchId] = useState(preferredBranchId || 'oran');

  // Delivery checkout fields & 2-click flow state
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [clubOptIn, setClubOptIn] = useState(true);
  const [step, setStep] = useState('form'); // 'form' | 'confirm' | 'tracker'
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Auto-localization state
  const [isLocating, setIsLocating] = useState(false);
  const [locateNotice, setLocateNotice] = useState('');

  // Active tracked order state
  const [trackedOrder, setTrackedOrder] = useState(null);

  const branchCopyTimeoutRef = useRef(null);
  const copyTimeoutRef = useRef(null);
  const shareTimeoutRef = useRef(null);
  const closeBtnRef = useRef(null);
  const previousFocusRef = useRef(null);
  const wasOpenRef = useRef(false);

  const { cart, totalPrice, updateQuantity, clearCart, addToCart, getItemQuantity } = useCart();
  const t = locales[lang] || locales.fr;
  const flowT = t.orderFlow || locales.fr.orderFlow;
  const isRtl = lang === 'ar';
  const { isOpen: isBranchOpen } = useBranchStatus();
  const statusLabels = t.menu?.status || {};

  const upsellItems = [
    ...(menuData.drinks || []).slice(0, 2),
    ...(menuData.sides || []).slice(0, 2),
    ...(menuData.desserts || []).slice(0, 1)
  ];

  const isCartMode = !selectedItem && cart.length > 0;
  const hasOrderItems = Boolean(selectedItem) || cart.length > 0;
  const orderLines = selectedItem
    ? [{ item: selectedItem, quantity: 1 }]
    : cart;
  const effectiveTotal = selectedItem ? selectedItem.priceNum || 0 : totalPrice;

  const selectedItemDesc = selectedItem
    ? (lang === 'ar' && selectedItem.desc_ar) ||
      (lang === 'en' && selectedItem.desc_en) ||
      selectedItem.desc
    : '';

  // Load saved customer profile & any active tracked order on mount
  useEffect(() => {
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
        if (parsedOrder?.orderCode && parsedOrder?.statusToken) {
          setTrackedOrder(parsedOrder);
        }
      }
    } catch {
      // Ignore storage read errors
    }
  }, []);

  // Sync preferred branch and restore tracker if active order exists and cart is empty
  useEffect(() => {
    if (!isOpen) return;
    if (preferredBranchId && branchesInfo.some((b) => b.id === preferredBranchId)) {
      setActiveBranchId(preferredBranchId);
    }
    if (!selectedItem && cart.length === 0 && trackedOrder) {
      setStep('tracker');
    } else if (step === 'tracker' && hasOrderItems) {
      setStep('form');
    }
  }, [preferredBranchId, isOpen]);

  // Poll live order status when viewing tracker inside open modal
  useEffect(() => {
    if (!isOpen || step !== 'tracker' || !trackedOrder?.orderCode || !trackedOrder?.statusToken) {
      return;
    }

    const terminalStatuses = new Set(['completed', 'rejected']);
    let stopped = false;

    const fetchStatus = async () => {
      try {
        const res = await fetch(
          `/api/orders/status?code=${encodeURIComponent(trackedOrder.orderCode)}&token=${encodeURIComponent(
            trackedOrder.statusToken
          )}`
        );
        if (!res.ok || stopped) return;
        const data = await res.json();
        const updated = {
          ...data,
          statusToken: trackedOrder.statusToken
        };
        setTrackedOrder(updated);
        try {
          localStorage.setItem(ACTIVE_ORDER_STORAGE_KEY, JSON.stringify(updated));
          if (data.clubMemberCode) {
            localStorage.setItem(CLUB_CODE_STORAGE_KEY, data.clubMemberCode);
          }
        } catch {
          // Ignore storage error
        }
      } catch {
        // Ignore transient network poll error
      }
    };

    fetchStatus();
    if (terminalStatuses.has(trackedOrder.status)) {
      return;
    }

    const timer = setInterval(fetchStatus, 5000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [isOpen, step, trackedOrder?.orderCode, trackedOrder?.statusToken, trackedOrder?.status]);

  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Focus management
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      previousFocusRef.current = document.activeElement;
      requestAnimationFrame(() => {
        closeBtnRef.current?.focus();
      });
    } else if (!isOpen && wasOpenRef.current) {
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
      previousFocusRef.current = null;
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  // Lock scroll & reset feedback states
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
      setCopied(false);
      setShared(false);
      setCopiedBranchId(null);
      setFormError('');
      if (step === 'confirm') setStep('form');
      if (branchCopyTimeoutRef.current) clearTimeout(branchCopyTimeoutRef.current);
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
      if (shareTimeoutRef.current) clearTimeout(shareTimeoutRef.current);
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  useEffect(() => {
    return () => {
      clearTimeout(branchCopyTimeoutRef.current);
      clearTimeout(copyTimeoutRef.current);
      clearTimeout(shareTimeoutRef.current);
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

        // Best-effort neighborhood suggestion ONLY into address text if empty (no GPS stored)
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
            // Silent fallback: branch already localized accurately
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
      if (getItemQuantity(selectedItem.id) === 0) {
        addToCart(selectedItem, 1);
      }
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
        setFormError(data.error || 'Erreur lors de l’envoi.');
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

      if (isCartMode) {
        clearCart();
      } else if (selectedItem) {
        onPromoteToCart?.();
      }

      setTrackedOrder(data);
      setStep('tracker');
    } catch {
      setFormError('Erreur réseau. Appelez directement l’agence ci-dessous.');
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

  const buildOrderSummaryText = () => {
    const lines = orderLines.map(
      (c) => `• ${c.quantity}x ${c.item.name} (${((c.item.priceNum || 0) * c.quantity).toLocaleString()} DA)`
    );
    lines.push(`\n${(t.menu?.total || 'Total').toUpperCase()}: ${effectiveTotal.toLocaleString()} DA`);
    lines.push(
      `\n${t.menu?.receiptFooter || 'Commande MO PIZZA — https://mopizzarestaurants.vercel.app/'}`
    );
    return lines.join('\n');
  };

  const handleCopyOrder = async () => {
    if (orderLines.length === 0) return;
    const ok = await copyTextToClipboard(buildOrderSummaryText());
    if (ok) {
      trackEvent('order_copy_receipt', {
        items_count: orderLines.length,
        cart_total: effectiveTotal
      });
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
      setCopied(true);
      copyTimeoutRef.current = setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleShareOrder = async () => {
    if (orderLines.length === 0) return;
    const summaryText = buildOrderSummaryText();
    const title = t.menu?.receiptHeader || 'Commande MO PIZZA';

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text: summaryText });
        trackEvent('order_share', {
          method: 'native_share',
          items_count: orderLines.length,
          cart_total: effectiveTotal
        });
        if (shareTimeoutRef.current) clearTimeout(shareTimeoutRef.current);
        setShared(true);
        shareTimeoutRef.current = setTimeout(() => setShared(false), 2500);
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }

    const ok = await copyTextToClipboard(summaryText);
    if (ok) {
      trackEvent('order_share', {
        method: 'clipboard',
        items_count: orderLines.length,
        cart_total: effectiveTotal
      });
      if (shareTimeoutRef.current) clearTimeout(shareTimeoutRef.current);
      setShared(true);
      shareTimeoutRef.current = setTimeout(() => setShared(false), 2500);
    }
  };

  const handleCopyBranchPhone = async (branchId, phone) => {
    onSelectBranch?.(branchId);
    trackEvent('branch_copy_phone', { branch: branchId, source: 'modal' });
    const ok = await copyTextToClipboard(phone);
    if (!ok) return;
    if (branchCopyTimeoutRef.current) clearTimeout(branchCopyTimeoutRef.current);
    setCopiedBranchId(branchId);
    branchCopyTimeoutRef.current = setTimeout(() => {
      setCopiedBranchId(null);
    }, 2000);
  };

  const renderUpsellStrip = () => (
    <div className="mb-4" data-upsell-strip="true">
      <div className="text-[11px] font-mono font-black uppercase tracking-wider text-black/75 mb-2 flex items-center justify-between gap-2">
        <span>{t.menu?.upsell?.title || 'Ajouter une boisson ou un accompagnement ?'}</span>
        <span className="text-[11px] font-mono font-black text-black bg-mo-yellow px-2 py-0.5 rounded border border-black whitespace-nowrap shrink-0">
          + 1-TAP
        </span>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar pb-1">
        {upsellItems.map((item) => (
          <div
            key={item.id}
            className="flex-shrink-0 bg-white border-2 border-black rounded-xl p-2 flex items-center gap-2.5 min-w-[205px] max-w-[235px]"
          >
            <img
              src={item.image}
              alt={item.name}
              className="w-10 h-10 rounded-lg object-cover border border-black bg-[#F3EBDC] shrink-0"
              width="40"
              height="40"
            />
            <div className="min-w-0 flex-1">
              <h3 className="font-display uppercase text-xs text-black truncate leading-tight">
                {item.name}
              </h3>
              <div className="font-mono text-[11px] font-bold text-mo-orange" dir="ltr">
                {item.price}
              </div>
            </div>
            <button
              type="button"
              data-upsell-add={item.id}
              onClick={() => handleUpsellAdd(item)}
              className="w-11 h-11 rounded-lg bg-mo-orange hover:bg-mo-yellow text-black border border-black flex items-center justify-center font-black transition-all active:scale-90 cursor-pointer shrink-0"
              title={`Add ${item.name}`}
              aria-label={`Add ${item.name}`}
            >
              <Plus className="w-4 h-4 text-black" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );

  const trackerBranch = branches.find((b) => b.id === trackedOrder?.branchId) || activeBranch;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="mo-backdrop-in fixed inset-0 bg-black/75 backdrop-blur-sm cursor-pointer"
        aria-hidden="true"
      />

      {/* 3-Section Modal Dialog */}
      <div
        className="mo-modal-up relative w-full max-w-xl bg-[#FFFDF5] border-3 border-black rounded-t-3xl sm:rounded-3xl z-10 max-h-[92vh] flex flex-col overflow-hidden p-0 shadow-[8px_8px_0px_#000] text-[#111111]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        {/* Fixed Top Header */}
        <div className="shrink-0 px-5 sm:px-7 pt-5 sm:pt-6 pb-3.5 border-b-2 border-black bg-[#FFFDF5] flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <h2 id="modal-title" className="text-2xl sm:text-4xl font-display uppercase tracking-wider text-black truncate">
              {step === 'tracker' && trackedOrder
                ? `${flowT.trackerTitle} #${trackedOrder.orderCode?.replace(/^MO-/, '')}`
                : selectedItem
                ? selectedItem.name
                : isCartMode
                ? (t.menu?.orderTray || 'Panier de Commande')
                : (t.menu?.title || 'MO PIZZA')}
            </h2>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-black uppercase border border-black ${
                  isBranchOpen ? 'bg-emerald-300 text-black' : 'bg-rose-200 text-black'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full border border-black ${isBranchOpen ? 'bg-emerald-700' : 'bg-rose-600'}`}
                  aria-hidden="true"
                />
                {isBranchOpen ? (statusLabels.open || 'Ouvert') : (statusLabels.closed || 'Fermé')}
              </span>
              <span className="text-[11px] font-mono font-bold text-[#333333]">
                {statusLabels.hours || 'Ouvert 7j/7 • 11h30 – 01h00'}
              </span>
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label={t.menu?.close || 'Close'}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center p-2.5 bg-white hover:bg-mo-orange text-black border-2 border-black rounded-xl transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Middle Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-7 pt-4 pb-6 space-y-4">
          {/* TRACKER STEP */}
          {step === 'tracker' && trackedOrder ? (
            <div data-order-tracker="true" className="space-y-4">
              <div className="rounded-3xl bg-white border-3 border-black p-5 shadow-[4px_4px_0px_#000] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-black uppercase text-[#333333]" dir="ltr">
                    {trackedOrder.orderCode} • {trackerBranch.tabLabel}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-black font-mono text-xs font-black uppercase ${
                      trackedOrder.status === 'calling'
                        ? 'bg-mo-orange text-black'
                        : trackedOrder.status === 'accepted' || trackedOrder.status === 'completed'
                        ? 'bg-emerald-300 text-black'
                        : trackedOrder.status === 'rejected'
                        ? 'bg-rose-200 text-black'
                        : 'bg-mo-yellow text-black'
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
                  <p className="text-xs font-bold text-rose-700">
                    {trackedOrder.rejectionReason}
                  </p>
                )}

                <div className="rounded-2xl bg-[#FFF8E7] border-2 border-black/20 p-3.5 space-y-2 text-xs">
                  {Array.isArray(trackedOrder.items) &&
                    trackedOrder.items.map((line) => (
                      <div key={line.id} className="flex items-center justify-between font-bold text-black">
                        <span>
                          {line.quantity}x {line.name}
                        </span>
                        <span className="font-mono" dir="ltr">
                          {(line.priceNum * line.quantity).toLocaleString()} DA
                        </span>
                      </div>
                    ))}
                  <div className="pt-2 border-t border-black/15 flex items-center justify-between font-black text-sm text-black">
                    <span>{t.menu?.total || 'Total'}</span>
                    <span className="font-mono" dir="ltr">
                      {Number(trackedOrder.totalDzd || 0).toLocaleString()} DA
                    </span>
                  </div>
                </div>

                {trackedOrder.pointsAwarded > 0 && (
                  <div className="rounded-2xl bg-[#111111] text-mo-yellow border-2 border-black px-4 py-3 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-mono text-xs font-black uppercase">
                      <Gift className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>+{trackedOrder.pointsAwarded.toLocaleString()} pts MO CLUB</span>
                    </span>
                    {trackedOrder.clubMemberCode && (
                      <a
                        href="#club"
                        onClick={onClose}
                        className="font-mono text-xs font-black underline underline-offset-4 text-white hover:text-mo-orange"
                        dir="ltr"
                      >
                        {trackedOrder.clubMemberCode}
                      </a>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleStartNewOrder}
                  className="w-full min-h-[44px] rounded-xl bg-white hover:bg-mo-yellow text-black border-2 border-black font-mono text-xs font-black uppercase cursor-pointer transition-colors"
                >
                  {flowT.trackerNewOrder}
                </button>
              </div>
            </div>
          ) : step === 'confirm' && hasOrderItems ? (
            /* STEP 2 CONFIRMATION OVERLAY */
            <div data-order-confirm-panel="true" className="space-y-4">
              <div className="rounded-3xl bg-white border-3 border-black p-5 shadow-[5px_5px_0px_#000] space-y-4">
                <div>
                  <h3 className="font-display uppercase text-3xl text-black leading-none">
                    {flowT.confirmTitle}
                  </h3>
                  <p className="text-xs text-[#333333] font-medium mt-1.5 leading-relaxed">
                    {flowT.confirmSubtitle}
                  </p>
                </div>

                <div className="divide-y divide-black/15 rounded-2xl bg-[#FFF8E7] border-2 border-black px-4 py-1 text-sm">
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="font-mono text-xs font-bold uppercase text-[#333333]">
                      {flowT.confirmBranch}
                    </span>
                    <span className="font-sans font-black text-black">
                      MO PIZZA — {activeBranch.tabLabel}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="font-mono text-xs font-bold uppercase text-[#333333]">
                      {flowT.phoneLabel}
                    </span>
                    <span className="font-mono font-black text-black" dir="ltr">
                      {customerPhone}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-start justify-between gap-3">
                    <span className="font-mono text-xs font-bold uppercase text-[#333333] shrink-0">
                      {flowT.confirmAddress}
                    </span>
                    <span className="font-sans font-bold text-black text-end break-words">
                      {customerAddress}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="font-mono text-xs font-bold uppercase text-[#333333]">
                      {t.menu?.total || 'Total'}
                    </span>
                    <span className="font-mono font-black text-lg text-mo-orange" dir="ltr">
                      {effectiveTotal.toLocaleString()} DA
                    </span>
                  </div>
                  {clubOptIn && (
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <span className="font-mono text-xs font-bold uppercase text-[#333333]">
                        {flowT.confirmClub}
                      </span>
                      <span className="font-mono font-black text-emerald-700" dir="ltr">
                        +{effectiveTotal.toLocaleString()} pts
                      </span>
                    </div>
                  )}
                </div>

                {formError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-rose-100 border-2 border-black px-3.5 py-2.5 text-xs font-bold text-black"
                  >
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setStep('form')}
                    disabled={isSubmitting}
                    className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-white hover:bg-mo-yellow text-black border-2 border-black font-sans font-black text-xs uppercase tracking-wider cursor-pointer transition-colors"
                  >
                    {flowT.editBtn}
                  </button>
                  <button
                    type="button"
                    data-order-confirm-submit="true"
                    onClick={handleConfirmSendOrder}
                    disabled={isSubmitting}
                    className="sm:col-span-2 min-h-[52px] px-5 py-3 rounded-2xl bg-mo-orange hover:bg-mo-yellow disabled:opacity-60 text-black border-2 border-black shadow-[4px_4px_0px_#000] font-sans font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{isSubmitting ? flowT.sendingBtn : flowT.confirmBtn}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* STEP 1: COMPACT CART + DELIVERY FORM FIRST + UPSELLS BELOW */
            <>
              {isCartMode && (
                <div>
                  <div className="flex items-center justify-between mb-2 text-xs font-mono text-[#333333] uppercase font-black">
                    <span>
                      {cart.length} {t.menu?.items || 'articles'} •{' '}
                      <bdi dir="ltr" className="text-black">
                        {totalPrice.toLocaleString()} DA
                      </bdi>
                    </span>
                    <button
                      type="button"
                      onClick={clearCart}
                      className="inline-flex items-center justify-end gap-1 min-w-[44px] min-h-[44px] px-2 -my-2 text-red-600 hover:text-red-700 transition-colors cursor-pointer font-black"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.menu?.clear || 'Vider'}</span>
                    </button>
                  </div>

                  <div className="divide-y divide-black/10 max-h-36 overflow-y-auto pr-1 rounded-2xl bg-white border-2 border-black p-2.5">
                    {cart.map((entry) => {
                      const lineTotal = (entry.item.priceNum || 0) * entry.quantity;
                      return (
                        <div key={entry.item.id} className="py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={entry.item.image || '/images/menu/margarita.webp'}
                              alt={entry.item.name}
                              className="w-10 h-10 rounded-lg object-cover shrink-0 border-2 border-black bg-[#F3EBDC]"
                            />
                            <div className="min-w-0">
                              <h3 className="font-display uppercase text-sm text-black truncate">
                                {entry.item.name}
                              </h3>
                              <div className="font-mono text-[11px] font-bold text-mo-orange" dir="ltr">
                                {entry.item.price}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <div className="flex items-center bg-[#FFFDF5] border-2 border-black rounded-lg p-0.5">
                              <button
                                type="button"
                                onClick={() => updateQuantity(entry.item.id, -1)}
                                className="w-10 h-10 flex items-center justify-center text-black hover:bg-black hover:text-white rounded cursor-pointer transition-colors"
                                aria-label="Decrease"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="font-mono font-black text-xs px-1.5 text-black">
                                {entry.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateQuantity(entry.item.id, 1)}
                                className="w-10 h-10 flex items-center justify-center text-black hover:bg-black hover:text-white rounded cursor-pointer transition-colors"
                                aria-label="Increase"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <span className="font-mono font-black text-xs sm:text-sm text-black w-16 text-end" dir="ltr">
                              {lineTotal.toLocaleString()} DA
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {selectedItem && (
                <div className="flex items-center gap-3 p-3 bg-white border-2 border-black rounded-2xl">
                  <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0 border-2 border-black bg-[#F3EBDC]">
                    <img
                      src={selectedItem.image || '/images/menu/margarita.webp'}
                      alt={selectedItem.name}
                      className="w-full h-full object-cover"
                      width="56"
                      height="56"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display uppercase text-lg text-black truncate">
                        {selectedItem.name}
                      </h3>
                      <span
                        className="font-mono text-xs font-black text-black px-2.5 py-1 rounded-full bg-mo-yellow border-2 border-black shrink-0"
                        dir="ltr"
                      >
                        {selectedItem.price}
                      </span>
                    </div>
                    <p className="text-xs text-[#444444] line-clamp-1 mt-0.5">
                      {selectedItemDesc}
                    </p>
                  </div>
                </div>
              )}

              {!hasOrderItems && (
                <div className="text-center py-5 px-4 bg-white border-2 border-black rounded-2xl">
                  <ShoppingBag className="w-9 h-9 text-mo-orange mx-auto mb-2" aria-hidden="true" />
                  <h3 className="font-display uppercase text-lg text-black mb-1">
                    {t.menu?.emptyCart || 'Votre panier est vide'}
                  </h3>
                  <p className="text-xs text-[#444444] max-w-xs mx-auto">
                    {t.menu?.emptyCartSub || 'Appelez directement votre agence ci-dessous pour commander !'}
                  </p>
                  {trackedOrder && (
                    <button
                      type="button"
                      onClick={() => setStep('tracker')}
                      className="mt-3 min-h-[44px] px-4 py-2 rounded-xl bg-mo-yellow border-2 border-black font-mono text-xs font-black uppercase text-black cursor-pointer"
                    >
                      {flowT.trackerTitle} #{trackedOrder.orderCode?.replace(/^MO-/, '')}
                    </button>
                  )}
                </div>
              )}

              {/* Delivery Form Immediately Visible Above Upsell */}
              {hasOrderItems && (
                <div
                  data-order-delivery-form="true"
                  className="rounded-2xl bg-white border-2 border-black p-3.5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-black uppercase text-black">
                      <MapPin className="w-4 h-4 text-mo-orange shrink-0" aria-hidden="true" />
                      <span>{flowT.sectionTitle}</span>
                    </span>

                    <button
                      type="button"
                      data-order-locate="true"
                      onClick={handleAutoLocate}
                      disabled={isLocating}
                      className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[#FFF8E7] hover:bg-mo-yellow text-black border-2 border-black font-mono text-[11px] font-black uppercase inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Navigation className="w-3.5 h-3.5 text-mo-orange shrink-0" aria-hidden="true" />
                      <span>{isLocating ? flowT.locating : flowT.locateMe}</span>
                    </button>
                  </div>

                  {locateNotice && (
                    <p className="text-[11px] font-mono font-bold text-[#333333] bg-[#FFF8E7] border border-black/20 rounded-xl px-3 py-1.5">
                      {locateNotice}
                    </p>
                  )}

                  {formError && (
                    <div
                      role="alert"
                      className="rounded-xl bg-rose-100 border-2 border-black px-3.5 py-2 text-xs font-bold text-black"
                    >
                      {formError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="order-customer-name"
                        className="block font-mono text-[11px] font-black uppercase text-[#111111] mb-1"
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
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FFFDF5] text-[#111111] placeholder:text-[#555555] border-2 border-black font-sans text-sm font-semibold focus:outline-hidden focus:ring-2 focus:ring-mo-orange"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="order-customer-phone"
                        className="block font-mono text-[11px] font-black uppercase text-[#111111] mb-1"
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
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FFFDF5] text-[#111111] placeholder:text-[#555555] border-2 border-black font-mono text-sm font-bold focus:outline-hidden focus:ring-2 focus:ring-mo-orange"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="order-customer-address"
                      className="block font-mono text-[11px] font-black uppercase text-[#111111] mb-1"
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
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FFFDF5] text-[#111111] placeholder:text-[#555555] border-2 border-black font-sans text-sm font-semibold focus:outline-hidden focus:ring-2 focus:ring-mo-orange"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="order-customer-note"
                      className="block font-mono text-[11px] font-bold uppercase text-[#333333] mb-1"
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
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FFFDF5] text-[#111111] placeholder:text-[#555555] border-2 border-black/40 font-sans text-xs font-medium focus:outline-hidden focus:ring-2 focus:ring-mo-orange"
                    />
                  </div>

                  <label className="flex items-center gap-2.5 min-h-[44px] cursor-pointer select-none pt-0.5">
                    <input
                      type="checkbox"
                      checked={clubOptIn}
                      onChange={(e) => setClubOptIn(e.target.checked)}
                      className="w-5 h-5 accent-mo-orange rounded border-2 border-black cursor-pointer shrink-0"
                    />
                    <span className="text-xs font-bold text-[#111111] leading-snug">
                      {flowT.clubOptIn}
                    </span>
                  </label>
                </div>
              )}

              {/* Quick Upsell Strip + Total Share Row (below delivery fields) */}
              {hasOrderItems && renderUpsellStrip()}

              {isCartMode && (
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-mo-yellow border-2 border-black rounded-2xl shadow-[3px_3px_0px_#000]">
                  <div>
                    <span className="text-xs font-mono uppercase tracking-wider text-black/80 font-bold block">
                      {t.menu?.total || 'Total'}
                    </span>
                    <span className="text-2xl font-mono font-black text-black" dir="ltr">
                      {totalPrice.toLocaleString()} DA
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-copy-order="true"
                      onClick={handleCopyOrder}
                      className="inline-flex items-center gap-1.5 min-h-[44px] bg-white hover:bg-mo-orange text-black font-mono text-xs uppercase px-3 py-2 rounded-xl transition-colors border-2 border-black font-black cursor-pointer active:scale-95"
                    >
                      {copied ? <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
                      <span>{copied ? (t.menu?.copiedReceipt || 'Copié !') : (t.menu?.copyReceipt || 'Copier')}</span>
                    </button>

                    <button
                      type="button"
                      data-share-order="true"
                      onClick={handleShareOrder}
                      className="inline-flex items-center gap-1.5 min-h-[44px] bg-black hover:bg-mo-orange text-mo-yellow hover:text-black font-mono text-xs uppercase px-3 py-2 rounded-xl transition-colors border-2 border-black font-black cursor-pointer active:scale-95"
                    >
                      {shared ? <Check className="w-4 h-4" aria-hidden="true" /> : <Share2 className="w-4 h-4" aria-hidden="true" />}
                      <span>{shared ? (t.menu?.sharedOrder || 'Partagé !') : (t.menu?.shareOrder || 'Partager')}</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Pinned Sticky Bottom Dock (Hidden during Step 2 confirm overlay to keep 2-click focus crisp) */}
        {step !== 'confirm' && (
          <div
            data-active-branch-card={activeBranch.id}
            className="shrink-0 px-5 sm:px-7 pt-3 pb-4 sm:pb-5 border-t-2 border-black bg-[#FFF9E6]"
          >
            {/* Compact 1-Row Horizontally Scrollable 5-City Selector */}
            <div className="relative mb-2.5">
              <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pb-1 pe-7 sm:pe-0" data-modal-city-tabs="true">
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
                      className={`shrink-0 min-h-[44px] px-3 py-1.5 rounded-xl border-2 border-black font-mono text-xs uppercase font-black whitespace-nowrap inline-flex items-center gap-1 transition-colors cursor-pointer active:scale-95 ${
                        isActive
                          ? 'bg-black text-mo-yellow'
                          : 'bg-white text-black hover:bg-mo-yellow'
                      }`}
                    >
                      {isPref && <Star className="w-3 h-3 fill-current shrink-0" aria-hidden="true" />}
                      <span>{branch.tabLabel}</span>
                    </button>
                  );
                })}
              </div>
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-y-0 end-0 w-7 sm:hidden ${
                  isRtl ? 'bg-gradient-to-r' : 'bg-gradient-to-l'
                } from-[#FFF9E6] to-transparent`}
              />
            </div>

            {/* Primary CTA: 2-Click Order Submit when ordering items */}
            {hasOrderItems && step === 'form' && (
              <button
                type="button"
                data-modal-order-submit="true"
                onClick={handleFirstClickOrder}
                className="w-full min-h-[52px] mb-2 inline-flex items-center justify-center gap-2.5 bg-mo-orange hover:bg-mo-yellow text-black font-sans font-black px-4 py-3 rounded-xl text-sm sm:text-base uppercase tracking-wider border-2 border-black shadow-[3px_3px_0px_#000] transition-all cursor-pointer active:scale-95"
              >
                <Send className="w-4 h-4 text-black shrink-0" aria-hidden="true" />
                <span>
                  {flowT.primaryOrderBtn} ({activeBranch.city}) —{' '}
                  <bdi dir="ltr">{effectiveTotal.toLocaleString()} DA</bdi>
                </span>
              </button>
            )}

            {/* Optional Direct Call Button */}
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
              className={`w-full min-h-[48px] inline-flex items-center justify-center gap-2 font-sans font-black px-4 py-2.5 rounded-xl text-xs sm:text-sm uppercase tracking-wider border-2 border-black transition-all active:scale-95 ${
                hasOrderItems && step === 'form'
                  ? 'bg-white hover:bg-mo-yellow text-black'
                  : 'bg-mo-orange hover:bg-mo-yellow text-black shadow-[3px_3px_0px_#000]'
              }`}
            >
              <Phone className="w-4 h-4 text-black shrink-0" aria-hidden="true" />
              <span>
                {hasOrderItems && step === 'form' ? `${flowT.orCallPrefix} ` : `${t.menu?.callBranchBtn || 'Appeler'} `}
                {activeBranch.city} — <bdi dir="ltr">{activeBranch.phone}</bdi>
              </span>
            </a>

            {/* Secondary Copy & Maps Row */}
            <div className="grid grid-cols-2 gap-2 mt-2">
              <button
                type="button"
                data-modal-copy-branch={activeBranch.id}
                onClick={() => handleCopyBranchPhone(activeBranch.id, activeBranch.phone)}
                className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 border-2 border-black rounded-xl font-mono text-xs font-black uppercase transition-colors cursor-pointer active:scale-95 ${
                  copiedBranchId === activeBranch.id
                    ? 'bg-emerald-300 text-black'
                    : 'bg-white hover:bg-mo-yellow text-black'
                }`}
              >
                {copiedBranchId === activeBranch.id ? (
                  <Check className="w-4 h-4 text-black shrink-0" aria-hidden="true" />
                ) : (
                  <Copy className="w-4 h-4 text-black shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">
                  {copiedBranchId === activeBranch.id
                    ? (t.locations?.copiedPhone || 'Copié !')
                    : (t.locations?.copyPhone || 'Copier le numéro')}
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
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-mo-yellow text-black border-2 border-black rounded-xl font-mono text-xs font-black uppercase transition-colors"
              >
                <span>{t.menu?.directions || 'Itinéraire'}</span>
                <ArrowUpRight className="w-4 h-4 text-black shrink-0" aria-hidden="true" />
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
