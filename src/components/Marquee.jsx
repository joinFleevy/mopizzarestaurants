import React, { useContext } from 'react';
import { LangContext } from './App.jsx';
import { locales } from './locales.js';

export const Marquee = () => {
  const lang = useContext(LangContext);
  const t = locales[lang]?.marquee || locales.fr.marquee;
  const accent = locales[lang]?.marqueeAccent || '✦ 100% BENNA ✦';
  const cleanText = typeof t === 'string' ? t.replaceAll('🔥', '✦') : t;

  return (
    <div
      className="group w-full bg-[#C4490B] py-3 sm:py-3.5 overflow-hidden flex items-center justify-start cursor-default z-20 select-none"
      aria-hidden="true"
      dir="ltr"
    >
      <div
        className="mo-marquee-track flex whitespace-nowrap items-center group-hover:[animation-play-state:paused]"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        <span className="text-[13px] sm:text-sm font-extrabold uppercase tracking-[0.14em] text-white mx-6">
          {cleanText}
        </span>
        <span className="text-[13px] sm:text-sm font-extrabold uppercase tracking-[0.14em] text-white mx-6">
          {accent}
        </span>
        <span className="text-[13px] sm:text-sm font-extrabold uppercase tracking-[0.14em] text-white mx-6">
          {cleanText}
        </span>
        <span className="text-[13px] sm:text-sm font-extrabold uppercase tracking-[0.14em] text-white mx-6">
          {accent}
        </span>
      </div>
    </div>
  );
};
