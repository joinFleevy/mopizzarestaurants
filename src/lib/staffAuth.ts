import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { getServerEnv } from './env';

export interface StaffSession {
  userId: string;
  username: string;
  displayName: string;
  role: 'super_admin' | 'branch';
  branchId: string | null;
  exp: number;
}

const SESSION_COOKIE_NAME = 'mo_admin_session';
const SESSION_TTL_SEC = 7 * 24 * 60 * 60;
const VALID_BRANCHES = new Set(['oran', 'kouba', 'sidiyahia', 'batna', 'mostaganem']);

export function hashPassword(plain: string): string {
  const salt = randomBytes(16).toString('hex');
  const key = scryptSync(plain, salt, 32).toString('hex');
  return `scrypt$${salt}$${key}`;
}

export function verifyPassword(plain: string, stored: string): boolean {
  const parts = String(stored || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexKey] = parts;
  if (!salt || !hexKey) return false;

  try {
    const expected = Buffer.from(hexKey, 'hex');
    const actual = scryptSync(plain, salt, expected.length);
    if (expected.length !== actual.length) return false;
    return timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

function getSessionSecret(): string {
  const explicit = getServerEnv('ADMIN_SESSION_SECRET').trim();
  if (explicit) return explicit;
  const fallbackSeed = getServerEnv('SUPABASE_SERVICE_ROLE_KEY').trim() || 'dev-fallback-seed';
  return createHash('sha256').update(`mo-admin-v1:${fallbackSeed}`).digest('hex');
}

export function signSessionToken(payload: Omit<StaffSession, 'exp'>): string {
  const fullPayload: StaffSession = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SEC
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): StaffSession | null {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  try {
    const expectedSig = createHmac('sha256', getSessionSecret())
      .update(encoded)
      .digest('base64url');
    const actualBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (actualBuf.length !== expectedBuf.length) return null;
    if (!timingSafeEqual(actualBuf, expectedBuf)) return null;

    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as StaffSession;
    if (!parsed || !parsed.userId || !parsed.username || !parsed.role) return null;
    if (typeof parsed.exp !== 'number' || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function getStaffSessionFromRequest(request: Request): StaffSession | null {
  const cookies = parseCookies(request.headers.get('cookie'));
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) return null;
  return verifySessionToken(token);
}

export function buildSessionCookie(session: Omit<StaffSession, 'exp'>, request: Request): string {
  const token = signSessionToken(session);
  const isHttps = request.url.startsWith('https://');
  return [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${SESSION_TTL_SEC}`,
    isHttps ? 'Secure' : ''
  ]
    .filter(Boolean)
    .join('; ');
}

export function buildClearSessionCookie(request: Request): string {
  const isHttps = request.url.startsWith('https://');
  return [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    'Max-Age=0',
    isHttps ? 'Secure' : ''
  ]
    .filter(Boolean)
    .join('; ');
}

export function enforceBranchScope(
  session: StaffSession,
  requestedBranch?: string | null
): string | null {
  if (session.role === 'branch') {
    return session.branchId || 'oran';
  }
  const clean = String(requestedBranch || '').trim().toLowerCase();
  if (!clean || clean === 'all') return null;
  return VALID_BRANCHES.has(clean) ? clean : null;
}
