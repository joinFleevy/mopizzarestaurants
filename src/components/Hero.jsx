import React, { useState, useEffect, useContext } from 'react';
import { ArrowRight, ArrowLeft, Play, X } from 'lucide-react';
import { LangContext } from './App.jsx';
import { locales } from './locales.js';
import { trackEvent } from '../utils/analytics.js';
import { mediaUrl } from '../utils/mediaUrl.js';

const EMPTY_PIXEL =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

export const Hero = ({ onOpenOrder }) => {
  const lang = useContext(LangContext);
  const t = locales[lang]?.hero || locales.fr.hero;
  const isRtl = lang === 'ar';

  const [isVideoOpen, setIsVideoOpen] = useState(false);

  useEffect(() => {
    if (!isVideoOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setIsVideoOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isVideoOpen]);

  const DirectionalArrow = isRtl ? ArrowLeft : ArrowRight;

  return (
    <section
      className="relative bg-[#FBFAF7] overflow-hidden"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      {/* Desktop Full-Bleed Studio Background Image + Directional Cream Mask */}
      <div className="hidden md:block absolute inset-0 pointer-events-none">
        <picture>
          <source media="(min-width: 768px)" srcSet={mediaUrl('/images/hero-editorial.webp')} type="image/webp" />
          <img
            src={EMPTY_PIXEL}
            alt="MO PIZZA — Wood-fired artisan pizza on custom parchment"
            width="1440"
            height="810"
            loading="eager"
            fetchPriority="high"
            className={`w-full h-full object-cover object-center ${isRtl ? '-scale-x-100' : ''}`}
          />
        </picture>
        <div
          className="absolute inset-0"
          style={{
            background: isRtl
              ? 'linear-gradient(270deg, #FBFAF7 0%, rgba(251,250,247,0.96) 34%, rgba(251,250,247,0.45) 58%, rgba(251,250,247,0) 80%)'
              : 'linear-gradient(90deg, #FBFAF7 0%, rgba(251,250,247,0.96) 34%, rgba(251,250,247,0.45) 58%, rgba(251,250,247,0) 80%)'
          }}
        />
      </div>

      {/* Main Content Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-6 md:py-20 lg:py-24 relative z-10 min-h-0 md:min-h-[620px] lg:min-h-[680px] flex flex-col justify-center">
        <div className="max-w-xl">
          <h1
            className={`text-[2.65rem] sm:text-6xl lg:text-[4.75rem] font-black uppercase text-[#171411] ${
              isRtl ? 'leading-[1.14] tracking-normal' : 'leading-[0.97] tracking-[-0.03em]'
            }`}
            style={{ fontFamily: 'var(--font-display)' }}
          >
            <span className="mo-fade-up block">{t.line1 || t.title1}</span>
            <span
              className="mo-fade-up block text-[#C4490B] my-0.5"
              style={{ animationDelay: '60ms' }}
            >
              {t.line2 || t.title2}
            </span>
            {t.line3 && (
              <span className="mo-fade-up block" style={{ animationDelay: '120ms' }}>
                {t.line3}
              </span>
            )}
          </h1>

          <p
            className="mo-fade-up mt-5 sm:mt-6 text-base sm:text-[17px] md:text-lg text-[#3C372F] leading-relaxed max-w-md"
            style={{ animationDelay: '160ms' }}
          >
            {t.subtitle}
          </p>

          <div
            className="mo-fade-up mt-6 sm:mt-8 flex flex-wrap items-center gap-3"
            style={{ animationDelay: '200ms' }}
          >
            <button
              type="button"
              data-hero-cta-call="true"
              onClick={() => {
                trackEvent('hero_cta_click', { target: 'order_modal' });
                onOpenOrder();
              }}
              className="min-h-[48px] px-6 sm:px-7 py-3.5 rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] text-white font-sans font-bold text-sm uppercase tracking-[0.08em] inline-flex items-center gap-2 transition-all hover:-translate-y-0.5 cursor-pointer"
            >
              <span>{t.ctaOrder || 'Commander'}</span>
              <DirectionalArrow className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>

            <a
              href="#carte"
              data-hero-cta-menu="true"
              onClick={(e) => {
                e.preventDefault();
                trackEvent('hero_cta_click', { target: 'carte' });
                document.getElementById('carte')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="min-h-[48px] px-6 sm:px-7 py-3.5 rounded-[4px] bg-white hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/16 font-sans font-bold text-sm uppercase tracking-[0.08em] inline-flex items-center transition-all hover:-translate-y-0.5 cursor-pointer"
            >
              <span>{t.ctaCarte || t.ctaMenu}</span>
            </a>
          </div>
        </div>

        {/* Mobile Studio Food Image */}
        <div className="md:hidden relative mt-7 rounded-2xl overflow-hidden border border-[#171411]/10 bg-[#FBFAF7]">
          <picture>
            <source media="(max-width: 767px)" srcSet={mediaUrl('/images/hero-editorial-mobile.webp')} type="image/webp" />
            <img
              src={EMPTY_PIXEL}
              alt="MO PIZZA — Wood-fired artisan pizza"
              width="720"
              height="405"
              loading="eager"
              fetchPriority="high"
              className="w-full h-[220px] sm:h-[290px] object-cover object-right"
            />
          </picture>
          <button
            type="button"
            data-hero-video-pill="true"
            onClick={() => {
              trackEvent('hero_video_open');
              setIsVideoOpen(true);
            }}
            className="absolute bottom-3 end-3 min-h-[44px] px-3.5 py-2 rounded-full bg-white/95 backdrop-blur-sm border border-[#171411]/12 text-[#171411] font-sans text-[13px] sm:text-sm font-semibold inline-flex items-center gap-2 shadow-[0_6px_20px_rgba(23,20,17,0.14)] cursor-pointer active:scale-95"
          >
            <span className="w-6 h-6 rounded-full bg-[#C4490B] text-white flex items-center justify-center shrink-0">
              <Play className="w-3 h-3 fill-current ms-0.5" aria-hidden="true" />
            </span>
            <span>{t.videoPill || 'Voir la vidéo'}</span>
          </button>
        </div>
      </div>

      {/* Desktop Subtle Bottom-End Video Pill */}
      <button
        type="button"
        data-hero-video-pill-desktop="true"
        onClick={() => {
          trackEvent('hero_video_open');
          setIsVideoOpen(true);
        }}
        className="hidden md:inline-flex items-center gap-2.5 absolute bottom-6 end-8 z-20 min-h-[44px] ps-2.5 pe-4 py-2 rounded-full bg-white/95 hover:bg-white backdrop-blur-sm border border-[#171411]/12 text-[#171411] font-sans text-[13px] sm:text-sm font-semibold shadow-[0_8px_24px_rgba(23,20,17,0.12)] transition-all hover:-translate-y-0.5 cursor-pointer"
      >
        <span className="w-7 h-7 rounded-full bg-[#C4490B] text-white flex items-center justify-center shrink-0">
          <Play className="w-3.5 h-3.5 fill-current ms-0.5" aria-hidden="true" />
        </span>
        <span>{t.videoPill || 'Voir la vidéo'}</span>
      </button>

      {/* On-Tap Oven Video Modal (Zero Idle Bandwidth Cost) */}
      {isVideoOpen && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center p-4"
          dir={isRtl ? 'rtl' : 'ltr'}
        >
          <div
            onClick={() => setIsVideoOpen(false)}
            className="mo-backdrop-in fixed inset-0 bg-[#15110D]/80 backdrop-blur-sm cursor-pointer"
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.videoPill || 'MO PIZZA video'}
            data-hero-video-modal="true"
            className="mo-modal-up relative z-10 w-full max-w-md rounded-2xl bg-[#15110D] border border-white/15 overflow-hidden shadow-[0_28px_72px_rgba(0,0,0,0.45)]"
          >
            <button
              type="button"
              onClick={() => setIsVideoOpen(false)}
              aria-label={t.videoClose || 'Close video'}
              className="absolute top-3 end-3 z-20 w-11 h-11 rounded-full bg-[#15110D]/85 hover:bg-[#ED732D] text-white border border-white/20 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
            <video
              src={mediaUrl('/vids/hero_optimized.mp4')}
              poster={mediaUrl('/images/hero_poster.webp')}
              controls
              autoPlay
              muted
              playsInline
              className="w-full max-h-[75vh] object-cover bg-black"
            />
          </div>
        </div>
      )}
    </section>
  );
};
