import { getServerEnv } from './env';

const DEFAULT_SITE_URL = 'https://mopizzaoff.185.183.181.158.sslip.io';

export function getSiteUrl(): string {
  const configured = getServerEnv('PUBLIC_SITE_URL').trim().replace(/\/+$/, '');
  return configured || DEFAULT_SITE_URL;
}

export function getRequestOrigin(request: Request): string {
  const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || '')
    .split(',')[0]
    .trim();
  if (!host) return getSiteUrl();
  const proto = (request.headers.get('x-forwarded-proto') || (request.url.startsWith('https://') ? 'https' : 'http'))
    .split(',')[0]
    .trim()
    .toLowerCase();
  return `${proto === 'https' ? 'https' : 'http'}://${host}`;
}
