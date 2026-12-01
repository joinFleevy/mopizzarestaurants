import { LOYALTY_CONFIG } from './loyaltyConfig';
import {
  SupabaseAdminError,
  normalizeDzPhone,
  supabaseRest,
  type MoClubMember,
  type MoClubTransaction
} from './supabaseAdmin';
import type { OrderItemLine, OrderStatus } from './ordersAdmin';

export type CustomerSegment = 'all' | 'club' | 'non_club' | 'reward_ready';
export type CustomerSort = 'recent' | 'spent' | 'points' | 'orders';

export interface CustomerOrderSummaryRow {
  id: string;
  order_code: string;
  branch_id: string;
  customer_name: string;
  customer_phone_e164: string;
  customer_address: string;
  total_dzd: number;
  status: OrderStatus;
  club_opt_in: boolean;
  club_member_id: string | null;
  points_awarded: number;
  created_at: string;
  completed_at: string | null;
  updated_at: string;
}

export interface AdminCustomerSummary {
  phoneE164: string;
  name: string;
  branches: string[];
  primaryBranch: string;
  lastAddress: string | null;
  isClubMember: boolean;
  memberId: string | null;
  memberCode: string | null;
  pointsBalance: number;
  lifetimePoints: number;
  visitsCount: number;
  hasGoogleWallet: boolean;
  ordersCount: number;
  completedOrdersCount: number;
  activeOrdersCount: number;
  rejectedOrdersCount: number;
  totalSpentDzd: number;
  lastOrderAt: string | null;
  lastActivityAt: string;
  createdAt: string;
}

export interface AdminCustomersSummaryStats {
  totalCustomers: number;
  clubMembersCount: number;
  rewardReadyCount: number;
  totalOrdersRevenueDzd: number;
}

export interface AdminCustomerOrderDetail {
  id: string;
  order_code: string;
  branch_id: string;
  customer_name: string;
  customer_address: string;
  customer_note: string | null;
  items: OrderItemLine[];
  total_dzd: number;
  status: OrderStatus;
  club_opt_in: boolean;
  points_awarded: number;
  handled_by_name: string | null;
  rejection_reason: string | null;
  created_at: string;
  completed_at: string | null;
  rejected_at: string | null;
  updated_at: string;
}

export interface AdminCustomerDetail {
  customer: AdminCustomerSummary & {
    addresses: string[];
  };
  orders: AdminCustomerOrderDetail[];
  transactions: MoClubTransaction[];
  canDelete: boolean;
  deleteBlockedReason: string | null;
}

export interface DeleteAdminCustomerResult {
  phoneE164: string;
  customerName: string;
  deletedMember: boolean;
  memberCode: string | null;
  deletedTransactionsCount: number;
  deletedOrdersCount: number;
}

export type CustomerDeleteAuthResult =
  | { allowed: true }
  | {
      allowed: false;
      code: 'CUSTOMER_NOT_FOUND' | 'MULTI_BRANCH_CUSTOMER';
      status: 404 | 403;
      message: string;
    };

export function evaluateCustomerDeleteAuthorization(input: {
  member: { preferred_branch: string | null } | null;
  orders: Array<{ branch_id: string | null }>;
  transactions: Array<{ branch_id: string | null }>;
  branchScope: string | null;
}): CustomerDeleteAuthResult {
  if (!input.member && input.orders.length === 0) {
    return {
      allowed: false,
      code: 'CUSTOMER_NOT_FOUND',
      status: 404,
      message: 'Client introuvable.'
    };
  }

  if (input.branchScope === null) {
    return { allowed: true };
  }

  const branches = new Set<string>();
  const addBranch = (branchId?: string | null) => {
    const clean = String(branchId || '').trim().toLowerCase();
    if (clean) branches.add(clean);
  };

  if (input.member) {
    addBranch(input.member.preferred_branch);
  }
  for (const order of input.orders) {
    addBranch(order.branch_id);
  }
  for (const tx of input.transactions) {
    addBranch(tx.branch_id);
  }

  const scope = input.branchScope.trim().toLowerCase();
  if (!branches.has(scope)) {
    return {
      allowed: false,
      code: 'CUSTOMER_NOT_FOUND',
      status: 404,
      message: 'Client introuvable dans votre agence.'
    };
  }

  for (const branch of branches) {
    if (branch !== scope) {
      return {
        allowed: false,
        code: 'MULTI_BRANCH_CUSTOMER',
        status: 403,
        message:
          "Ce client a de l'activité dans plusieurs agences. Seul le Super-Admin HQ peut le supprimer."
      };
    }
  }

  return { allowed: true };
}

