import React, { useState, useEffect, useRef } from 'react';
import {
  Camera,
  Search,
  Gift,
  Crown,
  Plus,
  Check,
  Lock,
  ArrowLeft,
  X,
  Clock,
  Wallet,
  AlertTriangle,
  ShieldCheck
} from 'lucide-react';
import branchesInfo from '../data/branches_info.json';
import { LOYALTY_CONFIG } from '../lib/loyaltyConfig';
import { adminLocales } from './adminLocales.js';

const SESSION_BRANCH_KEY = 'mopizza_staff_branch';
const QUICK_AMOUNTS = [750, 1200, 1600, 2500];

function createIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `pos-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export const StaffScanner = ({ sessionMode = false, lockedBranchId = null, lang = 'fr' }) => {
  const scannerT = (adminLocales[lang] || adminLocales.fr).scanner;
  const [branchId, setBranchId] = useState(lockedBranchId || 'oran');

  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupBy, setLookupBy] = useState('code');
  const [member, setMember] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [recentDeliveryOrder, setRecentDeliveryOrder] = useState(null);
  const [amountDzd, setAmountDzd] = useState('1200');

  const [confirmAction, setConfirmAction] = useState(null);
  const [redeemVerifyCode, setRedeemVerifyCode] = useState('');

  const [isScanning, setIsScanning] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const scanTimerRef = useRef(null);

  const stopScanner = () => {
    if (scanTimerRef.current) {
      clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsScanning(false);
  };

  useEffect(() => {
    if (lockedBranchId && branchesInfo.some((b) => b.id === lockedBranchId)) {
      setBranchId(lockedBranchId);
    }
  }, [lockedBranchId]);

  useEffect(() => {
    if (!sessionMode) return () => stopScanner();
    if (!lockedBranchId) {
      try {
        const savedBranch = sessionStorage.getItem(SESSION_BRANCH_KEY);
        if (savedBranch && branchesInfo.some((b) => b.id === savedBranch)) {
          setBranchId(savedBranch);
        }
      } catch {
        // Ignore sessionStorage errors
      }
    }
    return () => {
      stopScanner();
    };
  }, [sessionMode, lockedBranchId]);

  const handleBranchChange = (nextBranch) => {
    setBranchId(nextBranch);
    try {
      sessionStorage.setItem(SESSION_BRANCH_KEY, nextBranch);
    } catch {
      // Ignore storage error
    }
  };

  const lookupMember = async (query) => {
    const cleaned = String(query || '').trim();
    if (!cleaned || isBusy) return;

    setIsBusy(true);
    setErrorMsg('');
    setToastMsg('');
    setConfirmAction(null);
    setRedeemVerifyCode('');

    try {
      const res = await fetch('/api/club/staff/transaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'lookup',
          query: cleaned,
          branchId: lockedBranchId || branchId
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Membre introuvable.');
        return;
      }

      setMember(data.member);
      setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
      setLookupBy(data.lookupBy || 'code');
      setRecentDeliveryOrder(data.recentDeliveryOrder || null);
      setLookupQuery(data.member.member_code);
    } catch {
      setErrorMsg('Erreur réseau lors de la recherche.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleLookupSubmit = async (e) => {
    e.preventDefault();
    await lookupMember(lookupQuery);
  };

  const startScanner = async () => {
    setCameraError('');
    setErrorMsg('');
    if (!navigator?.mediaDevices?.getUserMedia) {
      setCameraError('Caméra non supportée sur ce navigateur. Utilisez la recherche par code ou téléphone.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false
      });
      streamRef.current = stream;
      setIsScanning(true);

      requestAnimationFrame(async () => {
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play().catch(() => {});

        let detector = null;
        if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
          try {
            detector = new window.BarcodeDetector({ formats: ['qr_code'] });
          } catch {
            detector = null;
          }
        }

        let jsQR = null;
        if (!detector) {
          const mod = await import('jsqr');
          jsQR = mod.default;
        }

        scanTimerRef.current = setInterval(async () => {
          const vid = videoRef.current;
          if (!vid || vid.readyState < 2 || !vid.videoWidth) return;

          try {
            let detectedValue = '';
            if (detector) {
              const codes = await detector.detect(vid);
              if (codes.length > 0 && codes[0].rawValue) {
                detectedValue = codes[0].rawValue;
              }
            } else if (jsQR && canvasRef.current) {
              const canvas = canvasRef.current;
              canvas.width = vid.videoWidth;
              canvas.height = vid.videoHeight;
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
                const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const decoded = jsQR(imgData.data, canvas.width, canvas.height);
                if (decoded?.data) {
                  detectedValue = decoded.data;
                }
              }
            }

            if (detectedValue) {
              stopScanner();
              setLookupQuery(detectedValue);
              await lookupMember(detectedValue);
            }
          } catch {
            // Keep scanning smoothly on transient frame error
          }
        }, 220);
      });
    } catch {
      stopScanner();
      setCameraError('Accès caméra refusé ou indisponible. Entrez le code MO-... ou le téléphone.');
    }
  };

  const executeEarn = async (numericAmount, idempotencyKey) => {
    if (!member || isBusy) return;
    setIsBusy(true);
    setErrorMsg('');
    setToastMsg('');

    try {
      const res = await fetch('/api/club/staff/transaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'earn',
          memberId: member.id,
          amountDzd: numericAmount,
          branchId: lockedBranchId || branchId,
          idempotencyKey
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Crédit impossible.');
        return;
      }

      setMember(data.member);
      setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
      setConfirmAction(null);
      if (data.duplicate) {
        setToastMsg('Opération déjà enregistrée (doublon évité).');
        return;
      }
      const syncLabel = data.walletSync?.synced
        ? 'Google Wallet mis à jour en direct'
        : 'Web Pass mis à jour';
      setToastMsg(`+${numericAmount.toLocaleString('fr-FR')} pts crédités (${syncLabel}).`);
    } catch {
      setErrorMsg('Erreur réseau lors du crédit.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleEarnRequest = async () => {
    if (!member || isBusy) return;
    const numericAmount = parseInt(amountDzd, 10);
    if (
      !Number.isFinite(numericAmount) ||
      numericAmount < LOYALTY_CONFIG.minEarnDzd ||
      numericAmount > LOYALTY_CONFIG.maxEarnDzd
    ) {
      setErrorMsg(
        `Entrez un montant valide entre ${LOYALTY_CONFIG.minEarnDzd} et ${LOYALTY_CONFIG.maxEarnDzd.toLocaleString(
          'fr-FR'
        )} DA.`
      );
      return;
    }

    const idempotencyKey = createIdempotencyKey();
    if (numericAmount >= LOYALTY_CONFIG.confirmEarnThresholdDzd) {
      setErrorMsg('');
      setConfirmAction({ type: 'earn', amountDzd: numericAmount, idempotencyKey });
      return;
    }

    await executeEarn(numericAmount, idempotencyKey);
  };

  const handleRedeemRequest = (rewardType) => {
    if (!member || isBusy) return;
    setErrorMsg('');
    setToastMsg('');
    setRedeemVerifyCode(lookupBy === 'code' ? member.member_code : '');
    setConfirmAction({
      type: 'redeem',
      rewardType,
      idempotencyKey: createIdempotencyKey()
    });
  };

  const executeRedeem = async () => {
    if (!member || isBusy || confirmAction?.type !== 'redeem') return;
    const { rewardType, idempotencyKey } = confirmAction;
    const verifiedCode =
      lookupBy === 'code' ? member.member_code : redeemVerifyCode.trim().toUpperCase();

    if (!verifiedCode) {
      setErrorMsg('Saisissez le code membre MO-... affiché sur le téléphone du client.');
      return;
    }

    setIsBusy(true);
    setErrorMsg('');
    setToastMsg('');

    try {
      const res = await fetch('/api/club/staff/transaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'redeem',
          memberId: member.id,
          rewardType,
          verifiedMemberCode: verifiedCode,
          branchId: lockedBranchId || branchId,
          idempotencyKey
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Échange impossible.');
        return;
      }

      setMember(data.member);
      setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
      setConfirmAction(null);
      setRedeemVerifyCode('');
      if (data.duplicate) {
        setToastMsg('Échange déjà validé (doublon évité).');
        return;
      }
      const syncLabel = data.walletSync?.synced
        ? 'Google Wallet mis à jour en direct'
        : 'Web Pass mis à jour';
      const cost =
        rewardType === 'vip' ? LOYALTY_CONFIG.vipRewardPts : LOYALTY_CONFIG.classicRewardPts;
      setToastMsg(`Récompense validée (−${cost.toLocaleString('fr-FR')} pts · ${syncLabel}).`);
    } catch {
      setErrorMsg('Erreur réseau lors de la validation.');
    } finally {
      setIsBusy(false);
    }
  };

  const parsedAmount = parseInt(amountDzd, 10) || 0;
  const activeBranchName = branchesInfo.find((b) => b.id === branchId)?.name || branchId;

  if (!sessionMode) {
    return (
      <div className="min-h-screen bg-[#FBFAF7] text-[#171411] font-sans px-4 py-12 flex items-center justify-center">
        <section className="max-w-md w-full rounded-2xl bg-white border border-[#171411]/12 p-6 sm:p-7 shadow-[0_20px_50px_rgba(23,20,17,0.08)] space-y-5">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-[#15110D] text-[#F4BC2E] flex items-center justify-center shrink-0">
              <Lock className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display font-black uppercase text-2xl sm:text-3xl tracking-[-0.02em] text-[#171411] leading-none">
                Accès Caisse Sécurisé
              </h1>
              <p className="text-sm text-[#4F483F] mt-1">
                Connectez-vous avec votre compte agence sur MO PIZZA Dispatch.
              </p>
            </div>
          </div>

          <a
            href="/admin"
            className="w-full min-h-[48px] rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] text-white font-sans font-bold text-sm uppercase tracking-[0.08em] flex items-center justify-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Ouvrir /admin</span>
          </a>
        </section>
      </div>
    );
  }

  const redeemCost =
    confirmAction?.type === 'redeem'
      ? confirmAction.rewardType === 'vip'
        ? LOYALTY_CONFIG.vipRewardPts
        : LOYALTY_CONFIG.classicRewardPts
      : 0;

  return (
    <div className="text-[#171411] font-sans">
      <main className="max-w-xl mx-auto space-y-5">
        <div data-staff-workspace="true" className="space-y-5">
          {/* Branch Bar + Scanner Trigger */}
          <section className="rounded-2xl bg-white border border-[#171411]/12 p-5 shadow-[0_6px_20px_rgba(23,20,17,0.05)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex-1 min-w-[180px]">
                <label
                  htmlFor="staff-branch-active"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#3C372F] mb-1.5"
                >
                  {scannerT.activeBranch}
                </label>
                <select
                  id="staff-branch-active"
                  value={lockedBranchId || branchId}
                  disabled={Boolean(lockedBranchId)}
                  onChange={(e) => handleBranchChange(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FBFAF7] disabled:opacity-80 text-[#171411] border border-[#171411]/16 font-sans text-base sm:text-[15px] font-semibold cursor-pointer disabled:cursor-not-allowed focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
                >
                  {branchesInfo.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                data-staff-scan-toggle="true"
                onClick={() => (isScanning ? stopScanner() : startScanner())}
                className={`min-h-[48px] px-4 py-2.5 rounded-[4px] font-sans font-bold text-[13px] uppercase tracking-wider flex items-center gap-2 cursor-pointer transition-colors self-end ${
                  isScanning
                    ? 'bg-rose-700 hover:bg-rose-800 text-white'
                    : 'bg-[#15110D] hover:bg-[#C4490B] text-white'
                }`}
              >
                {isScanning ? (
                  <>
                    <X className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{scannerT.stopScanBtn}</span>
                  </>
                ) : (
                  <>
                    <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{scannerT.scanBtn}</span>
                  </>
                )}
              </button>
            </div>

            {isScanning && (
              <div className="relative rounded-xl overflow-hidden border border-[#171411]/20 bg-[#15110D] aspect-[4/3]">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="w-full h-full object-cover"
                />
                <canvas ref={canvasRef} className="hidden" />
                <div className="pointer-events-none absolute inset-6 border-2 border-[#F4BC2E] rounded-xl" />
              </div>
            )}

            {cameraError && (
              <div
                role="alert"
                className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 text-sm font-medium text-amber-950"
              >
                {cameraError}
              </div>
            )}

            <form onSubmit={handleLookupSubmit} className="flex items-center gap-2">
              <input
                type="text"
                data-staff-lookup-input="true"
                dir="ltr"
                value={lookupQuery}
                onChange={(e) => setLookupQuery(e.target.value)}
                placeholder="MO-XXXXXXXX / 05XX..."
                aria-label="Code membre ou téléphone"
                className="flex-1 min-w-0 min-h-[48px] px-3.5 py-2.5 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border border-[#171411]/16 font-mono text-base sm:text-[15px] font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
              />
              <button
                type="submit"
                disabled={isBusy || !lookupQuery.trim()}
                className="min-h-[48px] px-4 py-2.5 rounded-[4px] bg-[#15110D] hover:bg-[#C4490B] disabled:opacity-45 text-white font-sans font-bold text-[13px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              >
                <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{scannerT.searchBtn}</span>
              </button>
            </form>
          </section>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-semibold text-rose-900"
            >
              {errorMsg}
            </div>
          )}

          {toastMsg && (
            <div
              role="status"
              className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-semibold text-emerald-900 flex items-center gap-2"
            >
              <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{toastMsg}</span>
            </div>
          )}

          {/* Loaded Member Panel */}
          {member && (
            <section className="rounded-2xl bg-white border border-[#171411]/12 p-5 shadow-[0_10px_30px_rgba(23,20,17,0.06)] space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#171411]/10">
                <div>
                  <span className="font-mono text-xs font-bold uppercase text-[#B8440A] block" dir="ltr">
                    {member.member_code} • {member.phone_e164}
                  </span>
                  <h2 className="font-display font-black uppercase text-2xl sm:text-3xl tracking-[-0.02em] text-[#171411] leading-tight mt-0.5">
                    {member.full_name}
                  </h2>
                  <span className="font-mono text-sm text-[#4F483F]">
                    {member.visits_count} crédit(s) • Total cumulé :{' '}
                    {member.lifetime_points.toLocaleString('fr-FR')} pts
                  </span>
                </div>

                <div className="px-4 py-2.5 rounded-xl bg-[#15110D] text-[#F4BC2E] text-center">
                  <span className="block font-mono text-xs font-semibold uppercase text-white/75">
                    Solde Actuel
                  </span>
                  <span className="font-display font-black text-3xl leading-none" dir="ltr">
                    {member.points_balance.toLocaleString('fr-FR')} PTS
                  </span>
                </div>
              </div>

              {recentDeliveryOrder && (
                <div
                  role="status"
                  data-staff-double-dip-warning="true"
                  className="rounded-xl bg-amber-50 border border-amber-300 px-4 py-3 text-sm font-medium text-amber-950 flex items-start gap-2.5"
                >
                  <AlertTriangle className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Attention : commande livraison{' '}
                    <strong dir="ltr">{recentDeliveryOrder.order_code}</strong> (
                    {Number(recentDeliveryOrder.total_dzd || 0).toLocaleString('fr-FR')} DA · +
                    {Number(recentDeliveryOrder.points_awarded || 0).toLocaleString('fr-FR')} pts)
                    déjà livrée récemment. Vérifiez avant de créditer en caisse.
                  </span>
                </div>
              )}

              {/* Credit Points Box (1 DA = 1 PT) */}
              <div className="space-y-3">
                <label
                  htmlFor="staff-amount-dzd"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#3C372F]"
                >
                  {scannerT.amountLabel} (1 DA = 1 PT · max {LOYALTY_CONFIG.maxEarnDzd.toLocaleString('fr-FR')} DA)
                </label>

                <div className="flex flex-wrap gap-2">
                  {QUICK_AMOUNTS.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        setAmountDzd(String(val));
                        setConfirmAction(null);
                      }}
                      className={`min-h-[44px] px-3 py-1.5 rounded-[4px] font-mono text-[13px] font-bold cursor-pointer transition-colors ${
                        parsedAmount === val
                          ? 'bg-[#15110D] text-white'
                          : 'bg-[#FBFAF7] hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/15'
                      }`}
                      dir="ltr"
                    >
                      {val.toLocaleString('fr-FR')} DA
                    </button>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    id="staff-amount-dzd"
                    type="number"
                    min={LOYALTY_CONFIG.minEarnDzd}
                    max={LOYALTY_CONFIG.maxEarnDzd}
                    step="10"
                    dir="ltr"
                    value={amountDzd}
                    onChange={(e) => {
                      setAmountDzd(e.target.value);
                      setConfirmAction(null);
                    }}
                    className="sm:w-40 min-h-[52px] px-3.5 py-2.5 rounded-lg bg-[#FBFAF7] text-[#171411] border border-[#171411]/16 font-mono text-lg font-bold focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
                  />
                  <button
                    type="button"
                    data-staff-earn-btn="true"
                    disabled={
                      isBusy ||
                      parsedAmount < LOYALTY_CONFIG.minEarnDzd ||
                      parsedAmount > LOYALTY_CONFIG.maxEarnDzd
                    }
                    onClick={handleEarnRequest}
                    className="flex-1 min-h-[52px] px-4 py-3 rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] disabled:opacity-50 text-white font-sans font-bold text-sm uppercase tracking-[0.08em] flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{scannerT.addPointsBtn} (+{parsedAmount.toLocaleString('fr-FR')} pts)</span>
                  </button>
                </div>

                {confirmAction?.type === 'earn' && (
                  <div
                    data-staff-earn-confirm="true"
                    className="rounded-xl bg-[#F1EEE7] border border-[#171411]/12 p-4 space-y-3"
                  >
                    <p className="text-sm font-semibold text-[#171411]">
                      Montant élevé ({confirmAction.amountDzd.toLocaleString('fr-FR')} DA). Confirmer
                      le crédit de +{confirmAction.amountDzd.toLocaleString('fr-FR')} pts ?
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => executeEarn(confirmAction.amountDzd, confirmAction.idempotencyKey)}
                        className="min-h-[44px] px-4 py-2 rounded-[4px] bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-sans font-bold text-[13px] uppercase tracking-wider cursor-pointer transition-colors"
                      >
                        Confirmer +{confirmAction.amountDzd.toLocaleString('fr-FR')} pts
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmAction(null)}
                        className="min-h-[44px] px-4 py-2 rounded-[4px] bg-white hover:bg-rose-50 disabled:opacity-50 text-rose-800 border border-rose-300 font-sans text-[13px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                      >
                        Annuler
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Reward Redemptions */}
              <div className="pt-4 border-t border-[#171411]/10 space-y-3">
                <span className="block text-xs font-semibold uppercase tracking-wider text-[#625B51]">
                  Échanger une récompense ({activeBranchName})
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-staff-redeem-classic="true"
                    disabled={isBusy || member.points_balance < LOYALTY_CONFIG.classicRewardPts}
                    onClick={() => handleRedeemRequest('classic')}
                    className="min-h-[48px] px-3.5 py-2.5 rounded-[4px] bg-[#F1EEE7] hover:bg-[#15110D] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed text-[#171411] border border-[#171411]/15 font-sans font-bold text-[13px] uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Gift className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      Pizza Classique (−{LOYALTY_CONFIG.classicRewardPts.toLocaleString('fr-FR')} pts)
                    </span>
                  </button>

                  <button
                    type="button"
                    data-staff-redeem-vip="true"
                    disabled={isBusy || member.points_balance < LOYALTY_CONFIG.vipRewardPts}
                    onClick={() => handleRedeemRequest('vip')}
                    className="min-h-[48px] px-3.5 py-2.5 rounded-[4px] bg-[#15110D] hover:bg-[#C4490B] disabled:opacity-40 disabled:cursor-not-allowed text-[#F4BC2E] hover:text-white font-sans font-bold text-[13px] uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Crown className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      Pizza VIP (−{LOYALTY_CONFIG.vipRewardPts.toLocaleString('fr-FR')} pts)
                    </span>
                  </button>
                </div>

                {confirmAction?.type === 'redeem' && (
                  <div
                    data-staff-redeem-confirm="true"
                    className="rounded-xl bg-[#F1EEE7] border border-[#171411]/12 p-4 space-y-3"
                  >
                    <div className="flex items-start gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-[#B8440A] shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="text-sm space-y-1">
                        <p className="font-semibold text-[#171411]">
                          Confirmer l'échange :{' '}
                          {confirmAction.rewardType === 'vip'
                            ? 'Pizza VIP Gratuite'
                            : 'Pizza Classique Gratuite'}{' '}
                          (−{redeemCost.toLocaleString('fr-FR')} pts)
                        </p>
                        <p className="font-mono text-xs font-bold text-[#4F483F]">
                          Nouveau solde :{' '}
                          {(member.points_balance - redeemCost).toLocaleString('fr-FR')} pts
                        </p>
                      </div>
                    </div>

                    {lookupBy !== 'code' && (
                      <div className="space-y-1.5">
                        <label
                          htmlFor="staff-redeem-verify-code"
                          className="block text-xs font-semibold uppercase tracking-wider text-[#3C372F]"
                        >
                          Vérification client : code membre MO-... affiché sur son téléphone
                        </label>
                        <input
                          id="staff-redeem-verify-code"
                          data-staff-redeem-code="true"
                          type="text"
                          dir="ltr"
                          value={redeemVerifyCode}
                          onChange={(e) => setRedeemVerifyCode(e.target.value)}
                          placeholder="Ex : MO-A7K9P2Q4"
                          className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-white text-[#171411] placeholder:text-[#625B51] border border-[#171411]/16 font-mono text-base sm:text-[15px] font-semibold uppercase focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        data-staff-redeem-submit="true"
                        disabled={
                          isBusy ||
                          (lookupBy !== 'code' && redeemVerifyCode.trim().length < 5)
                        }
                        onClick={executeRedeem}
                        className="min-h-[44px] px-4 py-2 rounded-[4px] bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white font-sans font-bold text-[13px] uppercase tracking-wider cursor-pointer transition-colors"
                      >
                        Confirmer l'échange
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setConfirmAction(null);
                          setRedeemVerifyCode('');
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-[4px] bg-white hover:bg-rose-50 disabled:opacity-50 text-rose-800 border border-rose-300 font-sans text-[13px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                      >
                        Annuler
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Recent Transactions */}
              {transactions.length > 0 && (
                <div className="pt-4 border-t border-[#171411]/10">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#625B51] mb-2">
                    <Clock className="w-3.5 h-3.5 text-[#B8440A]" aria-hidden="true" />
                    <span>Historique ({transactions.length})</span>
                  </span>
                  <div className="divide-y divide-[#171411]/10 rounded-xl bg-[#FBFAF7] border border-[#171411]/10 px-3.5 max-h-48 overflow-y-auto">
                    {transactions.map((tx) => (
                      <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                        <span className="font-medium text-[#171411] truncate">
                          {tx.note || tx.tx_type}
                        </span>
                        <span
                          dir="ltr"
                          className={`font-mono font-bold shrink-0 ${
                            tx.points_delta >= 0 ? 'text-emerald-700' : 'text-[#B8440A]'
                          }`}
                        >
                          {tx.points_delta >= 0
                            ? `+${tx.points_delta.toLocaleString('fr-FR')}`
                            : tx.points_delta.toLocaleString('fr-FR')}{' '}
                          pts
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 text-xs font-mono text-[#625B51]">
                <Wallet className="w-4 h-4 text-[#B8440A] shrink-0" aria-hidden="true" />
                <span>Les points crédités mettent automatiquement à jour la carte Google Wallet si activée.</span>
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
};
