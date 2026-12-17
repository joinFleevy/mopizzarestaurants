import { randomInt } from 'node:crypto';
import { LOYALTY_CONFIG } from './loyaltyConfig';
import { getIdempotentResult, setIdempotentResult } from './rateLimit';
import {
  DatabaseAdminError,
  pbCreate,
  pbDelete,
  pbEscape,
  pbFirstOrNull,
  pbGetOne,
  pbList,
  pbUpdate
} from './pocketbaseAdmin';

export { DatabaseAdminError as SupabaseAdminError };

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
  id: string;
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

interface PbClubMemberRecord {
  id: string;
  member_code: string;
  full_name: string;
  phone_e164: string;
  preferred_branch: string;
  points_balance: number;
  lifetime_points: number;
  visits_count: number;
  google_wallet_object_id?: string | null;
  created: string;
  updated: string;
}

interface PbClubTxRecord {
  id: string;
  member_id: string;
  tx_type: 'welcome' | 'earn' | 'redeem' | 'adjust';
  points_delta: number;
  amount_dzd: number;
  branch_id: string;
  note?: string | null;
  staff_id?: string | null;
  staff_name?: string | null;
  order_id?: string | null;
  idempotency_key?: string | null;
  created: string;
}

export function mapMemberRecord(row: PbClubMemberRecord): MoClubMember {
  return {
    id: row.id,
    member_code: row.member_code,
    full_name: row.full_name,
    phone_e164: row.phone_e164,
    preferred_branch: row.preferred_branch,
    points_balance: Number(row.points_balance || 0),
    lifetime_points: Number(row.lifetime_points || 0),
    visits_count: Number(row.visits_count || 0),
    google_wallet_object_id: row.google_wallet_object_id || null,
    created_at: row.created,
    updated_at: row.updated
  };
}

export function mapTxRecord(row: PbClubTxRecord): MoClubTransaction {
  return {
    id: row.id,
    member_id: row.member_id,
    tx_type: row.tx_type,
    points_delta: Number(row.points_delta || 0),
    amount_dzd: Number(row.amount_dzd || 0),
    branch_id: row.branch_id,
    note: row.note || null,
    staff_id: row.staff_id || null,
    staff_name: row.staff_name || null,
    order_id: row.order_id || null,
    idempotency_key: row.idempotency_key || null,
    created_at: row.created
  };
}

const VALID_BRANCHES = new Set(['oran', 'batna', 'kouba', 'sidiyahia', 'mostaganem']);
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const memberLocks = new Map<string, Promise<void>>();

async function withMemberLock<T>(memberId: string, fn: () => Promise<T>): Promise<T> {
  const key = String(memberId || '').trim();
  const prev = memberLocks.get(key) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => current, () => current);
  memberLocks.set(key, chained);

  await prev.catch(() => {});
  try {
    return await fn();
  } finally {
    release();
    if (memberLocks.get(key) === chained) {
      memberLocks.delete(key);
    }
  }
}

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

export async function findMemberByPhone(phoneE164: string): Promise<MoClubMember | null> {
  const row = await pbFirstOrNull<PbClubMemberRecord>(
    'mo_club_members',
    `phone_e164='${pbEscape(phoneE164)}'`
  );
  return row ? mapMemberRecord(row) : null;
}

export async function findMemberByCode(rawCode: string): Promise<MoClubMember | null> {
  const code = normalizeMemberCode(rawCode);
  if (!code) return null;
  const row = await pbFirstOrNull<PbClubMemberRecord>(
    'mo_club_members',
    `member_code='${pbEscape(code)}'`
  );
  return row ? mapMemberRecord(row) : null;
}

export async function findMemberById(memberId: string): Promise<MoClubMember | null> {
  const row = await pbGetOne<PbClubMemberRecord>('mo_club_members', memberId);
  return row ? mapMemberRecord(row) : null;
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
  const res = await pbList<PbClubTxRecord>('mo_club_transactions', {
    filter: `member_id='${pbEscape(memberId)}'`,
    sort: '-created',
    page: 1,
    perPage: Math.max(1, Math.min(limit, 50)),
    skipTotal: true
  });
  return (res.items || []).map(mapTxRecord);
}

