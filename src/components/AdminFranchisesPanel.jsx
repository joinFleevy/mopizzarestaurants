import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Search,
  Phone,
  Mail,
  MapPin,
  Image as ImageIcon,
  Check,
  X,
  Building2,
  FileText
} from 'lucide-react';
import { adminLocales } from './adminLocales.js';

const STATUS_BADGE = {
  new: 'bg-amber-50 text-amber-900 border border-amber-200',
  reviewing: 'bg-sky-50 text-sky-900 border border-sky-200',
  interview: 'bg-purple-50 text-purple-900 border border-purple-200',
  approved: 'bg-emerald-50 text-emerald-900 border border-emerald-200',
  rejected: 'bg-rose-50 text-rose-900 border border-rose-200'
};

export const AdminFranchisesPanel = ({
  lang = 'fr',
  refreshNonce = 0,
  onNewCountChange,
  onSessionExpired
}) => {
  const t = (adminLocales[lang] || adminLocales.fr).franchises;
  const isRtl = lang === 'ar';

  const [applications, setApplications] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    newCount: 0,
    reviewingCount: 0,
    interviewCount: 0,
    approvedCount: 0,
    rejectedCount: 0
  });
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [drafts, setDrafts] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [photoModalItem, setPhotoModalItem] = useState(null);

  const photoDialogRef = useRef(null);

  const fetchApplications = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      const res = await fetch(`/api/admin/franchises?${params.toString()}`, {
        cache: 'no-store'
      });
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Erreur de chargement.');
        return;
      }
      const list = Array.isArray(data.applications) ? data.applications : [];
      setApplications(list);
      if (data.summary) {
        setSummary(data.summary);
        onNewCountChange?.(data.summary.newCount || 0);
      }
      setDrafts((prev) => {
        const next = { ...prev };
        for (const app of list) {
          if (!next[app.id]) {
            next[app.id] = {
              status: app.status,
              hqNotes: app.hq_notes || ''
            };
          }
        }
        return next;
      });
    } catch {
      setErrorMsg('Erreur réseau.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchQuery, onNewCountChange, onSessionExpired]);

  useEffect(() => {
    fetchApplications();
  }, [fetchApplications, refreshNonce]);

  useEffect(() => {
    const dialog = photoDialogRef.current;
    if (!dialog) return;
    if (photoModalItem) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [photoModalItem]);

  const handleSave = async (appId) => {
    const draft = drafts[appId];
    if (!draft) return;
    setSavingId(appId);
    setErrorMsg('');
    setToastMsg('');
    try {
      const res = await fetch('/api/admin/franchises/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: appId,
          status: draft.status,
          hqNotes: draft.hqNotes
        })
      });
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Erreur de mise à jour.');
        return;
      }
      setToastMsg(t.savedToast);
      fetchApplications();
    } catch {
      setErrorMsg('Erreur réseau.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <section className="space-y-5" dir={isRtl ? 'rtl' : 'ltr'}>
      {/* Summary KPIs */}
      <div className="rounded-2xl border border-[#171411]/12 bg-white shadow-[0_4px_16px_rgba(23,20,17,0.04)] grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#171411]/10">
        <div className="p-4">
          <span className="block text-xs font-semibold uppercase tracking-wider text-[#625B51]">
            {t.kpi.newCount}
          </span>
          <span className="font-display font-black text-3xl text-[#B8440A] tabular-nums" dir="ltr">
            {summary.newCount}
          </span>
        </div>
        <div className="p-4">
          <span className="block text-xs font-semibold uppercase tracking-wider text-[#625B51]">
            {t.kpi.reviewingCount}
          </span>
          <span className="font-display font-black text-3xl text-[#171411] tabular-nums" dir="ltr">
            {summary.reviewingCount}
          </span>
        </div>
        <div className="p-4">
          <span className="block text-xs font-semibold uppercase tracking-wider text-[#625B51]">
            {t.kpi.interviewCount}
          </span>
          <span className="font-display font-black text-3xl text-[#171411] tabular-nums" dir="ltr">
            {summary.interviewCount}
          </span>
        </div>
        <div className="p-4">
          <span className="block text-xs font-semibold uppercase tracking-wider text-[#625B51]">
            {t.kpi.total}
          </span>
          <span className="font-display font-black text-3xl text-emerald-700 tabular-nums" dir="ltr">
            {summary.total}
          </span>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {['all', 'new', 'reviewing', 'interview', 'approved', 'rejected'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-[40px] px-3 py-1.5 rounded-[4px] text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                statusFilter === st
                  ? 'bg-[#15110D] text-white'
                  : 'bg-white hover:bg-[#F1EEE7] text-[#3C372F] border border-[#171411]/12'
              }`}
            >
              {st === 'all' ? t.allStatuses : t.statuses[st]}
            </button>
          ))}
        </div>

        <search className="relative w-full md:w-80">
          <Search
            className="w-4 h-4 text-[#625B51] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchPlaceholder}
            className="w-full min-h-[44px] ps-9 pe-3 py-2 rounded-lg bg-white text-[#171411] placeholder:text-[#625B51] border border-[#171411]/15 text-sm font-medium focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
          />
        </search>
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

      {loading ? (
        <p className="font-mono text-sm font-semibold text-[#4F483F]">Chargement...</p>
      ) : applications.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#171411]/20 bg-white px-5 py-10 text-center text-sm font-semibold text-[#4F483F]">
          {t.empty}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {applications.map((app) => {
            const draft = drafts[app.id] || {
              status: app.status,
              hqNotes: app.hq_notes || ''
            };
            const isSaving = savingId === app.id;
            const isPdf = app.local_photo?.toLowerCase().endsWith('.pdf');

            return (
              <article
                key={app.id}
                data-franchise-card={app.application_code}
                className="rounded-2xl border border-[#171411]/12 bg-white p-5 shadow-[0_6px_20px_rgba(23,20,17,0.05)] space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="font-mono text-xs font-bold px-2.5 py-1 rounded-md bg-[#15110D] text-[#F4BC2E]"
                      dir="ltr"
                    >
                      {app.application_code}
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-full font-mono text-xs font-bold uppercase ${
                        STATUS_BADGE[app.status] || STATUS_BADGE.new
                      }`}
                    >
                      {t.statuses[app.status] || app.status}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#F1EEE7] text-xs font-bold text-[#3C372F]">
                      <MapPin className="w-3.5 h-3.5 text-[#B8440A]" aria-hidden="true" />
                      <span>{app.city}</span>
                    </span>
                  </div>

                  <span className="font-mono text-xs text-[#625B51]" dir="ltr">
                    {app.created_at ? app.created_at.slice(0, 10) : ''}
                  </span>
                </div>

                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-display font-black uppercase text-xl sm:text-2xl text-[#171411]">
                    {[app.civility, app.first_name, app.last_name].filter(Boolean).join(' ')}
                  </h3>
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#B8440A]">
                    {[app.professional_status, app.local_status].filter(Boolean).join(' · ')}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <a
                    href={`tel:${app.phone_e164}`}
                    dir="ltr"
                    className="min-h-[40px] px-3 py-1.5 rounded-[4px] bg-[#FBFAF7] hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/15 font-mono text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#B8440A]" aria-hidden="true" />
                    <span>{app.phone_e164}</span>
                  </a>

                  <a
                    href={`mailto:${app.email}`}
                    dir="ltr"
                    className="min-h-[40px] px-3 py-1.5 rounded-[4px] bg-[#FBFAF7] hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/15 font-mono text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#B8440A]" aria-hidden="true" />
                    <span>{app.email}</span>
                  </a>

                  {app.local_photo && (
                    isPdf ? (
                      <a
                        href={`/api/admin/franchises/photo?id=${encodeURIComponent(app.id)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[40px] px-3 py-1.5 rounded-[4px] bg-[#15110D] hover:bg-[#C4490B] text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors"
                      >
                        <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t.viewPhoto} (PDF)</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPhotoModalItem(app)}
                        className="min-h-[40px] px-3 py-1.5 rounded-[4px] bg-[#15110D] hover:bg-[#C4490B] text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t.viewPhoto}</span>
                      </button>
                    )
                  )}
                </div>

                {/* Premises Metrics (only shown when legacy/extra fields are present) */}
                {(app.surface_area || app.local_location || app.investment_dzd) && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl bg-[#FBFAF7] border border-[#171411]/10 p-3.5 text-sm">
                    <div>
                      <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#625B51]">
                        {t.surface}
                      </span>
                      <span className="font-semibold text-[#171411]">
                        {app.surface_area || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#625B51]">
                        {t.location}
                      </span>
                      <span className="font-semibold text-[#171411]">
                        {app.local_location || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#625B51]">
                        {t.investment}
                      </span>
                      <span className="font-mono font-bold text-[#B8440A]" dir="ltr">
                        {app.investment_dzd || '—'}
                      </span>
                    </div>
                  </div>
                )}

                {app.project_description && (
                  <div className="text-sm text-[#3C372F] bg-[#F1EEE7]/70 rounded-xl p-3.5 leading-relaxed">
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#625B51] mb-1">
                      {t.project}
                    </span>
                    <p>{app.project_description}</p>
                  </div>
                )}

                {/* HQ Review Controls */}
                <div className="pt-2 border-t border-[#171411]/10 flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <select
                    aria-label={app.application_code}
                    value={draft.status}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [app.id]: { ...draft, status: e.target.value }
                      }))
                    }
                    className="min-h-[44px] px-3 rounded-lg bg-[#FBFAF7] border border-[#171411]/16 text-sm font-bold text-[#171411] focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
                  >
                    {['new', 'reviewing', 'interview', 'approved', 'rejected'].map((st) => (
                      <option key={st} value={st}>
                        {t.statuses[st]}
                      </option>
                    ))}
                  </select>

                  <input
                    type="text"
                    value={draft.hqNotes}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [app.id]: { ...draft, hqNotes: e.target.value }
                      }))
                    }
                    placeholder={t.notesPlaceholder}
                    aria-label={t.notesLabel}
                    className="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border border-[#171411]/16 text-sm font-medium focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
                  />

                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => handleSave(app.id)}
                    className="min-h-[44px] px-4 py-2 rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] disabled:opacity-60 text-white font-bold text-xs uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0"
                  >
                    <Building2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{isSaving ? t.savingBtn : t.saveBtn}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Local Photo Lightbox */}
      <dialog
        ref={photoDialogRef}
        onCancel={(e) => {
          e.preventDefault();
          setPhotoModalItem(null);
        }}
        onClick={(e) => {
          if (e.target === photoDialogRef.current) setPhotoModalItem(null);
        }}
        className="m-auto max-w-3xl w-[92vw] rounded-2xl bg-[#15110D] text-white p-0 border border-white/15 backdrop:bg-[#15110D]/80 overflow-hidden"
      >
        {photoModalItem && (
          <div>
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/12">
              <span className="font-mono text-sm font-bold text-[#F4BC2E]">
                {photoModalItem.application_code} · {photoModalItem.first_name}{' '}
                {photoModalItem.last_name}
              </span>
              <button
                type="button"
                onClick={() => setPhotoModalItem(null)}
                aria-label="Fermer"
                className="min-w-[40px] min-h-[40px] rounded-[4px] bg-white/10 hover:bg-[#C4490B] text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="bg-black flex items-center justify-center p-2">
              <img
                src={`/api/admin/franchises/photo?id=${encodeURIComponent(photoModalItem.id)}`}
                alt={photoModalItem.application_code}
                className="max-h-[75vh] w-auto object-contain"
              />
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
};
