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
          className="fixed bottom-[82px] end-3.5 md:bottom-8 md:end-6 z-[95] min-w-[52px] min-h-[52px] px-3.5 lg:px-4 rounded-2xl bg-[#111111] hover:bg-mo-orange text-[#FFFDF5] hover:text-black border-2 border-black shadow-[3px_3px_0px_#ED732D] hover:shadow-[4px_4px_0px_#000] flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95"
        >
          <MessageCircle className="w-5 h-5 shrink-0 text-mo-yellow" aria-hidden="true" />
          <span className="hidden lg:inline font-sans font-black text-xs uppercase tracking-wider whitespace-nowrap">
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
                className="fixed bottom-4 end-4 z-[110] px-4 py-3 rounded-2xl bg-mo-yellow text-black border-2 border-black font-mono text-xs font-black shadow-[4px_4px_0px_#000]"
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