const MEMBER_SELECT =
  'id,member_code,full_name,phone_e164,preferred_branch,points_balance,lifetime_points,visits_count,google_wallet_object_id,created_at,updated_at';

const ORDER_SUMMARY_SELECT =
  'id,order_code,branch_id,customer_name,customer_phone_e164,customer_address,total_dzd,status,club_opt_in,club_member_id,points_awarded,created_at,completed_at,updated_at';

const DETAIL_ORDER_SELECT =
  'id,order_code,branch_id,customer_name,customer_address,customer_note,items,total_dzd,status,club_opt_in,club_member_id,points_awarded,handled_by_name,rejection_reason,created_at,completed_at,rejected_at,updated_at';

const TX_SELECT = 'id,member_id,tx_type,points_delta,amount_dzd,branch_id,note,created_at';

const VALID_SEGMENTS = new Set<CustomerSegment>(['all', 'club', 'non_club', 'reward_ready']);
const VALID_SORTS = new Set<CustomerSort>(['recent', 'spent', 'points', 'orders']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function canonicalPhone(raw: string): string {
  return normalizeDzPhone(raw) || String(raw || '').trim();
}

function normalizeQueryPhone(raw: string): string | null {
  const dz = normalizeDzPhone(raw);
  if (dz) return dz;
  const compact = String(raw || '').trim().replace(/[\s().-]+/g, '');
  if (/^\+\d{8,15}$/.test(compact)) return compact;
  return null;
}

function parseMs(iso?: string | null): number {
  if (!iso) return NaN;
  return Date.parse(iso);
}

function maxIso(...values: Array<string | null | undefined>): string {
  let bestIso = '';
  let bestMs = -Infinity;
  for (const val of values) {
    const ms = parseMs(val);
    if (Number.isFinite(ms) && ms > bestMs) {
      bestMs = ms;
      bestIso = val as string;
    }
  }
  return bestIso || new Date().toISOString();
}

function minIso(...values: Array<string | null | undefined>): string {
  let bestIso = '';
  let bestMs = Infinity;
  for (const val of values) {
    const ms = parseMs(val);
    if (Number.isFinite(ms) && ms < bestMs) {
      bestMs = ms;
      bestIso = val as string;
    }
  }
  return bestIso || new Date().toISOString();
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

interface BuildTrackers {
  summary: AdminCustomerSummary;
  latestOrderMs: number;
  latestAddressMs: number;
}

export function buildUnifiedCustomers(input: {
  members: MoClubMember[];
  orders: CustomerOrderSummaryRow[];
  txActivityByMemberId?: Map<string, string>;
  branchScope: string | null;
}): AdminCustomerSummary[] {
  const byPhone = new Map<string, BuildTrackers>();
  const memberById = new Map<string, string>();

  for (const member of input.members) {
    const phone = canonicalPhone(member.phone_e164);
    if (!phone) continue;
    memberById.set(member.id, phone);

    const txLatest = input.txActivityByMemberId?.get(member.id);
    const branches = member.preferred_branch ? [member.preferred_branch] : [];
    if (input.branchScope && txLatest && !branches.includes(input.branchScope)) {
      branches.push(input.branchScope);
    }

    const existing = byPhone.get(phone);
    if (!existing) {
      byPhone.set(phone, {
        summary: {
          phoneE164: phone,
          name: member.full_name?.trim() || phone,
          branches,
          primaryBranch: member.preferred_branch || input.branchScope || 'oran',
          lastAddress: null,
          isClubMember: true,
          memberId: member.id,
          memberCode: member.member_code,
          pointsBalance: Number(member.points_balance || 0),
          lifetimePoints: Number(member.lifetime_points || 0),
          visitsCount: Number(member.visits_count || 0),
          hasGoogleWallet: Boolean(member.google_wallet_object_id),
          ordersCount: 0,
          completedOrdersCount: 0,
          activeOrdersCount: 0,
          rejectedOrdersCount: 0,
          totalSpentDzd: 0,
          lastOrderAt: null,
          lastActivityAt: maxIso(member.updated_at, member.created_at, txLatest),
          createdAt: minIso(member.created_at)
        },
        latestOrderMs: -Infinity,
        latestAddressMs: -Infinity
      });
    }
  }

  for (const order of input.orders) {
    const mappedById = order.club_member_id ? memberById.get(order.club_member_id) : undefined;
    const phone = mappedById || canonicalPhone(order.customer_phone_e164);
    if (!phone) continue;

    let tracker = byPhone.get(phone);
    if (!tracker) {
      tracker = {
        summary: {
          phoneE164: phone,
          name: order.customer_name?.trim() || phone,
          branches: order.branch_id ? [order.branch_id] : [],
          primaryBranch: order.branch_id || input.branchScope || 'oran',
          lastAddress: null,
          isClubMember: false,
          memberId: null,
          memberCode: null,
          pointsBalance: 0,
          lifetimePoints: 0,
          visitsCount: 0,
          hasGoogleWallet: false,
          ordersCount: 0,
          completedOrdersCount: 0,
          activeOrdersCount: 0,
          rejectedOrdersCount: 0,
          totalSpentDzd: 0,
          lastOrderAt: null,
          lastActivityAt: maxIso(order.completed_at, order.created_at),
          createdAt: minIso(order.created_at)
        },
        latestOrderMs: -Infinity,
        latestAddressMs: -Infinity
      };
      byPhone.set(phone, tracker);
    }

    const entry = tracker.summary;
    entry.ordersCount += 1;

    if (order.status === 'completed') {
      entry.completedOrdersCount += 1;
      entry.totalSpentDzd += Number(order.total_dzd || 0);
    } else if (order.status === 'rejected') {
      entry.rejectedOrdersCount += 1;
    } else {
      entry.activeOrdersCount += 1;
    }

    if (order.branch_id && !entry.branches.includes(order.branch_id)) {
      entry.branches.push(order.branch_id);
    }

    const orderMs = parseMs(order.created_at);
    const comparableMs = Number.isFinite(orderMs) ? orderMs : 0;

    if (entry.lastOrderAt === null || comparableMs >= tracker.latestOrderMs) {
      tracker.latestOrderMs = comparableMs;
      entry.lastOrderAt = order.created_at;
      if (!entry.isClubMember) {
        if (order.customer_name?.trim()) {
          entry.name = order.customer_name.trim();
        }
        if (order.branch_id) {
          entry.primaryBranch = order.branch_id;
        }
      }
    }

    const cleanAddress = order.customer_address?.trim() || '';
    if (cleanAddress && (entry.lastAddress === null || comparableMs >= tracker.latestAddressMs)) {
      tracker.latestAddressMs = comparableMs;
      entry.lastAddress = cleanAddress;
    }

    entry.lastActivityAt = maxIso(entry.lastActivityAt, order.completed_at, order.created_at);
    entry.createdAt = minIso(entry.createdAt, order.created_at);
  }

  return Array.from(byPhone.values()).map((t) => t.summary);
}

export function filterAndSortCustomers(
  allCustomers: AdminCustomerSummary[],
  opts: {
    q?: string;
    segment?: CustomerSegment;
    sort?: CustomerSort;
    limit?: number;
  }
): {
  summary: AdminCustomersSummaryStats;
  totalMatched: number;
  customers: AdminCustomerSummary[];
} {
  const summary: AdminCustomersSummaryStats = {
    totalCustomers: allCustomers.length,
    clubMembersCount: 0,
    rewardReadyCount: 0,
    totalOrdersRevenueDzd: 0
  };

  for (const c of allCustomers) {
    if (c.isClubMember) {
      summary.clubMembersCount += 1;
      if (c.pointsBalance >= LOYALTY_CONFIG.classicRewardPts) {
        summary.rewardReadyCount += 1;
      }
    }
    summary.totalOrdersRevenueDzd += c.totalSpentDzd;
  }

  const segment: CustomerSegment = opts.segment && VALID_SEGMENTS.has(opts.segment)
    ? opts.segment
    : 'all';
  const sort: CustomerSort = opts.sort && VALID_SORTS.has(opts.sort) ? opts.sort : 'recent';
  const rawLimit = Number(opts.limit);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0
    ? Math.max(1, Math.min(200, Math.round(rawLimit)))
    : 100;

  let filtered = allCustomers.filter((c) => {
    if (segment === 'club') return c.isClubMember;
    if (segment === 'non_club') return !c.isClubMember;
    if (segment === 'reward_ready') {
      return c.isClubMember && c.pointsBalance >= LOYALTY_CONFIG.classicRewardPts;
    }
    return true;
  });

  const qTrim = String(opts.q || '').trim();
  if (qTrim) {
    const qLower = qTrim.toLowerCase();
    const qDigits = qTrim.replace(/\D+/g, '');
    const qNormPhone = normalizeDzPhone(qTrim);

    filtered = filtered.filter((c) => {
      if (c.name.toLowerCase().includes(qLower)) return true;
      if (c.memberCode && c.memberCode.toLowerCase().includes(qLower)) return true;
      if (c.lastAddress && c.lastAddress.toLowerCase().includes(qLower)) return true;
      if (c.phoneE164.toLowerCase().includes(qLower)) return true;

      const localPhone = c.phoneE164.startsWith('+213')
        ? `0${c.phoneE164.slice(4)}`
        : c.phoneE164;
      if (localPhone.toLowerCase().includes(qLower)) return true;

      if (qDigits.length >= 2) {
        const e164Digits = c.phoneE164.replace(/\D+/g, '');
        const localDigits = localPhone.replace(/\D+/g, '');
        if (e164Digits.includes(qDigits) || localDigits.includes(qDigits)) return true;
      }

      if (qNormPhone && c.phoneE164 === qNormPhone) return true;
      return false;
    });
  }

  const sorted = [...filtered].sort((a, b) => {
    const aRecent = parseMs(a.lastActivityAt) || 0;
    const bRecent = parseMs(b.lastActivityAt) || 0;

    if (sort === 'spent') {
      return (
        b.totalSpentDzd - a.totalSpentDzd ||
        b.pointsBalance - a.pointsBalance ||
        bRecent - aRecent
      );
    }
    if (sort === 'points') {
      return (
        b.pointsBalance - a.pointsBalance ||
        b.lifetimePoints - a.lifetimePoints ||
        bRecent - aRecent
      );
    }
    if (sort === 'orders') {
      return (
        b.completedOrdersCount - a.completedOrdersCount ||
        b.ordersCount - a.ordersCount ||
        b.visitsCount - a.visitsCount ||
        bRecent - aRecent
      );
    }
    return bRecent - aRecent;
  });

  return {
    summary,
    totalMatched: sorted.length,
    customers: sorted.slice(0, limit)
  };
}

export async function listAdminCustomers(input: {
  branchScope: string | null;
  q?: string;
  segment?: string;
  sort?: string;
  limit?: number;
}): Promise<{
  serverNow: string;
  activeScope: string;
  summary: AdminCustomersSummaryStats;
  totalMatched: number;
  customers: AdminCustomerSummary[];
  isTruncated?: boolean;
}> {
  const segment: CustomerSegment = VALID_SEGMENTS.has(input.segment as CustomerSegment)
    ? (input.segment as CustomerSegment)
    : 'all';
  const sort: CustomerSort = VALID_SORTS.has(input.sort as CustomerSort)
    ? (input.sort as CustomerSort)
    : 'recent';

  try {
    const rpcPayload = await supabaseRest<{
      summary: AdminCustomersSummaryStats;
      totalMatched: number;
      customers: AdminCustomerSummary[];
    }>('rpc/mo_admin_list_customers', {
      method: 'POST',
      body: JSON.stringify({
        p_branch_scope: input.branchScope,
        p_q: input.q || null,
        p_segment: segment,
        p_sort: sort,
        p_limit: input.limit ?? 100,
        p_offset: 0
      })
    });

    if (rpcPayload && Array.isArray(rpcPayload.customers)) {
      return {
        serverNow: new Date().toISOString(),
        activeScope: input.branchScope || 'all',
        summary: rpcPayload.summary,
        totalMatched: rpcPayload.totalMatched,
        customers: rpcPayload.customers,
        isTruncated: false
      };
    }
  } catch (err) {
    if (!(err instanceof SupabaseAdminError && err.code === 'SCHEMA_NOT_READY')) {
      throw err;
    }
  }

  let members: MoClubMember[] = [];
  let orders: CustomerOrderSummaryRow[] = [];
  const txActivityByMemberId = new Map<string, string>();

  if (input.branchScope === null) {
    const [allMembers, allOrders] = await Promise.all([
      supabaseRest<MoClubMember[]>(
        `mo_club_members?select=${MEMBER_SELECT}&order=updated_at.desc&limit=1000`
      ),
      supabaseRest<CustomerOrderSummaryRow[]>(
        `mo_orders?select=${ORDER_SUMMARY_SELECT}&order=created_at.desc&limit=1500`
      )
    ]);
    members = allMembers;
    orders = allOrders;
  } else {
    const scope = input.branchScope;
    const [branchMembers, branchOrders, branchTxs] = await Promise.all([
      supabaseRest<MoClubMember[]>(
        `mo_club_members?preferred_branch=eq.${encodeURIComponent(
          scope
        )}&select=${MEMBER_SELECT}&order=updated_at.desc&limit=1000`
      ),
      supabaseRest<CustomerOrderSummaryRow[]>(
        `mo_orders?branch_id=eq.${encodeURIComponent(
          scope
        )}&select=${ORDER_SUMMARY_SELECT}&order=created_at.desc&limit=1500`
      ),
      supabaseRest<Array<{ member_id: string; created_at: string }>>(
        `mo_club_transactions?branch_id=eq.${encodeURIComponent(
          scope
        )}&select=member_id,created_at&order=created_at.desc&limit=1000`
      )
    ]);

    orders = branchOrders;
    for (const tx of branchTxs) {
      if (!tx.member_id) continue;
      const existing = txActivityByMemberId.get(tx.member_id);
      if (!existing) {
        txActivityByMemberId.set(tx.member_id, tx.created_at);
      } else {
        txActivityByMemberId.set(tx.member_id, maxIso(existing, tx.created_at));
      }
    }

    const memberMap = new Map<string, MoClubMember>();
    const loadedPhones = new Set<string>();
    for (const m of branchMembers) {
      memberMap.set(m.id, m);
      loadedPhones.add(canonicalPhone(m.phone_e164));
    }

    const missingIdSet = new Set<string>();
    for (const o of branchOrders) {
      if (o.club_member_id && UUID_RE.test(o.club_member_id) && !memberMap.has(o.club_member_id)) {
        missingIdSet.add(o.club_member_id);
      }
    }
    for (const tx of branchTxs) {
      if (tx.member_id && UUID_RE.test(tx.member_id) && !memberMap.has(tx.member_id)) {
        missingIdSet.add(tx.member_id);
      }
    }

    if (missingIdSet.size > 0) {
      const idBatches = chunkArray(Array.from(missingIdSet), 40);
      const extraById = await Promise.all(
        idBatches.map((batch) =>
          supabaseRest<MoClubMember[]>(
            `mo_club_members?id=in.(${batch.join(',')})&select=${MEMBER_SELECT}`
          )
        )
      );
      for (const rows of extraById) {
        for (const m of rows) {
          memberMap.set(m.id, m);
          loadedPhones.add(canonicalPhone(m.phone_e164));
        }
      }
    }

    const missingPhoneSet = new Set<string>();
    for (const o of branchOrders) {
      const phone = canonicalPhone(o.customer_phone_e164);
      if (phone && !loadedPhones.has(phone)) {
        missingPhoneSet.add(phone);
      }
    }

    if (missingPhoneSet.size > 0) {
      const phoneBatches = chunkArray(Array.from(missingPhoneSet), 40);
      const extraByPhone = await Promise.all(
        phoneBatches.map((batch) => {
          const encodedList = batch.map((p) => encodeURIComponent(`"${p}"`)).join(',');
          return supabaseRest<MoClubMember[]>(
            `mo_club_members?phone_e164=in.(${encodedList})&select=${MEMBER_SELECT}`
          );
        })
      );
      for (const rows of extraByPhone) {
        for (const m of rows) {
          memberMap.set(m.id, m);
        }
      }
    }

    members = Array.from(memberMap.values());
  }

  const unified = buildUnifiedCustomers({
    members,
    orders,
    txActivityByMemberId,
    branchScope: input.branchScope
  });

  const filtered = filterAndSortCustomers(unified, {
    q: input.q,
    segment,
    sort,
    limit: input.limit
  });

  return {
    serverNow: new Date().toISOString(),
    activeScope: input.branchScope || 'all',
    ...filtered,
    isTruncated: members.length >= 1000 || orders.length >= 1500
  };
}

export async function getAdminCustomerDetail(input: {
  phoneRaw: string;
  branchScope: string | null;
  isSuperAdmin?: boolean;
}): Promise<AdminCustomerDetail> {
  const phone = normalizeQueryPhone(input.phoneRaw);
  if (!phone) {
    throw new SupabaseAdminError('INVALID_PHONE', 'Numéro de téléphone invalide.', 400);
  }

  const enforceBranchDeleteGuard = input.branchScope !== null && input.isSuperAdmin !== true;
  const branchOrderFilter = input.branchScope
    ? `&branch_id=eq.${encodeURIComponent(input.branchScope)}`
    : '';

  const [memberRows, orders, otherBranchOrdersByPhone] = await Promise.all([
    supabaseRest<MoClubMember[]>(
      `mo_club_members?phone_e164=eq.${encodeURIComponent(phone)}&select=${MEMBER_SELECT}&limit=1`
    ),
    supabaseRest<AdminCustomerOrderDetail[]>(
      `mo_orders?customer_phone_e164=eq.${encodeURIComponent(
        phone
      )}${branchOrderFilter}&select=${DETAIL_ORDER_SELECT}&order=created_at.desc&limit=50`
    ),
    enforceBranchDeleteGuard && input.branchScope
      ? supabaseRest<Array<{ id: string; branch_id: string }>>(
          `mo_orders?customer_phone_e164=eq.${encodeURIComponent(
            phone
          )}&branch_id=neq.${encodeURIComponent(input.branchScope)}&select=id,branch_id&limit=1`
        )
      : Promise.resolve<Array<{ id: string; branch_id: string }>>([])
  ]);

  const member = memberRows[0] || null;
  let transactions: MoClubTransaction[] = [];
  let otherBranchTxs: Array<{ id: number; branch_id: string }> = [];
  let otherBranchOrdersByMember: Array<{ id: string; branch_id: string }> = [];

  if (member) {
    const branchTxFilter = input.branchScope
      ? `&branch_id=eq.${encodeURIComponent(input.branchScope)}`
      : '';
    const [scopedTxs, otherTxs, otherMemberOrders] = await Promise.all([
      supabaseRest<MoClubTransaction[]>(
        `mo_club_transactions?member_id=eq.${encodeURIComponent(
          member.id
        )}${branchTxFilter}&select=${TX_SELECT}&order=created_at.desc&limit=50`
      ),
      enforceBranchDeleteGuard && input.branchScope
        ? supabaseRest<Array<{ id: number; branch_id: string }>>(
            `mo_club_transactions?member_id=eq.${encodeURIComponent(
              member.id
            )}&branch_id=neq.${encodeURIComponent(input.branchScope)}&select=id,branch_id&limit=1`
          )
        : Promise.resolve<Array<{ id: number; branch_id: string }>>([]),
      enforceBranchDeleteGuard && input.branchScope
        ? supabaseRest<Array<{ id: string; branch_id: string }>>(
            `mo_orders?club_member_id=eq.${encodeURIComponent(
              member.id
            )}&branch_id=neq.${encodeURIComponent(input.branchScope)}&select=id,branch_id&limit=1`
          )
        : Promise.resolve<Array<{ id: string; branch_id: string }>>([])
    ]);
    transactions = scopedTxs;
    otherBranchTxs = otherTxs;
    otherBranchOrdersByMember = otherMemberOrders;
  }

  if (input.branchScope !== null) {
    const hasBranchActivity =
      Boolean(member && member.preferred_branch === input.branchScope) ||
      orders.length > 0 ||
      transactions.length > 0;
    if (!hasBranchActivity) {
      throw new SupabaseAdminError(
        'CUSTOMER_NOT_FOUND',
        'Client introuvable dans votre agence.',
        404
      );
    }
  } else if (!member && orders.length === 0) {
    throw new SupabaseAdminError('CUSTOMER_NOT_FOUND', 'Client introuvable.', 404);
  }

  let canDelete = true;
  let deleteBlockedReason: string | null = null;
  if (enforceBranchDeleteGuard && input.branchScope) {
    const deleteAuth = evaluateCustomerDeleteAuthorization({
      member,
      orders: [...orders, ...otherBranchOrdersByPhone, ...otherBranchOrdersByMember],
      transactions: [...transactions, ...otherBranchTxs],
      branchScope: input.branchScope
    });
    canDelete = deleteAuth.allowed;
    deleteBlockedReason = deleteAuth.allowed ? null : deleteAuth.message;
  }

  const txActivityByMemberId = new Map<string, string>();
  if (member && transactions[0]) {
    txActivityByMemberId.set(member.id, transactions[0].created_at);
  }

  const orderSummaryRows: CustomerOrderSummaryRow[] = orders.map((o) => ({
    id: o.id,
    order_code: o.order_code,
    branch_id: o.branch_id,
    customer_name: o.customer_name,
    customer_phone_e164: phone,
    customer_address: o.customer_address,
    total_dzd: o.total_dzd,
    status: o.status,
    club_opt_in: o.club_opt_in,
    club_member_id: member ? member.id : null,
    points_awarded: o.points_awarded,
    created_at: o.created_at,
    completed_at: o.completed_at,
    updated_at: o.updated_at
  }));

  const [customerSummary] = buildUnifiedCustomers({
    members: member ? [member] : [],
    orders: orderSummaryRows,
    txActivityByMemberId,
    branchScope: input.branchScope
  });

  const addresses: string[] = [];
  const seenAddresses = new Set<string>();
  for (const o of orders) {
    const clean = o.customer_address?.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seenAddresses.has(key)) {
      seenAddresses.add(key);
      addresses.push(clean);
    }
  }

  return {
    customer: {
      ...customerSummary,
      addresses
    },
    orders,
    transactions,
    canDelete,
    deleteBlockedReason
  };
}

export async function deleteAdminCustomer(input: {
  phoneRaw: string;
  branchScope: string | null;
}): Promise<DeleteAdminCustomerResult> {
  const phone = normalizeQueryPhone(input.phoneRaw);
  if (!phone) {
    throw new SupabaseAdminError('INVALID_PHONE', 'Numéro de téléphone invalide.', 400);
  }

  interface DeleteOrderRow {
    id: string;
    branch_id: string;
    status: OrderStatus;
    customer_name: string;
    club_member_id: string | null;
  }

  interface DeleteMemberRow {
    id: string;
    member_code: string;
    full_name: string;
    phone_e164: string;
    preferred_branch: string;
  }

  const [memberRows, ordersByPhone] = await Promise.all([
    supabaseRest<DeleteMemberRow[]>(
      `mo_club_members?phone_e164=eq.${encodeURIComponent(
        phone
      )}&select=id,member_code,full_name,phone_e164,preferred_branch&limit=1`
    ),
    supabaseRest<DeleteOrderRow[]>(
      `mo_orders?customer_phone_e164=eq.${encodeURIComponent(
        phone
      )}&select=id,branch_id,status,customer_name,club_member_id`
    )
  ]);

  const member = memberRows[0] || null;
  let ordersByMember: DeleteOrderRow[] = [];
  let memberTxs: Array<{ id: number; branch_id: string }> = [];

  if (member) {
    [ordersByMember, memberTxs] = await Promise.all([
      supabaseRest<DeleteOrderRow[]>(
        `mo_orders?club_member_id=eq.${encodeURIComponent(
          member.id
        )}&select=id,branch_id,status,customer_name,club_member_id`
      ),
      supabaseRest<Array<{ id: number; branch_id: string }>>(
        `mo_club_transactions?member_id=eq.${encodeURIComponent(member.id)}&select=id,branch_id`
      )
    ]);
  }

  const orderMap = new Map<string, DeleteOrderRow>();
  for (const order of ordersByPhone) {
    orderMap.set(order.id, order);
  }
  for (const order of ordersByMember) {
    if (!orderMap.has(order.id)) {
      orderMap.set(order.id, order);
    }
  }
  const allOrders = Array.from(orderMap.values());

  const auth = evaluateCustomerDeleteAuthorization({
    member,
    orders: allOrders,
    transactions: memberTxs,
    branchScope: input.branchScope
  });
  if (!auth.allowed) {
    throw new SupabaseAdminError(auth.code, auth.message, auth.status);
  }

  const customerName =
    member?.full_name?.trim() || allOrders[0]?.customer_name?.trim() || phone;

  const branchOrderGuard = input.branchScope
    ? `&branch_id=eq.${encodeURIComponent(input.branchScope)}`
    : '';
  const branchMemberGuard = input.branchScope
    ? `&preferred_branch=eq.${encodeURIComponent(input.branchScope)}`
    : '';

  // Delete orders first so club_member_id references remain intact during matching.
  const deletedOrderIds = new Set<string>();
  if (allOrders.length > 0) {
    const deletedByPhone = await supabaseRest<Array<{ id: string }>>(
      `mo_orders?customer_phone_e164=eq.${encodeURIComponent(
        phone
      )}${branchOrderGuard}&select=id`,
      {
        method: 'DELETE',
        headers: {
          Prefer: 'return=representation'
        }
      }
    );
    if (Array.isArray(deletedByPhone)) {
      for (const row of deletedByPhone) {
        if (row?.id) deletedOrderIds.add(row.id);
      }
    }

    const remainingIds = allOrders
      .map((o) => o.id)
      .filter((id) => !deletedOrderIds.has(id) && UUID_RE.test(id));

    if (remainingIds.length > 0) {
      const idBatches = chunkArray(remainingIds, 40);
      for (const batch of idBatches) {
        const deletedBatch = await supabaseRest<Array<{ id: string }>>(
          `mo_orders?id=in.(${batch.join(',')})${branchOrderGuard}&select=id`,
          {
            method: 'DELETE',
            headers: {
              Prefer: 'return=representation'
            }
          }
        );
        if (Array.isArray(deletedBatch)) {
          for (const row of deletedBatch) {
            if (row?.id) deletedOrderIds.add(row.id);
          }
        }
      }
    }
  }

  // Delete MO CLUB member second (cascades mo_club_transactions automatically).
  let deletedMember = false;
  if (member) {
    const deletedMemberRows = await supabaseRest<Array<{ id: string }>>(
      `mo_club_members?id=eq.${encodeURIComponent(member.id)}${branchMemberGuard}&select=id`,
      {
        method: 'DELETE',
        headers: {
          Prefer: 'return=representation'
        }
      }
    );
    deletedMember = Array.isArray(deletedMemberRows) && deletedMemberRows.length > 0;
  }

  if (!deletedMember && deletedOrderIds.size === 0) {
    throw new SupabaseAdminError(
      'CUSTOMER_NOT_FOUND',
      'Client introuvable ou déjà supprimé.',
      404
    );
  }

  return {
    phoneE164: phone,
    customerName,
    deletedMember,
    memberCode: member?.member_code || null,
    deletedTransactionsCount: deletedMember ? memberTxs.length : 0,
    deletedOrdersCount: deletedOrderIds.size
  };
}
