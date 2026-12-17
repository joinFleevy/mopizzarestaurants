import React, { useContext } from 'react';
import { ArrowRight, ArrowLeft, Plus, Check } from 'lucide-react';
import { LangContext } from './App.jsx';
import { locales } from './locales.js';
import menuData from '../data/menu.json';
import { useCart } from './CartContext.jsx';
import { trackEvent } from '../utils/analytics.js';
import { getItemName, formatPrice } from '../utils/menuLocale.js';
import { mediaUrl } from '../utils/mediaUrl.js';

export const SignatureSpotlight = ({ onOpenOrder }) => {
  const lang = useContext(LangContext);
  const t = locales[lang]?.signature || locales.fr.signature;
  const isRtl = lang === 'ar';
  const { addToCart, getItemQuantity } = useCart();

  const signatureItem =
    (menuData.vip || []).find((i) => i.id === 'mo_pizza') || (menuData.vip || [])[0];
  if (!signatureItem) return null;

  const qty = getItemQuantity(signatureItem.id);
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  const handleOrderSignature = () => {
    if (qty === 0) {
      addToCart(signatureItem, 1);
    }
    trackEvent('signature_order_click', { item_id: signatureItem.id });
    onOpenOrder?.(null);
  };

  const handleAddSignature = () => {
    addToCart(signatureItem, 1);
    trackEvent('signature_add_to_cart', { item_id: signatureItem.id });
  };

  return (
    <section
      id="signature"
      className="scroll-mt-[76px] py-16 md:py-24 px-4 sm:px-6 lg:px-8 bg-[#F1EEE7]"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 items-center gap-10 lg:gap-14">
        {/* Studio Product Visual + Tilted Orange Price Badge */}
        <div className="lg:col-span-6 relative flex items-center justify-center">
          <div className="relative w-full max-w-[440px]">
            <img
              src={mediaUrl('/images/signature-mo-pizza.webp')}
              alt={getItemName(signatureItem, lang)}
              width="840"
              height="840"
              loading="lazy"
              className="w-full h-auto rounded-2xl object-cover"
              style={{
                WebkitMaskImage:
                  'radial-gradient(closest-side, black 72%, rgba(0,0,0,0.88) 84%, transparent 100%)',
                maskImage:
                  'radial-gradient(closest-side, black 72%, rgba(0,0,0,0.88) 84%, transparent 100%)'
              }}
            />
            <div
              dir={isRtl ? 'rtl' : 'ltr'}
              className="absolute top-1 end-1 sm:top-4 sm:end-4 w-24 h-24 rounded-full bg-[#C4490B] text-white flex flex-col items-center justify-center text-center rotate-6 shadow-[0_14px_30px_rgba(196,73,11,0.32)]"
            >
              <span className="text-xs font-bold uppercase tracking-widest opacity-90 leading-none">
                VIP
              </span>
              <span
                className="text-lg font-black leading-none mt-1 tabular-nums"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {formatPrice(signatureItem, lang)}
              </span>
            </div>
          </div>
        </div>

        {/* Editorial Copy + Actions */}
        <div className="lg:col-span-6">
          <h2
            className={`text-3xl sm:text-5xl md:text-[3.5rem] font-black uppercase text-[#171411] ${
              isRtl ? 'leading-[1.14] tracking-normal' : 'leading-[0.92] tracking-[-0.03em]'
            }`}
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {t.title}
          </h2>

          <p className="mt-5 text-base sm:text-[17px] md:text-lg text-[#3C372F] leading-relaxed max-w-lg">
            {t.desc}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-signature-order="true"
              onClick={handleOrderSignature}
              className="min-h-[48px] px-7 py-3.5 rounded-[4px] bg-[#171411] hover:bg-[#C4490B] text-white font-sans font-bold text-sm uppercase tracking-[0.08em] inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <span>{t.ctaOrder}</span>
              <ArrowIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-signature-add="true"
              onClick={handleAddSignature}
              className="min-h-[48px] px-5 py-3.5 rounded-[4px] bg-white hover:bg-[#FBFAF7] text-[#171411] border border-[#171411]/15 font-sans font-bold text-sm uppercase tracking-[0.08em] inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              {qty > 0 ? (
                <>
                  <Check className="w-4 h-4 text-[#ED732D] shrink-0" aria-hidden="true" />
                  <span>{qty}</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t.ctaAdd}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
