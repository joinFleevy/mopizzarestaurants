import { randomInt } from 'node:crypto';
import { getServerEnv } from './env';
import { LOYALTY_CONFIG } from './loyaltyConfig';
import { getIdempotentResult, setIdempotentResult } from './rateLimit';

export interface MoClubMember {
  id: string;
  member_code: string;
  full_name: string;
  phone_e164: string;
  preferred_branch: string;
  points_balance: number;
  lifetime_points: number;
  visits_count: number;
  google_wallet_object_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface MoClubTransaction {
  id: number;
  member_id: string;
  tx_type: 'welcome' | 'earn' | 'redeem' | 'adjust';
  points_delta: number;
  amount_dzd: number;
  branch_id: string;
  note: string | null;
  staff_id?: string | null;
  staff_name?: string | null;
  order_id?: string | null;
  idempotency_key?: string | null;
  created_at: string;
}

export class SupabaseAdminError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status = 500) {
    super(message);
    this.name = 'SupabaseAdminError';
    this.code = code;
    this.status = status;
  }
}

const VALID_BRANCHES = new Set(['oran', 'batna', 'kouba', 'sidiyahia', 'mostaganem']);
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function parseStrictBranchId(branchId?: string | null): string | null {
  const cleaned = String(branchId || '').trim().toLowerCase();
  return VALID_BRANCHES.has(cleaned) ? cleaned : null;
}

export function normalizeBranchId(branchId?: string | null): string {
  return parseStrictBranchId(branchId) || 'oran';
}

export function maskDzPhone(phoneE164: string): string {
  const clean = String(phoneE164 || '').trim();
  if (clean.length < 6) return '••••••';
  const prefix = clean.startsWith('+213') ? '+213 ' : clean.slice(0, 3);
  return `${prefix}•••••${clean.slice(-4)}`;
}

export function normalizeDzPhone(raw: string): string | null {
  const compact = String(raw || '').trim().replace(/[\s().-]+/g, '');
  let match = compact.match(/^\+213([567]\d{8})$/);
  if (match) return `+213${match[1]}`;

  match = compact.match(/^00213([567]\d{8})$/);
  if (match) return `+213${match[1]}`;

  match = compact.match(/^213([567]\d{8})$/);
  if (match) return `+213${match[1]}`;

  match = compact.match(/^0([567]\d{8})$/);
  if (match) return `+213${match[1]}`;

  match = compact.match(/^([567]\d{8})$/);
  if (match) return `+213${match[1]}`;

  return null;
}

export function normalizeMemberCode(raw: string): string | null {
  const cleaned = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
  if (/^MO-[A-Z0-9]{4,12}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^\d{6}$/.test(cleaned)) {
    return `MO-${cleaned}`;
  }
  return null;
}

export function generateMemberCode(): string {
  let suffix = '';
  for (let i = 0; i < 8; i += 1) {
    suffix += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  }
  return `MO-${suffix}`;
}

export function getSupabaseConfig(): { url: string; secretKey: string } {
  const url = getServerEnv('SUPABASE_URL').replace(/\/+$/, '');
  const secretKey = getServerEnv('SUPABASE_SERVICE_ROLE_KEY').trim();
  if (!url || !secretKey) {
    throw new SupabaseAdminError(
      'SUPABASE_NOT_CONFIGURED',
      'Supabase URL or service secret key is not configured on the server.',
      503
    );
  }
  return { url, secretKey };
}

function buildHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const { secretKey } = getSupabaseConfig();
  const headers: Record<string, string> = {
    apikey: secretKey,
    'Content-Type': 'application/json',
    ...extra
  };
  // Send Authorization only for legacy JWT service_role keys; never for sb_secret_ keys.
  if (secretKey.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${secretKey}`;
  }
  return headers;
}

interface ParsedPgError {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

async function parseErrorBody(res: Response): Promise<ParsedPgError> {
  const text = await res.text();
  try {
    return JSON.parse(text) as ParsedPgError;
  } catch {
    return { message: text || res.statusText };
  }
}

function mapSupabaseFailure(res: Response, body: ParsedPgError): SupabaseAdminError {
  const pgCode = String(body.code || '');
  const msg = String(body.message || 'Database request failed');

  if (
    pgCode === 'PGRST205' ||
    pgCode === 'PGRST202' ||
    pgCode === '42P01' ||
    /does not exist|could not find the table|could not find the function/i.test(msg)
  ) {
    return new SupabaseAdminError(
      'SCHEMA_NOT_READY',
      'MO CLUB database tables have not been created yet. Apply supabase/migrations/001_mo_club.sql.',
      503
    );
  }

  if (msg.includes('INSUFFICIENT_POINTS')) {
    return new SupabaseAdminError(
      'INSUFFICIENT_POINTS',
      'Points balance is insufficient for this reward.',
      400
    );
  }

  if (msg.includes('MEMBER_NOT_FOUND')) {
    return new SupabaseAdminError('MEMBER_NOT_FOUND', 'Member not found.', 404);
  }

  if (msg.includes('ORDER_NOT_FOUND')) {
    return new SupabaseAdminError('ORDER_NOT_FOUND', 'Order not found.', 404);
  }

  if (msg.includes('BRANCH_FORBIDDEN')) {
    return new SupabaseAdminError(
      'BRANCH_FORBIDDEN',
      'Vous ne pouvez gérer que les commandes de votre agence.',
      403
    );
  }

  if (msg.includes('INVALID_TRANSITION')) {
    return new SupabaseAdminError(
      'INVALID_TRANSITION',
      'Cette commande a déjà été mise à jour.',
      409
    );
  }

  if (pgCode === '23505') {
    return new SupabaseAdminError('UNIQUE_CONFLICT', msg, 409);
  }

  return new SupabaseAdminError(pgCode || 'SUPABASE_ERROR', msg, res.status || 500);
}

export async function supabaseRest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { url } = getSupabaseConfig();
  const res = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: buildHeaders((init.headers as Record<string, string>) || {})
  });

  if (!res.ok) {
    const body = await parseErrorBody(res);
    throw mapSupabaseFailure(res, body);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

export async function findMemberByPhone(phoneE164: string): Promise<MoClubMember | null> {
  const rows = await supabaseRest<MoClubMember[]>(
    `mo_club_members?phone_e164=eq.${encodeURIComponent(phoneE164)}&select=*&limit=1`
  );
  return rows[0] || null;
}

export async function findMemberByCode(rawCode: string): Promise<MoClubMember | null> {
  const code = normalizeMemberCode(rawCode);
  if (!code) return null;
  const rows = await supabaseRest<MoClubMember[]>(
    `mo_club_members?member_code=eq.${encodeURIComponent(code)}&select=*&limit=1`
  );
  return rows[0] || null;
}

export async function findMemberById(memberId: string): Promise<MoClubMember | null> {
  const rows = await supabaseRest<MoClubMember[]>(
    `mo_club_members?id=eq.${encodeURIComponent(memberId)}&select=*&limit=1`
  );
  return rows[0] || null;
}

export async function findMemberByQuery(query: string): Promise<MoClubMember | null> {
  const trimmed = String(query || '').trim();
  if (!trimmed) return null;

  const phone = normalizeDzPhone(trimmed);
  if (phone) {
    return findMemberByPhone(phone);
  }

  const code = normalizeMemberCode(trimmed);
  if (code) {
    return findMemberByCode(code);
  }

  return null;
}

export async function getMemberTransactions(
  memberId: string,
  limit = 10
): Promise<MoClubTransaction[]> {
  return supabaseRest<MoClubTransaction[]>(
    `mo_club_transactions?member_id=eq.${encodeURIComponent(
      memberId
    )}&select=*&order=created_at.desc&limit=${Math.max(1, Math.min(limit, 50))}`
  );
}

export async function createMemberWithWelcome(input: {
  fullName: string;
  phoneE164: string;
  branchId?: string;
}): Promise<{ member: MoClubMember; transactions: MoClubTransaction[]; isExisting: boolean }> {
  const preferredBranch = normalizeBranchId(input.branchId);
  const welcomePts = LOYALTY_CONFIG.welcomeBonusPts;

  try {
    const rpcRes = await supabaseRest<{
      is_existing: boolean;
      member: MoClubMember;
      transactions: MoClubTransaction[];
    }>('rpc/mo_club_enroll_member', {
      method: 'POST',
      body: JSON.stringify({
        p_full_name: input.fullName.trim(),
        p_phone_e164: input.phoneE164,
        p_branch_id: preferredBranch,
        p_member_code: generateMemberCode(),
        p_welcome_pts: welcomePts
      })
    });
    if (rpcRes?.member) {
      return {
        member: rpcRes.member,
        transactions: Array.isArray(rpcRes.transactions) ? rpcRes.transactions : [],
        isExisting: Boolean(rpcRes.is_existing)
      };
    }
  } catch (err) {
    if (!(err instanceof SupabaseAdminError && err.code === 'SCHEMA_NOT_READY')) {
      throw err;
    }
  }

  const existing = await findMemberByPhone(input.phoneE164);
  if (existing) {
    const transactions = await getMemberTransactions(existing.id, 10);
    return { member: existing, transactions, isExisting: true };
  }

  let createdMember: MoClubMember | null = null;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const memberCode = generateMemberCode();
    try {
      const inserted = await supabaseRest<MoClubMember[]>('mo_club_members', {
        method: 'POST',
        headers: {
          Prefer: 'return=representation'
        },
        body: JSON.stringify({
          member_code: memberCode,
          full_name: input.fullName.trim(),
          phone_e164: input.phoneE164,
          preferred_branch: preferredBranch,
          points_balance: welcomePts,
          lifetime_points: welcomePts,
          visits_count: 0
        })
      });
      createdMember = inserted[0] || null;
      if (createdMember) break;
    } catch (err) {
      if (err instanceof SupabaseAdminError && err.code === 'UNIQUE_CONFLICT') {
        const raceMember = await findMemberByPhone(input.phoneE164);
        if (raceMember) {
          const transactions = await getMemberTransactions(raceMember.id, 10);
          return { member: raceMember, transactions, isExisting: true };
        }
        continue;
      }
      throw err;
    }
  }

  if (!createdMember) {
    throw new SupabaseAdminError(
      'CODE_GENERATION_FAILED',
      'Unable to allocate a unique MO CLUB member code.',
      500
    );
  }

  let welcomeTxs: MoClubTransaction[] = [];
  try {
    welcomeTxs = await supabaseRest<MoClubTransaction[]>('mo_club_transactions', {
      method: 'POST',
      headers: {
        Prefer: 'return=representation'
      },
      body: JSON.stringify({
        member_id: createdMember.id,
        tx_type: 'welcome',
        points_delta: welcomePts,
        amount_dzd: 0,
        branch_id: preferredBranch,
        note: `Bonus de bienvenue MO CLUB (+${welcomePts} pts)`
      })
    });
  } catch {
    // Member creation already succeeded; transaction log is best-effort pre-003
  }

  return {
    member: createdMember,
    transactions: welcomeTxs,
    isExisting: false
  };
}

export async function applyMemberTransaction(input: {
  memberId: string;
  txType: 'welcome' | 'earn' | 'redeem' | 'adjust';
  pointsDelta: number;
  amountDzd?: number;
  branchId?: string;
  note?: string | null;
  staffId?: string | null;
  staffName?: string | null;
  orderId?: string | null;
  idempotencyKey?: string | null;
}): Promise<{ member: MoClubMember; transaction: MoClubTransaction; duplicate?: boolean }> {
  const cleanIdempotencyKey = input.idempotencyKey ? input.idempotencyKey.trim().slice(0, 80) : '';
  if (cleanIdempotencyKey) {
    const cached = getIdempotentResult<{
      member: MoClubMember;
      transaction: MoClubTransaction;
      duplicate?: boolean;
    }>(`tx:${cleanIdempotencyKey}`);
    if (cached) {
      return { ...cached, duplicate: true };
    }
  }

  const branchId = normalizeBranchId(input.branchId);
  try {
    const res = await supabaseRest<{
      member: MoClubMember;
      transaction: MoClubTransaction;
      duplicate?: boolean;
    }>('rpc/mo_club_apply_tx_v2', {
      method: 'POST',
      body: JSON.stringify({
        p_member_id: input.memberId,
        p_tx_type: input.txType,
        p_points_delta: input.pointsDelta,
        p_amount_dzd: input.amountDzd ?? 0,
        p_branch_id: branchId,
        p_note: input.note ?? null,
        p_staff_id: input.staffId ?? null,
        p_staff_name: input.staffName ?? null,
        p_order_id: input.orderId ?? null,
        p_idempotency_key: cleanIdempotencyKey || null
      })
    });
    if (cleanIdempotencyKey) {
      setIdempotentResult(`tx:${cleanIdempotencyKey}`, res);
    }
    return res;
  } catch (err) {
    if (!(err instanceof SupabaseAdminError && err.code === 'SCHEMA_NOT_READY')) {
      throw err;
    }
  }

  const fallbackNote =
    input.txType === 'adjust' && input.staffName && input.note && !input.note.startsWith(`[${input.staffName}]`)
      ? `[${input.staffName}] ${input.note}`
      : input.note ?? null;

  const fallbackRes = await supabaseRest<{ member: MoClubMember; transaction: MoClubTransaction }>(
    'rpc/mo_club_apply_tx',
    {
      method: 'POST',
      body: JSON.stringify({
        p_member_id: input.memberId,
        p_tx_type: input.txType,
        p_points_delta: input.pointsDelta,
        p_amount_dzd: input.amountDzd ?? 0,
        p_branch_id: branchId,
        p_note: fallbackNote
      })
    }
  );
  if (cleanIdempotencyKey) {
    setIdempotentResult(`tx:${cleanIdempotencyKey}`, fallbackRes);
  }
  return { ...fallbackRes, duplicate: false };
}

export async function updateMemberWalletObjectId(
  memberId: string,
  objectId: string
): Promise<void> {
  await supabaseRest<unknown>(
    `mo_club_members?id=eq.${encodeURIComponent(memberId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        google_wallet_object_id: objectId
      })
    }
  );
}
