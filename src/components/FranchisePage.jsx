import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowRight,
  ArrowLeft,
  FileDown,
  Upload,
  Check,
  X,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  MapPin,
  AlertCircle
} from 'lucide-react';
import { franchiseLocales } from './franchiseLocales.js';
import branchesInfo from '../data/branches_info.json';
import { mediaUrl } from '../utils/mediaUrl.js';

const CONCEPT_ITEMS = [
  { id: 'v1-1', variant: 'v1', src: mediaUrl('/images/franchise/concept-v1-1.webp') },
  { id: 'v1-2', variant: 'v1', src: mediaUrl('/images/franchise/concept-v1-2.webp') },
  { id: 'v1-3', variant: 'v1', src: mediaUrl('/images/franchise/concept-v1-3.webp') },
  { id: 'v1-4', variant: 'v1', src: mediaUrl('/images/franchise/concept-v1-4.webp') },
  { id: 'v2-1', variant: 'v2', src: mediaUrl('/images/franchise/concept-v2-1.webp') },
  { id: 'v2-2', variant: 'v2', src: mediaUrl('/images/franchise/concept-v2-2.webp') },
  { id: 'v2-3', variant: 'v2', src: mediaUrl('/images/franchise/concept-v2-3.webp') },
  { id: 'v2-4', variant: 'v2', src: mediaUrl('/images/franchise/concept-v2-4.webp') }
];

const PDF_URL = mediaUrl('/docs/MO_PIZZA_Local.pdf');

