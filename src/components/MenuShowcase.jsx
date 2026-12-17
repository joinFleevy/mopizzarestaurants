import React, { useState, useContext } from 'react';
import { ChevronLeft, ChevronRight, Plus, Minus, ArrowRight, ArrowLeft } from 'lucide-react';
import { LangContext } from './App.jsx';
import { locales } from './locales.js';
import menuData from '../data/menu.json';
import { useCart } from './CartContext.jsx';
import { trackEvent } from '../utils/analytics.js';
import { getItemName, getItemDesc, formatPrice } from '../utils/menuLocale.js';
import { mediaUrl } from '../utils/mediaUrl.js';

export const MenuShowcase = () => {
  const lang = useContext(LangContext);
  const t = locales[lang]?.showcase || locales.fr.showcase;
  const isRtl = lang === 'ar';
  const { addToCart, updateQuantity, getItemQuantity } = useCart();

  const standardItems = menuData.standard || [];
  const vipItems = menuData.vip || [];
  const sideItems = menuData.sides || [];
  const drinkDessertItems = [...(menuData.drinks || []), ...(menuData.desserts || [])];

  const defaultOranaiseIdx = Math.max(0, standardItems.findIndex((i) => i.id === 'oranaise'));
  const defaultMoPizzaIdx = Math.max(0, vipItems.findIndex((i) => i.id === 'mo_pizza'));

  const [indices, setIndices] = useState({
    classics: defaultOranaiseIdx,
    vip: defaultMoPizzaIdx,
    sides: 0,
    drinksDesserts: 0
  });
  const [swapMeta, setSwapMeta] = useState({});

  const groups = [
    { id: 'classics', label: t.categories?.classics || 'Pizzas Classiques', items: standardItems },
    { id: 'vip', label: t.categories?.vip || 'Pizzas VIP', items: vipItems },
    { id: 'sides', label: t.categories?.sides || 'Sides & Crispy', items: sideItems },
    {
      id: 'drinksDesserts',
      label: t.categories?.drinksDesserts || 'Boissons & Desserts',
      items: drinkDessertItems
    }
  ];

  const stepItem = (groupId, total, delta) => {
    if (total <= 1) return;
    setIndices((prev) => ({
      ...prev,
      [groupId]: (prev[groupId] + delta + total) % total
    }));
    setSwapMeta((prev) => ({
      ...prev,
      [groupId]: {
        dir: delta > 0 ? 'next' : 'prev',
        tick: (prev[groupId]?.tick || 0) + 1
      }
    }));
    trackEvent('showcase_cycle', { category: groupId, direction: delta > 0 ? 'next' : 'prev' });
  };

  const PrevIcon = isRtl ? ChevronRight : ChevronLeft;
  const NextIcon = isRtl ? ChevronLeft : ChevronRight;
  const LinkArrow = isRtl ? ArrowLeft : ArrowRight;

  return (
    <section
      id="menu"
      className="scroll-mt-[76px] py-16 md:py-24 px-4 sm:px-6 lg:px-8 bg-[#FBFAF7]"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <div className="max-w-7xl mx-auto">
        {/* Section Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10 md:mb-12">
          <h2
            className="text-3xl sm:text-4xl md:text-5xl font-black uppercase tracking-[-0.03em] leading-[0.94] text-[#171411]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {t.title}
          </h2>

          <a
            href="#carte"
            onClick={(e) => {
              e.preventDefault();
              document.getElementById('carte')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-bold uppercase tracking-[0.1em] text-[#B8440A] hover:text-[#171411] transition-colors shrink-0"
          >
            <span>{t.fullMenuLink}</span>
            <LinkArrow className="w-4 h-4 shrink-0" aria-hidden="true" />
          </a>
        </div>

        {/* 4-Card Interactive Category Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {groups.map((group) => {
            const currentIdx = indices[group.id] % group.items.length;
            const item = group.items[currentIdx];
            if (!item) return null;
            const qty = getItemQuantity(item.id);
            const itemName = getItemName(item, lang);
            const itemDesc = getItemDesc(item, lang);
            const swap = swapMeta[group.id];
            const swapTick = swap?.tick || 0;
            const swapClass =
              swapTick > 0
                ? swap.dir === 'next'
                  ? 'mo-menu-swap-next'
                  : 'mo-menu-swap-prev'
                : '';
            const swapKey = swapTick > 0 ? `${item.id}-${swapTick}` : 'initial';

            return (
              <article
                key={group.id}
                data-showcase-card={group.id}
                className="bg-white rounded-2xl border border-[#171411]/10 p-5 flex flex-col justify-between transition-[transform,box-shadow] duration-300 ease-out hover:-translate-y-1 hover:shadow-[0_20px_40px_rgba(23,20,17,0.08)]"
              >
                <div>
                  {/* Card Category Top Row */}
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <h3
                      className="text-sm sm:text-[15px] font-black uppercase tracking-[0.06em] text-[#171411]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {group.label}
                    </h3>
                    <span className="font-mono text-xs font-semibold text-[#625B51] tabular-nums" dir="ltr">
                      {currentIdx + 1}/{group.items.length}
                    </span>
                  </div>

                  {/* Clean Framed Studio Photo */}
                  <div className="aspect-[4/3] w-full rounded-xl bg-[#F7F4EE] overflow-hidden mb-4">
                    <img
                      key={`img-${swapKey}`}
                      src={mediaUrl(item.image)}
                      alt={itemName}
                      width="400"
                      height="300"
                      loading="lazy"
                      className={`w-full h-full object-cover ${swapClass}`}
                    />
                  </div>

                  {/* Item Name + Cycling Arrows */}
                  <div className="flex items-start justify-between gap-2 mb-2 min-h-[2.75rem]">
                    <h4
                      key={`name-${swapKey}`}
                      data-showcase-item-name={group.id}
                      className={`font-bold text-[15px] uppercase tracking-tight text-[#171411] leading-snug line-clamp-2 pt-1 ${swapClass}`}
                    >
                      {itemName}
                    </h4>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        data-showcase-prev={group.id}
                        onClick={() => stepItem(group.id, group.items.length, -1)}
                        aria-label={`${t.prevItem}: ${group.label}`}
                        className="w-11 h-11 rounded-[4px] border border-[#171411]/15 bg-white hover:bg-[#F1EEE7] text-[#171411] flex items-center justify-center transition-[transform,background-color] duration-150 ease-out active:scale-[0.96] cursor-pointer"
                      >
                        <PrevIcon className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        data-showcase-next={group.id}
                        onClick={() => stepItem(group.id, group.items.length, 1)}
                        aria-label={`${t.nextItem}: ${group.label}`}
                        className="w-11 h-11 rounded-[4px] border border-[#171411]/15 bg-white hover:bg-[#F1EEE7] text-[#171411] flex items-center justify-center transition-[transform,background-color] duration-150 ease-out active:scale-[0.96] cursor-pointer"
                      >
                        <NextIcon className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Description */}
                  <p
                    key={`desc-${swapKey}`}
                    className={`text-[15px] text-[#3C372F] leading-relaxed line-clamp-2 min-h-[3rem] ${swapClass}`}
                  >
                    {itemDesc}
                  </p>
                </div>

                {/* Bottom Price & Add Strip */}
                <div className="mt-4 pt-4 border-t border-[#171411]/10 flex items-center justify-between gap-3">
                  <span
                    key={`price-${swapKey}`}
                    className={`font-mono text-base font-bold text-[#B8440A] tabular-nums ${swapClass}`}
                    dir={isRtl ? 'rtl' : 'ltr'}
                  >
                    {formatPrice(item, lang)}
                  </span>

                  {qty > 0 ? (
                    <div className="inline-flex items-center rounded-[4px] border border-[#171411]/18 bg-[#FBFAF7]">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.id, -1)}
                        aria-label={`Remove ${itemName}`}
                        className="w-11 h-11 flex items-center justify-center text-[#171411] hover:bg-[#F1EEE7] transition-[transform,background-color] duration-150 ease-out active:scale-[0.96] cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <span className="font-mono text-[13px] font-bold text-[#171411] px-2 tabular-nums">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.id, 1)}
                        aria-label={`Add one more ${itemName}`}
                        className="w-11 h-11 flex items-center justify-center text-[#171411] hover:bg-[#F1EEE7] transition-[transform,background-color] duration-150 ease-out active:scale-[0.96] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      data-showcase-add={group.id}
                      onClick={() => {
                        addToCart(item, 1);
                        trackEvent('showcase_add_to_cart', { item_id: item.id, category: group.id });
                      }}
                      className="min-h-[44px] px-4 rounded-[4px] bg-[#171411] hover:bg-[#C4490B] text-white font-sans text-[13px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-[transform,background-color] duration-150 ease-out active:scale-[0.96] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{t.add}</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};
