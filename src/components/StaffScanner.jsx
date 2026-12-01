import React, { useState, useEffect, useRef } from 'react';
import {
  Camera,
  Search,
  Gift,
  Crown,
  Plus,
  Check,
  Lock,
  LogOut,
  ArrowLeft,
  X,
  Clock,
  Wallet
} from 'lucide-react';
import branchesInfo from '../data/branches_info.json';

const SESSION_PIN_KEY = 'mopizza_staff_pin';
const SESSION_BRANCH_KEY = 'mopizza_staff_branch';
const QUICK_AMOUNTS = [750, 1200, 1600, 2500];

export const StaffScanner = ({ sessionMode = false, lockedBranchId = null }) => {
  const [pin, setPin] = useState('');
  const [branchId, setBranchId] = useState(lockedBranchId || 'oran');
  const [isUnlocked, setIsUnlocked] = useState(Boolean(sessionMode));
  const [isVerifying, setIsVerifying] = useState(false);

  const [lookupQuery, setLookupQuery] = useState('');
  const [member, setMember] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [amountDzd, setAmountDzd] = useState('1200');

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
    if (sessionMode) {
      setIsUnlocked(true);
      return () => stopScanner();
    }
    try {
      const savedBranch = sessionStorage.getItem(SESSION_BRANCH_KEY);
      if (savedBranch && branchesInfo.some((b) => b.id === savedBranch)) {
        setBranchId(savedBranch);
      }
      const savedPin = sessionStorage.getItem(SESSION_PIN_KEY);
      if (savedPin) {
        setPin(savedPin);
        verifyPinRequest(savedPin, true);
      }
    } catch {
      // Ignore sessionStorage errors
    }

    return () => {
      stopScanner();
    };
  }, [sessionMode]);

  const verifyPinRequest = async (candidatePin, silent = false) => {
    if (!candidatePin.trim()) return;
    setIsVerifying(true);
    if (!silent) setErrorMsg('');

    try {
      const res = await fetch('/api/club/staff/transaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify', pin: candidatePin.trim() })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (!silent) {
          setErrorMsg(data.error || 'PIN caissier invalide.');
        }
        try {
          sessionStorage.removeItem(SESSION_PIN_KEY);
        } catch {
          // Ignore storage error
        }
        return;
      }

      setPin(candidatePin.trim());
      setIsUnlocked(true);
      try {
        sessionStorage.setItem(SESSION_PIN_KEY, candidatePin.trim());
        sessionStorage.setItem(SESSION_BRANCH_KEY, branchId);
      } catch {
        // Ignore storage error
      }
    } catch {
      if (!silent) setErrorMsg('Impossible de vérifier le PIN.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleUnlockSubmit = async (e) => {
    e.preventDefault();
    await verifyPinRequest(pin, false);
  };

  const handleLock = () => {
    stopScanner();
    setIsUnlocked(false);
    setPin('');
    setMember(null);
    setTransactions([]);
    setToastMsg('');
    setErrorMsg('');
    try {
      sessionStorage.removeItem(SESSION_PIN_KEY);
    } catch {
      // Ignore storage error
    }
  };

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

    try {
      const res = await fetch('/api/club/staff/transaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'lookup',
          ...(sessionMode ? { useSession: true } : { pin }),
          query: cleaned,
          branchId: lockedBranchId || branchId
        })
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401 && !sessionMode) {
          handleLock();
        }
        setErrorMsg(data.error || 'Membre introuvable.');
        return;
      }

      setMember(data.member);
      setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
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
      setCameraError('Accès caméra refusé ou indisponible. Entrez le code MO-XXXXXX ou le téléphone.');
    }
  };

  const handleEarn = async () => {
    if (!member || isBusy) return;
    const numericAmount = parseInt(amountDzd, 10);
    if (!Number.isFinite(numericAmount) || numericAmount < 50) {
      setErrorMsg('Entrez un montant valide en DA (minimum 50 DA).');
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
          action: 'earn',
          ...(sessionMode ? { useSession: true } : { pin }),
          memberId: member.id,
          amountDzd: numericAmount,
          branchId: lockedBranchId || branchId
        })
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401 && !sessionMode) handleLock();
        setErrorMsg(data.error || 'Crédit impossible.');
        return;
      }

      setMember(data.member);
      setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
      const syncLabel = data.walletSync?.synced
        ? 'Google Wallet mis à jour en direct'
        : 'Web Pass mis à jour';
      setToastMsg(`+${numericAmount.toLocaleString()} pts crédités (${syncLabel}).`);
    } catch {
      setErrorMsg('Erreur réseau lors du crédit.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleRedeem = async (rewardType) => {
    if (!member || isBusy) return;
    setIsBusy(true);
    setErrorMsg('');
    setToastMsg('');

    try {
      const res = await fetch('/api/club/staff/transaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'redeem',
          ...(sessionMode ? { useSession: true } : { pin }),
          memberId: member.id,
          rewardType,
          branchId: lockedBranchId || branchId
        })
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401 && !sessionMode) handleLock();
        setErrorMsg(data.error || 'Échange impossible.');
        return;
      }

      setMember(data.member);
      setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
      const syncLabel = data.walletSync?.synced
        ? 'Google Wallet mis à jour en direct'
        : 'Web Pass mis à jour';
      const cost = rewardType === 'vip' ? '3 500' : '2 000';
      setToastMsg(`Récompense validée (-${cost} pts · ${syncLabel}).`);
    } catch {
      setErrorMsg('Erreur réseau lors de la validation.');
    } finally {
      setIsBusy(false);
    }
  };

  const parsedAmount = parseInt(amountDzd, 10) || 0;
  const activeBranchName = branchesInfo.find((b) => b.id === branchId)?.name || branchId;

  return (
    <div className={sessionMode ? 'text-[#111111] font-sans' : 'min-h-screen bg-[#FFFDF5] text-[#111111] font-sans'}>
      {/* Top Staff Header (hidden when embedded in AdminDashboard) */}
      {!sessionMode && (
        <header className="bg-[#111111] text-[#FFFDF5] border-b-3 border-black px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <a
              href="/"
              className="w-11 h-11 rounded-xl bg-white hover:bg-mo-yellow text-black border-2 border-black flex items-center justify-center shrink-0 transition-colors"
              aria-label="Retour au site"
              title="Retour au site"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            </a>
            <div className="min-w-0">
              <h1 className="font-display uppercase text-2xl sm:text-3xl leading-none text-mo-yellow truncate">
                MO CLUB CAISSE
              </h1>
              <span className="block font-mono text-[11px] font-bold text-[#FFFDF5]/80 truncate">
                {activeBranchName}
              </span>
            </div>
          </div>

          {isUnlocked && (
            <button
              type="button"
              onClick={handleLock}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-mo-orange hover:bg-mo-yellow text-black border-2 border-black font-mono text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Verrouiller</span>
            </button>
          )}
        </header>
      )}

      <main className={sessionMode ? 'max-w-xl mx-auto space-y-5' : 'max-w-xl mx-auto px-4 py-6 sm:py-10 space-y-5'}>
        {!isUnlocked ? (
          /* PIN Gate Screen */
          <section className="rounded-3xl bg-white border-3 border-black p-6 shadow-[6px_6px_0px_#000] space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-mo-yellow border-2 border-black flex items-center justify-center shrink-0">
                <Lock className="w-6 h-6 text-black" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display uppercase text-3xl text-black leading-none">
                  Accès Équipe Caisse
                </h2>
                <p className="text-xs text-[#333333] font-medium mt-1">
                  Sélectionnez votre agence et entrez le code PIN caissier.
                </p>
              </div>
            </div>

            <form onSubmit={handleUnlockSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="staff-branch-gate"
                  className="block text-xs font-mono font-black uppercase text-[#111111] mb-1.5"
                >
                  Agence
                </label>
                <select
                  id="staff-branch-gate"
                  value={branchId}
                  onChange={(e) => handleBranchChange(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-[#FFF8E7] text-black border-2 border-black font-sans text-sm font-bold cursor-pointer"
                >
                  {branchesInfo.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="staff-pin-input"
                  className="block text-xs font-mono font-black uppercase text-[#111111] mb-1.5"
                >
                  Code PIN
                </label>
                <input
                  id="staff-pin-input"
                  data-staff-pin-input="true"
                  type="password"
                  inputMode="numeric"
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="••••"
                  className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-white text-black placeholder:text-[#555555] border-2 border-black font-mono text-lg font-black tracking-widest"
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
                data-staff-unlock="true"
                disabled={isVerifying || !pin.trim()}
                className="w-full min-h-[52px] rounded-2xl bg-mo-orange hover:bg-mo-yellow disabled:opacity-60 text-black font-sans font-black text-sm uppercase tracking-wider border-2 border-black shadow-[4px_4px_0px_#000] cursor-pointer transition-colors"
              >
                {isVerifying ? 'Vérification...' : 'Ouvrir la caisse MO CLUB'}
              </button>
            </form>
          </section>
        ) : (
          /* Unlocked Cashier Workspace */
          <div data-staff-workspace="true" className="space-y-5">
            {/* Branch Bar + Scanner Trigger */}
            <section className="rounded-3xl bg-white border-3 border-black p-4 sm:p-5 shadow-[5px_5px_0px_#000] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex-1 min-w-[180px]">
                  <label
                    htmlFor="staff-branch-active"
                    className="block text-[11px] font-mono font-black uppercase text-[#333333] mb-1"
                  >
                    Agence active
                  </label>
                  <select
                    id="staff-branch-active"
                    value={lockedBranchId || branchId}
                    disabled={Boolean(lockedBranchId)}
                    onChange={(e) => handleBranchChange(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FFF8E7] disabled:opacity-80 text-black border-2 border-black font-sans text-xs font-black cursor-pointer disabled:cursor-not-allowed"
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
                  className={`min-h-[48px] px-4 py-2.5 rounded-2xl border-2 border-black shadow-[3px_3px_0px_#000] font-sans font-black text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer transition-colors self-end ${
                    isScanning
                      ? 'bg-black text-mo-yellow'
                      : 'bg-mo-yellow hover:bg-mo-orange text-black'
                  }`}
                >
                  {isScanning ? (
                    <>
                      <X className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Fermer Caméra</span>
                    </>
                  ) : (
                    <>
                      <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Scanner QR</span>
                    </>
                  )}
                </button>
              </div>

              {/* Camera Viewport when active */}
              {isScanning && (
                <div className="relative rounded-2xl overflow-hidden border-3 border-black bg-black aspect-[4/3]">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className="w-full h-full object-cover"
                  />
                  <canvas ref={canvasRef} className="hidden" />
                  <div className="pointer-events-none absolute inset-6 border-2 border-mo-yellow rounded-2xl" />
                </div>
              )}

              {cameraError && (
                <div
                  role="alert"
                  className="rounded-xl bg-mo-yellow/40 border-2 border-black px-3.5 py-2.5 text-xs font-bold text-black"
                >
                  {cameraError}
                </div>
              )}

              {/* Manual Phone or Code Lookup */}
              <form onSubmit={handleLookupSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  data-staff-lookup-input="true"
                  dir="ltr"
                  value={lookupQuery}
                  onChange={(e) => setLookupQuery(e.target.value)}
                  placeholder="MO-123456 / 05XX..."
                  aria-label="Code membre ou téléphone"
                  className="flex-1 min-w-0 min-h-[48px] px-3.5 py-2.5 rounded-xl bg-[#FFFDF5] text-black placeholder:text-[#555555] border-2 border-black font-mono text-sm font-bold"
                />
                <button
                  type="submit"
                  disabled={isBusy || !lookupQuery.trim()}
                  className="min-h-[48px] px-4 py-2.5 rounded-xl bg-black hover:bg-mo-orange text-mo-yellow hover:text-black border-2 border-black font-sans font-black text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                >
                  <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Chercher</span>
                </button>
              </form>
            </section>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-2xl bg-rose-100 border-2 border-black px-4 py-3 text-xs font-black text-black"
              >
                {errorMsg}
              </div>
            )}

            {toastMsg && (
              <div
                role="status"
                className="rounded-2xl bg-emerald-300 border-2 border-black px-4 py-3 text-xs font-black text-black flex items-center gap-2 shadow-[3px_3px_0px_#000]"
              >
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{toastMsg}</span>
              </div>
            )}

            {/* Loaded Member Panel */}
            {member && (
              <section className="rounded-3xl bg-white border-3 border-black p-5 shadow-[6px_6px_0px_#000] space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b-2 border-black/15">
                  <div>
                    <span className="font-mono text-xs font-black uppercase text-mo-orange block" dir="ltr">
                      {member.member_code} • {member.phone_e164}
                    </span>
                    <h2 className="font-display uppercase text-3xl text-black leading-tight mt-0.5">
                      {member.full_name}
                    </h2>
                    <span className="font-mono text-xs font-bold text-[#333333]">
                      {member.visits_count} visite(s) • Total cumulé : {member.lifetime_points.toLocaleString()} pts
                    </span>
                  </div>

                  <div className="px-4 py-2 rounded-2xl bg-[#111111] text-mo-yellow border-2 border-black text-center">
                    <span className="block font-mono text-[10px] font-bold uppercase text-[#FFFDF5]/80">
                      Solde Actuel
                    </span>
                    <span className="font-display text-3xl leading-none" dir="ltr">
                      {member.points_balance.toLocaleString()} PTS
                    </span>
                  </div>
                </div>

                {/* Credit Points Box (1 DA = 1 PT) */}
                <div className="space-y-3">
                  <label
                    htmlFor="staff-amount-dzd"
                    className="block text-xs font-mono font-black uppercase text-black"
                  >
                    Montant de l'addition (1 DA = 1 Point)
                  </label>

                  <div className="flex flex-wrap gap-2">
                    {QUICK_AMOUNTS.map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setAmountDzd(String(val))}
                        className={`min-h-[44px] px-3 py-1.5 rounded-xl border-2 border-black font-mono text-xs font-black cursor-pointer transition-colors ${
                          parsedAmount === val
                            ? 'bg-mo-yellow text-black'
                            : 'bg-[#FFF8E7] hover:bg-mo-yellow text-black'
                        }`}
                        dir="ltr"
                      >
                        {val.toLocaleString()} DA
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      id="staff-amount-dzd"
                      type="number"
                      min="50"
                      max="200000"
                      step="10"
                      dir="ltr"
                      value={amountDzd}
                      onChange={(e) => setAmountDzd(e.target.value)}
                      className="sm:w-40 min-h-[52px] px-3.5 py-2.5 rounded-xl bg-[#FFFDF5] text-black border-2 border-black font-mono text-lg font-black"
                    />
                    <button
                      type="button"
                      disabled={isBusy || parsedAmount < 50}
                      onClick={handleEarn}
                      className="flex-1 min-h-[52px] px-4 py-3 rounded-2xl bg-mo-orange hover:bg-mo-yellow disabled:opacity-50 text-black border-2 border-black shadow-[4px_4px_0px_#000] font-sans font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        Créditer +{parsedAmount.toLocaleString()} pts
                      </span>
                    </button>
                  </div>
                </div>

                {/* Reward Redemptions */}
                <div className="pt-4 border-t-2 border-black/15 space-y-2.5">
                  <span className="block text-xs font-mono font-black uppercase text-[#333333]">
                    Échanger une récompense
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={isBusy || member.points_balance < 2000}
                      onClick={() => handleRedeem('classic')}
                      className="min-h-[48px] px-3.5 py-2.5 rounded-xl bg-mo-yellow hover:bg-mo-orange disabled:opacity-40 disabled:cursor-not-allowed text-black border-2 border-black font-sans font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <Gift className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Pizza Classique (−2 000 pts)</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy || member.points_balance < 3500}
                      onClick={() => handleRedeem('vip')}
                      className="min-h-[48px] px-3.5 py-2.5 rounded-xl bg-black hover:bg-mo-orange disabled:opacity-40 disabled:cursor-not-allowed text-mo-yellow hover:text-black border-2 border-black font-sans font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <Crown className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Pizza VIP (−3 500 pts)</span>
                    </button>
                  </div>
                </div>

                {/* Recent Transactions */}
                {transactions.length > 0 && (
                  <div className="pt-4 border-t-2 border-black/15">
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono font-black uppercase text-[#333333] mb-2">
                      <Clock className="w-3.5 h-3.5 text-mo-orange" aria-hidden="true" />
                      <span>Historique ({transactions.length})</span>
                    </span>
                    <div className="divide-y divide-black/10 rounded-xl bg-[#FFF8E7] border-2 border-black px-3 max-h-48 overflow-y-auto">
                      {transactions.map((tx) => (
                        <div key={tx.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-black truncate">
                            {tx.note || tx.tx_type}
                          </span>
                          <span
                            dir="ltr"
                            className={`font-mono font-black shrink-0 ${
                              tx.points_delta >= 0 ? 'text-emerald-700' : 'text-mo-orange'
                            }`}
                          >
                            {tx.points_delta >= 0 ? `+${tx.points_delta}` : tx.points_delta} pts
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-2 text-[11px] font-mono text-[#333333]">
                  <Wallet className="w-3.5 h-3.5 text-mo-orange shrink-0" aria-hidden="true" />
                  <span>Les points crédités mettent automatiquement à jour la carte Google Wallet si activée.</span>
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
