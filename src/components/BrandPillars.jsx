import React, { useContext } from 'react';
import { Wheat, Flame, MapPin, Crown } from 'lucide-react';
import { LangContext } from './App.jsx';
import { locales } from './locales.js';

const PILLAR_ICONS = {
  dough: Wheat,
  fire: Flame,
  branches: MapPin,
  club: Crown
};

export const BrandPillars = () => {
  const lang = useContext(LangContext);
  const pillars = locales[lang]?.pillars || locales.fr.pillars;
  const isRtl = lang === 'ar';

  return (
    <section
      className="mo-check-dark text-[#FBFAF7] py-16 md:py-24 px-4 sm:px-6 lg:px-8"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 lg:gap-0 lg:divide-x lg:divide-white/15">
        {pillars.map((pillar, idx) => {
          const Icon = PILLAR_ICONS[pillar.icon] || Flame;
          return (
            <div
              key={pillar.num}
              className={`flex flex-col ${
                idx > 0 ? 'lg:ps-8' : ''
              } ${idx < pillars.length - 1 ? 'lg:pe-8' : ''}`}
            >
              <div className="flex items-center gap-3 mb-4">
                <span className="w-10 h-10 rounded-[6px] bg-[#ED732D]/18 border border-[#ED732D]/35 text-[#ED732D] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </span>
                <span className="font-mono text-[13px] font-bold text-white/65 tracking-widest">
                  {pillar.num}
                </span>
              </div>

              <h3
                className="text-lg sm:text-xl font-black uppercase tracking-[-0.02em] text-white mb-2"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {pillar.title}
              </h3>

              <p className="text-[15px] sm:text-base text-white/85 leading-relaxed">
                {pillar.desc}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
};
