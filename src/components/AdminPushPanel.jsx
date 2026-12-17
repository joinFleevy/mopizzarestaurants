import React, { useState, useEffect, useCallback } from 'react';
import { Megaphone, Bell, Check, Send, Smartphone, Sparkles, Clock } from 'lucide-react';
import { adminLocales } from './adminLocales.js';

export const AdminPushPanel = ({ lang = 'fr', refreshNonce = 0, onSessionExpired }) => {
  const t = (adminLocales[lang] || adminLocales.fr).push;
  const isRtl = lang === 'ar';

  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [classId, setClassId] = useState('mo_club_loyalty_v1');
  const [pushesLast24h, setPushesLast24h] = useState(0);
  const [maxPushesPer24h, setMaxPushesPer24h] = useState(3);
  const [recentMessages, setRecentMessages] = useState([]);

  const [header, setHeader] = useState('');
  const [body, setBody] = useState('');
  const [notify, setNotify] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const fetchStatus = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/wallet/broadcast', { cache: 'no-store' });
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Erreur de chargement Google Wallet.');
        return;
      }
      setConfigured(Boolean(data.configured));
      if (data.classId) setClassId(data.classId);
      setPushesLast24h(Number(data.pushesLast24h || 0));
      setMaxPushesPer24h(Number(data.maxPushesPer24h || 3));
      setRecentMessages(Array.isArray(data.recentMessages) ? data.recentMessages : []);
      if (data.error) setErrorMsg(data.error);
    } catch {
      setErrorMsg('Erreur réseau.');
    } finally {
      setLoading(false);
    }
  }, [onSessionExpired]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus, refreshNonce]);

  const applyPreset = (preset) => {
    setHeader(preset.header);
    setBody(preset.body);
    setConfirming(false);
    setErrorMsg('');
    setToastMsg('');
  };

  const canPrepare = header.trim().length >= 2 && body.trim().length >= 4 && configured && !sending;

  const handleSend = async () => {
    if (!canPrepare) return;
    setSending(true);
    setErrorMsg('');
    setToastMsg('');
    try {
      const res = await fetch('/api/admin/wallet/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          header: header.trim(),
          body: body.trim(),
          notify
        })
      });
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Erreur lors de l’envoi.');
        setConfirming(false);
        return;
      }

      setPushesLast24h(Number(data.pushesLast24h ?? pushesLast24h));
      setRecentMessages(Array.isArray(data.recentMessages) ? data.recentMessages : recentMessages);
      setHeader('');
      setBody('');
      setConfirming(false);
      setToastMsg(t.sentToast);
    } catch {
      setErrorMsg('Erreur réseau lors de l’envoi.');
      setConfirming(false);
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="space-y-5" dir={isRtl ? 'rtl' : 'ltr'}>
      {/* Header & Live Quota Bar */}
      <div className="rounded-2xl border border-[#171411]/12 bg-white p-5 shadow-[0_6px_20px_rgba(23,20,17,0.05)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-[#C4490B] shrink-0" aria-hidden="true" />
            <h2 className="font-display font-black uppercase text-2xl sm:text-3xl tracking-[-0.02em] text-[#171411]">
              {t.title}
            </h2>
          </div>
          <p className="text-sm text-[#4F483F] max-w-2xl">{t.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="rounded-xl bg-[#FBFAF7] border border-[#171411]/12 px-3.5 py-2">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#625B51]">
              {t.classLabel}
            </span>
            <span className="font-mono text-xs font-bold text-[#171411]" dir="ltr">
              {classId.split('.').pop()}
            </span>
          </div>

          <div
            className={`rounded-xl border px-3.5 py-2 ${
              pushesLast24h >= maxPushesPer24h
                ? 'bg-rose-50 border-rose-200'
                : 'bg-[#15110D] border-[#15110D] text-white'
            }`}
          >
            <span
              className={`block text-[10px] font-semibold uppercase tracking-wider ${
                pushesLast24h >= maxPushesPer24h ? 'text-rose-700' : 'text-white/70'
              }`}
            >
              {t.quotaLabel}
            </span>
            <span
              className={`font-mono text-sm font-bold tabular-nums ${
                pushesLast24h >= maxPushesPer24h ? 'text-rose-900' : 'text-[#F4BC2E]'
              }`}
              dir="ltr"
            >
              {pushesLast24h} / {maxPushesPer24h}
            </span>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-semibold text-rose-900">
          {errorMsg}
        </div>
      )}

      {toastMsg && (
        <div role="status" className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-semibold text-emerald-900 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Composer + Live Lock-Screen Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 rounded-2xl border border-[#171411]/12 bg-white p-5 sm:p-6 shadow-[0_6px_20px_rgba(23,20,17,0.05)] space-y-4">
          {/* Quick Presets */}
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#625B51]">
              <Sparkles className="w-3.5 h-3.5 text-[#B8440A]" aria-hidden="true" />
              <span>{t.presetsLabel}</span>
            </span>
            <div className="flex flex-wrap gap-2">
              {t.presets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="min-h-[38px] px-3 py-1.5 rounded-[4px] bg-[#FBFAF7] hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/15 text-xs font-bold cursor-pointer transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Title Input */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="push-header"
                className="text-xs font-semibold uppercase tracking-wider text-[#3C372F]"
              >
                {t.headerLabel}
              </label>
              <span className="font-mono text-[11px] text-[#625B51]" dir="ltr">
                {header.length}/60
              </span>
            </div>
            <input
              id="push-header"
              type="text"
              maxLength={60}
              value={header}
              onChange={(e) => {
                setHeader(e.target.value);
                setConfirming(false);
              }}
              placeholder={t.headerPlaceholder}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border border-[#171411]/16 text-base font-medium focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
            />
          </div>

          {/* Body Textarea */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="push-body"
                className="text-xs font-semibold uppercase tracking-wider text-[#3C372F]"
              >
                {t.bodyLabel}
              </label>
              <span className="font-mono text-[11px] text-[#625B51]" dir="ltr">
                {body.length}/240
              </span>
            </div>
            <textarea
              id="push-body"
              rows={3}
              maxLength={240}
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                setConfirming(false);
              }}
              placeholder={t.bodyPlaceholder}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border border-[#171411]/16 text-base font-medium leading-snug focus:outline-hidden focus:ring-2 focus:ring-[#ED732D] resize-y"
            />
          </div>

          {/* Lock-screen Toggle */}
          <label className="flex items-start gap-2.5 rounded-xl bg-[#FBFAF7] border border-[#171411]/10 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={notify}
              onChange={(e) => {
                setNotify(e.target.checked);
                setConfirming(false);
              }}
              className="mt-0.5 w-4 h-4 accent-[#C4490B]"
            />
            <span className="text-xs sm:text-sm">
              <span className="font-bold text-[#171411] block">{t.notifyLabel}</span>
              <span className="text-[#625B51]">{t.notifyHint}</span>
            </span>
          </label>

          <p className="text-xs text-[#625B51]">{t.quotaHint}</p>

          {/* 2-Step Confirm & Send */}
          {!confirming ? (
            <button
              type="button"
              disabled={!canPrepare}
              onClick={() => setConfirming(true)}
              className="min-h-[48px] px-6 py-2.5 rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] disabled:opacity-45 text-white font-bold text-xs sm:text-sm uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t.sendBtn}</span>
            </button>
          ) : (
            <div className="rounded-xl bg-[#FFFBEB] border border-[#F4BC2E] p-3.5 space-y-3">
              <p className="text-sm font-bold text-[#171411]">{t.confirmPrompt}</p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={sending}
                  onClick={handleSend}
                  data-confirm-push-btn="true"
                  className="min-h-[44px] px-5 py-2 rounded-[4px] bg-[#15110D] hover:bg-[#C4490B] disabled:opacity-60 text-white font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <Bell className="w-4 h-4 text-[#F4BC2E]" aria-hidden="true" />
                  <span>{sending ? t.sendingBtn : t.confirmBtn}</span>
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => setConfirming(false)}
                  className="min-h-[44px] px-4 py-2 rounded-[4px] bg-white hover:bg-[#F1EEE7] text-[#3C372F] border border-[#171411]/15 font-bold text-xs uppercase tracking-wider cursor-pointer transition-colors"
                >
                  {t.cancelBtn}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Android Lock-Screen Live Preview */}
        <div className="lg:col-span-5 rounded-2xl bg-[#15110D] text-white p-5 sm:p-6 shadow-[0_14px_36px_rgba(23,20,17,0.18)] space-y-4">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-white/70">
            <span className="inline-flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-[#F4BC2E]" aria-hidden="true" />
              <span>{t.previewLabel}</span>
            </span>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/15 p-4 space-y-2 backdrop-blur-xs">
            <div className="flex items-center justify-between gap-2 text-xs text-white/75">
              <div className="flex items-center gap-2">
                <img src="/logo.svg" alt="" className="w-5 h-5 rounded-full bg-[#ED732D]" />
                <span className="font-semibold">{t.previewApp}</span>
              </div>
              <span>{t.previewNow}</span>
            </div>

            <div className="text-sm sm:text-base font-bold text-white leading-snug">
              {header.trim() || t.previewEmptyHeader}
            </div>
            <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
              {body.trim() || t.previewEmptyBody}
            </p>
          </div>
        </div>
      </div>

      {/* Recent Sent Broadcasts */}
      <div className="rounded-2xl border border-[#171411]/12 bg-white p-5 shadow-[0_6px_20px_rgba(23,20,17,0.05)] space-y-3">
        <h3 className="font-display font-black uppercase text-lg text-[#171411]">
          {t.historyTitle}
        </h3>

        {loading ? (
          <p className="font-mono text-sm text-[#625B51]">Chargement...</p>
        ) : recentMessages.length === 0 ? (
          <p className="text-sm text-[#625B51]">{t.historyEmpty}</p>
        ) : (
          <div className="divide-y divide-[#171411]/10">
            {recentMessages.map((msg) => (
              <div key={msg.id} className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="font-bold text-sm text-[#171411]">{msg.header}</div>
                  <p className="text-xs sm:text-sm text-[#4F483F]">{msg.body}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-full font-mono text-[11px] font-bold ${
                      msg.messageType === 'TEXT_AND_NOTIFY'
                        ? 'bg-amber-50 text-amber-900 border border-amber-200'
                        : 'bg-[#F1EEE7] text-[#3C372F]'
                    }`}
                  >
                    {msg.messageType === 'TEXT_AND_NOTIFY' ? t.typePush : t.typeSilent}
                  </span>
                  {msg.sentAt && (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#625B51]" dir="ltr">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      <span>{msg.sentAt.slice(0, 16).replace('T', ' ')}</span>
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
