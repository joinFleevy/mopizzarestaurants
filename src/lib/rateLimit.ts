interface RateEntry {
  count: number;
  resetAt: number;
}

interface IdempotencyEntry {
  value: unknown;
  expiresAt: number;
}

const rateBuckets = new Map<string, Map<string, RateEntry>>();
const idempotencyCache = new Map<string, IdempotencyEntry>();

function isPrivateIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/i, '');
  return (
    clean === '127.0.0.1' ||
    clean === '::1' ||
    clean.startsWith('10.') ||
    clean.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(clean)
  );
}

export function getClientIp(request: Request, clientAddress?: string): string {
  const cfIp = (request.headers.get('cf-connecting-ip') || '').trim();
  if (cfIp) return cfIp;

  const realIp = (request.headers.get('x-real-ip') || '').trim();
  if (realIp && !isPrivateIp(realIp)) return realIp;

  const vercelIp = (request.headers.get('x-vercel-forwarded-for') || '')
    .split(',')[0]
    .trim();
  if (vercelIp) return vercelIp;

  const forwarded = (request.headers.get('x-forwarded-for') || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  const publicForwarded = forwarded.find((ip) => !isPrivateIp(ip));
  if (publicForwarded) return publicForwarded;
  if (forwarded.length > 0) return forwarded[0];

  if (realIp) return realIp;

  const directAddr = String(clientAddress || '').trim();
  if (directAddr && directAddr !== 'unknown') return directAddr;

  return 'unknown';
}

export function checkMemoryRateLimit(
  bucket: string,
  key: string,
  maxHits: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  let bucketMap = rateBuckets.get(bucket);
  if (!bucketMap) {
    bucketMap = new Map<string, RateEntry>();
    rateBuckets.set(bucket, bucketMap);
  }

  if (bucketMap.size > 2000) {
    for (const [k, entry] of bucketMap.entries()) {
      if (entry.resetAt <= now) bucketMap.delete(k);
    }
  }

  const normalizedKey = String(key || 'unknown').trim() || 'unknown';
  const existing = bucketMap.get(normalizedKey);
  if (!existing || existing.resetAt <= now) {
    bucketMap.set(normalizedKey, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }

  if (existing.count >= maxHits) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000))
    };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export function getIdempotentResult<T>(key: string): T | null {
  const cleanKey = String(key || '').trim();
  if (!cleanKey) return null;

  const entry = idempotencyCache.get(cleanKey);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    idempotencyCache.delete(cleanKey);
    return null;
  }
  return entry.value as T;
}

export function setIdempotentResult(
  key: string,
  value: unknown,
  ttlMs = 5 * 60 * 1000
): void {
  const cleanKey = String(key || '').trim();
  if (!cleanKey) return;

  const now = Date.now();
  if (idempotencyCache.size >= 500) {
    for (const [k, entry] of idempotencyCache.entries()) {
      if (entry.expiresAt <= now) idempotencyCache.delete(k);
    }
    while (idempotencyCache.size >= 500) {
      const oldestKey = idempotencyCache.keys().next().value;
      if (!oldestKey) break;
      idempotencyCache.delete(oldestKey);
    }
  }

  idempotencyCache.set(cleanKey, {
    value,
    expiresAt: now + ttlMs
  });
}