export async function createMemberWithWelcome(input: {
  fullName: string;
  phoneE164: string;
  branchId?: string;
}): Promise<{ member: MoClubMember; transactions: MoClubTransaction[]; isExisting: boolean }> {
  const preferredBranch = normalizeBranchId(input.branchId);
  const welcomePts = LOYALTY_CONFIG.welcomeBonusPts;

  const existing = await findMemberByPhone(input.phoneE164);
  if (existing) {
    const transactions = await getMemberTransactions(existing.id, 10);
    return { member: existing, transactions, isExisting: true };
  }

  let createdMember: MoClubMember | null = null;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const memberCode = generateMemberCode();
    try {
      const inserted = await pbCreate<PbClubMemberRecord>('mo_club_members', {
        member_code: memberCode,
        full_name: input.fullName.trim(),
        phone_e164: input.phoneE164,
        preferred_branch: preferredBranch,
        points_balance: welcomePts,
        lifetime_points: welcomePts,
        visits_count: 0,
        google_wallet_object_id: ''
      });
      createdMember = mapMemberRecord(inserted);
      break;
    } catch (err) {
      if (err instanceof DatabaseAdminError && err.code === 'UNIQUE_CONFLICT') {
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
    throw new DatabaseAdminError(
      'CODE_GENERATION_FAILED',
      'Unable to allocate a unique MO CLUB member code.',
      500
    );
  }

  let welcomeTxs: MoClubTransaction[] = [];
  try {
    const tx = await pbCreate<PbClubTxRecord>('mo_club_transactions', {
      member_id: createdMember.id,
      tx_type: 'welcome',
      points_delta: welcomePts,
      amount_dzd: 0,
      branch_id: preferredBranch,
      note: `Bonus de bienvenue MO CLUB (+${welcomePts} pts)`,
      idempotency_key: `welcome:${createdMember.id}`
    });
    welcomeTxs = [mapTxRecord(tx)];
  } catch {
    // Member creation already succeeded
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

    const existingTx = await pbFirstOrNull<PbClubTxRecord>(
      'mo_club_transactions',
      `idempotency_key='${pbEscape(cleanIdempotencyKey)}'`
    );
    if (existingTx) {
      const existingMember = await findMemberById(existingTx.member_id);
      if (existingMember) {
        const res = {
          member: existingMember,
          transaction: mapTxRecord(existingTx),
          duplicate: true
        };
        setIdempotentResult(`tx:${cleanIdempotencyKey}`, res);
        return res;
      }
    }
  }

  return withMemberLock(input.memberId, async () => {
    const member = await findMemberById(input.memberId);
    if (!member) {
      throw new DatabaseAdminError('MEMBER_NOT_FOUND', 'Member not found.', 404);
    }

    if (member.points_balance + input.pointsDelta < 0) {
      throw new DatabaseAdminError(
        'INSUFFICIENT_POINTS',
        'Points balance is insufficient for this reward.',
        400
      );
    }

    const branchId = normalizeBranchId(input.branchId || member.preferred_branch);
    const nextBalance = member.points_balance + input.pointsDelta;
    const nextLifetime = member.lifetime_points + Math.max(input.pointsDelta, 0);
    const nextVisits = member.visits_count + (input.txType === 'earn' ? 1 : 0);

    // Ledger-first: insert the transaction row BEFORE updating member balance so
    // PocketBase's unique idempotency_key index atomically rejects duplicates
    // without ever inflating points_balance.
    let createdTxRaw: PbClubTxRecord;
    try {
      createdTxRaw = await pbCreate<PbClubTxRecord>('mo_club_transactions', {
        member_id: member.id,
        tx_type: input.txType,
        points_delta: input.pointsDelta,
        amount_dzd: input.amountDzd ?? 0,
        branch_id: branchId,
        note: input.note ?? '',
        staff_id: input.staffId ?? '',
        staff_name: input.staffName ? input.staffName.trim() : '',
        order_id: input.orderId ?? '',
        idempotency_key: cleanIdempotencyKey || ''
      });
    } catch (err) {
      if (err instanceof DatabaseAdminError && err.code === 'UNIQUE_CONFLICT' && cleanIdempotencyKey) {
        const dupTx = await pbFirstOrNull<PbClubTxRecord>(
          'mo_club_transactions',
          `idempotency_key='${pbEscape(cleanIdempotencyKey)}'`
        );
        if (dupTx) {
          const currentMember = (await findMemberById(dupTx.member_id)) || member;
          const dupRes = {
            member: currentMember,
            transaction: mapTxRecord(dupTx),
            duplicate: true
          };
          setIdempotentResult(`tx:${cleanIdempotencyKey}`, dupRes);
          return dupRes;
        }
      }
      throw err;
    }

    let updatedMemberRaw: PbClubMemberRecord;
    try {
      updatedMemberRaw = await pbUpdate<PbClubMemberRecord>('mo_club_members', member.id, {
        points_balance: nextBalance,
        lifetime_points: nextLifetime,
        visits_count: nextVisits
      });
    } catch (err) {
      // Compensating rollback: remove the orphan ledger row if balance update failed
      await pbDelete('mo_club_transactions', createdTxRaw.id).catch(() => {});
      throw err;
    }

    const finalResult = {
      member: mapMemberRecord(updatedMemberRaw),
      transaction: mapTxRecord(createdTxRaw),
      duplicate: false
    };

    if (cleanIdempotencyKey) {
      setIdempotentResult(`tx:${cleanIdempotencyKey}`, finalResult);
    }

    return finalResult;
  });
}

export async function updateMemberWalletObjectId(
  memberId: string,
  objectId: string
): Promise<void> {
  await pbUpdate<PbClubMemberRecord>('mo_club_members', memberId, {
    google_wallet_object_id: objectId
  });
}
