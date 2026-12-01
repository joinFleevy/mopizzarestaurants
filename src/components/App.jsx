// Designed with love by Webos Mebos team
import React, { useState, useEffect, createContext, Suspense, lazy } from 'react';
import { locales } from './locales.js';
import branchesInfo from '../data/branches_info.json';
import { initAnalytics } from '../utils/analytics.js';
import { CartProvider, useCart } from './CartContext.jsx';
import { Header } from './Header.jsx';
import { Hero } from './Hero.jsx';
import { Marquee } from './Marquee.jsx';
import { MenuShowcase } from './MenuShowcase.jsx';
import { BrandPillars } from './BrandPillars.jsx';
import { SignatureSpotlight } from './SignatureSpotlight.jsx';
import { ClubSection } from './ClubSection.jsx';
import { FullMenuCarte } from './FullMenuCarte.jsx';
import { Locations } from './Locations.jsx';
import { Footer } from './Footer.jsx';
import { MobileActionBar } from './MobileActionBar.jsx';
import { FloatingOrderTray } from './FloatingOrderTray.jsx';
import { ChatLauncher } from './ChatLauncher.jsx';

const OrderModal = lazy(() =>
  import('./OrderModal.jsx').then((m) => ({ default: m.OrderModal }))
);

export const LangContext = createContext('fr');

function MainApp() {
  const [lang, setLangState] = useState('fr');
  const [selectedOrderItem, setSelectedOrderItem] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [preferredBranchId, setPreferredBranchId] = useState(null);
  const { isCartModalOpen, closeCart } = useCart();

  useEffect(() => {
    initAnalytics();
    try {
      const saved = localStorage.getItem('mopizza_lang');
      if (saved && ['fr', 'ar', 'en'].includes(saved)) {
        setLangState(saved);
      } else if (navigator.language && navigator.language.startsWith('ar')) {
        setLangState('ar');
      }
      const savedBranch = localStorage.getItem('mopizza_branch');
      if (savedBranch && branchesInfo.some((b) => b.id === savedBranch)) {
        setPreferredBranchId(savedBranch);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleSelectBranch = (branchId) => {
    setPreferredBranchId(branchId);
    try {
      localStorage.setItem('mopizza_branch', branchId);
    } catch {
      // Ignore storage errors
    }
  };

  const setLang = (newL) => {
    setLangState(newL);
    if (typeof window !== 'undefined') {
      localStorage.setItem('mopizza_lang', newL);
      document.documentElement.lang = newL;
      document.documentElement.dir = newL === 'ar' ? 'rtl' : 'ltr';
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      document.documentElement.lang = lang;
      document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    }
  }, [lang]);

  const isRtl = lang === 'ar';
  const t = locales[lang] || locales.fr;

  const handleOpenOrder = (item = null) => {
    setSelectedOrderItem(item);
    setIsModalOpen(true);
  };

  const handleCloseOrder = () => {
    setIsModalOpen(false);
    setSelectedOrderItem(null);
    closeCart();
  };

  const handleFocusMenuItem = (itemId) => {
    window.setTimeout(() => {
      const targetEl = document.querySelector(`[data-menu-item="${CSS.escape(itemId)}"]`);
      if (!targetEl) return;
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      targetEl.classList.add('mo-chat-highlight');
      window.setTimeout(() => {
        targetEl.classList.remove('mo-chat-highlight');
      }, 1700);
    }, 90);
  };

  const isAnyModalOpen = isModalOpen || isCartModalOpen;
  const [hasOpenedOrderModal, setHasOpenedOrderModal] = useState(false);

  useEffect(() => {
    if (isAnyModalOpen) {
      setHasOpenedOrderModal(true);
    }
  }, [isAnyModalOpen]);

  return (
    <LangContext.Provider value={lang}>
      <div
        className="min-h-screen bg-[#FBFAF7] font-sans text-[#171411] selection:bg-[#ED732D] selection:text-white overflow-x-clip pb-20 md:pb-0 relative"
        dir={isRtl ? 'rtl' : 'ltr'}
      >
        <Header lang={lang} setLang={setLang} onOpenOrder={() => handleOpenOrder(null)} />
        <Hero onOpenOrder={() => handleOpenOrder(null)} />
        <Marquee />
        <MenuShowcase />
        <BrandPillars />
        <SignatureSpotlight onOpenOrder={() => handleOpenOrder(null)} />
        <ClubSection preferredBranchId={preferredBranchId} onSelectBranch={handleSelectBranch} />
        <FullMenuCarte />
        <Locations preferredBranchId={preferredBranchId} onSelectBranch={handleSelectBranch} />
        <Footer />

        {/* Floating Order Tray (Desktop only) */}
        <FloatingOrderTray t={t} isRtl={isRtl} lang={lang} />

        {/* Lazy-loaded Rich-Card AI Chatbot with Voice Notes */}
        <ChatLauncher
          onOpenOrder={() => handleOpenOrder(null)}
          onSelectBranch={handleSelectBranch}
          onFocusMenuItem={handleFocusMenuItem}
          hideLauncher={isAnyModalOpen}
        />

        {/* Mobile Sticky Quick Action Bar */}
        <MobileActionBar onOpenOrder={() => handleOpenOrder(null)} t={t} isRtl={isRtl} lang={lang} />

        {/* 2-Click Order & Call Modal */}
        {hasOpenedOrderModal && (
          <Suspense
            fallback={
              isAnyModalOpen ? (
                <div
                  className="fixed inset-0 z-[120] bg-[#15110D]/60 backdrop-blur-xs"
                  aria-busy="true"
                />
              ) : null
            }
          >
            <OrderModal
              isOpen={isAnyModalOpen}
              onClose={handleCloseOrder}
              selectedItem={selectedOrderItem}
              onPromoteToCart={() => setSelectedOrderItem(null)}
              preferredBranchId={preferredBranchId}
              onSelectBranch={handleSelectBranch}
              t={t}
              isRtl={isRtl}
              lang={lang}
            />
          </Suspense>
        )}
      </div>
    </LangContext.Provider>
  );
}

export default function App() {
  return (
    <CartProvider>
      <MainApp />
    </CartProvider>
  );
}
