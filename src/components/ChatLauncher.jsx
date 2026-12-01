import React, { useState, useEffect, useContext, Suspense, lazy } from 'react';
import { X, ArrowRight, ArrowLeft } from 'lucide-react';
import { LangContext } from './App.jsx';
import { locales } from './locales.js';
import { useCart } from './CartContext.jsx';
import { trackEvent } from '../utils/analytics.js';

const ChatDrawer = lazy(() => import('./ChatDrawer.jsx'));
const NUDGE_DISMISSED_KEY = 'mopizza_chat_nudge_dismissed';

export const ChatLauncher = ({
  onOpenOrder,
  onSelectBranch,
  onFocusMenuItem,
  hideLauncher = false
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [hasLoadedDrawer, setHasLoadedDrawer] = useState(false);
  const [nudgeVisible, setNudgeVisible] = useState(false);
  const [nudgeIndex, setNudgeIndex] = useState(0);
  const [nudgeDismissed, setNudgeDismissed] = useState(false);
  const [nudgePulseKey, setNudgePulseKey] = useState(0);

  const lang = useContext(LangContext);
  const chatT = locales[lang]?.chat || locales.fr.chat;
  const isRtl = lang === 'ar';
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;
  const { totalItems } = useCart();

  useEffect(() => {
    try {
      if (sessionStorage.getItem(NUDGE_DISMISSED_KEY) === '1') {
        setNudgeDismissed(true);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const dismissNudgeSession = () => {
    setNudgeVisible(false);
    setNudgeDismissed(true);
    try {
      sessionStorage.setItem(NUDGE_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage access errors
    }
  };

  useEffect(() => {
    if (totalItems > 0) {
      if (nudgeVisible) setNudgeVisible(false);
      return;
    }
    if (isOpen || hideLauncher || nudgeDismissed || nudgeVisible) {
      return;
    }

    let timerId = null;
    let accelerated = false;
    let pendingReveal = false;

    const revealNudge = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        pendingReveal = true;
        return;
      }
      pendingReveal = false;
      setNudgeVisible(true);
      setNudgePulseKey((k) => k + 1);
    };

    const scheduleReveal = (delayMs) => {
      if (timerId) clearTimeout(timerId);
      timerId = setTimeout(revealNudge, delayMs);
    };

    const alreadyScrolled = typeof window !== 'undefined' && window.scrollY > 260;
    accelerated = alreadyScrolled;
    scheduleReveal(alreadyScrolled ? 2200 : 5500);

    const handleScroll = () => {
      if (!accelerated && window.scrollY > 260) {
        accelerated = true;
        scheduleReveal(2200);
      }
    };

    const handleVisibility = () => {
      if (!document.hidden && pendingReveal) {
        scheduleReveal(600);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      if (timerId) clearTimeout(timerId);
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isOpen, hideLauncher, nudgeDismissed, totalItems, nudgeVisible]);

  useEffect(() => {
    if (!nudgeVisible || nudgeIndex !== 0 || isOpen || hideLauncher || totalItems > 0) {
      return;
    }
    const rotateId = setTimeout(() => {
      setNudgeIndex(1);
    }, 9000);
    return () => clearTimeout(rotateId);
  }, [nudgeVisible, nudgeIndex, isOpen, hideLauncher, totalItems]);

  const handleOpen = (source = 'launcher') => {
    dismissNudgeSession();
    setHasLoadedDrawer(true);
    setIsOpen(true);
    trackEvent('chat_drawer_open', { lang, source });
  };

  const handleDismissNudge = (e) => {
    e.stopPropagation();
    dismissNudgeSession();
  };

  const nudgeTitles =
    Array.isArray(chatT.nudgeTitles) && chatT.nudgeTitles.length > 0
      ? chatT.nudgeTitles
      : ['Are you hungry?'];
  const activeNudgeTitle = nudgeTitles[nudgeIndex % nudgeTitles.length];

  return (
    <>
      {!isOpen && !hideLauncher && (
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          className="fixed bottom-[82px] end-3.5 md:bottom-7 md:end-6 z-[95] flex flex-col items-end"
        >
          {nudgeVisible && totalItems === 0 && (
            <div
              data-chat-nudge="true"
              role="status"
              aria-live="polite"
              style={{ transformOrigin: isRtl ? 'bottom left' : 'bottom right' }}
              className="mo-nudge-pop relative mb-3 w-[min(268px,calc(100vw-2rem))] rounded-2xl bg-white text-[#171411] border border-[#171411]/12 shadow-[0_18px_48px_rgba(23,20,17,0.18)] p-3.5 pe-10"
            >
              <button
                type="button"
                data-chat-nudge-cta="true"
                onClick={() => handleOpen('nudge')}
                className="w-full text-start cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#ED732D] rounded-lg"
              >
                <span className="block font-sans font-extrabold text-[15px] leading-snug text-[#171411]">
                  {activeNudgeTitle}
                </span>
                <span className="mt-0.5 inline-flex items-center gap-1 font-sans text-xs font-semibold text-[#B8440A]">
                  <span>{chatT.nudgeSub}</span>
                  <ArrowIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </span>
              </button>

              <button
                type="button"
                data-chat-nudge-dismiss="true"
                onClick={handleDismissNudge}
                aria-label={chatT.dismissNudge || 'Dismiss message'}
                className="absolute top-2 end-2 w-8 h-8 rounded-full hover:bg-[#F1EEE7] text-[#625B51] hover:text-[#171411] flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>

              <span
                aria-hidden="true"
                className={`pointer-events-none absolute -bottom-1.5 end-5 w-3 h-3 rotate-45 bg-white border-b border-[#171411]/12 ${
                  isRtl ? 'border-l' : 'border-r'
                }`}
              />
            </div>
          )}

          <button
            type="button"
            data-chat-launcher="true"
            onClick={() => handleOpen('launcher')}
            aria-label={chatT.launcher}
            className="relative min-w-[54px] min-h-[54px] p-1.5 lg:pe-4 lg:ps-1.5 rounded-full bg-[#15110D] hover:bg-[#C4490B] text-[#FBFAF7] border border-white/15 shadow-[0_14px_36px_rgba(23,20,17,0.32)] flex items-center justify-center gap-2.5 transition-all cursor-pointer hover:-translate-y-0.5 active:scale-95"
          >
            {nudgePulseKey > 0 && nudgeVisible && (
              <span
                key={nudgePulseKey}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#ED732D] mo-nudge-ring"
              />
            )}

            <span className="relative shrink-0">
              <span
                key={`mascot-${nudgePulseKey}`}
                className={`block w-10 h-10 rounded-full bg-[#ED732D] ring-1 ring-[#F4BC2E]/60 overflow-hidden${
                  nudgePulseKey > 0 && nudgeVisible ? ' mo-mascot-wiggle' : ''
                }`}
              >
                <img
                  src="/logo.svg"
                  alt=""
                  width="40"
                  height="40"
                  className="w-full h-full object-cover"
                  aria-hidden="true"
                />
              </span>
              <span
                aria-hidden="true"
                className="absolute -top-0.5 -end-0.5 w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-[#15110D]"
              />
            </span>

            <span className="hidden lg:inline font-sans font-bold text-[13px] uppercase tracking-wider whitespace-nowrap">
              {chatT.launcher}
            </span>
          </button>
        </div>
      )}

      {hasLoadedDrawer && (
        <Suspense
          fallback={
            isOpen ? (
              <div
                aria-busy="true"
                className="fixed bottom-4 end-4 z-[110] px-4 py-3 rounded-xl bg-[#15110D] text-[#FBFAF7] border border-white/15 text-xs font-medium shadow-[0_12px_32px_rgba(23,20,17,0.25)]"
              >
                {chatT.thinking}
              </div>
            ) : null
          }
        >
          <ChatDrawer
            isOpen={isOpen}
            onClose={() => setIsOpen(false)}
            onOpenOrder={onOpenOrder}
            onSelectBranch={onSelectBranch}
            onFocusMenuItem={onFocusMenuItem}
          />
        </Suspense>
      )}
    </>
  );
};
