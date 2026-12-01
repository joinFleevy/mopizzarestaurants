import React, { useState, useEffect, useContext } from 'react';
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
  Clock,
  Sparkles,
  UserPlus,
  Search
} from 'lucide-react';
import { LangContext } from './App.jsx';
import { locales } from './locales.js';
import branchesInfo from '../data/branches_info.json';
import { trackEvent } from '../utils/analytics.js';

const STORAGE_CLUB_CODE = 'mopizza_club_code';
const CLASSIC_GOAL = 2000;
const VIP_GOAL = 3500;

export const ClubSection = ({ preferredBranchId, onSelectBranch }) => {
  const lang = useContext(LangContext);
  const t = locales[lang] || locales.fr;
  const clubT = t.club;
  const locationT = t.locations || {};
  const isRtl = lang === 'ar';

  const [mode, setMode] = useState('join');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [branchId, setBranchId] = useState(preferredBranchId || 'oran');
  const [lookupQuery, setLookupQuery] = useState('');

  const [member, setMember] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [googleWalletUrl, setGoogleWalletUrl] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isAppleModalOpen, setIsAppleModalOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [schemaPending, setSchemaPending] = useState(false);

  useEffect(() => {
    if (preferredBranchId && branchesInfo.some((b) => b.id === preferredBranchId)) {
      setBranchId(preferredBranchId);
    }
  }, [preferredBranchId]);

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
  }, []);

  // Lazily render scannable QR code data URI only when member exists
  useEffect(() => {
    let cancelled = false;
    if (!member?.member_code) {
      setQrDataUrl('');
      return;
    }

    import('qrcode')
      .then((QRCode) =>
        QRCode.toDataURL(member.member_code, {
          width: 240,
          margin: 1,
          color: {
            dark: '#111111',
            light: '#FFFDF5'
          }
        })
      )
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

  const handleEnroll = async (e) => {
    e.preventDefault();
    if (isLoading) return;
    setErrorMsg('');
    setIsLoading(true);

    try {
      const res = await fetch('/api/club/enroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          branchId
        })
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === 'SCHEMA_NOT_READY') {
          setSchemaPending(true);
        }
        setErrorMsg(data.error || 'Inscription impossible.');
        return;
      }

      setSchemaPending(false);
      setMember(data.member);
      setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
      setGoogleWalletUrl(data.googleWalletUrl || null);
      localStorage.setItem(STORAGE_CLUB_CODE, data.member.member_code);
      onSelectBranch?.(data.member.preferred_branch);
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
    setErrorMsg('');
    try {
      localStorage.removeItem(STORAGE_CLUB_CODE);
    } catch {
      // Ignore storage error
    }
  };

  const getBranchLabel = (id) => {
    const city = locationT.cities?.[id] || id;
    const sub = locationT.subs?.[id];
    return sub ? `${city} (${sub})` : city;
  };

  const displayMemberName = member?.full_name || fullName.trim() || 'VOTRE NOM ICI';
  const displayMemberCode = member?.member_code || 'MO-XXXXXX';
  const displayPoints = member ? member.points_balance : 150;
  const progressClassicPct = Math.min(100, Math.round((displayPoints / CLASSIC_GOAL) * 100));
  const progressVipPct = Math.min(100, Math.round((displayPoints / VIP_GOAL) * 100));
  const classicRemaining = Math.max(0, CLASSIC_GOAL - displayPoints);

  return (
    <section
      id="club"
      data-club-section="true"
      className="scroll-mt-[76px] sm:scroll-mt-[84px] py-20 md:py-28 px-4 sm:px-6 md:px-12 bg-[#111111] text-[#FFFDF5] border-b-3 border-black relative overflow-hidden"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <div className="max-w-7xl mx-auto relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Left Column: Offer & Enrollment Form */}
        <div className="lg:col-span-6">
          <h2 className="text-6xl sm:text-7xl lg:text-[5.5rem] font-display uppercase tracking-tight leading-[0.9] text-[#FFFDF5] mb-3">
            {clubT.title}
          </h2>
          <p className="text-sm sm:text-base font-medium text-[#FFFDF5]/85 max-w-xl leading-relaxed">
            {clubT.subtitle}
          </p>

          {/* Compact Flat Perks Strip */}
          <div className="my-6 py-4 border-y border-white/20 grid grid-cols-3 gap-3 sm:gap-5">
            {clubT.perks.map((perk, idx) => (
              <div
                key={perk.value}
                className={idx > 0 ? 'border-s border-white/20 ps-3 sm:ps-5' : ''}
              >
                <div className="font-display text-xl sm:text-2xl uppercase text-mo-yellow leading-none" dir="ltr">
                  {perk.value}
                </div>
                <div className="text-xs text-[#FFFDF5]/80 font-medium mt-1 leading-snug">
                  {perk.label}
                </div>
              </div>
            ))}
          </div>

          {schemaPending && (
            <div
              role="status"
              className="mb-5 rounded-2xl border-2 border-mo-yellow bg-mo-yellow/15 px-4 py-3 text-xs font-mono text-mo-yellow"
            >
              <strong className="block uppercase font-black mb-1">{clubT.schemaNoticeTitle}</strong>
              <span>{clubT.schemaNoticeDesc}</span>
            </div>
          )}

          {/* Mode Toggle & Form Box (hidden only if member active, or quick switch) */}
          {!member ? (
            <div className="bg-[#FFFDF5] text-[#111111] border-3 border-black rounded-3xl p-5 sm:p-6 shadow-[6px_6px_0px_#ED732D]">
              <div className="grid grid-cols-2 gap-2 p-1 bg-[#FFF8E7] border-2 border-black rounded-2xl mb-5">
                <button
                  type="button"
                  onClick={() => {
                    setMode('join');
                    setErrorMsg('');
                  }}
                  className={`min-h-[44px] px-3 py-2 rounded-xl font-sans font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    mode === 'join'
                      ? 'bg-mo-orange text-black border-2 border-black'
                      : 'text-[#111111]/75 hover:text-black border-2 border-transparent'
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
                  }}
                  className={`min-h-[44px] px-3 py-2 rounded-xl font-sans font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    mode === 'lookup'
                      ? 'bg-mo-orange text-black border-2 border-black'
                      : 'text-[#111111]/75 hover:text-black border-2 border-transparent'
                  }`}
                >
                  <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{clubT.tabLookup}</span>
                </button>
              </div>

              {mode === 'join' ? (
                <form onSubmit={handleEnroll} className="space-y-4">
                  <div>
                    <label
                      htmlFor="club-fullname"
                      className="block text-xs font-mono font-black uppercase tracking-wider text-[#111111] mb-1.5"
                    >
                      {clubT.fullNameLabel}
                    </label>
                    <input
                      id="club-fullname"
                      type="text"
                      required
                      minLength={2}
                      maxLength={60}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={clubT.fullNamePlaceholder}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white text-[#111111] placeholder:text-[#555555] border-2 border-black font-sans text-sm font-semibold focus:outline-hidden focus:ring-2 focus:ring-mo-orange"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="club-phone"
                        className="block text-xs font-mono font-black uppercase tracking-wider text-[#111111] mb-1.5"
                      >
                        {clubT.phoneLabel}
                      </label>
                      <input
                        id="club-phone"
                        type="tel"
                        required
                        dir="ltr"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder={clubT.phonePlaceholder}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white text-[#111111] placeholder:text-[#555555] border-2 border-black font-mono text-sm font-bold focus:outline-hidden focus:ring-2 focus:ring-mo-orange"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="club-branch"
                        className="block text-xs font-mono font-black uppercase tracking-wider text-[#111111] mb-1.5"
                      >
                        {clubT.branchLabel}
                      </label>
                      <select
                        id="club-branch"
                        value={branchId}
                        onChange={(e) => setBranchId(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white text-[#111111] border-2 border-black font-sans text-sm font-bold focus:outline-hidden focus:ring-2 focus:ring-mo-orange cursor-pointer"
                      >
                        {branchesInfo.map((b) => (
                          <option key={b.id} value={b.id}>
                            {getBranchLabel(b.id)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {errorMsg && (
                    <div
                      role="alert"
                      className="rounded-xl bg-rose-100 border-2 border-black px-3.5 py-2.5 text-xs font-bold text-black"
                    >
                      {errorMsg}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isLoading}
                    data-club-submit="true"
                    className="w-full min-h-[52px] px-5 py-3 rounded-2xl bg-mo-orange hover:bg-mo-yellow disabled:opacity-60 text-black font-sans font-black text-sm uppercase tracking-wider border-2 border-black shadow-[4px_4px_0px_#000] transition-all cursor-pointer active:scale-95 flex items-center justify-center gap-2"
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
                      className="block text-xs font-mono font-black uppercase tracking-wider text-[#111111] mb-1.5"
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
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white text-[#111111] placeholder:text-[#555555] border-2 border-black font-mono text-sm font-bold focus:outline-hidden focus:ring-2 focus:ring-mo-orange"
                    />
                  </div>

                  {errorMsg && (
                    <div
                      role="alert"
                      className="rounded-xl bg-rose-100 border-2 border-black px-3.5 py-2.5 text-xs font-bold text-black"
                    >
                      {errorMsg}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full min-h-[52px] px-5 py-3 rounded-2xl bg-mo-yellow hover:bg-mo-orange disabled:opacity-60 text-black font-sans font-black text-sm uppercase tracking-wider border-2 border-black shadow-[4px_4px_0px_#000] transition-all cursor-pointer active:scale-95 flex items-center justify-center gap-2"
                  >
                    <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{isLoading ? clubT.submitting : clubT.submitLookup}</span>
                  </button>
                </form>
              )}
            </div>
          ) : (
            /* Active Member Summary & Wallet Controls */
            <div className="bg-[#FFFDF5] text-[#111111] border-3 border-black rounded-3xl p-5 sm:p-6 shadow-[6px_6px_0px_#ED732D] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b-2 border-black/10">
                <div>
                  <span className="font-mono text-xs font-bold uppercase text-[#333333] block">
                    {clubT.memberIdLabel}: <strong dir="ltr">{member.member_code}</strong>
                  </span>
                  <h3 className="font-display text-3xl uppercase text-black leading-tight mt-0.5">
                    {member.full_name}
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fetchMemberByQuery(member.member_code, true)}
                    disabled={isRefreshing}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-mo-yellow text-black border-2 border-black font-mono text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer transition-colors"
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
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[#FFF8E7] hover:bg-black hover:text-white text-black border-2 border-black font-mono text-xs font-black uppercase cursor-pointer transition-colors"
                  >
                    {clubT.switchAccount}
                  </button>
                </div>
              </div>

              {/* Wallet Buttons: Real Google Wallet + Apple Wallet Showcase */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {googleWalletUrl ? (
                  <a
                    href={googleWalletUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-google-wallet-link="true"
                    onClick={() => trackEvent('club_google_wallet_click', { code: member.member_code })}
                    className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#111111] hover:bg-mo-orange text-[#FFFDF5] hover:text-black border-2 border-black shadow-[3px_3px_0px_#000] font-sans font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
                  >
                    <Wallet className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{clubT.googleWalletBtn}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </a>
                ) : (
                  <span className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#FFF8E7] text-[#333333] border-2 border-black/30 font-mono text-xs font-bold flex items-center justify-center">
                    {clubT.googleWalletLoading}
                  </span>
                )}

                <button
                  type="button"
                  data-apple-wallet-trigger="true"
                  onClick={() => {
                    setIsAppleModalOpen(true);
                    trackEvent('club_apple_preview_click', { code: member.member_code });
                  }}
                  className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-white hover:bg-mo-yellow text-black border-2 border-black shadow-[3px_3px_0px_#000] font-sans font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{clubT.appleWalletBtn}</span>
                </button>
              </div>

              {/* Recent Transactions List */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setIsHistoryOpen((v) => !v)}
                  className="min-h-[44px] w-full flex items-center justify-between px-3 py-2 rounded-xl bg-[#FFF8E7] border-2 border-black/20 hover:border-black font-mono text-xs font-black uppercase text-black cursor-pointer transition-colors"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-mo-orange" aria-hidden="true" />
                    {clubT.recentActivity} ({transactions.length})
                  </span>
                  <span>{isHistoryOpen ? '−' : '+'}</span>
                </button>

                {isHistoryOpen && (
                  <div className="mt-2 rounded-2xl border-2 border-black bg-white divide-y divide-black/10 max-h-48 overflow-y-auto px-3">
                    {transactions.length === 0 ? (
                      <p className="py-3 text-xs text-[#333333]">{clubT.noActivity}</p>
                    ) : (
                      transactions.map((tx) => (
                        <div key={tx.id} className="py-2.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <span className="font-sans text-xs font-bold text-black block truncate">
                              {tx.note || clubT.txTypes?.[tx.tx_type] || tx.tx_type}
                            </span>
                            <span className="font-mono text-[11px] text-[#444444]">
                              {getBranchLabel(tx.branch_id)}
                            </span>
                          </div>
                          <span
                            dir="ltr"
                            className={`font-mono text-xs font-black shrink-0 ${
                              tx.points_delta >= 0 ? 'text-emerald-700' : 'text-mo-orange'
                            }`}
                          >
                            {tx.points_delta >= 0 ? `+${tx.points_delta}` : tx.points_delta} pts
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

        {/* Right Column: Tactile Digital Membership Card */}
        <div className="lg:col-span-6 flex flex-col items-center">
          <div className="w-full max-w-md rounded-3xl bg-[#1A1815] text-[#FFFDF5] border-3 border-mo-yellow shadow-[8px_8px_0px_#ED732D] overflow-hidden">
            {/* Pass Top Strip */}
            <div className="bg-mo-orange text-black px-5 py-3.5 border-b-3 border-black flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-black border-2 border-black overflow-hidden shrink-0">
                  <img src="/logo.svg" alt="MO PIZZA" width="40" height="40" className="w-full h-full object-cover" />
                </div>
                <div>
                  <span className="font-display text-2xl uppercase leading-none block">MO CLUB</span>
                  <span className="font-mono text-[11px] font-black uppercase tracking-wider">
                    {clubT.cardProgram}
                  </span>
                </div>
              </div>

              <span className="px-2.5 py-1 rounded-full bg-mo-yellow text-black border-2 border-black font-mono text-xs font-black" dir="ltr">
                {displayPoints.toLocaleString()} PTS
              </span>
            </div>

            {/* Pass Center: Member Info + QR Code */}
            <div className="p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0 flex-1 space-y-3">
                  <div>
                    <span className="block font-mono text-[11px] uppercase text-mo-yellow font-bold">
                      {member ? clubT.pointsUnit : clubT.previewBadge}
                    </span>
                    <div className="font-display text-4xl sm:text-5xl text-[#FFFDF5] leading-none mt-1" dir="ltr">
                      {displayPoints.toLocaleString()}
                    </div>
                  </div>

                  <div>
                    <span className="block font-mono text-[11px] uppercase text-[#FFFDF5]/70">
                      {clubT.memberIdLabel}
                    </span>
                    <span className="font-mono text-sm font-black text-mo-yellow" dir="ltr">
                      {displayMemberCode}
                    </span>
                  </div>

                  <div>
                    <span className="block font-sans text-sm font-bold text-[#FFFDF5] truncate">
                      {displayMemberName}
                    </span>
                    {member && (
                      <span className="font-mono text-xs text-[#FFFDF5]/75">
                        {clubT.visitsLabel}: {member.visits_count}
                      </span>
                    )}
                  </div>
                </div>

                {/* Crisp White QR Holder */}
                <div className="w-32 h-32 sm:w-36 sm:h-36 rounded-2xl bg-[#FFFDF5] border-2 border-mo-yellow p-2 flex items-center justify-center shrink-0">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`QR ${member.member_code}`}
                      width="136"
                      height="136"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-center text-[#111111] p-1">
                      <QrCode className="w-14 h-14 text-black" aria-hidden="true" />
                      <span className="font-mono text-[10px] font-black uppercase mt-1 leading-tight">
                        {displayMemberCode}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Dual Reward Progress Bars */}
              <div className="space-y-3 pt-4 border-t border-white/15">
                <div>
                  <div className="flex items-center justify-between text-xs font-mono font-bold mb-1.5">
                    <span className="text-mo-yellow inline-flex items-center gap-1.5">
                      <Gift className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{clubT.nextRewardClassic}</span>
                    </span>
                    <span dir="ltr" className="text-[#FFFDF5]">
                      {classicRemaining === 0
                        ? clubT.unlockedLabel
                        : `${displayPoints.toLocaleString()} / 2 000`}
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-black border border-white/25 overflow-hidden">
                    <div
                      className="h-full bg-mo-orange transition-all duration-300"
                      style={{ width: `${progressClassicPct}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs font-mono font-bold mb-1.5">
                    <span className="text-[#FFFDF5]/85 inline-flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5 text-mo-yellow shrink-0" aria-hidden="true" />
                      <span>{clubT.nextRewardVip}</span>
                    </span>
                    <span dir="ltr" className="text-[#FFFDF5]/85">
                      {`${Math.min(displayPoints, VIP_GOAL).toLocaleString()} / 3 500`}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-black border border-white/25 overflow-hidden">
                    <div
                      className="h-full bg-mo-yellow transition-all duration-300"
                      style={{ width: `${progressVipPct}%` }}
                    />
                  </div>
                </div>
              </div>

              {!member && (
                <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#FFFDF5]/80">
                  <span>{clubT.previewNote}</span>
                  <button
                    type="button"
                    data-apple-wallet-trigger="true"
                    onClick={() => setIsAppleModalOpen(true)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 text-mo-yellow hover:text-mo-orange font-mono font-black uppercase underline underline-offset-4 cursor-pointer"
                  >
                    <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{clubT.appleWalletBtn}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Apple Wallet Interactive Showcase Modal */}
      {isAppleModalOpen && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center p-4"
          dir={isRtl ? 'rtl' : 'ltr'}
        >
          <div
            onClick={() => setIsAppleModalOpen(false)}
            className="mo-backdrop-in fixed inset-0 bg-black/80 backdrop-blur-sm cursor-pointer"
            aria-hidden="true"
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="apple-wallet-title"
            data-apple-wallet-modal="true"
            className="mo-modal-up relative z-10 w-full max-w-sm bg-[#FFFDF5] text-[#111111] border-3 border-black rounded-3xl p-5 shadow-[8px_8px_0px_#ED732D] space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-mo-yellow text-black border border-black font-mono text-[11px] font-black uppercase mb-1.5">
                  <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{clubT.appleModalBadge}</span>
                </span>
                <h3 id="apple-wallet-title" className="font-display uppercase text-2xl text-black leading-tight">
                  {clubT.appleModalTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAppleModalOpen(false)}
                aria-label={clubT.appleModalClose}
                className="w-11 h-11 rounded-xl bg-white hover:bg-mo-orange text-black border-2 border-black flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Simulated iPhone Apple Wallet Pass */}
            <div className="rounded-3xl bg-[#161513] text-[#FFFDF5] border-2 border-black overflow-hidden shadow-[4px_4px_0px_#000]">
              <div className="px-4 py-3 bg-mo-orange text-black flex items-center justify-between border-b-2 border-black">
                <div className="flex items-center gap-2">
                  <img
                    src="/logo.svg"
                    alt="MO PIZZA"
                    width="28"
                    height="28"
                    className="w-7 h-7 rounded-lg border border-black bg-black object-cover"
                  />
                  <span className="font-display uppercase text-xl leading-none">MO CLUB</span>
                </div>
                <div className="text-end leading-none">
                  <span className="block font-mono text-[10px] font-bold uppercase">POINTS</span>
                  <span className="font-mono text-sm font-black" dir="ltr">
                    {displayPoints.toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="p-4 space-y-4">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="block font-mono text-[10px] uppercase text-mo-yellow">MEMBRE</span>
                    <span className="font-sans font-bold truncate block">{displayMemberName}</span>
                  </div>
                  <div className="text-end">
                    <span className="block font-mono text-[10px] uppercase text-mo-yellow">PROCHAIN CADEAU</span>
                    <span className="font-mono font-bold" dir="ltr">2 000 pts</span>
                  </div>
                </div>

                <div className="bg-white rounded-2xl p-3 flex flex-col items-center justify-center border-2 border-black">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={displayMemberCode}
                      width="124"
                      height="124"
                      className="w-28 h-28 object-contain"
                    />
                  ) : (
                    <QrCode className="w-24 h-24 text-black" aria-hidden="true" />
                  )}
                  <span className="font-mono text-xs font-black text-black mt-1" dir="ltr">
                    {displayMemberCode}
                  </span>
                </div>
              </div>
            </div>

            <p className="text-xs text-[#333333] leading-relaxed">{clubT.appleModalDesc}</p>

            <button
              type="button"
              onClick={() => setIsAppleModalOpen(false)}
              className="w-full min-h-[44px] rounded-xl bg-mo-orange hover:bg-mo-yellow text-black font-sans font-black text-xs uppercase tracking-wider border-2 border-black flex items-center justify-center gap-1.5 cursor-pointer"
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
