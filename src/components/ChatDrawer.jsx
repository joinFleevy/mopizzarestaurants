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
  Clock,
  Mic,
  Trash2,
  Play,
  Pause,
  Maximize2,
  Minimize2,
  Loader2
} from 'lucide-react';
import { LangContext } from './App.jsx';
import { locales } from './locales.js';
import { useCart } from './CartContext.jsx';
import { trackEvent } from '../utils/analytics.js';
import { getItemName, getItemDesc, formatPrice, formatPoints } from '../utils/menuLocale.js';
import { mediaUrl } from '../utils/mediaUrl.js';

const MAX_VOICE_SECONDS = 30;
const MIN_VOICE_MS = 600;
const IDLE_LEVELS = [0.28, 0.45, 0.35, 0.55, 0.38, 0.48, 0.3];
const VOICE_BAR_HEIGHTS = [35, 60, 85, 50, 95, 70, 45, 80, 100, 65, 50, 90, 75, 40, 85, 60, 50, 35];

function formatVoiceDuration(seconds) {
  const safe = Math.max(0, Math.round(Number(seconds) || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function inferAudioFormat(mimeType) {
  const lower = String(mimeType || '').toLowerCase();
  if (lower.includes('ogg')) return 'ogg';
  if (lower.includes('mp4') || lower.includes('m4a') || lower.includes('aac')) return 'm4a';
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
  if (lower.includes('wav')) return 'wav';
  return 'webm';
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx !== -1 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio'));
    reader.readAsDataURL(blob);
  });
}

function VoiceNoteBubble({ audioUrl, durationSec, transcript, labels }) {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [resolvedDuration, setResolvedDuration] = useState(Math.max(1, durationSec || 1));

  useEffect(() => {
    if (durationSec && durationSec > 0) setResolvedDuration(durationSec);
  }, [durationSec]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return undefined;

    const handleEnded = () => {
      setIsPlaying(false);
      setCurrentSec(0);
    };
    const handlePause = () => setIsPlaying(false);
    const handlePlay = () => setIsPlaying(true);
    const handleTime = () => setCurrentSec(audio.currentTime || 0);
    const handleMeta = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setResolvedDuration(audio.duration);
      }
    };

    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('timeupdate', handleTime);
    audio.addEventListener('loadedmetadata', handleMeta);
    return () => {
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('timeupdate', handleTime);
      audio.removeEventListener('loadedmetadata', handleMeta);
      audio.pause();
    };
  }, [audioUrl]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    try {
      await audio.play();
    } catch {
      setIsPlaying(false);
    }
  };

  const progress =
    resolvedDuration > 0 ? Math.min(1, Math.max(0, currentSec / resolvedDuration)) : 0;
  const activeBars = Math.round(progress * VOICE_BAR_HEIGHTS.length);

  return (
    <div data-chat-voice-bubble="true" className="min-w-[235px]">
      {audioUrl && <audio ref={audioRef} src={audioUrl} preload="metadata" className="hidden" />}

      <div className="flex items-center gap-2.5">
        <button
          type="button"
          data-chat-voice-play="true"
          onClick={togglePlay}
          disabled={!audioUrl}
          aria-label={isPlaying ? labels.pause : labels.play}
          className="w-11 h-11 rounded-lg bg-[#C4490B] hover:bg-[#A83D08] disabled:opacity-50 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer active:scale-95"
        >
          {isPlaying ? (
            <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
          ) : (
            <Play className="w-4 h-4 fill-current ms-0.5" aria-hidden="true" />
          )}
        </button>

        <div
          dir="ltr"
          aria-hidden="true"
          className="flex-1 flex items-center justify-between gap-[3px] h-7"
        >
          {VOICE_BAR_HEIGHTS.map((heightPct, idx) => (
            <span
              key={idx}
              style={{ height: `${Math.max(24, heightPct)}%` }}
              className={`w-[3px] rounded-full transition-colors ${
                idx < activeBars ? 'bg-[#ED732D]' : 'bg-[#FBFAF7]/35'
              }`}
            />
          ))}
        </div>

        <span
          dir="ltr"
          className="font-mono text-[13px] font-bold tabular-nums text-[#F4BC2E] shrink-0"
        >
          {formatVoiceDuration(isPlaying ? currentSec : resolvedDuration)}
        </span>
      </div>

      {transcript && (
        <p className="text-[13px] text-[#FBFAF7]/88 border-t border-white/15 pt-1.5 mt-2 leading-snug">
          “{transcript}”
        </p>
      )}
    </div>
  );
}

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
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [audioLevels, setAudioLevels] = useState(IDLE_LEVELS);
  const [canRecordAudio, setCanRecordAudio] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  const scrollEndRef = useRef(null);
  const lastAssistantRef = useRef(null);
  const closeBtnRef = useRef(null);
  const textareaRef = useRef(null);
  const previousFocusRef = useRef(null);
  const wasOpenRef = useRef(false);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const numLocale = lang === 'fr' ? 'fr-FR' : 'en-US';

  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordStartRef = useRef(0);
  const recordTimerRef = useRef(null);
  const recordActionRef = useRef('send');
  const analyserCleanupRef = useRef(null);
  const blobUrlsRef = useRef([]);

  const stopRecordingResources = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (analyserCleanupRef.current) {
      analyserCleanupRef.current();
      analyserCleanupRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setAudioLevels(IDLE_LEVELS);
  };

  const cancelActiveRecording = () => {
    recordActionRef.current = 'cancel';
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        stopRecordingResources();
      }
    } else {
      stopRecordingResources();
    }
    setIsRecording(false);
    setRecordingSec(0);
  };

  const cleanupAudioUrls = () => {
    blobUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    blobUrlsRef.current = [];
  };

  useEffect(() => {
    setCanRecordAudio(
      typeof window !== 'undefined' &&
        typeof MediaRecorder !== 'undefined' &&
        Boolean(navigator.mediaDevices?.getUserMedia)
    );
    return () => {
      cancelActiveRecording();
      cleanupAudioUrls();
    };
  }, []);

  useEffect(() => {
    if (!isOpen) cancelActiveRecording();
  }, [isOpen]);

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome') {
        return [{ ...prev[0], content: chatT.welcome, quickReplies: chatT.prompts || [] }];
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

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [input, isOpen, isRecording]);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      previousFocusRef.current = document.activeElement;
      requestAnimationFrame(() => {
        if (window.innerWidth >= 640 && textareaRef.current) {
          textareaRef.current.focus();
        } else {
          closeBtnRef.current?.focus();
        }
      });
    } else if (!isOpen && wasOpenRef.current) {
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
      previousFocusRef.current = null;
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  if (!isOpen) return null;

  const buildHistoryPayload = (thread) =>
    thread
      .filter((m) => m.id !== 'welcome')
      .map((m) =>
        m.role === 'assistant'
          ? {
              role: 'assistant',
              content: m.content,
              itemIds: Array.isArray(m.items) ? m.items.map((i) => i.id).filter(Boolean).slice(0, 3) : [],
              branchIds: Array.isArray(m.branches) ? m.branches.map((b) => b.id).filter(Boolean).slice(0, 2) : []
            }
          : {
              role: 'user',
              content: (m.transcript && m.transcript.trim()) || m.content
            }
      );

  const handleReset = () => {
    cancelActiveRecording();
    cleanupAudioUrls();
    setInput('');
    setErrorMsg('');
    setIsListeningVoice(false);
    setIsTranscribing(false);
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
    if (!text || isLoading || isRecording || isTranscribing) return;

    const userMsg = { id: `user-${Date.now()}`, role: 'user', content: text };
    const nextThread = [...messagesRef.current, userMsg];
    setMessages(nextThread);
    setInput('');
    setErrorMsg('');
    setIsListeningVoice(false);
    setIsLoading(true);
    trackEvent('chat_message_sent', { lang });

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: buildHistoryPayload(nextThread), lang })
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

  const sendVoiceNote = async (blob, format, durationSec) => {
    const audioUrl = URL.createObjectURL(blob);
    blobUrlsRef.current.push(audioUrl);

    const userMsgId = `voice-${Date.now()}`;
    const priorHistory = buildHistoryPayload(messagesRef.current);

    setMessages((prev) => [
      ...prev,
      {
        id: userMsgId,
        role: 'user',
        kind: 'voice',
        content: chatT.voiceNoteLabel,
        audioUrl,
        durationSec,
        transcript: ''
      }
    ]);
    setErrorMsg('');
    setIsListeningVoice(true);
    setIsLoading(true);
    trackEvent('chat_voice_sent', { lang, duration_sec: durationSec, format });

    try {
      const base64 = await blobToBase64(blob);
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: priorHistory,
          lang,
          audio: { data: base64, format, durationSec }
        })
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || chatT.error);
        return;
      }

      const cleanTranscript =
        typeof data.transcript === 'string' && data.transcript.trim() ? data.transcript.trim() : '';

      setMessages((prev) => {
        const updated = prev.map((m) =>
          m.id === userMsgId && cleanTranscript
            ? { ...m, transcript: cleanTranscript, content: cleanTranscript }
            : m
        );
        return [
          ...updated,
          {
            id: `assistant-${Date.now()}`,
            role: 'assistant',
            content: data.reply || '',
            items: Array.isArray(data.items) ? data.items : [],
            branches: Array.isArray(data.branches) ? data.branches : [],
            showClubCta: Boolean(data.showClubCta),
            quickReplies: Array.isArray(data.quickReplies) ? data.quickReplies : []
          }
        ];
      });
    } catch {
      setErrorMsg(chatT.error);
    } finally {
      setIsListeningVoice(false);
      setIsLoading(false);
    }
  };

  const transcribeVoiceNote = async (blob, format, durationSec) => {
    setErrorMsg('');
    setIsTranscribing(true);
    trackEvent('chat_voice_transcribe', { lang, duration_sec: durationSec, format });

    try {
      const base64 = await blobToBase64(blob);
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'transcribe',
          lang,
          audio: { data: base64, format, durationSec }
        })
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || chatT.error);
        return;
      }

      const cleanTranscript =
        typeof data.transcript === 'string' && data.transcript.trim() ? data.transcript.trim() : '';

      if (!cleanTranscript) {
        setErrorMsg(chatT.voiceNoSpeech);
        return;
      }

      setInput((prev) => {
        const trimmed = prev.trim();
        return trimmed ? `${trimmed} ${cleanTranscript}` : cleanTranscript;
      });

      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (el) {
          el.focus();
          const len = el.value.length;
          try {
            el.setSelectionRange(len, len);
          } catch {
            // Ignore selection errors on unsupported elements
          }
        }
      });
    } catch {
      setErrorMsg(chatT.error);
    } finally {
      setIsTranscribing(false);
    }
  };

  const finishRecording = (action) => {
    recordActionRef.current = action;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
        return;
      } catch {
        // Fallback to manual cleanup
      }
    }
    stopRecordingResources();
    setIsRecording(false);
    setRecordingSec(0);
  };

  const startRecording = async () => {
    if (isLoading || isRecording || isTranscribing) return;
    setErrorMsg('');

    if (!canRecordAudio) {
      setErrorMsg(chatT.voiceUnsupported);
      return;
    }

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 }
      });
    } catch (err) {
      const errName = err?.name || '';
      if (
        errName === 'NotAllowedError' ||
        errName === 'PermissionDeniedError' ||
        errName === 'SecurityError'
      ) {
        setErrorMsg(chatT.voiceMicDenied);
      } else {
        setErrorMsg(chatT.voiceUnsupported);
      }
      return;
    }

    mediaStreamRef.current = stream;
    audioChunksRef.current = [];
    recordActionRef.current = 'send';

    const preferredMimes = [
      'audio/webm;codecs=opus',
      'audio/ogg;codecs=opus',
      'audio/webm',
      'audio/mp4'
    ];
    const selectedMime = preferredMimes.find(
      (mime) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(mime)
    );

    let recorder;
    try {
      recorder = selectedMime
        ? new MediaRecorder(stream, { mimeType: selectedMime, audioBitsPerSecond: 24000 })
        : new MediaRecorder(stream, { audioBitsPerSecond: 24000 });
    } catch {
      try {
        recorder = selectedMime
          ? new MediaRecorder(stream, { mimeType: selectedMime })
          : new MediaRecorder(stream);
      } catch {
        stopRecordingResources();
        setErrorMsg(chatT.voiceUnsupported);
        return;
      }
    }

    mediaRecorderRef.current = recorder;

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 32;
        source.connect(analyser);
        const bins = new Uint8Array(analyser.frequencyBinCount);
        let rafId = 0;

        const updateMeter = () => {
          analyser.getByteFrequencyData(bins);
          const next = IDLE_LEVELS.map((_, idx) => {
            const val = bins[idx % bins.length] || 0;
            return Math.min(1, Math.max(0.22, val / 170));
          });
          setAudioLevels(next);
          rafId = requestAnimationFrame(updateMeter);
        };
        rafId = requestAnimationFrame(updateMeter);

        analyserCleanupRef.current = () => {
          cancelAnimationFrame(rafId);
          ctx.close().catch(() => {});
        };
      }
    } catch {
      // Ignore Web Audio meter failure
    }

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
    };

    recorder.onstop = () => {
      const elapsedMs = Date.now() - recordStartRef.current;
      const durationSec = Math.max(1, Math.round(elapsedMs / 1000));
      const action = recordActionRef.current;
      const actualMime = recorder.mimeType || selectedMime || 'audio/webm';
      const chunks = audioChunksRef.current;
      audioChunksRef.current = [];
      mediaRecorderRef.current = null;

      stopRecordingResources();
      setIsRecording(false);
      setRecordingSec(0);

      if (action === 'cancel') return;

      const blob = new Blob(chunks, { type: actualMime });
      if (elapsedMs < MIN_VOICE_MS || blob.size < 400) {
        setErrorMsg(chatT.voiceTooShort);
        return;
      }

      if (action === 'transcribe') {
        transcribeVoiceNote(blob, inferAudioFormat(actualMime), durationSec);
        return;
      }

      sendVoiceNote(blob, inferAudioFormat(actualMime), durationSec);
    };

    recordStartRef.current = Date.now();
    setRecordingSec(0);
    setIsRecording(true);
    recorder.start(200);

    recordTimerRef.current = setInterval(() => {
      const elapsed = Math.floor((Date.now() - recordStartRef.current) / 1000);
      setRecordingSec(elapsed);
      if (elapsed >= MAX_VOICE_SECONDS) finishRecording('send');
    }, 250);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  const renderFoodCard = (item) => {
    const qty = getItemQuantity(item.id);
    const itemName = getItemName(item, lang);
    const itemDesc = getItemDesc(item, lang);
    const showBadge =
      item.badge === 'moradPick' || item.badge === 'bestSeller' || Boolean(item.isVip);
    const badgeLabel =
      item.badge === 'moradPick'
        ? menuT.badges?.moradPick || 'Choix de Morad'
        : item.badge === 'bestSeller'
        ? menuT.badges?.bestSeller || 'Best-Seller'
        : 'VIP';

    return (
      <article
        key={item.id}
        data-chat-food-card={item.id}
        className="rounded-xl border border-[#171411]/12 bg-white p-3 shadow-[0_4px_14px_rgba(23,20,17,0.04)]"
      >
        <div className="flex items-start gap-3">
          <div className="w-16 h-16 rounded-lg bg-[#F7F4EE] overflow-hidden shrink-0">
            <img
              src={mediaUrl(item.image || '/images/menu/margarita.webp')}
              alt={itemName}
              width="64"
              height="64"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                <h4 className="font-bold uppercase text-[15px] leading-tight text-[#171411] truncate">
                  {itemName}
                </h4>
                {showBadge && (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold uppercase shrink-0 ${
                      item.badge === 'moradPick'
                        ? 'bg-[#15110D] text-[#F4BC2E]'
                        : item.isVip
                        ? 'bg-[#F1EEE7] text-[#B8440A]'
                        : 'bg-[#F1EEE7] text-[#3C372F]'
                    }`}
                  >
                    {item.badge === 'moradPick' ? (
                      <Star className="w-2.5 h-2.5 fill-current shrink-0" aria-hidden="true" />
                    ) : item.isVip ? (
                      <Sparkles className="w-2.5 h-2.5 fill-current shrink-0" aria-hidden="true" />
                    ) : (
                      <Flame className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{badgeLabel}</span>
                  </span>
                )}
              </div>

              <span
                dir={isRtl ? 'rtl' : 'ltr'}
                className="font-mono text-[13px] font-bold text-[#B8440A] shrink-0"
              >
                {formatPrice(item, lang)}
              </span>
            </div>

            <p className="text-[13px] text-[#4F483F] leading-snug line-clamp-2 mt-0.5">
              {itemDesc}
            </p>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
              <span
                dir={isRtl ? 'rtl' : 'ltr'}
                className={`${isRtl ? 'font-sans' : 'font-mono'} text-xs font-semibold text-[#625B51] shrink-0`}
              >
                {formatPoints(item.priceNum, lang, { signed: true })}
              </span>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  data-chat-view-item={item.id}
                  onClick={() => {
                    onFocusMenuItem?.(item.id);
                    onClose();
                  }}
                  className="min-h-[44px] sm:min-h-[34px] px-2.5 py-1 rounded-[4px] border border-[#171411]/15 bg-white hover:bg-[#F1EEE7] text-[#171411] font-sans font-bold text-xs uppercase tracking-wider inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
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
                  className={`min-h-[44px] sm:min-h-[34px] px-3 py-1 rounded-[4px] font-sans font-bold text-xs uppercase tracking-wider inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    qty > 0
                      ? 'bg-[#171411] text-white hover:bg-[#C4490B]'
                      : 'bg-[#C4490B] text-white hover:bg-[#A83D08]'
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
            </div>
          </div>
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
        className="rounded-xl border border-[#171411]/12 bg-white p-3 shadow-[0_4px_14px_rgba(23,20,17,0.04)] flex flex-col gap-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h4 className="font-bold uppercase text-[15px] text-[#171411] leading-tight truncate">
              MO PIZZA — {sub}
            </h4>
            <span className="inline-flex items-center gap-1 text-xs font-bold uppercase text-[#625B51] shrink-0">
              <MapPin className="w-3 h-3 text-[#B8440A] shrink-0" aria-hidden="true" />
              <span>{city}</span>
            </span>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase shrink-0 ${
              isOpenNow ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${isOpenNow ? 'bg-emerald-600' : 'bg-rose-500'}`}
              aria-hidden="true"
            />
            <span>{isOpenNow ? chatT.openNow : chatT.closedNow}</span>
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 text-[13px] text-[#4F483F] bg-[#FBFAF7] border border-[#171411]/8 rounded-lg px-2.5 py-1.5">
          <span dir="ltr" className="font-mono font-bold text-[#171411]">
            {branch.phone}
          </span>
          <span className="inline-flex items-center gap-1 font-mono text-xs text-[#625B51]" dir="ltr">
            <Clock className="w-3 h-3 text-[#B8440A] shrink-0" aria-hidden="true" />
            <span>{branch.hours || '11:30 – 01:00'} · 7j/7</span>
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <a
            href={branch.mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackEvent('chat_branch_directions', { branch: branch.id })}
            className="min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-[4px] border border-[#171411]/15 bg-white hover:bg-[#F1EEE7] text-[#171411] font-sans font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors"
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
            className="min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] text-white font-sans font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors"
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
      <div
        onClick={onClose}
        className="mo-backdrop-in fixed inset-0 bg-[#15110D]/55 backdrop-blur-[2px] sm:hidden"
        aria-hidden="true"
      />

      <section
        role="dialog"
        aria-modal="true"
        aria-label={chatT.title}
        data-chat-drawer="true"
        data-chat-expanded={isExpanded ? 'true' : 'false'}
        className={`mo-drawer-up pointer-events-auto fixed bottom-0 inset-x-0 h-[92dvh] sm:inset-auto sm:bottom-5 sm:end-5 bg-[#FBFAF7] border border-[#171411]/12 rounded-t-2xl sm:rounded-2xl shadow-[0_28px_72px_rgba(23,20,17,0.28)] flex flex-col overflow-hidden transition-[width,height] duration-200 ${
          isExpanded
            ? 'sm:w-[min(720px,92vw)] sm:h-[min(860px,92dvh)]'
            : 'sm:w-[480px] lg:w-[540px] sm:h-[min(740px,88dvh)]'
        }`}
      >
        {/* Clean Espresso Header */}
        <div className="shrink-0 px-4 py-2.5 bg-[#15110D] text-[#FBFAF7] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#ED732D] overflow-hidden shrink-0">
              <img src="/logo.svg" alt="MO PIZZA" width="36" height="36" className="w-full h-full object-cover" />
            </div>
            <div className="min-w-0">
              <h3
                className="uppercase text-lg font-black text-white leading-none truncate"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {chatT.title}
              </h3>
              <span className={`block ${isRtl ? 'font-sans' : 'font-mono'} text-xs font-medium text-white/75 truncate mt-0.5`}>
                {chatT.subtitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-chat-expand-btn="true"
              onClick={() => setIsExpanded((prev) => !prev)}
              aria-label={isExpanded ? chatT.collapse : chatT.expand}
              title={isExpanded ? chatT.collapse : chatT.expand}
              className="hidden sm:flex w-10 h-10 rounded-[4px] bg-white/10 hover:bg-white/20 text-white items-center justify-center transition-colors cursor-pointer"
            >
              {isExpanded ? (
                <Minimize2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={handleReset}
              aria-label={chatT.reset}
              title={chatT.reset}
              className="w-11 h-11 sm:w-10 sm:h-10 rounded-[4px] bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label={chatT.close}
              title={chatT.close}
              className="w-11 h-11 sm:w-10 sm:h-10 rounded-[4px] bg-white/10 hover:bg-[#C4490B] text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Messages Thread */}
        <div
          data-chat-messages="true"
          className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-4 space-y-3.5 bg-[#FBFAF7]"
        >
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
                    className={`max-w-[90%] sm:max-w-[85%] rounded-2xl px-4 py-2.5 text-[15px] leading-[1.55] whitespace-pre-line ${
                      isUser
                        ? 'bg-[#15110D] text-[#FBFAF7] font-medium'
                        : 'bg-white text-[#171411] border border-[#171411]/10 shadow-[0_2px_10px_rgba(23,20,17,0.04)]'
                    }`}
                  >
                    {isUser && msg.kind === 'voice' ? (
                      <VoiceNoteBubble
                        audioUrl={msg.audioUrl}
                        durationSec={msg.durationSec}
                        transcript={msg.transcript}
                        labels={{ play: chatT.voicePlay, pause: chatT.voicePause }}
                      />
                    ) : (
                      msg.content
                    )}
                  </div>
                </div>

                {!isUser && Array.isArray(msg.items) && msg.items.length > 0 && (
                  <div className="space-y-2">{msg.items.map(renderFoodCard)}</div>
                )}

                {!isUser && Array.isArray(msg.branches) && msg.branches.length > 0 && (
                  <div className="space-y-2">{msg.branches.map(renderBranchCard)}</div>
                )}

                {!isUser && msg.showClubCta && (
                  <div className="rounded-xl bg-[#15110D] text-[#FBFAF7] p-4 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <Crown className="w-4 h-4 text-[#F4BC2E] shrink-0" aria-hidden="true" />
                      <h4 className="font-bold uppercase text-base text-[#F4BC2E]">
                        {chatT.clubCtaTitle}
                      </h4>
                    </div>
                    <p className="text-sm text-white/85 leading-snug">{chatT.clubCtaDesc}</p>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        document.getElementById('club')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="min-h-[44px] w-full rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] text-white font-sans font-bold text-[13px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <span>{chatT.clubCtaBtn}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    </button>
                  </div>
                )}

                {isLastAssistant &&
                  !isLoading &&
                  Array.isArray(msg.quickReplies) &&
                  msg.quickReplies.length > 0 && (
                    <div data-chat-quick-replies="true" className="flex flex-wrap gap-1.5 pt-0.5">
                      {msg.quickReplies.map((promptText) => (
                        <button
                          key={promptText}
                          type="button"
                          onClick={() => sendMessage(promptText)}
                          className="min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 rounded-full bg-[#F1EEE7]/85 hover:bg-[#F1EEE7] text-[#3C372F] border border-[#171411]/10 font-sans font-medium text-[13px] transition-colors cursor-pointer text-start"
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
              <div className="rounded-xl px-3.5 py-2.5 bg-white border border-[#171411]/10 text-[13px] font-mono font-semibold text-[#625B51]">
                {isListeningVoice ? chatT.voiceListening : chatT.thinking}
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg px-3.5 py-2.5 bg-rose-50 border border-rose-300 text-[13px] font-semibold text-rose-900"
            >
              {errorMsg}
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Live Cart Bridge */}
        {totalItems > 0 && (
          <div className="shrink-0 px-3.5 py-2 bg-[#F1EEE7] border-t border-[#171411]/10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ShoppingBag className="w-4 h-4 text-[#B8440A] shrink-0" aria-hidden="true" />
              <span
                className="font-mono text-[13px] font-bold text-[#171411] truncate"
                dir={isRtl ? 'rtl' : 'ltr'}
              >
                {totalItems} • {formatPrice(totalPrice, lang)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenOrder?.();
              }}
              className="min-h-[44px] px-3.5 py-1.5 rounded-[4px] bg-[#171411] hover:bg-[#C4490B] text-white font-sans font-bold text-[13px] uppercase tracking-wider transition-colors cursor-pointer shrink-0"
            >
              {chatT.orderNow}
            </button>
          </div>
        )}

        {/* Composer Input / Voice Recorder Bar */}
        <form
          onSubmit={handleSubmit}
          className="shrink-0 p-3 sm:p-3.5 border-t border-[#171411]/10 bg-white flex items-end gap-2"
        >
          {isRecording ? (
            <div data-chat-voice-recording="true" className="w-full flex items-center gap-2">
              <button
                type="button"
                data-chat-voice-cancel="true"
                onClick={() => finishRecording('cancel')}
                aria-label={chatT.voiceCancel}
                title={chatT.voiceCancel}
                className="w-11 h-11 rounded-[4px] bg-[#FBFAF7] hover:bg-rose-50 text-[#171411] border border-[#171411]/14 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                data-chat-voice-transcribe="true"
                onClick={() => finishRecording('transcribe')}
                aria-label={chatT.voiceTranscribeTitle}
                title={chatT.voiceTranscribeTitle}
                className="flex-1 min-w-0 min-h-[44px] px-3 rounded-lg bg-[#15110D] hover:bg-[#231D17] text-[#FBFAF7] flex items-center justify-between gap-2 transition-[transform,background-color] duration-150 ease-out active:scale-[0.98] cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse shrink-0"
                    aria-hidden="true"
                  />
                  <div dir="ltr" aria-hidden="true" className="flex items-center gap-1 h-5">
                    {audioLevels.map((lvl, idx) => (
                      <span
                        key={idx}
                        style={{ height: `${Math.round(lvl * 100)}%` }}
                        className="w-1 rounded-full bg-[#ED732D] transition-all duration-100"
                      />
                    ))}
                  </div>
                  <span className="sr-only">{chatT.voiceRecording}</span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="px-2 py-0.5 rounded bg-white/10 text-[11px] font-sans font-bold uppercase tracking-wider text-[#FBFAF7]/90">
                    {chatT.voiceTranscribeTap}
                  </span>
                  <span
                    dir="ltr"
                    className="font-mono text-[13px] font-bold tabular-nums text-[#F4BC2E]"
                  >
                    {formatVoiceDuration(recordingSec)} / 0:30
                  </span>
                </div>
              </button>

              <button
                type="button"
                data-chat-voice-send="true"
                onClick={() => finishRecording('send')}
                aria-label={chatT.voiceStopSend}
                title={chatT.voiceStopSend}
                className="w-11 h-11 rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ) : isTranscribing ? (
            <div
              data-chat-voice-transcribing="true"
              className="w-full min-h-[48px] px-3.5 rounded-lg bg-[#FBFAF7] border border-[#171411]/16 flex items-center gap-2.5 text-sm font-medium text-[#3C372F]"
            >
              <Loader2 className="w-4 h-4 text-[#C4490B] animate-spin shrink-0" aria-hidden="true" />
              <span>{chatT.voiceTranscribing}</span>
            </div>
          ) : (
            <>
              <div className="flex-1 min-w-0 flex items-end rounded-lg bg-[#FBFAF7] border border-[#171411]/16 focus-within:ring-2 focus-within:ring-[#ED732D] overflow-hidden">
                <textarea
                  ref={textareaRef}
                  data-chat-input="true"
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent?.isComposing) {
                      e.preventDefault();
                      sendMessage(input);
                    }
                  }}
                  maxLength={1000}
                  placeholder={chatT.placeholder}
                  aria-label={chatT.placeholder}
                  className="flex-1 min-w-0 min-h-[48px] max-h-[128px] ps-4 pe-2 py-3 bg-transparent text-[#171411] placeholder:text-[#625B51] font-sans text-base sm:text-[15px] leading-snug font-medium focus:outline-hidden resize-none overflow-y-auto"
                />
                {canRecordAudio && (
                  <button
                    type="button"
                    data-chat-voice-btn="true"
                    onClick={startRecording}
                    disabled={isLoading || isTranscribing}
                    aria-label={chatT.voiceStart}
                    title={chatT.voiceStart}
                    className="w-11 h-12 min-w-[44px] min-h-[44px] hover:bg-[#F1EEE7] disabled:opacity-40 disabled:cursor-not-allowed text-[#171411] flex items-center justify-center transition-colors cursor-pointer shrink-0 self-end"
                  >
                    <Mic className="w-5 h-5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={!input.trim() || isLoading || isTranscribing}
                aria-label={chatT.send}
                className="w-12 h-12 rounded-[4px] bg-[#C4490B] hover:bg-[#A83D08] disabled:opacity-45 disabled:cursor-not-allowed text-white flex items-center justify-center transition-colors cursor-pointer shrink-0 self-end"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </>
          )}
        </form>
      </section>
    </div>
  );
}
