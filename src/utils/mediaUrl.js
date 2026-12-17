const RAW_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.PUBLIC_MEDIA_URL) ||
  (typeof process !== 'undefined' && process.env?.PUBLIC_MEDIA_URL) ||
  '';

const MEDIA_BASE = String(RAW_BASE).trim().replace(/\/+$/, '');

export function mediaUrl(assetPath) {
  const raw = String(assetPath || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  if (!MEDIA_BASE) return raw;
  return `${MEDIA_BASE}${raw.startsWith('/') ? raw : `/${raw}`}`;
}
