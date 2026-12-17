const DEFAULT_MEDIA_BASE = 'https://pub-7e4659f5ce274241896a2387a06f2cb8.r2.dev';

const RAW_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.PUBLIC_MEDIA_URL) ||
  (typeof process !== 'undefined' && process.env?.PUBLIC_MEDIA_URL) ||
  DEFAULT_MEDIA_BASE;

const MEDIA_BASE = String(RAW_BASE).trim().replace(/\/+$/, '');

export function mediaUrl(assetPath) {
  const raw = String(assetPath || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  if (!MEDIA_BASE) return raw;
  return `${MEDIA_BASE}${raw.startsWith('/') ? raw : `/${raw}`}`;
}
