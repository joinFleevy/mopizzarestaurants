import React, { useState, useEffect } from 'react';
import { PhoneCall, MapPin, Utensils } from 'lucide-react';
import { useCart } from './CartContext.jsx';
import { formatPrice } from '../utils/menuLocale.js';

export const MobileActionBar = ({ onOpenOrder, t, isRtl, lang = 'fr' }) => {
  const { totalItems, totalPrice } = useCart();
  const [activeSection, setActiveSection] = useState(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return;
    const menuEl = document.getElementById('carte') || document.getElementById('menu');
    const locationsEl = document.getElementById('locations');
    if (!menuEl && !locationsEl) return;

    const visible = { menu: false, locations: false };
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target.id === 'locations') visible.locations = entry.isIntersecting;
          else visible.menu = entry.isIntersecting;
        }
        if (visible.locations) setActiveSection('locations');
        else if (visible.menu) setActiveSection('menu');
        else setActiveSection(null);
      },
      { rootMargin: '-35% 0px -45% 0px', threshold: 0 }
    );

    if (menuEl) observer.observe(menuEl);
    if (locationsEl) observer.observe(locationsEl);
    return () => observer.disconnect();
  }, []);

  const isMenuActive = activeSection === 'menu';
  const isLocationsActive = activeSection === 'locations';

  return (
    <nav
      aria-label="Mobile quick actions"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FBFAF7]/95 backdrop-blur-md border-t border-[#171411]/12 shadow-[0_-6px_24px_rgba(23,20,17,0.08)]"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <div className="max-w-md mx-auto px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] grid grid-cols-[1fr_2fr_1fr] items-center gap-2">
        <a
          href="#carte"
          data-mobile-nav="menu"
          data-active={isMenuActive ? 'true' : 'false'}
          onClick={(e) => {
            e.preventDefault();
            setActiveSection('menu');
            document.getElementById('carte')?.scrollIntoView({ behavior: 'smooth' });
          }}
          className={`h-12 py-1.5 px-2 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-colors active:scale-95 ${
            isMenuActive ? 'bg-[#F1EEE7] text-[#B8440A]' : 'text-[#3C372F] hover:bg-[#F1EEE7]/60'
          }`}
        >
          <Utensils className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
          <span className="text-xs font-sans font-bold uppercase tracking-wide leading-none whitespace-nowrap">
            {t.mobileBar?.menu || 'Menu'}
          </span>
        </a>

        <button
          type="button"
          data-mobile-order-cta="true"
          onClick={onOpenOrder}
          className="h-12 w-full px-3 rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] text-white transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap font-sans font-bold text-[13px] uppercase tracking-[0.08em]"
        >
          {totalItems > 0 ? (
            <>
              <span className="inline-flex items-center justify-center min-w-[22px] px-1.5 py-0.5 rounded-full bg-[#15110D] text-[#F4BC2E] font-mono text-xs font-bold leading-none">
                {totalItems}
              </span>
              <span className="font-mono font-bold text-[13px] tabular-nums" dir={isRtl ? 'rtl' : 'ltr'}>
                {formatPrice(totalPrice, lang)}
              </span>
              <PhoneCall className="w-4 h-4 shrink-0" aria-hidden="true" />
            </>
          ) : (
            <>
              <PhoneCall className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t.mobileBar?.order || 'Commander'}</span>
            </>
          )}
        </button>

        <a
          href="#locations"
          data-mobile-nav="locations"
          data-active={isLocationsActive ? 'true' : 'false'}
          onClick={(e) => {
            e.preventDefault();
            setActiveSection('locations');
            document.getElementById('locations')?.scrollIntoView({ behavior: 'smooth' });
          }}
          className={`h-12 py-1.5 px-2 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-colors active:scale-95 ${
            isLocationsActive ? 'bg-[#F1EEE7] text-[#B8440A]' : 'text-[#3C372F] hover:bg-[#F1EEE7]/60'
          }`}
        >
          <MapPin className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
          <span className="text-xs font-sans font-bold uppercase tracking-wide leading-none whitespace-nowrap">
            {t.mobileBar?.locations || 'Agences'}
          </span>
        </a>
      </div>
    </nav>
  );
};
