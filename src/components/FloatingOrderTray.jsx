import React from 'react';
import { PhoneCall, ShoppingBag, ArrowRight, ArrowLeft } from 'lucide-react';
import { useCart } from './CartContext.jsx';
import { formatPrice } from '../utils/menuLocale.js';

export const FloatingOrderTray = ({ t, isRtl, lang = 'fr' }) => {
  const { totalItems, totalPrice, openCart } = useCart();

  if (totalItems === 0) return null;

  const labels = t.menu || {};
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;
  const itemUnit =
    lang === 'ar'
      ? labels.items || 'عناصر'
      : lang === 'en'
      ? totalItems === 1
        ? 'item'
        : 'items'
      : totalItems === 1
      ? 'article'
      : 'articles';

  return (
    <aside
      className="mo-tray-up hidden md:flex fixed bottom-6 inset-x-0 z-[100] px-4 pointer-events-none justify-center"
      dir={isRtl ? 'rtl' : 'ltr'}
      aria-label={labels.orderTray || 'Order Tray'}
    >
      <button
        type="button"
        onClick={openCart}
        className="pointer-events-auto group max-w-md w-full bg-[#15110D] text-[#FBFAF7] border border-white/15 shadow-[0_18px_48px_rgba(23,20,17,0.30)] rounded-xl p-2.5 ps-3.5 flex items-center justify-between gap-4 transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0 shrink">
          <div className="relative w-10 h-10 rounded-lg bg-[#C4490B] text-white flex items-center justify-center shrink-0">
            <ShoppingBag className="w-5 h-5" aria-hidden="true" />
            <span className="absolute -top-1.5 -end-1.5 bg-[#F4BC2E] text-[#171411] font-mono font-black text-xs w-5 h-5 rounded-full flex items-center justify-center">
              {totalItems}
            </span>
          </div>

          <div className="text-start min-w-0">
            <span className="block text-xs uppercase tracking-wider text-white/80 font-semibold">
              {labels.orderTray || 'Panier'} · {totalItems} {itemUnit}
            </span>
            <span
              className="block text-base font-mono font-bold text-white tabular-nums"
              dir={isRtl ? 'rtl' : 'ltr'}
            >
              {formatPrice(totalPrice, lang)}
            </span>
          </div>
        </div>

        <span className="inline-flex items-center gap-2 min-h-[44px] bg-[#C4490B] group-hover:bg-[#A83D08] text-white font-sans font-bold text-[13px] uppercase tracking-[0.08em] px-4 py-2.5 rounded-[4px] transition-colors shrink-0 whitespace-nowrap">
          <PhoneCall className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{labels.callToOrder || 'Commander'}</span>
          <ArrowIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        </span>
      </button>
    </aside>
  );
};
