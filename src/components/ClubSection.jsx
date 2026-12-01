import React, { useState, useEffect, useContext, useRef } from 'react';
import {
  QrCode,
  Gift,
  RefreshCw,
  Smartphone,
  Wallet,
  Crown,
  Check,
  X,
  ArrowUpRight,
  ArrowRight,
  ArrowLeft,
  Clock,
  Sparkles,
  UserPlus,
  Search,
  Plus,
  Minus,
  Download,
  Copy,
  ShoppingBag
} from 'lucide-react';
import { LangContext } from './App.jsx';
import { locales } from './locales.js';
import branchesInfo from '../data/branches_info.json';
import { copyTextToClipboard } from '../utils/clipboard.js';
import { trackEvent } from '../utils/analytics.js';
import { LOYALTY_CONFIG } from '../lib/loyaltyConfig';

const STORAGE_CLUB_CODE = 'mopizza_club_code';
const CLASSIC_GOAL = LOYALTY_CONFIG.classicRewardPts;
const VIP_GOAL = LOYALTY_CONFIG.vipRewardPts;
const WELCOME_BONUS = LOYALTY_CONFIG.welcomeBonusPts;

export const ClubSection = ({ preferredBranchId, onSelectBranch }) => {
  const lang = useContext(LangContext);
  const t = locales[lang] || locales.fr;
  const clubT = t.club;
  const locationT = t.locations || {};
  const isRtl = lang === 'ar';
  const numLocale = lang === 'fr' ? 'fr-FR' : 'en-US';
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [mode, setMode] = useState('join');
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [phone, setPhone] = useState('');
  const [lookupQuery, setLookupQuery] = useState('');

  const [member, setMember] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [googleWalletUrl, setGoogleWalletUrl] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isAppleModalOpen, setIsAppleModalOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [downloadedQr, setDownloadedQr] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [alreadyEnrolledNotice, setAlreadyEnrolledNotice] = useState(false);
  const [schemaPending, setSchemaPending] = useState(false);

  const copyTimeoutRef = useRef(null);
  const downloadTimeoutRef = useRef(null);

  useEffect(() => {
    return () => {
      clearTimeout(copyTimeoutRef.current);
      clearTimeout(downloadTimeoutRef.current);
    };
  }, []);

  const fetchMemberByQuery = async (query, silent = false) => {
    if (!query) return;
    if (silent) setIsRefreshing(true);
    else setIsLoading(true);
    setErrorMsg('');

    try {
      const res = await fetch(`/api/club/member?q=${encodeURIComponent(query)}`);
      const data = await res.json();
      if (!res.ok) {
        if (data.code === 'SCHEMA_NOT_READY') {
          setSchemaPending(true);
        }
        if (!silent) {
          setErrorMsg(data.error || 'Introuvable');
        }
        if (silent && data.code === 'MEMBER_NOT_FOUND') {
          localStorage.removeItem(STORAGE_CLUB_CODE);
        }
        return;
      }

      setSchemaPending(false);
      setMember(data.member);
      setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
      setGoogleWalletUrl(data.googleWalletUrl || null);
      localStorage.setItem(STORAGE_CLUB_CODE, data.member.member_code);
    } catch {
      if (!silent) {
        setErrorMsg('Erreur réseau. Réessayez dans un instant.');
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    try {
      const savedCode = localStorage.getItem(STORAGE_CLUB_CODE);
      if (savedCode) {
        fetchMemberByQuery(savedCode, true);
      }
    } catch {
      // Ignore storage read error
    }

    const onClubUpdated = (e) => {
      const nextCode = e?.detail?.code;
      if (nextCode) {
        fetchMemberByQuery(nextCode, true);
      }
    };
    const onStorage = (e) => {
      if (e.key === STORAGE_CLUB_CODE && e.newValue) {
        fetchMemberByQuery(e.newValue, true);
      }
    };

    window.addEventListener('mo-club-updated', onClubUpdated);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('mo-club-updated', onClubUpdated);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!member?.member_code) {
      setQrDataUrl('');
      return;
    }

    import('qrcode')
      .then((mod) => {
        const qrLib = typeof mod?.toDataURL === 'function' ? mod : mod?.default;
        if (typeof qrLib?.toDataURL !== 'function') {
          throw new Error('QRCode generator unavailable');
        }
        return qrLib.toDataURL(member.member_code, {
          width: 240,
          margin: 1,
          color: {
            dark: '#171411',
            light: '#FFFFFF'
          }
        });
      })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [member?.member_code]);

  useEffect(() => {
    if (!isAppleModalOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setIsAppleModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAppleModalOpen]);

  const combinedName = [firstName.trim(), lastName.trim()].filter(Boolean).join(' ');

  const handleEnroll = async (e) => {
    e.preventDefault();
    if (isLoading) return;
    setErrorMsg('');
    setAlreadyEnrolledNotice(false);
    setIsLoading(true);

    const fallbackBranch =
      preferredBranchId && branchesInfo.some((b) => b.id === preferredBranchId)
        ? preferredBranchId
        : undefined;

    try {
      const res = await fetch('/api/club/enroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lastName: lastName.trim(),
          firstName: firstName.trim(),
          fullName: combinedName,
          phone: phone.trim(),
          ...(fallbackBranch ? { branchId: fallbackBranch } : {})
        })
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === 'SCHEMA_NOT_READY') setSchemaPending(true);
        if (data.code === 'ALREADY_ENROLLED') setAlreadyEnrolledNotice(true);
        setErrorMsg(data.error || 'Inscription impossible.');
        return;
      }

      setSchemaPending(false);
      setMember(data.member);
      setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
      setGoogleWalletUrl(data.googleWalletUrl || null);
      localStorage.setItem(STORAGE_CLUB_CODE, data.member.member_code);
      trackEvent('club_enroll', {
        branch: data.member.preferred_branch,
        existing: Boolean(data.isExisting)
      });
    } catch {
      setErrorMsg('Erreur réseau. Réessayez.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLookup = async (e) => {
    e.preventDefault();
    if (!lookupQuery.trim() || isLoading) return;
    await fetchMemberByQuery(lookupQuery.trim(), false);
  };

  const handleSwitchMember = () => {
    setMember(null);
    setTransactions([]);
    setGoogleWalletUrl(null);
    setQrDataUrl('');
    setIsHistoryOpen(false);
    setCopiedCode(false);
    setDownloadedQr(false);
    setIsFormOpen(true);
    setErrorMsg('');
    try {
      localStorage.removeItem(STORAGE_CLUB_CODE);
    } catch {
      // Ignore storage error
    }
  };

  const handleCopyMemberCode = async () => {
    if (!member?.member_code) return;
    const ok = await copyTextToClipboard(member.member_code);
    if (!ok) return;
    clearTimeout(copyTimeoutRef.current);
    setCopiedCode(true);
    copyTimeoutRef.current = setTimeout(() => setCopiedCode(false), 2000);
    trackEvent('club_copy_code', { code: member.member_code });
  };

  const handleDownloadPass = () => {
    if (!member?.member_code || !qrDataUrl) return;
    const filename = `MO-CLUB-${member.member_code}.png`;

    const triggerDownload = (href) => {
      const link = document.createElement('a');
      link.href = href;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      clearTimeout(downloadTimeoutRef.current);
      setDownloadedQr(true);
      downloadTimeoutRef.current = setTimeout(() => setDownloadedQr(false), 2500);
      trackEvent('club_download_qr', { code: member.member_code });
    };

    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 900;
        canvas.height = 520;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          triggerDownload(qrDataUrl);
          return;
        }

        // Card ground
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, 900, 520);

        // Dark Espresso Header Bar
        ctx.fillStyle = '#15110D';
        ctx.fillRect(0, 0, 900, 108);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 34px Archivo, Inter, system-ui, sans-serif';
        ctx.fillText('MO CLUB', 44, 65);

        ctx.fillStyle = '#F4BC2E';
        ctx.textAlign = 'right';
        ctx.font = '700 28px monospace';
        ctx.fillText(`${displayPoints.toLocaleString(numLocale)} PTS`, 856, 65);

        // Left Identity Text
        ctx.textAlign = 'left';
        ctx.fillStyle = '#625B51';
        ctx.font = '700 18px monospace';
        ctx.fillText(clubT.cardProgram || 'OFFICIAL LOYALTY PASS', 44, 172);

        ctx.fillStyle = '#171411';
        ctx.font = '900 44px Archivo, Cairo, system-ui, sans-serif';
        ctx.fillText(String(member.full_name || '').slice(0, 24), 44, 236);

        ctx.fillStyle = '#B8440A';
        ctx.font = '700 26px monospace';
        ctx.fillText(member.member_code, 44, 290);

        ctx.fillStyle = '#625B51';
        ctx.font = '600 17px monospace';
        ctx.fillText('1 DA = 1 PT  •  ORAN · ALGER · BATNA · MOSTAGANEM', 44, 462);

        // Right Framed QR Code
        ctx.fillStyle = '#FBFAF7';
        ctx.strokeStyle = 'rgba(23, 20, 17, 0.14)';
        ctx.lineWidth = 2;
        ctx.fillRect(584, 152, 272, 272);
        ctx.strokeRect(584, 152, 272, 272);
        ctx.drawImage(img, 606, 174, 228, 228);

        triggerDownload(canvas.toDataURL('image/png'));
      } catch {
        triggerDownload(qrDataUrl);
      }
    };
    img.onerror = () => triggerDownload(qrDataUrl);
    img.src = qrDataUrl;
  };

  const handleOrderAndEarn = () => {
    trackEvent('club_order_earn_click', { code: member?.member_code });
    (document.getElementById('carte') || document.getElementById('menu'))?.scrollIntoView({
      behavior: 'smooth'
    });
  };

  const formatTxTitle = (tx) => {
    if (tx?.tx_type === 'welcome') {
      return clubT.txTypes?.welcome || tx.note || 'Bonus de bienvenue';
    }
    return tx?.note || clubT.txTypes?.[tx?.tx_type] || tx?.tx_type;
  };

  const getBranchLabel = (id) => {
    const city = locationT.cities?.[id] || id;
    const sub = locationT.subs?.[id];
    return sub ? `${city} (${sub})` : city;
  };

  const displayMemberName = member?.full_name || combinedName || 'Amine Benali';
  const displayMemberCode = member?.member_code || 'MO-20260001';
  const displayPoints = member ? member.points_balance : WELCOME_BONUS;
  const progressClassicPct = Math.min(100, Math.round((displayPoints / CLASSIC_GOAL) * 100));
  const progressVipPct = Math.min(100, Math.round((displayPoints / VIP_GOAL) * 100));
  const classicRemaining = Math.max(0, CLASSIC_GOAL - displayPoints);
  const vipRemaining = Math.max(0, VIP_GOAL - displayPoints);

  const openAuthPanel = (targetMode) => {
    setMode(targetMode);
    setErrorMsg('');
    setAlreadyEnrolledNotice(false);
    setIsFormOpen(true);
  };

  return (
    <section
      id="club"
      data-club-section="true"
      className="scroll-mt-[76px] py-16 md:py-24 px-4 sm:px-6 lg:px-8 mo-check-orange text-white relative overflow-hidden"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <div className="max-w-7xl mx-auto relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
        {/* Left Column: Editorial Pitch, Inline Join/Lookup OR Active Pass Actions */}
        <div className={`lg:col-span-6 ${member ? 'order-2 lg:order-1' : ''}`}>
          {!member && !isFormOpen ? (
            <div data-club-editorial-pitch="true" className="space-y-6">
              <h2
                className={`text-4xl sm:text-5xl lg:text-[3.5rem] font-black uppercase text-white whitespace-pre-line ${
                  isRtl ? 'leading-[1.16] tracking-normal' : 'leading-[0.94] tracking-[-0.03em]'
                }`}
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {clubT.editorialHeadline || 'PLUS VOUS COMMANDEZ,\nPLUS VOUS GAGNEZ'}
              </h2>

              <p className="text-base sm:text-[17px] text-white max-w-lg leading-relaxed">
                {clubT.subtitle}
              </p>

              <ul className="space-y-3">
                {(clubT.bullets || []).map((bullet) => (
                  <li key={bullet} className="flex items-start gap-3 text-base sm:text-[17px] text-white">
                    <span className="w-5 h-5 mt-1 rounded-full bg-[#15110D]/25 text-white flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                    <span className="leading-snug font-medium">{bullet}</span>
                  </li>
                ))}
              </ul>

              <div className="pt-2 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  data-club-open-join="true"
                  onClick={() => openAuthPanel('join')}
                  className="min-h-[48px] px-7 py-3.5 rounded-[4px] bg-white hover:bg-[#FBFAF7] text-[#171411] font-sans font-bold text-sm uppercase tracking-[0.08em] inline-flex items-center gap-2 transition-all hover:-translate-y-0.5 cursor-pointer shadow-[0_14px_32px_rgba(40,12,2,0.28)]"
                >
                  <span>{clubT.openJoinBtn || "S'inscrire gratuitement"}</span>
                  <ArrowIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  data-club-open-lookup="true"
                  onClick={() => openAuthPanel('lookup')}
                  className="min-h-[44px] px-2 text-sm font-bold uppercase tracking-[0.08em] text-white hover:text-[#FBFAF7] underline underline-offset-4 transition-colors cursor-pointer"
                >
                  {clubT.openLookupBtn || clubT.tabLookup}
                </button>
              </div>
            </div>
          ) : !member ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2
                  className="text-3xl sm:text-4xl font-black uppercase tracking-[-0.03em] text-white"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {clubT.title}
                </h2>
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="min-h-[44px] px-3 text-[13px] font-bold uppercase tracking-wider text-white hover:text-[#171411] underline underline-offset-4 cursor-pointer"
                >
                  {clubT.backToOverview || 'Retour'}
                </button>
              </div>

              {schemaPending && (
                <div
                  role="status"
                  className="rounded-xl border border-white/30 bg-[#15110D]/80 px-4 py-3 text-[13px] font-mono text-[#F4BC2E]"
                >
                  <strong className="block uppercase font-bold mb-1">{clubT.schemaNoticeTitle}</strong>
                  <span>{clubT.schemaNoticeDesc}</span>
                </div>
              )}

              <div className="bg-white text-[#171411] rounded-2xl border border-[#171411]/12 p-5 sm:p-6 shadow-[0_24px_60px_rgba(80,25,5,0.28)]">
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F1EEE7] rounded-lg mb-5">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('join');
                      setErrorMsg('');
                      setAlreadyEnrolledNotice(false);
                    }}
                    className={`min-h-[44px] px-3 py-2 rounded-[4px] font-sans font-bold text-[13px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      mode === 'join'
                        ? 'bg-[#171411] text-white'
                        : 'text-[#3C372F] hover:text-[#171411]'
                    }`}
                  >
                    <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{clubT.tabJoin}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('lookup');
                      setErrorMsg('');
                      setAlreadyEnrolledNotice(false);
                    }}
                    className={`min-h-[44px] px-3 py-2 rounded-[4px] font-sans font-bold text-[13px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      mode === 'lookup'
                        ? 'bg-[#171411] text-white'
                        : 'text-[#3C372F] hover:text-[#171411]'
                    }`}
                  >
                    <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{clubT.tabLookup}</span>
                  </button>
                </div>

                {mode === 'join' ? (
                  <form onSubmit={handleEnroll} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label
                          htmlFor="club-lastname"
                          className="block text-[13px] font-semibold uppercase tracking-wider text-[#3C372F] mb-1.5"
                        >
                          {clubT.lastNameLabel || 'Nom'}
                        </label>
                        <input
                          id="club-lastname"
                          type="text"
                          required
                          minLength={1}
                          maxLength={30}
                          autoComplete="family-name"
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          placeholder={clubT.lastNamePlaceholder || 'Ex : Benali'}
                          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border border-[#171411]/16 font-sans text-base font-medium focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="club-firstname"
                          className="block text-[13px] font-semibold uppercase tracking-wider text-[#3C372F] mb-1.5"
                        >
                          {clubT.firstNameLabel || 'Prénom'}
                        </label>
                        <input
                          id="club-firstname"
                          type="text"
                          required
                          minLength={1}
                          maxLength={30}
                          autoComplete="given-name"
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          placeholder={clubT.firstNamePlaceholder || 'Ex : Amine'}
                          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border border-[#171411]/16 font-sans text-base font-medium focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="club-phone"
                        className="block text-[13px] font-semibold uppercase tracking-wider text-[#3C372F] mb-1.5"
                      >
                        {clubT.phoneLabel || 'Numéro'}
                      </label>
                      <input
                        id="club-phone"
                        type="tel"
                        required
                        dir="ltr"
                        autoComplete="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder={clubT.phonePlaceholder}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border border-[#171411]/16 font-mono text-base font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
                      />
                    </div>

                    {errorMsg && (
                      <div
                        role="alert"
                        className="rounded-lg bg-rose-50 border border-rose-300 px-3.5 py-2.5 text-sm font-semibold text-rose-900 space-y-2"
                      >
                        <p>{errorMsg}</p>
                        {alreadyEnrolledNotice && (
                          <button
                            type="button"
                            onClick={() => openAuthPanel('lookup')}
                            className="min-h-[44px] px-3 py-1.5 rounded-[4px] bg-[#171411] text-white font-sans text-[13px] font-bold uppercase cursor-pointer"
                          >
                            {clubT.tabLookup}
                          </button>
                        )}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isLoading}
                      data-club-submit="true"
                      className="w-full min-h-[48px] px-5 py-3 rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] disabled:opacity-60 text-white font-sans font-bold text-sm uppercase tracking-[0.08em] transition-colors cursor-pointer flex items-center justify-center gap-2"
                    >
                      <Gift className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{isLoading ? clubT.submitting : clubT.submitJoin}</span>
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleLookup} className="space-y-4">
                    <div>
                      <label
                        htmlFor="club-lookup"
                        className="block text-[13px] font-semibold uppercase tracking-wider text-[#3C372F] mb-1.5"
                      >
                        {clubT.tabLookup}
                      </label>
                      <input
                        id="club-lookup"
                        type="text"
                        required
                        dir="ltr"
                        value={lookupQuery}
                        onChange={(e) => setLookupQuery(e.target.value)}
                        placeholder={clubT.lookupPlaceholder}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border border-[#171411]/16 font-mono text-base font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
                      />
                    </div>

                    {errorMsg && (
                      <div
                        role="alert"
                        className="rounded-lg bg-rose-50 border border-rose-300 px-3.5 py-2.5 text-sm font-semibold text-rose-900"
                      >
                        {errorMsg}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full min-h-[48px] px-5 py-3 rounded-[4px] bg-[#171411] hover:bg-[#C4490B] disabled:opacity-60 text-white font-sans font-bold text-sm uppercase tracking-[0.08em] transition-colors cursor-pointer flex items-center justify-center gap-2"
                    >
                      <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{isLoading ? clubT.submitting : clubT.submitLookup}</span>
                    </button>
                  </form>
                )}
              </div>
            </div>
          ) : (
            /* Step 1 (Save Pass First) -> Step 2 (Order & Earn) */
            <div
              data-club-actions-card="true"
              className="bg-white text-[#171411] rounded-2xl border border-[#171411]/12 p-5 sm:p-6 shadow-[0_24px_60px_rgba(80,25,5,0.28)] space-y-5"
            >
              {/* Compact Active Status + Headline */}
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono text-xs font-bold uppercase tracking-wider">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" aria-hidden="true" />
                  <span>
                    {classicRemaining === 0
                      ? clubT.rewardReadyBadge || clubT.unlockedLabel
                      : clubT.activeBadge || 'Pass active'}
                  </span>
                </span>

                <h2
                  className="text-2xl sm:text-3xl font-black uppercase tracking-[-0.02em] text-[#171411] leading-tight pt-0.5"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {clubT.activeHeadline || 'Enregistrez votre carte'}
                </h2>
              </div>

              {/* STEP 1 (PRIMARY): Save to Google Wallet / Apple Wallet / QR First */}
              <div className="space-y-2.5">
                <span className="block text-xs font-extrabold uppercase tracking-[0.1em] text-[#625B51]">
                  {clubT.step1Label || '1 · Gardez votre carte sur votre téléphone'}
                </span>

                {googleWalletUrl ? (
                  <>
                    <a
                      href={googleWalletUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-google-wallet-link="true"
                      onClick={() => trackEvent('club_google_wallet_click', { code: member.member_code })}
                      className="w-full min-h-[48px] px-4 py-3 rounded-[4px] bg-[#15110D] hover:bg-[#3C372F] text-white font-sans font-bold text-sm uppercase tracking-[0.06em] flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
                    >
                      <Wallet className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{clubT.googleWalletBtn}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    </a>

                    <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
                      <button
                        type="button"
                        data-apple-wallet-trigger="true"
                        onClick={() => {
                          setIsAppleModalOpen(true);
                          trackEvent('club_apple_preview_click', { code: member.member_code });
                        }}
                        className="min-h-[46px] px-2 sm:px-3 py-2.5 rounded-[4px] bg-[#FBFAF7] hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/16 font-sans font-bold text-xs sm:text-[13px] uppercase tracking-[0.02em] sm:tracking-wider flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                      >
                        <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{clubT.appleWalletShort || 'Apple Wallet'}</span>
                      </button>

                      <button
                        type="button"
                        data-club-download-qr="true"
                        onClick={handleDownloadPass}
                        disabled={!qrDataUrl}
                        className="min-h-[46px] px-2 sm:px-3 py-2.5 rounded-[4px] bg-[#FBFAF7] hover:bg-[#F1EEE7] disabled:opacity-50 text-[#171411] border border-[#171411]/16 font-sans font-bold text-xs sm:text-[13px] uppercase tracking-[0.02em] sm:tracking-wider flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                      >
                        {downloadedQr ? (
                          <Check className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                        ) : (
                          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          {downloadedQr
                            ? clubT.downloadedQr || 'QR saved!'
                            : clubT.downloadQrBtn || 'Save QR'}
                        </span>
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      data-club-download-qr="true"
                      onClick={handleDownloadPass}
                      disabled={!qrDataUrl}
                      className="w-full min-h-[48px] px-4 py-3 rounded-[4px] bg-[#15110D] hover:bg-[#C4490B] disabled:opacity-50 text-white font-sans font-bold text-sm uppercase tracking-[0.06em] flex items-center justify-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
                    >
                      {downloadedQr ? (
                        <Check className="w-4 h-4 text-[#F4BC2E] shrink-0" aria-hidden="true" />
                      ) : (
                        <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {downloadedQr
                          ? clubT.downloadedQr || 'QR saved!'
                          : clubT.downloadQrBtn || 'Save QR'}
                      </span>
                    </button>

                    <button
                      type="button"
                      data-apple-wallet-trigger="true"
                      onClick={() => {
                        setIsAppleModalOpen(true);
                        trackEvent('club_apple_preview_click', { code: member.member_code });
                      }}
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-[4px] bg-[#FBFAF7] hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/16 font-sans font-bold text-[13px] uppercase tracking-wider flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
                    >
                      <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{clubT.appleWalletShort || 'Apple Wallet'}</span>
                    </button>
                  </>
                )}
              </div>

              {/* STEP 2 (SECONDARY): Then Order & Earn Points */}
              <div className="pt-4 border-t border-[#171411]/10 space-y-3">
                <div className="space-y-1">
                  <span className="block text-xs font-extrabold uppercase tracking-[0.1em] text-[#625B51]">
                    {clubT.step2Label || '2 · Commandez et cumulez'}
                  </span>
                  <p className="text-sm text-[#4F483F] leading-snug">
                    {clubT.earnSummary ||
                      '1 DA = 1 pt en caisse ou en ligne · Pizza offerte dès 8 000 pts (Classique) ou 14 000 pts (VIP).'}
                  </p>
                </div>

                <button
                  type="button"
                  data-club-order-cta="true"
                  onClick={handleOrderAndEarn}
                  className="w-full min-h-[48px] px-5 py-3 rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] text-white font-sans font-bold text-sm uppercase tracking-[0.08em] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{clubT.orderEarnCta || 'Order & earn points'}</span>
                  <ArrowIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </div>

              {/* Progressive Disclosure Activity Accordion */}
              <div>
                <button
                  type="button"
                  data-club-history-toggle="true"
                  onClick={() => setIsHistoryOpen((v) => !v)}
                  className="min-h-[44px] w-full flex items-center justify-between px-3.5 py-2 rounded-lg bg-[#FBFAF7] border border-[#171411]/12 hover:border-[#171411]/25 font-sans text-[13px] font-bold uppercase text-[#171411] cursor-pointer transition-colors"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#B8440A]" aria-hidden="true" />
                    {clubT.recentActivity} ({transactions.length})
                  </span>
                  {isHistoryOpen ? (
                    <Minus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                </button>

                {isHistoryOpen && (
                  <div className="mt-2 rounded-xl border border-[#171411]/12 bg-white divide-y divide-[#171411]/8 max-h-48 overflow-y-auto px-3.5">
                    {transactions.length === 0 ? (
                      <p className="py-3 text-sm text-[#3C372F]">{clubT.noActivity}</p>
                    ) : (
                      transactions.map((tx) => (
                        <div key={tx.id} className="py-2.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <span className="font-sans text-sm font-semibold text-[#171411] block truncate">
                              {formatTxTitle(tx)}
                            </span>
                            <span className="font-mono text-xs text-[#625B51]">
                              {getBranchLabel(tx.branch_id)}
                            </span>
                          </div>
                          <span
                            dir="ltr"
                            className={`font-mono text-sm font-bold shrink-0 ${
                              tx.points_delta >= 0 ? 'text-emerald-700' : 'text-[#B8440A]'
                            }`}
                          >
                            {tx.points_delta >= 0
                              ? `+${tx.points_delta.toLocaleString(numLocale)}`
                              : tx.points_delta.toLocaleString(numLocale)}{' '}
                            pts
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Official Digital Loyalty Pass */}
        <div
          className={`lg:col-span-6 flex items-center justify-center relative ${
            member ? 'order-1 lg:order-2' : 'pt-8 pb-4'
          }`}
        >
          {/* Decorative Tilted Charcoal Card Peeking Cleanly Above-Start */}
          {!member && (
            <div
              aria-hidden="true"
              className="hidden sm:flex items-start justify-between w-[248px] h-[128px] rounded-2xl bg-[#15110D] text-white px-5 py-4 -rotate-4 absolute top-0 start-4 lg:start-6 shadow-[0_24px_50px_rgba(40,12,2,0.40)]"
            >
              <span className="text-xs font-extrabold tracking-wider uppercase text-[#F4BC2E]">
                MO CLUB
              </span>
              <span className="font-mono text-xs font-bold text-white" dir="ltr">
                +{WELCOME_BONUS} PTS
              </span>
            </div>
          )}

          {/* Primary Clean White Digital Wallet Pass Card */}
          <div
            data-club-pass-card="true"
            className="relative z-10 w-full max-w-md rounded-2xl bg-white text-[#171411] border border-white/20 shadow-[0_28px_64px_rgba(65,18,4,0.36)] overflow-hidden"
          >
            {/* Pass Top Strip */}
            <div className="px-5 py-4 border-b border-[#171411]/10 flex items-center justify-between gap-3 bg-[#FBFAF7]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#ED732D] overflow-hidden shrink-0">
                  <img
                    src="/logo.svg"
                    alt="MO PIZZA"
                    width="36"
                    height="36"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div>
                  <span
                    className="text-lg font-black uppercase text-[#171411] leading-none block"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    MO CLUB
                  </span>
                  <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#625B51]">
                    {clubT.cardProgram}
                  </span>
                </div>
              </div>

              <span
                className="px-3 py-1 rounded-full bg-[#F1EEE7] text-[#B8440A] font-mono text-[13px] font-bold"
                dir="ltr"
              >
                {displayPoints.toLocaleString(numLocale)} PTS
              </span>
            </div>

            {/* Pass Body */}
            <div className="p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0 flex-1 space-y-2.5">
                  <div>
                    <span className="block font-mono text-xs uppercase tracking-wider text-[#625B51] font-semibold">
                      {member ? clubT.pointsUnit : clubT.previewBadge}
                    </span>
                    <div
                      className="text-4xl font-black text-[#171411] leading-none mt-1 tabular-nums"
                      style={{ fontFamily: 'var(--font-display)' }}
                      dir="ltr"
                    >
                      {displayPoints.toLocaleString(numLocale)}
                    </div>
                  </div>

                  <div>
                    <span className="block font-sans text-base font-bold text-[#171411] truncate">
                      {displayMemberName}
                    </span>
                    <div className="flex flex-wrap items-center gap-2 mt-0.5">
                      <span className="font-mono text-sm font-semibold text-[#B8440A]" dir="ltr">
                        {displayMemberCode}
                      </span>
                      {member && (
                        <button
                          type="button"
                          data-club-copy-code="true"
                          onClick={handleCopyMemberCode}
                          className="min-h-[44px] px-2.5 py-1 rounded-[4px] bg-[#FBFAF7] hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/14 font-sans text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          {copiedCode ? (
                            <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 text-[#B8440A] shrink-0" aria-hidden="true" />
                          )}
                          <span>
                            {copiedCode ? clubT.copiedCode || 'Copied!' : clubT.copyCodeBtn || 'Copy ID'}
                          </span>
                        </button>
                      )}
                    </div>
                    {member && (
                      <span className="block font-mono text-xs text-[#625B51] mt-0.5">
                        {clubT.visitsLabel}: {member.visits_count}
                      </span>
                    )}
                  </div>
                </div>

                {/* Scannable QR Box */}
                <div className="flex flex-col items-center shrink-0">
                  <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-xl bg-[#FBFAF7] border border-[#171411]/12 p-2.5 flex items-center justify-center">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt={`QR ${member.member_code}`}
                        width="120"
                        height="120"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-center text-[#171411]">
                        <QrCode className="w-12 h-12 text-[#171411]" aria-hidden="true" />
                        <span className="font-mono text-xs font-bold uppercase mt-1 leading-tight">
                          {displayMemberCode}
                        </span>
                      </div>
                    )}
                  </div>
                  {qrDataUrl && (
                    <span className="mt-1.5 text-xs font-mono font-semibold text-[#625B51] text-center">
                      {clubT.scanAtCounter || 'Scan at counter'}
                    </span>
                  )}
                </div>
              </div>

              {/* Dual Reward Progress Bars */}
              <div className="space-y-3 pt-4 border-t border-[#171411]/10">
                <div>
                  <div className="flex items-center justify-between text-sm font-semibold mb-1.5">
                    <span className="text-[#171411] inline-flex items-center gap-1.5">
                      <Gift className="w-3.5 h-3.5 text-[#B8440A] shrink-0" aria-hidden="true" />
                      <span>{clubT.nextRewardClassic}</span>
                    </span>
                    <span dir="ltr" className="font-mono text-[#625B51] tabular-nums">
                      {classicRemaining === 0
                        ? clubT.unlockedLabel
                        : `${displayPoints.toLocaleString(numLocale)} / ${CLASSIC_GOAL.toLocaleString(numLocale)}`}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F1EEE7] overflow-hidden">
                    <div
                      className="h-full bg-[#C4490B] rounded-full transition-all duration-300"
                      style={{ width: `${progressClassicPct}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-sm font-semibold mb-1.5">
                    <span className="text-[#3C372F] inline-flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5 text-[#B8440A] shrink-0" aria-hidden="true" />
                      <span>{clubT.nextRewardVip}</span>
                    </span>
                    <span dir="ltr" className="font-mono text-[#625B51] tabular-nums">
                      {vipRemaining === 0
                        ? clubT.unlockedLabel
                        : `${Math.min(displayPoints, VIP_GOAL).toLocaleString(numLocale)} / ${VIP_GOAL.toLocaleString(numLocale)}`}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F1EEE7] overflow-hidden">
                    <div
                      className="h-full bg-[#171411] rounded-full transition-all duration-300"
                      style={{ width: `${progressVipPct}%` }}
                    />
                  </div>
                </div>
              </div>

              {member ? (
                <div className="pt-3 border-t border-[#171411]/10 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => fetchMemberByQuery(member.member_code, true)}
                    disabled={isRefreshing}
                    className="min-h-[44px] px-2 text-[13px] font-semibold text-[#4F483F] hover:text-[#171411] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{clubT.refreshBtn}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSwitchMember}
                    className="min-h-[44px] px-2 text-[13px] font-semibold text-[#4F483F] hover:text-[#171411] underline underline-offset-4 cursor-pointer transition-colors"
                  >
                    {clubT.switchAccount}
                  </button>
                </div>
              ) : (
                <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm text-[#4F483F]">
                  <span>{clubT.previewNote}</span>
                  <button
                    type="button"
                    data-apple-wallet-trigger="true"
                    onClick={() => setIsAppleModalOpen(true)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 text-[#171411] hover:text-[#B8440A] font-sans font-bold underline underline-offset-4 cursor-pointer shrink-0 self-start sm:self-auto"
                  >
                    <Smartphone className="w-4 h-4" aria-hidden="true" />
                    <span>{clubT.appleWalletBtn}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Apple Wallet Showcase Modal */}
      {isAppleModalOpen && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center p-4"
          dir={isRtl ? 'rtl' : 'ltr'}
        >
          <div
            onClick={() => setIsAppleModalOpen(false)}
            className="mo-backdrop-in fixed inset-0 bg-[#15110D]/80 backdrop-blur-sm cursor-pointer"
            aria-hidden="true"
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="apple-wallet-title"
            data-apple-wallet-modal="true"
            className="mo-modal-up relative z-10 w-full max-w-sm bg-[#FBFAF7] text-[#171411] border border-[#171411]/12 rounded-2xl p-5 shadow-[0_24px_60px_rgba(23,20,17,0.28)] space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="apple-wallet-title"
                  className="text-xl font-black uppercase text-[#171411] leading-tight"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {clubT.appleModalTitle}
                </h3>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F1EEE7] text-[#B8440A] font-mono text-xs font-bold uppercase mt-1.5">
                  <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{clubT.appleModalBadge}</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsAppleModalOpen(false)}
                aria-label={clubT.appleModalClose}
                className="w-11 h-11 rounded-[4px] bg-white hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/15 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-2xl bg-[#15110D] text-[#FBFAF7] overflow-hidden shadow-[0_14px_32px_rgba(23,20,17,0.25)]">
              <div className="px-4 py-3 bg-[#C4490B] text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <img
                    src="/logo.svg"
                    alt="MO PIZZA"
                    width="28"
                    height="28"
                    className="w-7 h-7 rounded-md bg-white/10 object-cover"
                  />
                  <span
                    className="uppercase text-lg font-black leading-none"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    MO CLUB
                  </span>
                </div>
                <div className="text-end leading-none">
                  <span className="block font-mono text-xs uppercase opacity-85">POINTS</span>
                  <span className="font-mono text-base font-bold" dir="ltr">
                    {displayPoints.toLocaleString(numLocale)}
                  </span>
                </div>
              </div>

              <div className="p-4 space-y-4">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <span className="block font-mono text-xs uppercase text-[#F4BC2E]">
                      {clubT.appleMemberLabel || 'MEMBRE'}
                    </span>
                    <span className="font-sans font-bold truncate block">{displayMemberName}</span>
                  </div>
                  <div className="text-end">
                    <span className="block font-mono text-xs uppercase text-[#F4BC2E]">
                      {clubT.appleNextRewardLabel || 'PROCHAIN CADEAU'}
                    </span>
                    <span className="font-mono font-bold" dir="ltr">
                      {vipRemaining === 0
                        ? clubT.unlockedLabel
                        : classicRemaining === 0
                        ? `${VIP_GOAL.toLocaleString(numLocale)} pts`
                        : `${CLASSIC_GOAL.toLocaleString(numLocale)} pts`}
                    </span>
                  </div>
                </div>

                <div className="bg-white rounded-xl p-3 flex flex-col items-center justify-center">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={displayMemberCode}
                      width="124"
                      height="124"
                      className="w-28 h-28 object-contain"
                    />
                  ) : (
                    <QrCode className="w-24 h-24 text-[#171411]" aria-hidden="true" />
                  )}
                  <span className="font-mono text-sm font-bold text-[#171411] mt-1" dir="ltr">
                    {displayMemberCode}
                  </span>
                </div>
              </div>
            </div>

            <p className="text-sm text-[#3C372F] leading-relaxed">{clubT.appleModalDesc}</p>

            {member && qrDataUrl && (
              <button
                type="button"
                data-apple-modal-download-qr="true"
                onClick={handleDownloadPass}
                className="w-full min-h-[46px] rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] text-white font-sans font-bold text-[13px] uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                {downloadedQr ? (
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {downloadedQr
                    ? clubT.downloadedQr || 'QR saved!'
                    : clubT.downloadQrBtn || 'Save QR'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsAppleModalOpen(false)}
              className="w-full min-h-[44px] rounded-[4px] bg-[#171411] hover:bg-[#3C372F] text-white font-sans font-bold text-[13px] uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{clubT.appleModalClose}</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