const InstagramIcon = ({ size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
  </svg>
);

const TikTokIcon = ({ size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" />
  </svg>
);

export const FranchisePage = () => {
  const [lang, setLangState] = useState('fr');
  const [heroVariant, setHeroVariant] = useState('v1');
  const [conceptTab, setConceptTab] = useState('v1');
  const [lightboxIndex, setLightboxIndex] = useState(null);

  // Form state
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [civility, setCivility] = useState('Monsieur');
  const [birthDate, setBirthDate] = useState('');
  const [postalAddress, setPostalAddress] = useState('');
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [professionalStatus, setProfessionalStatus] = useState('Entrepreneur');
  const [localStatus, setLocalStatus] = useState("Propriétaire d'un local commercial");
  const [surfaceArea, setSurfaceArea] = useState('');
  const [localLocation, setLocalLocation] = useState('');
  const [investmentDzd, setInvestmentDzd] = useState('');
  const [projectDescription, setProjectDescription] = useState('');
  const [localPhoto, setLocalPhoto] = useState(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState('');
  const [honeypot, setHoneypot] = useState('');

  const [touchedFields, setTouchedFields] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [submittedReceipt, setSubmittedReceipt] = useState(null);

  const dialogRef = useRef(null);
  const formRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('mopizza_lang');
      if (saved && ['fr', 'ar', 'en'].includes(saved)) {
        setLangState(saved);
      } else if (navigator.language && navigator.language.startsWith('ar')) {
        setLangState('ar');
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
      document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    }
  }, [lang]);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    };
  }, [photoPreviewUrl]);

  const setLang = (nextLang) => {
    setLangState(nextLang);
    try {
      localStorage.setItem('mopizza_lang', nextLang);
    } catch {
      // Ignore storage errors
    }
  };

  const t = franchiseLocales[lang] || franchiseLocales.fr;
  const isRtl = lang === 'ar';
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  const visibleConceptItems =
    conceptTab === 'all'
      ? CONCEPT_ITEMS
      : CONCEPT_ITEMS.filter((item) => item.variant === conceptTab);

  // Sync native <dialog> lightbox open/close
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (lightboxIndex !== null) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [lightboxIndex]);

  // Keyboard navigation inside lightbox
  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e) => {
      if (e.key === 'ArrowRight') {
        setLightboxIndex((i) => (i === null ? null : (i + 1) % CONCEPT_ITEMS.length));
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((i) =>
          i === null ? null : (i - 1 + CONCEPT_ITEMS.length) % CONCEPT_ITEMS.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex]);

  const validateField = (name, val) => {
    const v = String(val ?? '').trim();
    if (name === 'last_name' || name === 'first_name' || name === 'postal_address' || name === 'city') {
      return v.length >= 2 ? '' : t.form.errors.required;
    }
    if (name === 'phone') {
      const compact = v.replace(/[\s().-]+/g, '');
      if (!v) return t.form.errors.required;
      if (!/^(0[567]\d{8}|(\+|00)?213[567]\d{8}|\+\d{8,15})$/.test(compact)) {
        return t.form.errors.phone;
      }
      return '';
    }
    if (name === 'email') {
      if (!v) return t.form.errors.required;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return t.form.errors.email;
      return '';
    }
    return '';
  };

  const handleFieldBlur = (name, val) => {
    setTouchedFields((prev) => ({ ...prev, [name]: true }));
    const err = validateField(name, val);
    setFieldErrors((prev) => ({ ...prev, [name]: err }));
    if (err) {
      setLiveAnnouncement(err);
    }
  };

  const handleFieldChange = (name, val, setter) => {
    setter(val);
    if (touchedFields[name] || submitAttempted) {
      const err = validateField(name, val);
      setFieldErrors((prev) => ({ ...prev, [name]: err }));
    }
  };

  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0] || null;
    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
      setPhotoPreviewUrl('');
    }
    if (!file) {
      setLocalPhoto(null);
      setFieldErrors((prev) => ({ ...prev, local_photo: '' }));
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setLocalPhoto(null);
      setFieldErrors((prev) => ({ ...prev, local_photo: t.form.errors.fileSize }));
      setLiveAnnouncement(t.form.errors.fileSize);
      return;
    }
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];
    if (file.type && !allowed.includes(file.type.toLowerCase())) {
      setLocalPhoto(null);
      setFieldErrors((prev) => ({ ...prev, local_photo: t.form.errors.fileType }));
      setLiveAnnouncement(t.form.errors.fileType);
      return;
    }
    setLocalPhoto(file);
    setFieldErrors((prev) => ({ ...prev, local_photo: '' }));
    if (file.type.startsWith('image/')) {
      setPhotoPreviewUrl(URL.createObjectURL(file));
    }
  };

  const clearPhoto = () => {
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    setPhotoPreviewUrl('');
    setLocalPhoto(null);
    setFieldErrors((prev) => ({ ...prev, local_photo: '' }));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    setSubmitAttempted(true);
    setServerError('');

    const valuesMap = {
      last_name: lastName,
      first_name: firstName,
      postal_address: postalAddress,
      city,
      phone,
      email
    };

    const nextErrors = {};
    let firstInvalidName = null;
    for (const [k, v] of Object.entries(valuesMap)) {
      const err = validateField(k, v);
      if (err) {
        nextErrors[k] = err;
        if (!firstInvalidName) firstInvalidName = k;
      }
    }

    setFieldErrors(nextErrors);
    setTouchedFields({
      last_name: true,
      first_name: true,
      postal_address: true,
      city: true,
      phone: true,
      email: true
    });

    if (firstInvalidName) {
      const targetEl = formRef.current?.querySelector(`[name="${firstInvalidName}"]`);
      if (targetEl && typeof targetEl.focus === 'function') {
        targetEl.focus();
      }
      setLiveAnnouncement(nextErrors[firstInvalidName]);
      return;
    }

    setIsSubmitting(true);
    try {
      const fd = new FormData();
      fd.set('last_name', lastName.trim());
      fd.set('first_name', firstName.trim());
      fd.set('civility', civility);
      fd.set('birth_date', birthDate);
      fd.set('postal_address', postalAddress.trim());
      fd.set('city', city.trim());
      fd.set('phone', phone.trim());
      fd.set('email', email.trim());
      fd.set('professional_status', professionalStatus);
      fd.set('local_status', localStatus);
      fd.set('surface_area', surfaceArea.trim());
      fd.set('local_location', localLocation.trim());
      fd.set('investment_dzd', investmentDzd.trim());
      fd.set('project_description', projectDescription.trim());
      fd.set('website_url', honeypot);
      if (localPhoto) {
        fd.set('local_photo', localPhoto, localPhoto.name);
      }

      const res = await fetch('/api/franchise/apply', {
        method: 'POST',
        body: fd
      });
      const data = await res.json();
      if (!res.ok) {
        setServerError(data.error || 'Erreur lors de l’envoi du formulaire.');
        setLiveAnnouncement(data.error || 'Erreur lors de l’envoi du formulaire.');
        return;
      }

      setSubmittedReceipt({
        applicationCode: data.applicationCode,
        applicantName: data.applicantName,
        city: data.city
      });
      setLiveAnnouncement(`${t.form.success.title} (${data.applicationCode})`);
    } catch {
      const msg = 'Impossible de joindre le serveur. Vérifiez votre connexion.';
      setServerError(msg);
      setLiveAnnouncement(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForNew = () => {
    setSubmittedReceipt(null);
    setLastName('');
    setFirstName('');
    setBirthDate('');
    setPostalAddress('');
    setCity('');
    setPhone('');
    setEmail('');
    setSurfaceArea('');
    setLocalLocation('');
    setInvestmentDzd('');
    setProjectDescription('');
    clearPhoto();
    setTouchedFields({});
    setFieldErrors({});
    setSubmitAttempted(false);
    setServerError('');
  };

  const heroImage =
    heroVariant === 'v1'
      ? mediaUrl('/images/franchise/concept-v1-1.webp')
      : mediaUrl('/images/franchise/concept-v2-2.webp');

  const activeLightboxItem = lightboxIndex !== null ? CONCEPT_ITEMS[lightboxIndex] : null;

  return (
    <div
      className="min-h-screen bg-[#FBFAF7] text-[#171411] font-sans selection:bg-[#ED732D] selection:text-white"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      {/* Polite single live region for accessible validation & form announcements */}
      <div className="sr-only" aria-live="polite" role="status">
        {liveAnnouncement}
      </div>

      {/* Sticky Editorial Header */}
      <header className="sticky top-0 z-40 bg-[#FBFAF7]/92 backdrop-blur-md border-b border-[#171411]/10">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 sm:h-[76px] flex items-center justify-between gap-3">
          <a href="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#ED732D] border border-[#171411]/15 overflow-hidden shrink-0">
              <img
                src="/logo.svg"
                alt="MO PIZZA"
                width="40"
                height="40"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex flex-col">
              <span
                className="text-lg sm:text-2xl uppercase tracking-tight text-[#C4490B] leading-none"
                style={{ fontFamily: 'var(--font-logo)' }}
              >
                {t.nav.brand}
              </span>
              <span className="hidden sm:block text-[11px] font-semibold tracking-[0.2em] text-[#625B51] uppercase mt-0.5">
                {t.nav.subBrand}
              </span>
            </div>
          </a>

          <nav className="hidden md:flex items-center gap-7" aria-label="Franchise navigation">
            <a
              href="#concept"
              className="text-[13px] font-semibold uppercase tracking-[0.1em] text-[#3C372F] hover:text-[#171411] transition-colors"
            >
              {t.nav.concept}
            </a>
            <a
              href="#candidature"
              className="text-[13px] font-semibold uppercase tracking-[0.1em] text-[#3C372F] hover:text-[#171411] transition-colors"
            >
              {t.nav.apply}
            </a>
            <a
              href="/"
              className="text-[13px] font-semibold uppercase tracking-[0.1em] text-[#B8440A] hover:text-[#171411] transition-colors"
            >
              {t.nav.backToSite}
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href="#candidature"
              className="hidden sm:inline-flex min-h-[44px] px-4 rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] text-white font-bold text-[13px] uppercase tracking-[0.08em] items-center gap-1.5 transition-colors"
            >
              <span>{t.nav.apply}</span>
              <ArrowIcon className="w-3.5 h-3.5" aria-hidden="true" />
            </a>

            <div
              role="group"
              aria-label="Language selector"
              className="flex items-center rounded-[4px] border border-[#171411]/15 bg-white p-0.5"
            >
              {['en', 'ar', 'fr'].map((code) => (
                <button
                  key={code}
                  type="button"
                  data-lang={code}
                  onClick={() => setLang(code)}
                  aria-pressed={lang === code}
                  className={`min-w-[38px] min-h-[38px] px-2 rounded-[3px] text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                    lang === code
                      ? 'bg-[#171411] text-white'
                      : 'text-[#625B51] hover:text-[#171411]'
                  }`}
                >
                  {code.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <main>
        {/* BAND 1: Architectural Hero & Interactive Concept Preview */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-12 sm:pt-12 sm:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-5 space-y-6">
              <h1
                className={`font-black uppercase text-[#171411] ${
                  isRtl
                    ? 'text-4xl sm:text-5xl leading-[1.14] tracking-normal'
                    : 'text-4xl sm:text-5xl lg:text-[54px] leading-[0.94] tracking-[-0.03em]'
                }`}
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {t.hero.title}
              </h1>

              <p className="text-base sm:text-lg text-[#3C372F] leading-relaxed max-w-[54ch]">
                {t.hero.subtitle}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#candidature"
                  className="min-h-[48px] px-6 py-3 rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] text-white font-bold text-sm uppercase tracking-[0.08em] inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>{t.hero.ctaPrimary}</span>
                  <ArrowIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                </a>

                <a
                  href={PDF_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[48px] px-5 py-3 rounded-[4px] bg-white hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/16 font-bold text-sm uppercase tracking-[0.06em] inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <FileDown className="w-4 h-4 text-[#B8440A] shrink-0" aria-hidden="true" />
                  <span>{t.hero.ctaPdf}</span>
                </a>
              </div>

              <p className="text-xs font-mono font-semibold text-[#625B51] pt-1">
                {t.hero.architectCredit}
              </p>
            </div>

            <div className="lg:col-span-7 space-y-3">
              <div className="relative rounded-2xl overflow-hidden border border-[#171411]/12 bg-[#15110D] shadow-[0_20px_50px_rgba(23,20,17,0.12)] aspect-[16/9]">
                <img
                  src={heroImage}
                  alt={
                    heroVariant === 'v1' ? t.hero.variant1Label : t.hero.variant2Label
                  }
                  width="1280"
                  height="723"
                  className="w-full h-full object-cover"
                  fetchPriority="high"
                />
              </div>

              {/* Variant Switcher directly beneath the architectural frame */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-[4px] border border-[#171411]/15 bg-white p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => setHeroVariant('v1')}
                    aria-pressed={heroVariant === 'v1'}
                    className={`min-h-[40px] px-3.5 rounded-[3px] text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                      heroVariant === 'v1'
                        ? 'bg-[#15110D] text-white'
                        : 'text-[#3C372F] hover:text-[#171411]'
                    }`}
                  >
                    {t.hero.variant1Label}
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeroVariant('v2')}
                    aria-pressed={heroVariant === 'v2'}
                    className={`min-h-[40px] px-3.5 rounded-[3px] text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                      heroVariant === 'v2'
                        ? 'bg-[#15110D] text-white'
                        : 'text-[#3C372F] hover:text-[#171411]'
                    }`}
                  >
                    {t.hero.variant2Label}
                  </button>
                </div>

                <a
                  href="#concept"
                  className="text-xs font-bold uppercase tracking-wider text-[#B8440A] hover:underline px-2 py-2"
                >
                  {t.concept.tabs[2].label} →
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* BAND 2: Dark Espresso Network Proof Strip */}
        <section className="mo-check-dark bg-[#15110D] text-[#FBFAF7] py-12 sm:py-16 px-4 sm:px-6 lg:px-8">
          <div className="max-w-7xl mx-auto space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/12 pb-6">
              <h2
                className={`font-black uppercase text-white ${
                  isRtl
                    ? 'text-2xl sm:text-3xl leading-[1.15]'
                    : 'text-2xl sm:text-4xl leading-[0.95] tracking-[-0.02em]'
                }`}
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {t.network.heading}
              </h2>
              <p className="text-sm sm:text-base text-white/80 max-w-md">
                {t.network.branches}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/12">
              {t.network.items.map((item) => (
                <div key={item.title} className="py-5 md:py-0 md:px-6 first:pt-0 md:first:ps-0 last:pb-0">
                  <h3
                    className="font-bold uppercase text-lg text-[#F4BC2E]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {item.title}
                  </h3>
                  <p className="text-sm text-white/80 mt-2 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              {branchesInfo.map((b) => (
                <span
                  key={b.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-white/15 bg-white/5 text-xs font-mono text-white/90"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#ED732D]" aria-hidden="true" />
                  <span>{b.name}</span>
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* BAND 3: Architectural Concept Lookbook (Putty #F1EEE7) */}
        <section id="concept" className="bg-[#F1EEE7] py-14 sm:py-20 px-4 sm:px-6 lg:px-8 border-b border-[#171411]/10">
          <div className="max-w-7xl mx-auto space-y-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
              <div className="space-y-3 max-w-2xl">
                <h2
                  className={`font-black uppercase text-[#171411] ${
                    isRtl
                      ? 'text-3xl sm:text-4xl leading-[1.14]'
                      : 'text-3xl sm:text-4xl leading-[0.94] tracking-[-0.025em]'
                  }`}
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {t.concept.heading}
                </h2>
                <p className="text-base text-[#3C372F] leading-relaxed">{t.concept.subtitle}</p>
              </div>

              <a
                href={PDF_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[48px] px-5 py-3 rounded-[4px] bg-[#15110D] hover:bg-[#C4490B] text-white font-bold text-xs sm:text-sm uppercase tracking-[0.08em] inline-flex items-center justify-center gap-2 transition-colors shrink-0 self-start lg:self-auto"
              >
                <FileDown className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t.concept.pdfBtn}</span>
              </a>
            </div>

            {/* Variant Tabs */}
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="Interior concept variants">
                {t.concept.tabs.map((tab) => {
                  const active = conceptTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setConceptTab(tab.id)}
                      className={`min-h-[44px] px-4 py-2 rounded-[4px] text-xs sm:text-sm font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#C4490B] text-white'
                          : 'bg-white hover:bg-[#FBFAF7] text-[#171411] border border-[#171411]/12'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-sm font-medium text-[#3C372F]">
                {t.concept.tabs.find((tab) => tab.id === conceptTab)?.summary}
              </p>
            </div>

            {/* Architectural Gallery Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
              {visibleConceptItems.map((item) => {
                const globalIdx = CONCEPT_ITEMS.findIndex((c) => c.id === item.id);
                const caption = t.concept.captions[item.id] || item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLightboxIndex(globalIdx)}
                    className="group relative rounded-xl overflow-hidden border border-[#171411]/12 bg-white text-start cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#ED732D] transition-shadow hover:shadow-[0_20px_40px_rgba(23,20,17,0.10)]"
                  >
                    <div className="aspect-[16/9] overflow-hidden bg-[#15110D]">
                      <img
                        src={item.src}
                        alt={caption}
                        width="1280"
                        height="723"
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                    </div>
                    <div className="px-4 py-3 flex items-center justify-between gap-3 bg-white border-t border-[#171411]/10">
                      <span className="text-sm font-semibold text-[#171411] truncate">
                        {caption}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-mono font-bold uppercase text-[#B8440A] shrink-0">
                        <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t.concept.zoomHint}</span>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* BAND 4: Official 15-Field Franchise Application Form */}
        <section id="candidature" className="py-14 sm:py-20 px-4 sm:px-6 lg:px-8 bg-[#FBFAF7]">
          <div className="max-w-4xl mx-auto space-y-8">
            <div className="space-y-3">
              <h2
                className={`font-black uppercase text-[#171411] ${
                  isRtl
                    ? 'text-3xl sm:text-4xl leading-[1.14]'
                    : 'text-3xl sm:text-5xl leading-[0.94] tracking-[-0.025em]'
                }`}
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {t.form.heading}
              </h2>
              <p className="text-base text-[#3C372F] leading-relaxed max-w-[65ch]">
                {t.form.subtitle}
              </p>
              <p className="text-xs font-mono font-semibold text-[#625B51]">
                {t.form.requiredNote}
              </p>
            </div>

            {submittedReceipt ? (
              <div
                data-franchise-success="true"
                className="rounded-2xl bg-white border border-emerald-300 p-6 sm:p-8 shadow-[0_20px_50px_rgba(23,20,17,0.08)] space-y-5"
              >
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold uppercase tracking-wider">
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>{t.form.success.badge}</span>
                </div>

                <h3
                  className="font-black uppercase text-2xl sm:text-3xl text-[#171411]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {t.form.success.title}
                </h3>

                <div className="rounded-xl bg-[#FBFAF7] border border-[#171411]/10 p-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="block text-xs font-semibold uppercase tracking-wider text-[#625B51]">
                      {t.form.success.refLabel}
                    </span>
                    <span
                      className="font-mono text-2xl font-bold text-[#B8440A]"
                      dir="ltr"
                    >
                      {submittedReceipt.applicationCode}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-[#171411]">
                    {submittedReceipt.applicantName} · {submittedReceipt.city}
                  </div>
                </div>

                <p className="text-sm sm:text-base text-[#3C372F] leading-relaxed">
                  {t.form.success.subtitle}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={resetForNew}
                    className="min-h-[48px] px-5 py-2.5 rounded-[4px] bg-[#15110D] hover:bg-[#C4490B] text-white font-bold text-xs sm:text-sm uppercase tracking-wider cursor-pointer transition-colors"
                  >
                    {t.form.success.newBtn}
                  </button>
                  <a
                    href="/"
                    className="min-h-[48px] px-5 py-2.5 rounded-[4px] bg-white hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/15 font-bold text-xs sm:text-sm uppercase tracking-wider inline-flex items-center transition-colors"
                  >
                    {t.form.success.menuBtn}
                  </a>
                </div>
              </div>
            ) : (
              <form
                ref={formRef}
                action="/api/franchise/apply"
                method="POST"
                encType="multipart/form-data"
                noValidate
                onSubmit={handleSubmit}
                className="rounded-2xl bg-white border border-[#171411]/12 p-5 sm:p-8 shadow-[0_12px_36px_rgba(23,20,17,0.05)] space-y-8"
              >
                {/* Honeypot anti-bot field */}
                <div className="sr-only" aria-hidden="true">
                  <label htmlFor="website_url">Website</label>
                  <input
                    id="website_url"
                    name="website_url"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                  />
                </div>

                {/* FIELDSET 1: Vos informations (8 fields) */}
                <fieldset className="space-y-5">
                  <legend
                    className="font-black uppercase text-xl sm:text-2xl text-[#171411] pb-2 border-b border-[#171411]/10 w-full"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {t.form.sectionInfo}
                  </legend>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    {/* 1. Nom */}
                    <div>
                      <label
                        htmlFor="fr-last-name"
                        className="block text-xs font-semibold uppercase tracking-wider text-[#3C372F] mb-1.5"
                      >
                        {t.form.fields.lastName} <span aria-hidden="true">*</span>
                      </label>
                      <input
                        id="fr-last-name"
                        name="last_name"
                        type="text"
                        required
                        autoComplete="family-name"
                        enterKeyHint="next"
                        value={lastName}
                        aria-invalid={Boolean(fieldErrors.last_name)}
                        aria-describedby={fieldErrors.last_name ? 'err-last-name' : undefined}
                        onBlur={(e) => handleFieldBlur('last_name', e.target.value)}
                        onChange={(e) => handleFieldChange('last_name', e.target.value, setLastName)}
                        placeholder={t.form.fields.lastNamePlaceholder}
                        className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border text-base font-medium focus:outline-hidden focus:ring-2 focus:ring-[#ED732D] ${
                          fieldErrors.last_name ? 'border-rose-600' : 'border-[#171411]/20'
                        }`}
                      />
                      {fieldErrors.last_name && (
                        <p id="err-last-name" className="mt-1.5 text-xs font-semibold text-rose-700 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{fieldErrors.last_name}</span>
                        </p>
                      )}
                    </div>

                    {/* 2. Prénom */}
                    <div>
                      <label
                        htmlFor="fr-first-name"
                        className="block text-xs font-semibold uppercase tracking-wider text-[#3C372F] mb-1.5"
                      >
                        {t.form.fields.firstName} <span aria-hidden="true">*</span>
                      </label>
                      <input
                        id="fr-first-name"
                        name="first_name"
                        type="text"
                        required
                        autoComplete="given-name"
                        enterKeyHint="next"
                        value={firstName}
                        aria-invalid={Boolean(fieldErrors.first_name)}
                        aria-describedby={fieldErrors.first_name ? 'err-first-name' : undefined}
                        onBlur={(e) => handleFieldBlur('first_name', e.target.value)}
                        onChange={(e) => handleFieldChange('first_name', e.target.value, setFirstName)}
                        placeholder={t.form.fields.firstNamePlaceholder}
                        className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border text-base font-medium focus:outline-hidden focus:ring-2 focus:ring-[#ED732D] ${
                          fieldErrors.first_name ? 'border-rose-600' : 'border-[#171411]/20'
                        }`}
                      />
                      {fieldErrors.first_name && (
                        <p id="err-first-name" className="mt-1.5 text-xs font-semibold text-rose-700 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{fieldErrors.first_name}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* 3. Civilité (3 options -> visible radio group) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-start">
                    <fieldset className="space-y-2">
                      <legend className="block text-xs font-semibold uppercase tracking-wider text-[#3C372F]">
                        {t.form.fields.civility} <span aria-hidden="true">*</span>
                      </legend>
                      <div className="flex flex-wrap gap-2 pt-0.5">
                        {t.form.fields.civilityOptions.map((opt) => {
                          const label = t.form.fields.civilityLabels?.[opt] || opt;
                          const id = `civ-${opt}`;
                          return (
                            <label
                              key={opt}
                              htmlFor={id}
                              className={`min-h-[44px] px-3.5 py-2 rounded-lg border text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                                civility === opt
                                  ? 'bg-[#15110D] text-white border-[#15110D]'
                                  : 'bg-[#FBFAF7] text-[#171411] border-[#171411]/20 hover:bg-[#F1EEE7]'
                              }`}
                            >
                              <input
                                id={id}
                                type="radio"
                                name="civility"
                                value={opt}
                                checked={civility === opt}
                                onChange={(e) => setCivility(e.target.value)}
                                className="accent-[#ED732D] w-4 h-4"
                              />
                              <span>{label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>

                    {/* 4. Date de naissance */}
                    <div>
                      <label
                        htmlFor="fr-birth-date"
                        className="block text-xs font-semibold uppercase tracking-wider text-[#3C372F] mb-1.5"
                      >
                        {t.form.fields.birthDate}
                      </label>
                      <input
                        id="fr-birth-date"
                        name="birth_date"
                        type="date"
                        autoComplete="bday"
                        value={birthDate}
                        onChange={(e) => setBirthDate(e.target.value)}
                        className="w-full min-h-[48px] px-3.5 py-2.5 rounded-lg bg-[#FBFAF7] text-[#171411] border border-[#171411]/20 text-base font-medium focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
                      />
                    </div>
                  </div>

                  {/* 5. Adresse postale + 6. Ville */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label
                        htmlFor="fr-address"
                        className="block text-xs font-semibold uppercase tracking-wider text-[#3C372F] mb-1.5"
                      >
                        {t.form.fields.postalAddress} <span aria-hidden="true">*</span>
                      </label>
                      <input
                        id="fr-address"
                        name="postal_address"
                        type="text"
                        required
                        autoComplete="street-address"
                        enterKeyHint="next"
                        value={postalAddress}
                        aria-invalid={Boolean(fieldErrors.postal_address)}
                        aria-describedby={fieldErrors.postal_address ? 'err-address' : undefined}
                        onBlur={(e) => handleFieldBlur('postal_address', e.target.value)}
                        onChange={(e) =>
                          handleFieldChange('postal_address', e.target.value, setPostalAddress)
                        }
                        placeholder={t.form.fields.postalAddressPlaceholder}
                        className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border text-base font-medium focus:outline-hidden focus:ring-2 focus:ring-[#ED732D] ${
                          fieldErrors.postal_address ? 'border-rose-600' : 'border-[#171411]/20'
                        }`}
                      />
                      {fieldErrors.postal_address && (
                        <p id="err-address" className="mt-1.5 text-xs font-semibold text-rose-700 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{fieldErrors.postal_address}</span>
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="fr-city"
                        className="block text-xs font-semibold uppercase tracking-wider text-[#3C372F] mb-1.5"
                      >
                        {t.form.fields.city} <span aria-hidden="true">*</span>
                      </label>
                      <input
                        id="fr-city"
                        name="city"
                        type="text"
                        required
                        autoComplete="address-level2"
                        enterKeyHint="next"
                        value={city}
                        aria-invalid={Boolean(fieldErrors.city)}
                        aria-describedby={fieldErrors.city ? 'err-city' : undefined}
                        onBlur={(e) => handleFieldBlur('city', e.target.value)}
                        onChange={(e) => handleFieldChange('city', e.target.value, setCity)}
                        placeholder={t.form.fields.cityPlaceholder}
                        className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border text-base font-medium focus:outline-hidden focus:ring-2 focus:ring-[#ED732D] ${
                          fieldErrors.city ? 'border-rose-600' : 'border-[#171411]/20'
                        }`}
                      />
                      {fieldErrors.city && (
                        <p id="err-city" className="mt-1.5 text-xs font-semibold text-rose-700 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{fieldErrors.city}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* 7. Téléphone + 8. Email */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label
                        htmlFor="fr-phone"
                        className="block text-xs font-semibold uppercase tracking-wider text-[#3C372F] mb-1.5"
                      >
                        {t.form.fields.phone} <span aria-hidden="true">*</span>
                      </label>
                      <input
                        id="fr-phone"
                        name="phone"
                        type="tel"
                        inputMode="tel"
                        required
                        autoComplete="tel"
                        enterKeyHint="next"
                        dir="ltr"
                        value={phone}
                        aria-invalid={Boolean(fieldErrors.phone)}
                        aria-describedby={fieldErrors.phone ? 'err-phone' : undefined}
                        onBlur={(e) => handleFieldBlur('phone', e.target.value)}
                        onChange={(e) => handleFieldChange('phone', e.target.value, setPhone)}
                        placeholder={t.form.fields.phonePlaceholder}
                        className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border font-mono text-base font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#ED732D] ${
                          fieldErrors.phone ? 'border-rose-600' : 'border-[#171411]/20'
                        }`}
                      />
                      {fieldErrors.phone && (
                        <p id="err-phone" className="mt-1.5 text-xs font-semibold text-rose-700 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{fieldErrors.phone}</span>
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="fr-email"
                        className="block text-xs font-semibold uppercase tracking-wider text-[#3C372F] mb-1.5"
                      >
                        {t.form.fields.email} <span aria-hidden="true">*</span>
                      </label>
                      <input
                        id="fr-email"
                        name="email"
                        type="email"
                        required
                        autoComplete="email"
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        enterKeyHint="next"
                        dir="ltr"
                        value={email}
                        aria-invalid={Boolean(fieldErrors.email)}
                        aria-describedby={fieldErrors.email ? 'err-email' : undefined}
                        onBlur={(e) => handleFieldBlur('email', e.target.value)}
                        onChange={(e) => handleFieldChange('email', e.target.value, setEmail)}
                        placeholder={t.form.fields.emailPlaceholder}
                        className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border text-base font-medium focus:outline-hidden focus:ring-2 focus:ring-[#ED732D] ${
                          fieldErrors.email ? 'border-rose-600' : 'border-[#171411]/20'
                        }`}
                      />
                      {fieldErrors.email && (
                        <p id="err-email" className="mt-1.5 text-xs font-semibold text-rose-700 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{fieldErrors.email}</span>
                        </p>
                      )}
                    </div>
                  </div>
                </fieldset>

                {/* FIELDSET 2: Votre situation & local (7 fields) */}
                <fieldset className="space-y-5 pt-2">
                  <legend
                    className="font-black uppercase text-xl sm:text-2xl text-[#171411] pb-2 border-b border-[#171411]/10 w-full"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {t.form.sectionSituation}
                  </legend>

                  {/* 9. Situation professionnelle (3 options -> visible radio group) */}
                  <fieldset className="space-y-2">
                    <legend className="block text-xs font-semibold uppercase tracking-wider text-[#3C372F]">
                      {t.form.fields.professionalStatus} <span aria-hidden="true">*</span>
                    </legend>
                    <div className="flex flex-wrap gap-2">
                      {t.form.fields.professionalOptions.map((opt) => {
                        const id = `prof-${opt.value}`;
                        return (
                          <label
                            key={opt.value}
                            htmlFor={id}
                            className={`min-h-[44px] px-4 py-2 rounded-lg border text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                              professionalStatus === opt.value
                                ? 'bg-[#15110D] text-white border-[#15110D]'
                                : 'bg-[#FBFAF7] text-[#171411] border-[#171411]/20 hover:bg-[#F1EEE7]'
                            }`}
                          >
                            <input
                              id={id}
                              type="radio"
                              name="professional_status"
                              value={opt.value}
                              checked={professionalStatus === opt.value}
                              onChange={(e) => setProfessionalStatus(e.target.value)}
                              className="accent-[#ED732D] w-4 h-4"
                            />
                            <span>{opt.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>

                  {/* 10. Situation du local commercial (3 options -> visible radio group) */}
                  <fieldset className="space-y-2">
                    <legend className="block text-xs font-semibold uppercase tracking-wider text-[#3C372F]">
                      {t.form.fields.localStatus} <span aria-hidden="true">*</span>
                    </legend>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {t.form.fields.localOptions.map((opt, idx) => {
                        const id = `local-status-${idx}`;
                        return (
                          <label
                            key={opt.value}
                            htmlFor={id}
                            className={`min-h-[48px] px-3.5 py-2.5 rounded-lg border text-sm font-semibold flex items-center gap-2.5 cursor-pointer transition-colors ${
                              localStatus === opt.value
                                ? 'bg-[#15110D] text-white border-[#15110D]'
                                : 'bg-[#FBFAF7] text-[#171411] border-[#171411]/20 hover:bg-[#F1EEE7]'
                            }`}
                          >
                            <input
                              id={id}
                              type="radio"
                              name="local_status"
                              value={opt.value}
                              checked={localStatus === opt.value}
                              onChange={(e) => setLocalStatus(e.target.value)}
                              className="accent-[#ED732D] w-4 h-4 shrink-0"
                            />
                            <span className="leading-snug">{opt.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>

                  {/* 11. Superficie + 12. Emplacement + 13. Montant investissement */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                    <div>
                      <label
                        htmlFor="fr-surface"
                        className="block text-xs font-semibold uppercase tracking-wider text-[#3C372F] mb-1.5"
                      >
                        {t.form.fields.surfaceArea}
                      </label>
                      <input
                        id="fr-surface"
                        name="surface_area"
                        type="text"
                        enterKeyHint="next"
                        value={surfaceArea}
                        onChange={(e) => setSurfaceArea(e.target.value)}
                        placeholder={t.form.fields.surfaceAreaPlaceholder}
                        className="w-full min-h-[48px] px-3.5 py-2.5 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border border-[#171411]/20 text-base font-medium focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="fr-location"
                        className="block text-xs font-semibold uppercase tracking-wider text-[#3C372F] mb-1.5"
                      >
                        {t.form.fields.localLocation}
                      </label>
                      <input
                        id="fr-location"
                        name="local_location"
                        type="text"
                        enterKeyHint="next"
                        value={localLocation}
                        onChange={(e) => setLocalLocation(e.target.value)}
                        placeholder={t.form.fields.localLocationPlaceholder}
                        className="w-full min-h-[48px] px-3.5 py-2.5 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border border-[#171411]/20 text-base font-medium focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="fr-investment"
                        className="block text-xs font-semibold uppercase tracking-wider text-[#3C372F] mb-1.5"
                      >
                        {t.form.fields.investmentDzd}
                      </label>
                      <input
                        id="fr-investment"
                        name="investment_dzd"
                        type="text"
                        inputMode="numeric"
                        enterKeyHint="next"
                        value={investmentDzd}
                        onChange={(e) => setInvestmentDzd(e.target.value)}
                        placeholder={t.form.fields.investmentPlaceholder}
                        className="w-full min-h-[48px] px-3.5 py-2.5 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border border-[#171411]/20 text-base font-medium focus:outline-hidden focus:ring-2 focus:ring-[#ED732D]"
                      />
                    </div>
                  </div>

                  {/* 14. Photo du local */}
                  <div>
                    <label
                      htmlFor="fr-photo"
                      className="block text-xs font-semibold uppercase tracking-wider text-[#3C372F] mb-1.5"
                    >
                      {t.form.fields.localPhoto}
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        ref={fileInputRef}
                        id="fr-photo"
                        name="local_photo"
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        onChange={handlePhotoChange}
                        className="sr-only"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="min-h-[48px] px-4 py-2.5 rounded-lg bg-[#FBFAF7] hover:bg-[#F1EEE7] text-[#171411] border border-[#171411]/20 font-semibold text-sm inline-flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <Upload className="w-4 h-4 text-[#B8440A]" aria-hidden="true" />
                        <span>{t.form.fields.localPhotoBtn}</span>
                      </button>

                      {localPhoto && (
                        <div className="flex items-center gap-3 px-3 py-1.5 rounded-lg bg-[#F1EEE7] border border-[#171411]/12">
                          {photoPreviewUrl && (
                            <img
                              src={photoPreviewUrl}
                              alt={localPhoto.name}
                              className="w-10 h-10 rounded object-cover border border-[#171411]/15"
                            />
                          )}
                          <span className="text-xs font-mono font-semibold text-[#171411] max-w-[200px] truncate">
                            {localPhoto.name}
                          </span>
                          <button
                            type="button"
                            onClick={clearPhoto}
                            className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
                          >
                            {t.form.fields.localPhotoRemove}
                          </button>
                        </div>
                      )}
                    </div>
                    {fieldErrors.local_photo && (
                      <p className="mt-1.5 text-xs font-semibold text-rose-700 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{fieldErrors.local_photo}</span>
                      </p>
                    )}
                  </div>

                  {/* 15. Votre projet */}
                  <div>
                    <label
                      htmlFor="fr-project"
                      className="block text-xs font-semibold uppercase tracking-wider text-[#3C372F] mb-1.5"
                    >
                      {t.form.fields.projectDescription}
                    </label>
                    <textarea
                      id="fr-project"
                      name="project_description"
                      rows={4}
                      value={projectDescription}
                      onChange={(e) => setProjectDescription(e.target.value)}
                      placeholder={t.form.fields.projectPlaceholder}
                      className="w-full px-3.5 py-3 rounded-lg bg-[#FBFAF7] text-[#171411] placeholder:text-[#625B51] border border-[#171411]/20 text-base font-medium leading-relaxed focus:outline-hidden focus:ring-2 focus:ring-[#ED732D] resize-y"
                    />
                  </div>
                </fieldset>

                {serverError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-semibold text-rose-900"
                  >
                    {serverError}
                  </div>
                )}

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    data-franchise-submit="true"
                    className="w-full sm:w-auto min-w-[260px] min-h-[52px] px-7 py-3 rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] disabled:opacity-60 text-white font-bold text-sm uppercase tracking-[0.08em] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <span>{isSubmitting ? t.form.submitting : t.form.submit}</span>
                    <ArrowIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
      </main>

      {/* Dark Espresso Footer */}
      <footer className="bg-[#15110D] text-[#FBFAF7] py-10 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#ED732D] overflow-hidden shrink-0">
              <img src="/logo.svg" alt="MO PIZZA" width="36" height="36" className="w-full h-full object-cover" />
            </div>
            <span className="text-sm font-semibold text-white/85">{t.footer.copyright}</span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href="https://www.instagram.com/mopizza.off/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-[4px] border border-white/18 bg-white/5 hover:bg-[#C4490B] hover:border-[#C4490B] text-white text-xs font-semibold uppercase tracking-wider transition-colors"
            >
              <InstagramIcon size={16} />
              <span>{t.footer.followInsta}</span>
            </a>
            <a
              href="https://www.tiktok.com/@mo.pizza_off"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-[4px] border border-white/18 bg-white/5 hover:bg-[#C4490B] hover:border-[#C4490B] text-white text-xs font-semibold uppercase tracking-wider transition-colors"
            >
              <TikTokIcon size={16} />
              <span>{t.footer.followTiktok}</span>
            </a>
          </div>
        </div>
      </footer>

      {/* Native <dialog> Lightbox for Architectural Renders */}
      <dialog
        ref={dialogRef}
        aria-label={activeLightboxItem ? t.concept.captions[activeLightboxItem.id] : 'Concept'}
        onCancel={(e) => {
          e.preventDefault();
          setLightboxIndex(null);
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current) setLightboxIndex(null);
        }}
        className="m-auto max-w-5xl w-[94vw] rounded-2xl bg-[#15110D] text-white p-0 border border-white/15 backdrop:bg-[#15110D]/80 backdrop:backdrop-blur-xs overflow-hidden"
      >
        {activeLightboxItem && (
          <div className="relative">
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/12">
              <span className="text-sm font-semibold text-white truncate">
                {t.concept.captions[activeLightboxItem.id]}
              </span>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label={t.concept.closeModal}
                className="min-w-[44px] min-h-[44px] rounded-[4px] bg-white/10 hover:bg-[#C4490B] text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="relative bg-black flex items-center justify-center">
              <img
                src={activeLightboxItem.src}
                alt={t.concept.captions[activeLightboxItem.id]}
                className="w-full max-h-[75vh] object-contain"
              />
            </div>

            <div className="flex items-center justify-between px-4 py-3 border-t border-white/12 bg-[#15110D]">
              <button
                type="button"
                onClick={() =>
                  setLightboxIndex((i) =>
                    i === null ? null : (i - 1 + CONCEPT_ITEMS.length) % CONCEPT_ITEMS.length
                  )
                }
                aria-label={t.concept.prevImage}
                className="min-h-[44px] px-4 rounded-[4px] bg-white/10 hover:bg-white/20 text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                <span>{t.concept.prevImage}</span>
              </button>

              <span className="font-mono text-xs text-white/75" dir="ltr">
                {(lightboxIndex ?? 0) + 1} / {CONCEPT_ITEMS.length}
              </span>

              <button
                type="button"
                onClick={() =>
                  setLightboxIndex((i) => (i === null ? null : (i + 1) % CONCEPT_ITEMS.length))
                }
                aria-label={t.concept.nextImage}
                className="min-h-[44px] px-4 rounded-[4px] bg-white/10 hover:bg-white/20 text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>{t.concept.nextImage}</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
};
