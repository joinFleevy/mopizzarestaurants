import React, { useContext } from 'react';
import { Plus, Minus } from 'lucide-react';
import { LangContext } from './App.jsx';
import { locales } from './locales.js';
import menuData from '../data/menu.json';
import { useCart } from './CartContext.jsx';
import { trackEvent } from '../utils/analytics.js';
import { getItemName, getItemDesc, formatPrice } from '../utils/menuLocale.js';

const HIGHLIGHT_IDS = new Set(['mo_pizza', 'oranaise']);

export const FullMenuCarte = () => {
  const lang = useContext(LangContext);
  const t = locales[lang]?.carte || locales.fr.carte;
  const isRtl = lang === 'ar';
  const { addToCart, updateQuantity, getItemQuantity } = useCart();

  const leftSections = [
    { id: 'classics', title: t.headings?.classics || 'Pizzas Classiques', items: menuData.standard || [] }
  ];

  const rightSections = [
    { id: 'vip', title: t.headings?.vip || 'Pizzas VIP', items: menuData.vip || [] },
    { id: 'sides', title: t.headings?.sides || 'Sides & Crispy', items: menuData.sides || [] },
    { id: 'drinks', title: t.headings?.drinks || 'Boissons & Mojitos', items: menuData.drinks || [] },
    { id: 'desserts', title: t.headings?.desserts || 'Desserts', items: menuData.desserts || [] }
  ];

  const renderGroup = (group) => (
    <div key={group.id}>
      <h3
        className="text-sm sm:text-base font-black uppercase tracking-[0.14em] text-[#B8440A] pb-3 border-b border-[#171411]/18 mb-2"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        {group.title}
      </h3>

      <div className="divide-y divide-[#171411]/8">
        {group.items.map((item) => {
          const qty = getItemQuantity(item.id);
          const isFeatured = HIGHLIGHT_IDS.has(item.id);
          const itemName = getItemName(item, lang);
          const desc = getItemDesc(item, lang);

          return (
            <div
              key={item.id}
              data-menu-item={item.id}
              className="py-3 px-2 -mx-2 rounded-lg transition-colors hover:bg-[#F1EEE7]/60"
            >
              <div className="flex items-center gap-2 sm:gap-3">
                <span
                  className={`font-semibold text-base sm:text-[17px] shrink-0 ${
                    isFeatured ? 'text-[#B8440A]' : 'text-[#171411]'
                  }`}
                >
                  {itemName}
                </span>

                <span
                  aria-hidden="true"
                  className="flex-1 min-w-[16px] border-b border-dotted border-[#171411]/25 translate-y-[2px]"
                />

                <span
                  dir={isRtl ? 'rtl' : 'ltr'}
                  className="font-mono text-sm sm:text-base font-bold text-[#B8440A] tabular-nums shrink-0"
                >
                  {formatPrice(item, lang)}
                </span>

                {qty > 0 ? (
                  <div className="inline-flex items-center rounded-[4px] border border-[#171411]/18 bg-white shrink-0">
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.id, -1)}
                      aria-label={`Remove ${itemName}`}
                      className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#171411] hover:bg-[#F1EEE7] cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <span className="font-mono text-sm font-bold px-1.5 text-[#171411] tabular-nums">
                      {qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.id, 1)}
                      aria-label={`Add one more ${itemName}`}
                      className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#171411] hover:bg-[#F1EEE7] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    data-carte-add={item.id}
                    onClick={() => {
                      addToCart(item, 1);
                      trackEvent('carte_add_to_cart', { item_id: item.id });
                    }}
                    aria-label={`${t.add || 'Ajouter'} ${itemName}`}
                    className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-[4px] border border-[#171411]/15 bg-white hover:bg-[#C4490B] hover:border-[#C4490B] hover:text-white text-[#171411] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              {desc && (
                <p className="text-sm text-[#4F483F] leading-relaxed mt-1 pe-12">
                  {desc}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <section
      id="carte"
      className="scroll-mt-[76px] py-16 md:py-24 px-4 sm:px-6 lg:px-8 bg-[#FBFAF7]"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <div className="max-w-7xl mx-auto">
        <div className="max-w-2xl mb-12 md:mb-14">
          <h2
            className="text-3xl sm:text-5xl md:text-[3.5rem] font-black uppercase tracking-[-0.03em] leading-[0.94] text-[#171411]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {t.title}
          </h2>
          <p className="mt-3 text-base sm:text-lg text-[#3C372F] leading-relaxed">
            {t.subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16">
          <div className="space-y-10">{leftSections.map(renderGroup)}</div>
          <div className="space-y-10">{rightSections.map(renderGroup)}</div>
        </div>
      </div>
    </section>
  );
};
