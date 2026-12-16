import { LOYALTY_CONFIG } from './loyaltyConfig';
import {
  DatabaseAdminError,
  isValidRecordId,
  pbDelete,
  pbEscape,
  pbFirstOrNull,
  pbListAll
} from './pocketbaseAdmin';
import {
  mapMemberRecord,
  mapTxRecord,
  normalizeDzPhone,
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

const VALID_SEGMENTS = new Set<CustomerSegment>(['all', 'club', 'non_club', 'reward_ready']);
const VALID_SORTS = new Set<CustomerSort>(['recent', 'spent', 'points', 'orders']);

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

  const segment: CustomerSegment =
    opts.segment && VALID_SEGMENTS.has(opts.segment) ? opts.segment : 'all';
  const sort: CustomerSort = opts.sort && VALID_SORTS.has(opts.sort) ? opts.sort : 'recent';
  const rawLimit = Number(opts.limit);
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0 ? Math.max(1, Math.min(200, Math.round(rawLimit))) : 100;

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

interface PbOrderSummaryRaw {
  id: string;
  order_code: string;
  branch_id: string;
  customer_name: string;
  customer_phone_e164: string;
  customer_address: string;
  total_dzd: number;
  status: OrderStatus;
  club_opt_in: boolean;
  club_member_id?: string | null;
  points_awarded: number;
  created: string;
  completed_at?: string | null;
  updated: string;
}

interface PbOrderDetailRaw extends PbOrderSummaryRaw {
  customer_note?: string | null;
  items: OrderItemLine[];
  handled_by_name?: string | null;
  rejection_reason?: string | null;
  rejected_at?: string | null;
}

function mapOrderSummary(row: PbOrderSummaryRaw): CustomerOrderSummaryRow {
  return {
    id: row.id,
    order_code: row.order_code,
    branch_id: row.branch_id,
    customer_name: row.customer_name,
    customer_phone_e164: row.customer_phone_e164,
    customer_address: row.customer_address,
    total_dzd: Number(row.total_dzd || 0),
    status: row.status,
    club_opt_in: Boolean(row.club_opt_in),
    club_member_id: row.club_member_id || null,
    points_awarded: Number(row.points_awarded || 0),
    created_at: row.created,
    completed_at: row.completed_at || null,
    updated_at: row.updated
  };
}

function mapOrderDetail(row: PbOrderDetailRaw): AdminCustomerOrderDetail {
  return {
    id: row.id,
    order_code: row.order_code,
    branch_id: row.branch_id,
    customer_name: row.customer_name,
    customer_address: row.customer_address,
    customer_note: row.customer_note || null,
    items: Array.isArray(row.items) ? row.items : [],
    total_dzd: Number(row.total_dzd || 0),
    status: row.status,
    club_opt_in: Boolean(row.club_opt_in),
    points_awarded: Number(row.points_awarded || 0),
    handled_by_name: row.handled_by_name || null,
    rejection_reason: row.rejection_reason || null,
    created_at: row.created,
    completed_at: row.completed_at || null,
    rejected_at: row.rejected_at || null,
    updated_at: row.updated
  };
}

const ORDER_SUMMARY_FIELDS =
  'id,order_code,branch_id,customer_name,customer_phone_e164,customer_address,total_dzd,status,club_opt_in,club_member_id,points_awarded,created,completed_at,updated';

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

  let members: MoClubMember[] = [];
  let orders: CustomerOrderSummaryRow[] = [];
  const txActivityByMemberId = new Map<string, string>();

  if (input.branchScope === null) {
    const [allMembersRaw, allOrdersRaw] = await Promise.all([
      pbListAll<Parameters<typeof mapMemberRecord>[0]>('mo_club_members', {
        sort: '-updated',
        maxRecords: 2000
      }),
      pbListAll<PbOrderSummaryRaw>('mo_orders', {
        sort: '-created',
        fields: ORDER_SUMMARY_FIELDS,
        maxRecords: 2000
      })
    ]);
    members = allMembersRaw.map(mapMemberRecord);
    orders = allOrdersRaw.map(mapOrderSummary);
  } else {
    const scope = input.branchScope;
    const [branchMembersRaw, branchOrdersRaw, branchTxs] = await Promise.all([
      pbListAll<Parameters<typeof mapMemberRecord>[0]>('mo_club_members', {
        filter: `preferred_branch='${pbEscape(scope)}'`,
        sort: '-updated',
        maxRecords: 2000
      }),
      pbListAll<PbOrderSummaryRaw>('mo_orders', {
        filter: `branch_id='${pbEscape(scope)}'`,
        sort: '-created',
        fields: ORDER_SUMMARY_FIELDS,
        maxRecords: 2000
      }),
      pbListAll<{ member_id: string; created: string }>('mo_club_transactions', {
        filter: `branch_id='${pbEscape(scope)}'`,
        sort: '-created',
        fields: 'member_id,created',
        maxRecords: 2000
      })
    ]);

    orders = branchOrdersRaw.map(mapOrderSummary);
    for (const tx of branchTxs) {
      if (!tx.member_id) continue;
      const existing = txActivityByMemberId.get(tx.member_id);
      txActivityByMemberId.set(
        tx.member_id,
        existing ? maxIso(existing, tx.created) : tx.created
      );
    }

    const memberMap = new Map<string, MoClubMember>();
    const loadedPhones = new Set<string>();
    for (const rawM of branchMembersRaw) {
      const m = mapMemberRecord(rawM);
      memberMap.set(m.id, m);
      loadedPhones.add(canonicalPhone(m.phone_e164));
    }

    const missingIdSet = new Set<string>();
    for (const o of orders) {
      if (o.club_member_id && isValidRecordId(o.club_member_id) && !memberMap.has(o.club_member_id)) {
        missingIdSet.add(o.club_member_id);
      }
    }
    for (const tx of branchTxs) {
      if (tx.member_id && isValidRecordId(tx.member_id) && !memberMap.has(tx.member_id)) {
        missingIdSet.add(tx.member_id);
      }
    }

    if (missingIdSet.size > 0) {
      const idBatches = chunkArray(Array.from(missingIdSet), 30);
      const extraById = await Promise.all(
        idBatches.map((batch) =>
          pbListAll<Parameters<typeof mapMemberRecord>[0]>('mo_club_members', {
            filter: batch.map((id) => `id='${pbEscape(id)}'`).join(' || ')
          })
        )
      );
      for (const rows of extraById) {
        for (const rawM of rows) {
          const m = mapMemberRecord(rawM);
          memberMap.set(m.id, m);
          loadedPhones.add(canonicalPhone(m.phone_e164));
        }
      }
    }

    const missingPhoneSet = new Set<string>();
    for (const o of orders) {
      const phone = canonicalPhone(o.customer_phone_e164);
      if (phone && !loadedPhones.has(phone)) {
        missingPhoneSet.add(phone);
      }
    }

    if (missingPhoneSet.size > 0) {
      const phoneBatches = chunkArray(Array.from(missingPhoneSet), 30);
      const extraByPhone = await Promise.all(
        phoneBatches.map((batch) =>
          pbListAll<Parameters<typeof mapMemberRecord>[0]>('mo_club_members', {
            filter: batch.map((p) => `phone_e164='${pbEscape(p)}'`).join(' || ')
          })
        )
      );
      for (const rows of extraByPhone) {
        for (const rawM of rows) {
          const m = mapMemberRecord(rawM);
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
    isTruncated: members.length >= 2000 || orders.length >= 2000
  };
}

export async function getAdminCustomerDetail(input: {
  phoneRaw: string;
  branchScope: string | null;
  isSuperAdmin?: boolean;
}): Promise<AdminCustomerDetail> {
  const phone = normalizeQueryPhone(input.phoneRaw);
  if (!phone) {
    throw new DatabaseAdminError('INVALID_PHONE', 'Numéro de téléphone invalide.', 400);
  }

  const enforceBranchDeleteGuard = input.branchScope !== null && input.isSuperAdmin !== true;
  const branchFilter = input.branchScope
    ? ` && branch_id='${pbEscape(input.branchScope)}'`
    : '';

  const [memberRaw, ordersRaw, otherBranchOrdersByPhone] = await Promise.all([
    pbFirstOrNull<Parameters<typeof mapMemberRecord>[0]>(
      'mo_club_members',
      `phone_e164='${pbEscape(phone)}'`
    ),
    pbListAll<PbOrderDetailRaw>('mo_orders', {
      filter: `customer_phone_e164='${pbEscape(phone)}'${branchFilter}`,
      sort: '-created',
      maxRecords: 100
    }),
    enforceBranchDeleteGuard && input.branchScope
      ? pbListAll<{ id: string; branch_id: string }>('mo_orders', {
          filter: `customer_phone_e164='${pbEscape(phone)}' && branch_id!='${pbEscape(
            input.branchScope
          )}'`,
          fields: 'id,branch_id',
          maxRecords: 5
        })
      : Promise.resolve<Array<{ id: string; branch_id: string }>>([])
  ]);

  const member = memberRaw ? mapMemberRecord(memberRaw) : null;
  const orders = ordersRaw.map(mapOrderDetail);

  let transactions: MoClubTransaction[] = [];
  let otherBranchTxs: Array<{ id: string; branch_id: string }> = [];
  let otherBranchOrdersByMember: Array<{ id: string; branch_id: string }> = [];

  if (member) {
    const [scopedTxsRaw, otherTxs, otherMemberOrders] = await Promise.all([
      pbListAll<Parameters<typeof mapTxRecord>[0]>('mo_club_transactions', {
        filter: `member_id='${pbEscape(member.id)}'${branchFilter}`,
        sort: '-created',
        maxRecords: 100
      }),
      enforceBranchDeleteGuard && input.branchScope
        ? pbListAll<{ id: string; branch_id: string }>('mo_club_transactions', {
            filter: `member_id='${pbEscape(member.id)}' && branch_id!='${pbEscape(
              input.branchScope
            )}'`,
            fields: 'id,branch_id',
            maxRecords: 5
          })
        : Promise.resolve<Array<{ id: string; branch_id: string }>>([]),
      enforceBranchDeleteGuard && input.branchScope
        ? pbListAll<{ id: string; branch_id: string }>('mo_orders', {
            filter: `club_member_id='${pbEscape(member.id)}' && branch_id!='${pbEscape(
              input.branchScope
            )}'`,
            fields: 'id,branch_id',
            maxRecords: 5
          })
        : Promise.resolve<Array<{ id: string; branch_id: string }>>([])
    ]);
    transactions = scopedTxsRaw.map(mapTxRecord);
    otherBranchTxs = otherTxs;
    otherBranchOrdersByMember = otherMemberOrders;
  }

  if (input.branchScope !== null) {
    const hasBranchActivity =
      Boolean(member && member.preferred_branch === input.branchScope) ||
      orders.length > 0 ||
      transactions.length > 0;
    if (!hasBranchActivity) {
      throw new DatabaseAdminError(
        'CUSTOMER_NOT_FOUND',
        'Client introuvable dans votre agence.',
        404
      );
    }
  } else if (!member && orders.length === 0) {
    throw new DatabaseAdminError('CUSTOMER_NOT_FOUND', 'Client introuvable.', 404);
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
    throw new DatabaseAdminError('INVALID_PHONE', 'Numéro de téléphone invalide.', 400);
  }

  interface DeleteOrderRow {
    id: string;
    branch_id: string;
    status: OrderStatus;
    customer_name: string;
    club_member_id?: string | null;
  }

  const [memberRaw, ordersByPhone] = await Promise.all([
    pbFirstOrNull<Parameters<typeof mapMemberRecord>[0]>(
      'mo_club_members',
      `phone_e164='${pbEscape(phone)}'`
    ),
    pbListAll<DeleteOrderRow>('mo_orders', {
      filter: `customer_phone_e164='${pbEscape(phone)}'`,
      fields: 'id,branch_id,status,customer_name,club_member_id'
    })
  ]);

  const member = memberRaw ? mapMemberRecord(memberRaw) : null;
  let ordersByMember: DeleteOrderRow[] = [];
  let memberTxs: Array<{ id: string; branch_id: string }> = [];

  if (member) {
    [ordersByMember, memberTxs] = await Promise.all([
      pbListAll<DeleteOrderRow>('mo_orders', {
        filter: `club_member_id='${pbEscape(member.id)}'`,
        fields: 'id,branch_id,status,customer_name,club_member_id'
      }),
      pbListAll<{ id: string; branch_id: string }>('mo_club_transactions', {
        filter: `member_id='${pbEscape(member.id)}'`,
        fields: 'id,branch_id'
      })
    ]);
  }

  const orderMap = new Map<string, DeleteOrderRow>();
  for (const order of ordersByPhone) orderMap.set(order.id, order);
  for (const order of ordersByMember) {
    if (!orderMap.has(order.id)) orderMap.set(order.id, order);
  }
  const allOrders = Array.from(orderMap.values());

  const auth = evaluateCustomerDeleteAuthorization({
    member,
    orders: allOrders,
    transactions: memberTxs,
    branchScope: input.branchScope
  });
  if (!auth.allowed) {
    throw new DatabaseAdminError(auth.code, auth.message, auth.status);
  }

  const customerName =
    member?.full_name?.trim() || allOrders[0]?.customer_name?.trim() || phone;

  const ordersToDelete = input.branchScope
    ? allOrders.filter((o) => o.branch_id === input.branchScope)
    : allOrders;

  let deletedOrdersCount = 0;
  for (const order of ordersToDelete) {
    if (await pbDelete('mo_orders', order.id)) {
      deletedOrdersCount += 1;
    }
  }

  let deletedMember = false;
  if (member && (!input.branchScope || member.preferred_branch === input.branchScope)) {
    deletedMember = await pbDelete('mo_club_members', member.id);
  }

  if (!deletedMember && deletedOrdersCount === 0) {
    throw new DatabaseAdminError(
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
    deletedOrdersCount
  };
}
