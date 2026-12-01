import React, { useState, useContext, useRef, useEffect } from 'react';
import { MapPin, Phone, Copy, Check, ArrowUpRight, Star } from 'lucide-react';
import { LangContext } from './App.jsx';
import { locales } from './locales.js';
import branchesInfo from '../data/branches_info.json';
import { useBranchStatus } from '../utils/businessHours.js';
import { copyTextToClipboard } from '../utils/clipboard.js';
import { trackEvent } from '../utils/analytics.js';

const ORDERED_IDS = ['oran', 'kouba', 'sidiyahia', 'batna', 'mostaganem'];

export const Locations = ({ preferredBranchId, onSelectBranch }) => {
  const lang = useContext(LangContext);
  const t = locales[lang]?.locations || locales.fr.locations;
  const statusLabels = locales[lang]?.menu?.status || {};
  const isRtl = lang === 'ar';
  const { isOpen } = useBranchStatus();

  const branches = ORDERED_IDS.map((id) => branchesInfo.find((b) => b.id === id))
    .filter(Boolean)
    .map((b) => ({
      id: b.id,
      city: t.cities?.[b.id] || b.city,
      sub: t.subs?.[b.id] || b.name,
      phone: b.phone,
      link: b.mapsUrl
    }));

  const [copiedId, setCopiedId] = useState(null);
  const copyTimeoutRef = useRef(null);

  useEffect(() => {
    return () => clearTimeout(copyTimeoutRef.current);
  }, []);

  const handleCopyPhone = async (e, branchId, phone) => {
    e.stopPropagation();
    onSelectBranch?.(branchId);
    trackEvent('branch_copy_phone', { branch: branchId, source: 'locations' });
    const ok = await copyTextToClipboard(phone);
    if (!ok) return;
    if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
    setCopiedId(branchId);
    copyTimeoutRef.current = setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <section
      id="locations"
      className="scroll-mt-[76px] py-16 md:py-24 px-4 sm:px-6 lg:px-8 bg-[#F1EEE7]"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <div className="max-w-7xl mx-auto">
        {/* Clean Editorial Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10 md:mb-12">
          <div>
            <h2
              className="text-3xl sm:text-5xl md:text-[3.5rem] font-black uppercase tracking-[-0.03em] leading-[0.94] text-[#171411]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {t.title}
            </h2>
            <p className="mt-3 text-base sm:text-lg text-[#3C372F] max-w-xl leading-relaxed">
              {t.subtitle}
            </p>
          </div>

          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white border border-[#171411]/12 text-sm font-semibold text-[#171411] self-start md:self-auto shrink-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isOpen ? 'bg-emerald-600' : 'bg-rose-500'
              }`}
              aria-hidden="true"
            />
            <span>
              {isOpen ? statusLabels.open || 'Ouvert' : statusLabels.closed || 'Fermé'} ·{' '}
              <bdi dir="ltr">11:30 — 01:00</bdi>
            </span>
          </div>
        </div>

        {/* 5 Compact Hairline Branch Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {branches.map((b) => {
            const isPreferred = preferredBranchId === b.id;
            return (
              <article
                key={b.id}
                data-branch-card={b.id}
                onClick={() => onSelectBranch?.(b.id)}
                className={`rounded-2xl bg-white p-5 border transition-all duration-200 flex flex-col justify-between gap-4 cursor-pointer ${
                  isPreferred
                    ? 'border-[#ED732D] ring-1 ring-[#ED732D] shadow-[0_14px_30px_rgba(237,115,45,0.12)]'
                    : 'border-[#171411]/10 hover:border-[#171411]/25 hover:-translate-y-0.5 hover:shadow-[0_16px_36px_rgba(23,20,17,0.07)]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#625B51] uppercase tracking-wider">
                      <MapPin className="w-3.5 h-3.5 text-[#B8440A] shrink-0" aria-hidden="true" />
                      <span>{b.city}</span>
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectBranch?.(b.id);
                      }}
                      aria-label={t.myBranch || 'Favorite branch'}
                      title={t.myBranch || 'Favorite branch'}
                      className={`w-11 h-11 min-w-[44px] min-h-[44px] -mt-2 -me-2 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                        isPreferred
                          ? 'text-[#B8440A]'
                          : 'text-[#787065] hover:text-[#B8440A]'
                      }`}
                    >
                      <Star
                        className={`w-4 h-4 ${isPreferred ? 'fill-current' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  <h3
                    className="text-xl font-black uppercase tracking-tight text-[#171411]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {b.sub}
                  </h3>
                </div>

                <div className="space-y-2.5 pt-3 border-t border-[#171411]/10">
                  <div className="flex items-center justify-between gap-1.5">
                    <a
                      href={`tel:${b.phone.replace(/\s+/g, '')}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectBranch?.(b.id);
                        trackEvent('branch_call', { branch: b.id, source: 'locations' });
                      }}
                      dir="ltr"
                      className="min-h-[44px] inline-flex items-center gap-1.5 font-mono text-sm lg:text-[13px] xl:text-sm whitespace-nowrap font-bold text-[#171411] hover:text-[#B8440A] transition-colors"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#B8440A] shrink-0" aria-hidden="true" />
                      <span>{b.phone}</span>
                    </a>

                    <button
                      type="button"
                      data-copy-branch={b.id}
                      onClick={(e) => handleCopyPhone(e, b.id, b.phone)}
                      aria-label={`${copiedId === b.id ? t.copiedPhone : t.copyPhone}: ${b.phone}`}
                      title={copiedId === b.id ? t.copiedPhone : t.copyPhone}
                      className="w-11 h-11 rounded-[4px] border border-[#171411]/12 bg-[#FBFAF7] hover:bg-[#F1EEE7] text-[#171411] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    >
                      {copiedId === b.id ? (
                        <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                      ) : (
                        <Copy className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  <a
                    href={b.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectBranch?.(b.id);
                      trackEvent('branch_directions', { branch: b.id, source: 'locations' });
                    }}
                    className="min-h-[44px] w-full rounded-[4px] bg-[#171411] hover:bg-[#C4490B] text-white font-sans text-[13px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>{t.cta}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      <span className="sr-only" role="status" aria-live="polite">
        {copiedId ? t.copiedPhone : ''}
      </span>
    </section>
  );
};
