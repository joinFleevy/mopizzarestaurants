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

    const alreadyScrolled = typeof window !== 'undefined' && window.scrollY > 120;
    accelerated = alreadyScrolled;
    scheduleReveal(alreadyScrolled ? 900 : 1800);

    const handleScroll = () => {
      if (!accelerated && window.scrollY > 120) {
        accelerated = true;
        scheduleReveal(900);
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
          className="fixed bottom-[82px] start-3.5 items-start md:bottom-7 md:start-auto md:end-6 md:items-end z-[95] flex flex-col"
        >
          {nudgeVisible && totalItems === 0 && (
            <div
              data-chat-nudge="true"
              role="status"
              aria-live="polite"
              className="mo-nudge-pop origin-bottom relative mb-3 w-[min(268px,calc(100vw-2rem))] rounded-2xl bg-[#15110D] text-[#FBFAF7] border border-[#F4BC2E]/45 shadow-[0_20px_50px_rgba(23,20,17,0.34)] p-3.5 pe-10"
            >
              <button
                type="button"
                data-chat-nudge-cta="true"
                onClick={() => handleOpen('nudge')}
                className="w-full text-start cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#ED732D] rounded-lg"
              >
                <span className="block font-sans font-extrabold text-[15px] leading-snug text-white">
                  {activeNudgeTitle}
                </span>
                <span className="mt-1 inline-flex items-center gap-1 font-sans text-xs font-bold text-[#F4BC2E]">
                  <span>{chatT.nudgeSub}</span>
                  <ArrowIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </span>
              </button>

              <button
                type="button"
                data-chat-nudge-dismiss="true"
                onClick={handleDismissNudge}
                aria-label={chatT.dismissNudge || 'Dismiss message'}
                className="absolute top-2 end-2 w-8 h-8 rounded-full hover:bg-white/10 text-white/75 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>

              <span
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-1.5 start-6 md:start-auto md:end-6 w-3 h-3 rotate-45 bg-[#15110D] border-b border-r border-[#F4BC2E]/45"
              />
            </div>
          )}

          <button
            type="button"
            data-chat-launcher="true"
            onClick={() => handleOpen('launcher')}
            aria-label={chatT.launcher}
            className={`group mo-launcher-in relative min-h-[56px] sm:min-h-[62px] py-1.5 rounded-full bg-[#C4490B] hover:bg-[#15110D] text-white border-2 border-[#FBFAF7] shadow-[0_16px_38px_rgba(196,73,11,0.38),0_6px_16px_rgba(23,20,17,0.24)] flex items-center justify-center gap-2.5 sm:gap-3 transition-all duration-200 cursor-pointer hover:-translate-y-0.5 active:scale-95 ${
              totalItems > 0 ? 'ps-2 pe-4 md:px-1.5 lg:ps-2 lg:pe-5' : 'ps-2 pe-4 sm:pe-5'
            }`}
          >
            {nudgePulseKey > 0 && nudgeVisible && (
              <span
                key={nudgePulseKey}
                aria-hidden="true"
                className="pointer-events-none absolute -inset-1 rounded-full border-2 border-[#F4BC2E] mo-launcher-beacon"
              />
            )}

            <span className="relative shrink-0">
              <span
                key={`mascot-${nudgePulseKey}`}
                className={`block w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#F4BC2E] ring-2 ring-[#FBFAF7] overflow-hidden${
                  nudgePulseKey > 0 && nudgeVisible ? ' mo-mascot-wiggle' : ''
                }`}
              >
                <img
                  src="/logo.svg"
                  alt=""
                  width="48"
                  height="48"
                  className="w-full h-full object-cover"
                  aria-hidden="true"
                />
              </span>
              <span aria-hidden="true" className="absolute -top-0.5 -end-0.5 flex h-3.5 w-3.5">
                <span className="animate-ping motion-reduce:hidden absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-75" />
                <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-400 ring-2 ring-[#C4490B] group-hover:ring-[#15110D] transition-colors" />
              </span>
            </span>

            <span
              className={`flex-col items-start text-start leading-none ${
                totalItems > 0 ? 'flex md:hidden lg:flex' : 'flex'
              }`}
            >
              <span
                className="font-black text-[14px] sm:text-[15px] uppercase tracking-[0.04em] text-white whitespace-nowrap"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {chatT.launcher}
              </span>
              {chatT.launcherSub && (
                <span className="hidden sm:block mt-1 font-sans text-[11px] font-semibold tracking-wide text-[#FFF7ED] whitespace-nowrap">
                  {chatT.launcherSub}
                </span>
              )}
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
