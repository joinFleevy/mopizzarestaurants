import React, { useState, useRef, useEffect, useContext } from 'react';
import {
  Send,
  X,
  RotateCcw,
  Plus,
  Check,
  PhoneCall,
  MapPin,
  ArrowUpRight,
  Sparkles,
  Star,
  Flame,
  Crown,
  ShoppingBag,
  Clock
} from 'lucide-react';
import { LangContext } from './App.jsx';
import { locales } from './locales.js';
import { useCart } from './CartContext.jsx';
import { trackEvent } from '../utils/analytics.js';

export default function ChatDrawer({
  isOpen,
  onClose,
  onOpenOrder,
  onSelectBranch,
  onFocusMenuItem
}) {
  const lang = useContext(LangContext);
  const t = locales[lang] || locales.fr;
  const chatT = t.chat;
  const menuT = t.menu || {};
  const locationT = t.locations || {};
  const isRtl = lang === 'ar';

  const { addToCart, getItemQuantity, totalItems, totalPrice } = useCart();

  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      content: chatT.welcome,
      items: [],
      branches: [],
      showClubCta: false,
      quickReplies: chatT.prompts || []
    }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const scrollEndRef = useRef(null);
  const lastAssistantRef = useRef(null);
  const closeBtnRef = useRef(null);

  // Keep welcome message synced if user switches UI language while idle on welcome state
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome') {
        return [
          {
            ...prev[0],
            content: chatT.welcome,
            quickReplies: chatT.prompts || []
          }
        ];
      }
      return prev;
    });
  }, [lang, chatT.welcome, chatT.prompts]);

  useEffect(() => {
    if (!isOpen) return;
    requestAnimationFrame(() => {
      const last = messages[messages.length - 1];
      if (!isLoading && last?.role === 'assistant' && last.id !== 'welcome' && lastAssistantRef.current) {
        lastAssistantRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }
    });
  }, [isOpen, messages.length, isLoading]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleReset = () => {
    setInput('');
    setErrorMsg('');
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        content: chatT.welcome,
        items: [],
        branches: [],
        showClubCta: false,
        quickReplies: chatT.prompts || []
      }
    ]);
  };

  const sendMessage = async (rawText) => {
    const text = String(rawText || '').trim();
    if (!text || isLoading) return;

    const userMsg = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: text
    };

    const nextThread = [...messages, userMsg];
    setMessages(nextThread);
    setInput('');
    setErrorMsg('');
    setIsLoading(true);
    trackEvent('chat_message_sent', { lang });

    const payloadMessages = nextThread
      .filter((m) => m.id !== 'welcome')
      .map((m) => ({ role: m.role, content: m.content }));

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: payloadMessages, lang })
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || chatT.error);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content: data.reply || '',
          items: Array.isArray(data.items) ? data.items : [],
          branches: Array.isArray(data.branches) ? data.branches : [],
          showClubCta: Boolean(data.showClubCta),
          quickReplies: Array.isArray(data.quickReplies) ? data.quickReplies : []
        }
      ]);
    } catch {
      setErrorMsg(chatT.error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  const getLocalizedDesc = (item) =>
    (lang === 'ar' && item.desc_ar) || (lang === 'en' && item.desc_en) || item.desc;

  const renderFoodCard = (item) => {
    const qty = getItemQuantity(item.id);
    const badgeLabel =
      item.badge === 'moradPick'
        ? menuT.badges?.moradPick || "Choix de Morad"
        : item.badge === 'bestSeller'
        ? menuT.badges?.bestSeller || 'Best-Seller'
        : item.isVip
        ? 'VIP'
        : chatT.woodFired || 'Feu de bois';

    return (
      <article
        key={item.id}
        data-chat-food-card={item.id}
        className="rounded-2xl border-2 border-black bg-white shadow-[3px_3px_0px_#000] p-3 flex flex-col gap-2.5"
      >
        {/* Top Row: Status Badge + Price Pill */}
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-black font-mono text-[11px] font-black uppercase ${
              item.badge === 'moradPick'
                ? 'bg-black text-mo-yellow'
                : item.isVip
                ? 'bg-mo-orange text-black'
                : 'bg-[#FFF8E7] text-black'
            }`}
          >
            {item.badge === 'moradPick' ? (
              <Star className="w-3 h-3 fill-current shrink-0" aria-hidden="true" />
            ) : item.isVip ? (
              <Sparkles className="w-3 h-3 fill-current shrink-0" aria-hidden="true" />
            ) : (
              <Flame className="w-3 h-3 shrink-0" aria-hidden="true" />
            )}
            <span>{badgeLabel}</span>
          </span>

          <span
            dir="ltr"
            className="font-mono text-xs font-black bg-mo-yellow text-black px-2.5 py-0.5 rounded-full border border-black shrink-0"
          >
            {item.price}
          </span>
        </div>

        {/* Body Row: Food Thumbnail + Name & Ingredients */}
        <div className="flex items-start gap-3">
          <div className="w-16 h-16 rounded-xl border-2 border-black bg-[#F3EBDC] overflow-hidden shrink-0">
            <img
              src={item.image || '/images/menu/margarita.webp'}
              alt={item.name}
              width="64"
              height="64"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="font-display uppercase text-lg leading-tight text-[#111111] truncate">
              {item.name}
            </h4>
            <p className="text-xs text-[#333333] leading-snug line-clamp-2 mt-0.5">
              {getLocalizedDesc(item)}
            </p>
          </div>
        </div>

        {/* 2-Column Price / MO CLUB Strip */}
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#FFF8E7] border border-black/15 px-3 py-1.5">
          <div className="text-center border-e border-black/15 pe-2">
            <span className="block text-[10px] font-mono font-bold uppercase text-[#333333]">
              {chatT.priceLabel}
            </span>
            <span dir="ltr" className="font-mono text-xs font-black text-[#111111]">
              {item.price}
            </span>
          </div>
          <div className="text-center">
            <span className="block text-[10px] font-mono font-bold uppercase text-[#333333]">
              {chatT.pointsLabel}
            </span>
            <span dir="ltr" className="font-mono text-xs font-black text-mo-orange">
              +{item.priceNum} pts
            </span>
          </div>
        </div>

        {/* Bottom 2 Side-by-Side CTAs */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-chat-view-item={item.id}
            onClick={() => {
              onFocusMenuItem?.(item.id);
              onClose();
            }}
            className="min-h-[44px] px-3 py-2 rounded-xl border-2 border-black bg-white hover:bg-mo-yellow text-black font-sans font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer active:scale-95"
          >
            <span>{chatT.viewOnMenu}</span>
            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            data-chat-add-item={item.id}
            onClick={() => {
              addToCart(item, 1);
              trackEvent('chat_card_add_to_cart', { item_id: item.id });
            }}
            className={`min-h-[44px] px-3 py-2 rounded-xl border-2 border-black font-sans font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer active:scale-95 ${
              qty > 0
                ? 'bg-mo-yellow text-black hover:bg-mo-orange'
                : 'bg-mo-orange text-black hover:bg-mo-yellow'
            }`}
          >
            {qty > 0 ? (
              <>
                <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {chatT.inTray} ({qty})
                </span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{chatT.addToTray}</span>
              </>
            )}
          </button>
        </div>
      </article>
    );
  };

  const renderBranchCard = (branch) => {
    const city = locationT.cities?.[branch.id] || branch.city;
    const sub = locationT.subs?.[branch.id] || branch.name;
    const isOpenNow = Boolean(branch.isOpen);

    return (
      <article
        key={branch.id}
        data-chat-branch-card={branch.id}
        className="rounded-2xl border-2 border-black bg-white shadow-[3px_3px_0px_#000] p-3 flex flex-col gap-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-black font-mono text-[11px] font-black uppercase ${
              isOpenNow ? 'bg-emerald-300 text-black' : 'bg-rose-200 text-black'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full border border-black ${
                isOpenNow ? 'bg-emerald-700' : 'bg-rose-600'
              }`}
              aria-hidden="true"
            />
            <span>{isOpenNow ? chatT.openNow : chatT.closedNow}</span>
          </span>

          <span className="inline-flex items-center gap-1 font-mono text-[11px] font-black uppercase text-[#111111]">
            <MapPin className="w-3.5 h-3.5 text-mo-orange shrink-0" aria-hidden="true" />
            <span>{city}</span>
          </span>
        </div>

        <div>
          <h4 className="font-display uppercase text-xl text-[#111111] leading-tight">
            MO PIZZA — {sub}
          </h4>
          <p className="inline-flex items-center gap-1.5 text-xs text-[#333333] font-medium mt-0.5">
            <Clock className="w-3.5 h-3.5 text-mo-orange shrink-0" aria-hidden="true" />
            <span dir="ltr">11:30 – 01:00 • 7j/7</span>
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#FFF8E7] border border-black/15 px-3 py-1.5">
          <div className="text-center border-e border-black/15 pe-2">
            <span className="block text-[10px] font-mono font-bold uppercase text-[#333333]">
              {chatT.phoneLabel}
            </span>
            <span dir="ltr" className="font-mono text-xs font-black text-[#111111]">
              {branch.phone}
            </span>
          </div>
          <div className="text-center">
            <span className="block text-[10px] font-mono font-bold uppercase text-[#333333]">
              {chatT.hoursLabel}
            </span>
            <span dir="ltr" className="font-mono text-xs font-black text-[#111111]">
              {branch.hours || '11:30 – 01:00'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <a
            href={branch.mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackEvent('chat_branch_directions', { branch: branch.id })}
            className="min-h-[44px] px-3 py-2 rounded-xl border-2 border-black bg-white hover:bg-mo-yellow text-black font-sans font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors active:scale-95"
          >
            <span>{chatT.directions}</span>
            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </a>

          <a
            href={`tel:${branch.phone.replace(/\s+/g, '')}`}
            onClick={() => {
              onSelectBranch?.(branch.id);
              trackEvent('chat_branch_call', { branch: branch.id });
            }}
            className="min-h-[44px] px-3 py-2 rounded-xl border-2 border-black bg-mo-orange hover:bg-mo-yellow text-black font-sans font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors active:scale-95"
          >
            <PhoneCall className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{chatT.callBranch}</span>
          </a>
        </div>
      </article>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[110] sm:pointer-events-none"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      {/* Mobile backdrop */}
      <div
        onClick={onClose}
        className="mo-backdrop-in fixed inset-0 bg-black/60 backdrop-blur-[2px] sm:hidden"
        aria-hidden="true"
      />

      <section
        role="dialog"
        aria-modal="true"
        aria-label={chatT.title}
        data-chat-drawer="true"
        className="mo-drawer-up pointer-events-auto fixed bottom-0 inset-x-0 h-[85dvh] sm:inset-auto sm:bottom-6 sm:end-6 sm:w-[420px] sm:h-[620px] sm:max-h-[82vh] bg-[#FFFDF5] border-3 border-black rounded-t-3xl sm:rounded-3xl shadow-[6px_6px_0px_#000] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="shrink-0 px-4 py-3 border-b-2 border-black bg-mo-yellow flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-mo-orange border-2 border-black overflow-hidden shrink-0">
              <img src="/logo.svg" alt="MO PIZZA" width="40" height="40" className="w-full h-full object-cover" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display uppercase text-2xl text-black leading-none truncate">
                {chatT.title}
              </h3>
              <span className="block font-mono text-[11px] font-black text-black/80 truncate">
                {chatT.subtitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleReset}
              aria-label={chatT.reset}
              title={chatT.reset}
              className="w-11 h-11 rounded-xl border-2 border-black bg-white hover:bg-mo-orange text-black flex items-center justify-center transition-colors cursor-pointer active:scale-95"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label={chatT.close}
              title={chatT.close}
              className="w-11 h-11 rounded-xl border-2 border-black bg-white hover:bg-mo-orange text-black flex items-center justify-center transition-colors cursor-pointer active:scale-95"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Messages Thread */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-4 space-y-3.5 bg-[#FFFDF5]">
          {messages.map((msg, idx) => {
            const isUser = msg.role === 'user';
            const isLastAssistant = !isUser && idx === messages.length - 1;
            return (
              <div
                key={msg.id}
                ref={isLastAssistant ? lastAssistantRef : undefined}
                className="space-y-2.5"
              >
                <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed border-2 border-black ${
                      isUser
                        ? 'bg-[#111111] text-[#FFFDF5] font-medium'
                        : 'bg-white text-[#111111] font-medium'
                    }`}
                  >
                    {msg.content}
                  </div>
                </div>

                {/* Rich Structured Cards inside chat */}
                {!isUser && Array.isArray(msg.items) && msg.items.length > 0 && (
                  <div className="space-y-2.5">{msg.items.map(renderFoodCard)}</div>
                )}

                {!isUser && Array.isArray(msg.branches) && msg.branches.length > 0 && (
                  <div className="space-y-2.5">{msg.branches.map(renderBranchCard)}</div>
                )}

                {!isUser && msg.showClubCta && (
                  <div className="rounded-2xl border-2 border-black bg-[#111111] text-[#FFFDF5] p-3.5 shadow-[3px_3px_0px_#ED732D] flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <Crown className="w-4 h-4 text-mo-yellow shrink-0" aria-hidden="true" />
                      <h4 className="font-display uppercase text-lg tracking-wide text-mo-yellow">
                        {chatT.clubCtaTitle}
                      </h4>
                    </div>
                    <p className="text-xs text-[#FFFDF5]/85 leading-snug">{chatT.clubCtaDesc}</p>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        document.getElementById('club')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="min-h-[44px] w-full rounded-xl bg-mo-orange hover:bg-mo-yellow text-black font-sans font-black text-xs uppercase tracking-wider border-2 border-black flex items-center justify-center gap-1.5 transition-colors cursor-pointer active:scale-95"
                    >
                      <span>{chatT.clubCtaBtn}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    </button>
                  </div>
                )}

                {/* Quick Follow-Up Prompts on Latest Message */}
                {isLastAssistant &&
                  !isLoading &&
                  Array.isArray(msg.quickReplies) &&
                  msg.quickReplies.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {msg.quickReplies.map((promptText) => (
                        <button
                          key={promptText}
                          type="button"
                          onClick={() => sendMessage(promptText)}
                          className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[#FFF8E7] hover:bg-mo-yellow text-[#111111] border-2 border-black font-sans font-bold text-xs transition-colors cursor-pointer active:scale-95 text-start"
                        >
                          {promptText}
                        </button>
                      ))}
                    </div>
                  )}
              </div>
            );
          })}

          {isLoading && (
            <div className="flex justify-start">
              <div className="rounded-2xl px-3.5 py-2.5 bg-white border-2 border-black text-xs font-mono font-bold text-[#333333]">
                {chatT.thinking}
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl px-3.5 py-2.5 bg-rose-100 border-2 border-black text-xs font-bold text-black"
            >
              {errorMsg}
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Live Cart Bridge inside Drawer */}
        {totalItems > 0 && (
          <div className="shrink-0 px-3.5 py-2 bg-mo-yellow border-t-2 border-black flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ShoppingBag className="w-4 h-4 text-black shrink-0" aria-hidden="true" />
              <span className="font-mono text-xs font-black text-black truncate" dir="ltr">
                {totalItems} • {totalPrice.toLocaleString()} DA
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenOrder?.();
              }}
              className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-black hover:bg-mo-orange text-mo-yellow hover:text-black font-sans font-black text-xs uppercase tracking-wider border-2 border-black transition-colors cursor-pointer shrink-0"
            >
              {chatT.orderNow}
            </button>
          </div>
        )}

        {/* Composer Input */}
        <form
          onSubmit={handleSubmit}
          className="shrink-0 p-3 border-t-2 border-black bg-[#FFF8E7] flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={600}
            placeholder={chatT.placeholder}
            aria-label={chatT.placeholder}
            className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl bg-white text-[#111111] placeholder:text-[#555555] border-2 border-black font-sans text-sm font-medium focus:outline-hidden focus:ring-2 focus:ring-mo-orange"
          />
          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            aria-label={chatT.send}
            className="w-11 h-11 rounded-xl bg-mo-orange hover:bg-mo-yellow disabled:opacity-50 disabled:cursor-not-allowed text-black border-2 border-black shadow-[2px_2px_0px_#000] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
          </button>
        </form>
      </section>
    </div>
  );
}
