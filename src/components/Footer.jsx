import React, { useContext } from 'react';
import { LangContext } from './App.jsx';
import { locales } from './locales.js';
import branchesInfo from '../data/branches_info.json';

const InstagramIcon = ({ size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
  </svg>
);

export const Footer = () => {
  const lang = useContext(LangContext);
  const t = locales[lang]?.footer || locales.fr.footer;
  const navT = locales[lang]?.nav || locales.fr.nav;
  const locT = locales[lang]?.locations || locales.fr.locations;
  const isRtl = lang === 'ar';

  const scrollTo = (e, id) => {
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <footer
      id="contact"
      className="bg-[#15110D] text-[#FBFAF7] pt-16 pb-24 md:pb-24 px-4 sm:px-6 lg:px-8"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 pb-12 border-b border-white/12">
          {/* Col 1: Brand + Tagline */}
          <div className="lg:col-span-4 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-lg bg-[#ED732D] overflow-hidden shrink-0">
                <img
                  src="/logo.svg"
                  alt="MO PIZZA"
                  width="44"
                  height="44"
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <span
                  className="text-2xl uppercase tracking-tight text-[#ED732D] leading-none block"
                  style={{ fontFamily: 'var(--font-logo)' }}
                >
                  {t.brand}
                </span>
                <span className="text-xs uppercase tracking-[0.2em] text-white/70 font-medium block mt-0.5">
                  Morad Oudia
                </span>
              </div>
            </div>

            <p className="text-[15px] text-white/80 leading-relaxed max-w-xs">
              {t.tagline}
            </p>
          </div>

          {/* Col 2: Our 5 Branches */}
          <div className="lg:col-span-3 space-y-3">
            <h3
              className="text-[13px] font-extrabold uppercase tracking-[0.14em] text-[#ED732D]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {t.branchesTitle}
            </h3>
            <ul className="space-y-2 text-[15px] text-white/85">
              {branchesInfo.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-2">
                  <a
                    href={b.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#ED732D] transition-colors truncate"
                  >
                    {locT.cities?.[b.id] || b.city} · {locT.subs?.[b.id] || b.name}
                  </a>
                  <a
                    href={`tel:${b.phone.replace(/\s+/g, '')}`}
                    dir="ltr"
                    className="font-mono text-sm text-white/75 hover:text-white shrink-0 whitespace-nowrap"
                  >
                    {b.phone}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Col 3: Navigation */}
          <div className="lg:col-span-2 space-y-3">
            <h3
              className="text-[13px] font-extrabold uppercase tracking-[0.14em] text-[#ED732D]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {t.navTitle}
            </h3>
            <ul className="space-y-2 text-[15px] text-white/85">
              <li>
                <a href="#menu" onClick={(e) => scrollTo(e, 'menu')} className="hover:text-[#ED732D] transition-colors">
                  {navT.menu}
                </a>
              </li>
              <li>
                <a href="#signature" onClick={(e) => scrollTo(e, 'signature')} className="hover:text-[#ED732D] transition-colors">
                  {navT.signature}
                </a>
              </li>
              <li>
                <a href="#club" onClick={(e) => scrollTo(e, 'club')} className="hover:text-[#ED732D] transition-colors">
                  {navT.club}
                </a>
              </li>
              <li>
                <a href="#carte" onClick={(e) => scrollTo(e, 'carte')} className="hover:text-[#ED732D] transition-colors">
                  {navT.carte}
                </a>
              </li>
              <li>
                <a href="#locations" onClick={(e) => scrollTo(e, 'locations')} className="hover:text-[#ED732D] transition-colors">
                  {navT.branches}
                </a>
              </li>
              <li>
                <a href="/franchise" className="hover:text-[#ED732D] transition-colors font-semibold text-[#F4BC2E]">
                  {navT.franchise || 'Franchise'}
                </a>
              </li>
            </ul>
          </div>

          {/* Col 4: Social & Opening Hours */}
          <div className="lg:col-span-3 space-y-4">
            <h3
              className="text-[13px] font-extrabold uppercase tracking-[0.14em] text-[#ED732D]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {t.socialTitle}
            </h3>

            <div className="flex flex-wrap gap-2">
              <a
                aria-label="Follow MO PIZZA on Instagram"
                href="https://www.instagram.com/mopizza.off"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2.5 min-h-[44px] px-3.5 py-2 rounded-[4px] border border-white/18 bg-white/5 hover:bg-[#C4490B] hover:border-[#C4490B] text-white transition-colors text-xs font-semibold uppercase tracking-wider"
              >
                <InstagramIcon size={16} />
                <span>{t.follow}</span>
              </a>
              <a
                aria-label="Follow MO PIZZA on TikTok"
                href="https://www.tiktok.com/@mo.pizza_off"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-[4px] border border-white/18 bg-white/5 hover:bg-[#C4490B] hover:border-[#C4490B] text-white transition-colors text-xs font-semibold uppercase tracking-wider"
              >
                <span>TikTok</span>
              </a>
            </div>

            <div className="text-sm text-white/75 space-y-1">
              <div className="uppercase tracking-wider text-white/60 font-semibold">
                {t.hoursLabel}
              </div>
              <div dir="ltr" className="font-mono text-white/90">
                {t.hoursValue}
              </div>
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-[13px] text-white/75">
          <span>
            © {new Date().getFullYear()} {t.brand} · Morad Oudia ·{' '}
            <bdi dir="rtl">100% بنة و 100% ضحك</bdi>
          </span>
          <span className="font-mono text-white/65">ORAN · ALGER · BATNA · MOSTAGANEM</span>
        </div>
      </div>
    </footer>
  );
};
