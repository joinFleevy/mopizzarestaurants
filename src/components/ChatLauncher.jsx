import React, { useState, useContext, Suspense, lazy } from 'react';
import { MessageCircle } from 'lucide-react';
import { LangContext } from './App.jsx';
import { locales } from './locales.js';
import { trackEvent } from '../utils/analytics.js';

const ChatDrawer = lazy(() => import('./ChatDrawer.jsx'));

export const ChatLauncher = ({
  onOpenOrder,
  onSelectBranch,
  onFocusMenuItem,
  hideLauncher = false
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [hasLoadedDrawer, setHasLoadedDrawer] = useState(false);
  const lang = useContext(LangContext);
  const chatT = locales[lang]?.chat || locales.fr.chat;
  const isRtl = lang === 'ar';

  const handleOpen = () => {
    setHasLoadedDrawer(true);
    setIsOpen(true);
    trackEvent('chat_drawer_open', { lang });
  };

  return (
    <>
      {!isOpen && !hideLauncher && (
        <button
          type="button"
          data-chat-launcher="true"
          onClick={handleOpen}
          aria-label={chatT.launcher}
          dir={isRtl ? 'rtl' : 'ltr'}
          className="fixed bottom-[82px] end-3.5 md:bottom-7 md:end-6 z-[95] min-w-[52px] min-h-[52px] px-3.5 lg:px-4 rounded-full bg-[#15110D] hover:bg-[#ED732D] text-[#FBFAF7] border border-white/15 shadow-[0_12px_32px_rgba(23,20,17,0.26)] flex items-center justify-center gap-2 transition-all cursor-pointer hover:-translate-y-0.5 active:scale-95"
        >
          <MessageCircle className="w-5 h-5 shrink-0 text-[#F4BC2E]" aria-hidden="true" />
          <span className="hidden lg:inline font-sans font-bold text-[13px] uppercase tracking-wider whitespace-nowrap">
            {chatT.launcher}
          </span>
        </button>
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
