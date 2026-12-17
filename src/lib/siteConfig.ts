import { getServerEnv } from './env';

const DEFAULT_SITE_URL = 'https://eygr5jxrlxzg82d9c0ztv2ke.185.183.181.158.sslip.io';

export function getSiteUrl(): string {
  const configured = getServerEnv('PUBLIC_SITE_URL').trim().replace(/\/+$/, '');
  return configured || DEFAULT_SITE_URL;
}
