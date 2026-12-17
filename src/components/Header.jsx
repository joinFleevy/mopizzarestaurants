import React, { useState, useEffect } from 'react';
import { Menu, X, PhoneCall, ShoppingBag, ArrowRight, ArrowLeft } from 'lucide-react';
import { locales } from './locales.js';
import { useCart } from './CartContext.jsx';
import { useBranchStatus } from '../utils/businessHours.js';
import { formatPrice } from '../utils/menuLocale.js';

export const Header = ({ lang, setLang, onOpenOrder }) => {
  const t = locales[lang] || locales.fr;
  const navT = t.nav || {};
  const isRtl = lang === 'ar';
  const { totalItems, totalPrice } = useCart();
  const { isOpen: isBranchOpen } = useBranchStatus();
  const NavArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const navLinks = [
    { href: '#menu', label: navT.menu || 'Menu' },
    { href: '#signature', label: navT.signature || 'Signature' },
    { href: '#club', label: navT.club || 'MO CLUB' },
    { href: '#carte', label: navT.carte || 'La Carte' },
    { href: '#locations', label: navT.branches || 'Agences' },
    { href: '/franchise', label: navT.franchise || 'Franchise' }
  ];

  const handleNavClick = (e, href) => {
    setMobileMenuOpen(false);
    if (!href.startsWith('#')) return;
    e.preventDefault();
    const id = href.replace(/^#/, '');
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <header
      className="mo-header-in relative z-50 bg-[#FBFAF7] border-b border-[#171411]/10"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 sm:h-[76px] flex items-center justify-between gap-2 sm:gap-4">
        {/* Brand Emblem + Wordmark */}
        <a
          href="#"
          className="flex items-center gap-2 sm:gap-3 group shrink-0 focus-visible:outline-hidden"
        >
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#ED732D] border border-[#171411]/15 overflow-hidden flex items-center justify-center shrink-0">
            <img
              src="/logo.svg"
              alt="MO PIZZA"
              width="40"
              height="40"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex flex-col">
            <span
              className="text-lg sm:text-2xl uppercase tracking-tight text-[#C4490B] leading-none"
              style={{ fontFamily: 'var(--font-logo)' }}
            >
              {navT.brand || 'MO PIZZA'}
            </span>
            <span className="hidden sm:block text-[11px] font-semibold tracking-[0.2em] text-[#625B51] uppercase mt-0.5">
              {navT.subBrand || 'Morad Oudia'}
            </span>
          </div>
        </a>

        {/* Desktop Centered Navigation */}
        <nav className="hidden lg:flex items-center gap-6 xl:gap-8" aria-label="Primary navigation">
          {navLinks.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={(e) => handleNavClick(e, item.href)}
              className="text-[13px] font-semibold uppercase tracking-[0.1em] text-[#3C372F] hover:text-[#171411] transition-colors whitespace-nowrap"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {/* Open Status & Hours (wide desktop) */}
          <span
            data-header-status={isBranchOpen ? 'open' : 'closed'}
            className="hidden xl:inline-flex items-center gap-1.5 text-[13px] font-medium text-[#625B51] pe-2 whitespace-nowrap"
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isBranchOpen ? 'bg-emerald-600' : 'bg-rose-500'
              }`}
              aria-hidden="true"
            />
            <span>
              {isBranchOpen
                ? navT.hoursShort || 'Ouvert · 11h30 — 01h'
                : navT.hoursClosedShort || 'Fermé · Ouvre à 11h30'}
            </span>
          </span>

          {/* Primary Header Order CTA */}
          <button
            type="button"
            data-header-order-cta="true"
            onClick={onOpenOrder}
            className="min-h-[44px] px-3 sm:px-5 rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] text-white font-sans font-bold text-xs sm:text-[13px] uppercase tracking-[0.08em] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap active:scale-[0.98]"
          >
            {totalItems > 0 ? (
              <>
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span dir={isRtl ? 'rtl' : 'ltr'}>
                  {totalItems} · {formatPrice(totalPrice, lang)}
                </span>
              </>
            ) : (
              <>
                <PhoneCall className="w-3.5 h-3.5 shrink-0 hidden sm:inline" aria-hidden="true" />
                <span>{navT.orderCta || 'Commander'}</span>
              </>
            )}
          </button>

          {/* Compact Language Select on Mobile (< sm) to prevent header overflow */}
          <label className="sm:hidden relative inline-flex items-center">
            <span className="sr-only">Language</span>
            <select
              aria-label="Language"
              data-lang-select-mobile="true"
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              className="min-h-[44px] px-2 rounded-[4px] border border-[#171411]/16 bg-white text-[#171411] font-sans text-xs font-semibold uppercase tracking-wider cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
            >
              <option value="fr">FR</option>
              <option value="ar">AR</option>
              <option value="en">EN</option>
            </select>
          </label>

          {/* Segmented Language Buttons on Tablet / Desktop (sm+) */}
          <div
            role="group"
            aria-label="Language selector"
            className="hidden sm:flex items-center rounded-[4px] border border-[#171411]/15 bg-white p-0.5"
          >
            {['en', 'ar', 'fr'].map((code) => (
              <button
                key={code}
                type="button"
                data-lang={code}
                onClick={() => setLang(code)}
                aria-pressed={lang === code}
                className={`min-w-[40px] min-h-[38px] px-2 rounded-[3px] text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                  lang === code
                    ? 'bg-[#171411] text-white'
                    : 'text-[#625B51] hover:text-[#171411]'
                }`}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>

          {/* Mobile Drawer Toggle (< lg) */}
          <button
            type="button"
            data-mobile-nav-toggle="true"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={mobileMenuOpen ? navT.closeMenu || 'Close menu' : navT.openMenu || 'Open menu'}
            className="lg:hidden min-w-[44px] min-h-[44px] rounded-[4px] border border-[#171411]/15 bg-white hover:bg-[#F1EEE7] text-[#171411] flex items-center justify-center transition-[transform,background-color,border-color] duration-150 ease-out active:scale-[0.96] cursor-pointer"
          >
            <span className="relative w-5 h-5 flex items-center justify-center" aria-hidden="true">
              <span className="mo-icon-swap" data-visible={String(!mobileMenuOpen)}>
                <Menu className="w-5 h-5" />
              </span>
              <span className="mo-icon-swap" data-visible={String(mobileMenuOpen)}>
                <X className="w-5 h-5" />
              </span>
            </span>
          </button>
        </div>
      </div>

      {/* Animated Mobile Dropdown Navigation Drawer */}
      <div
        id="mobile-nav-drawer"
        className="lg:hidden mo-nav-collapse"
        data-open={String(mobileMenuOpen)}
        aria-hidden={!mobileMenuOpen}
        inert={!mobileMenuOpen}
      >
        <div className="mo-nav-collapse-inner">
          <nav
            data-mobile-nav-drawer="true"
            aria-label="Mobile navigation"
            className="mo-nav-surface bg-[#FBFAF7] border-t border-[#171411]/10 px-4 py-3 space-y-1 shadow-[0_16px_40px_rgba(23,20,17,0.12)]"
          >
            {navLinks.map((item, idx) => (
              <a
                key={item.href}
                href={item.href}
                onClick={(e) => handleNavClick(e, item.href)}
                style={{ '--nav-i': idx }}
                className="mo-nav-link min-h-[44px] px-3 rounded-[4px] flex items-center justify-between text-sm font-semibold uppercase tracking-[0.1em] text-[#171411] hover:bg-[#F1EEE7]"
              >
                <span>{item.label}</span>
                <NavArrowIcon className="w-4 h-4 text-[#B8440A]" aria-hidden="true" />
              </a>
            ))}
          </nav>
        </div>
      </div>
    </header>
  );
};
