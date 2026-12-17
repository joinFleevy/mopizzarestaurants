import { randomBytes, timingSafeEqual } from 'node:crypto';
import menuData from '../data/menu.json';
import { LOYALTY_CONFIG } from './loyaltyConfig';
import {
  DatabaseAdminError,
  isValidRecordId,
  pbCreate,
  pbEscape,
  pbFirstOrNull,
  pbGetOne,
  pbList,
  pbListAll,
  pbUpdate,
  toPbDate
} from './pocketbaseAdmin';
import {
  applyMemberTransaction,
  createMemberWithWelcome,
  findMemberByPhone,
  mapMemberRecord,
  parseStrictBranchId,
  type MoClubMember
} from './supabaseAdmin';
import { syncGoogleWalletPoints } from './googleWallet';
import { hashPassword, invalidateStaffUserCache } from './staffAuth';

export interface MoStaffUserRecord {
  id: string;
  username: string;
  display_name: string;
  role: 'super_admin' | 'branch';
  branch_id: string | null;
  password_hash: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface OrderItemLine {
  id: string;
  name: string;
  priceNum: number;
  quantity: number;
}

export type OrderStatus = 'pending' | 'calling' | 'accepted' | 'completed' | 'rejected';

export interface MoOrderRecord {
  id: string;
  order_code: string;
  branch_id: string;
  customer_name: string;
  customer_phone_e164: string;
  customer_address: string;
  customer_note: string | null;
  items: OrderItemLine[];
  total_dzd: number;
  status: OrderStatus;
  club_opt_in: boolean;
  club_member_id: string | null;
  points_awarded: number;
  client_ip: string | null;
  status_token: string;
  calling_started_at: string | null;
  accepted_at: string | null;
  completed_at: string | null;
  rejected_at: string | null;
  handled_by: string | null;
  handled_by_name: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface StaffOrderView extends Omit<MoOrderRecord, 'status_token' | 'client_ip'> {
  clubMember?: {
    member_code: string;
    points_balance: number;
    visits_count: number;
  } | null;
}

interface PbStaffUserRow {
  id: string;
  username: string;
  display_name: string;
  role: 'super_admin' | 'branch';
  branch_id?: string | null;
  password_hash: string;
  is_active: boolean;
  created: string;
  updated: string;
}

interface PbOrderRow {
  id: string;
  order_code: string;
  branch_id: string;
  customer_name: string;
  customer_phone_e164: string;
  customer_address: string;
  customer_note?: string | null;
  items: OrderItemLine[];
  total_dzd: number;
  status: OrderStatus;
  club_opt_in: boolean;
  club_member_id?: string | null;
  points_awarded: number;
  client_ip?: string | null;
  status_token: string;
  calling_started_at?: string | null;
  accepted_at?: string | null;
  completed_at?: string | null;
  rejected_at?: string | null;
  handled_by?: string | null;
  handled_by_name?: string | null;
  rejection_reason?: string | null;
  created: string;
  updated: string;
}

function mapStaffRow(row: PbStaffUserRow): MoStaffUserRecord {
  return {
    id: row.id,
    username: row.username,
    display_name: row.display_name,
    role: row.role,
    branch_id: row.branch_id || null,
    password_hash: row.password_hash,
    is_active: Boolean(row.is_active),
    created_at: row.created,
    updated_at: row.updated
  };
}

function mapOrderRow(row: PbOrderRow): MoOrderRecord {
  return {
    id: row.id,
    order_code: row.order_code,
    branch_id: row.branch_id,
    customer_name: row.customer_name,
    customer_phone_e164: row.customer_phone_e164,
    customer_address: row.customer_address,
    customer_note: row.customer_note || null,
    items: Array.isArray(row.items) ? row.items : [],
    total_dzd: Number(row.total_dzd || 0),
    status: row.status,
    club_opt_in: Boolean(row.club_opt_in),
    club_member_id: row.club_member_id || null,
    points_awarded: Number(row.points_awarded || 0),
    client_ip: row.client_ip || null,
    status_token: row.status_token,
    calling_started_at: row.calling_started_at || null,
    accepted_at: row.accepted_at || null,
    completed_at: row.completed_at || null,
    rejected_at: row.rejected_at || null,
    handled_by: row.handled_by || null,
    handled_by_name: row.handled_by_name || null,
    rejection_reason: row.rejection_reason || null,
    created_at: row.created,
    updated_at: row.updated
  };
}

interface MenuEntry {
  id: string;
  name: string;
  priceNum: number;
}

const ALL_MENU_ITEMS: MenuEntry[] = [
  ...(menuData.standard || []),
  ...(menuData.vip || []),
  ...(menuData.sides || []),
  ...(menuData.drinks || []),
  ...(menuData.desserts || [])
];

const MENU_BY_ID = new Map(ALL_MENU_ITEMS.map((item) => [item.id, item]));

export function sanitizeOrderItems(
  rawItems: Array<{ id?: unknown; quantity?: unknown }>
): { items: OrderItemLine[]; totalDzd: number } {
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 30) {
    throw new DatabaseAdminError('INVALID_ITEMS', 'Panier vide ou trop volumineux.', 400);
  }

  const merged = new Map<string, number>();
  for (const entry of rawItems) {
    const id = typeof entry?.id === 'string' ? entry.id.trim() : '';
    const qty = Math.round(Number(entry?.quantity));
    if (!id || !MENU_BY_ID.has(id) || !Number.isFinite(qty) || qty < 1 || qty > 20) {
      throw new DatabaseAdminError(
        'INVALID_ITEMS',
        'Article ou quantité invalide dans le panier.',
        400
      );
    }
    const prev = merged.get(id) || 0;
    merged.set(id, Math.min(20, prev + qty));
  }

  const verifiedItems: OrderItemLine[] = [];
  let totalDzd = 0;

  for (const [id, quantity] of merged.entries()) {
    const entry = MENU_BY_ID.get(id)!;
    totalDzd += entry.priceNum * quantity;
    verifiedItems.push({
      id: entry.id,
      name: entry.name,
      priceNum: entry.priceNum,
      quantity
    });
  }

  if (totalDzd <= 0) {
    throw new DatabaseAdminError('INVALID_TOTAL', 'Montant total invalide.', 400);
  }

  return { items: verifiedItems, totalDzd };
}

export async function checkOrderSpamLimit(phoneE164: string, clientIp: string): Promise<void> {
  const cutoffPb = toPbDate(new Date(Date.now() - 15 * 60 * 1000));

  const phoneHits = await pbList<{ id: string }>('mo_orders', {
    filter: `customer_phone_e164='${pbEscape(phoneE164)}' && created>='${pbEscape(cutoffPb)}'`,
    fields: 'id',
    perPage: 4,
    skipTotal: true
  });

  if (phoneHits.items.length >= 3) {
    throw new DatabaseAdminError(
      'RATE_LIMITED',
      'Limite atteinte : max 3 commandes par 15 min avec ce numéro. Appelez directement l’agence si besoin.',
      429
    );
  }

  const cleanIp = String(clientIp || '').trim();
  if (cleanIp && cleanIp !== 'unknown') {
    // Allow higher burst per IP (15 / 15min) so Algerian 4G CGNAT & shared Wi-Fi
    // users aren't falsely blocked, while still stopping bot floods.
    const ipHits = await pbList<{ id: string }>('mo_orders', {
      filter: `client_ip='${pbEscape(cleanIp)}' && created>='${pbEscape(cutoffPb)}'`,
      fields: 'id',
      perPage: 16,
      skipTotal: true
    });

    if (ipHits.items.length >= 15) {
      throw new DatabaseAdminError(
        'RATE_LIMITED',
        'Limite atteinte sur cette connexion. Appelez directement l’agence si besoin.',
        429
      );
    }
  }
}

async function generateNextOrderCode(offset = 0): Promise<string> {
  const latest = await pbList<{ order_code?: string }>('mo_orders', {
    sort: '-created',
    fields: 'order_code',
    page: 1,
    perPage: 1,
    skipTotal: true
  });
  const lastCode = latest.items[0]?.order_code || '';
  const match = lastCode.match(/^MO-(\d+)$/i);
  const nextNum = (match ? Number(match[1]) + 1 : 1001) + offset;
  return `MO-${nextNum}`;
}

export async function createDeliveryOrder(input: {
  branchId: string;
  customerName: string;
  phoneE164: string;
  address: string;
  note?: string;
  items: Array<{ id?: unknown; quantity?: unknown }>;
  clubOptIn: boolean;
  clientIp: string;
}): Promise<{
  order: Omit<MoOrderRecord, 'client_ip'>;
}> {
  const branchId = parseStrictBranchId(input.branchId);
  if (!branchId) {
    throw new DatabaseAdminError('INVALID_BRANCH', 'Agence sélectionnée invalide.', 400);
  }
  const { items, totalDzd } = sanitizeOrderItems(input.items);
  if (totalDzd < LOYALTY_CONFIG.minDeliveryOrderDzd) {
    throw new DatabaseAdminError(
      'MIN_ORDER_NOT_MET',
      `Commande minimum en livraison : ${LOYALTY_CONFIG.minDeliveryOrderDzd} DA.`,
      400
    );
  }

  await checkOrderSpamLimit(input.phoneE164, input.clientIp);

  const existingMember = input.clubOptIn ? await findMemberByPhone(input.phoneE164) : null;
  const statusToken = randomBytes(12).toString('hex');

  let createdRaw: PbOrderRow | null = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const orderCode = await generateNextOrderCode(attempt);
    try {
      createdRaw = await pbCreate<PbOrderRow>('mo_orders', {
        order_code: orderCode,
        branch_id: branchId,
        customer_name: input.customerName.trim(),
        customer_phone_e164: input.phoneE164,
        customer_address: input.address.trim(),
        customer_note: input.note?.trim() || '',
        items,
        total_dzd: totalDzd,
        status: 'pending',
        club_opt_in: Boolean(input.clubOptIn),
        club_member_id: input.clubOptIn && existingMember ? existingMember.id : '',
        points_awarded: 0,
        client_ip: input.clientIp || '',
        status_token: statusToken
      });
      break;
    } catch (err) {
      if (err instanceof DatabaseAdminError && err.code === 'UNIQUE_CONFLICT') {
        continue;
      }
      throw err;
    }
  }

  if (!createdRaw) {
    throw new DatabaseAdminError('ORDER_CREATE_FAILED', 'Impossible de créer la commande.', 500);
  }

  const mapped = mapOrderRow(createdRaw);
  const { client_ip: _omitIp, ...safeOrder } = mapped;
  return { order: safeOrder };
}

export async function getCustomerOrderStatus(orderCode: string, statusToken: string) {
  const cleanCode = String(orderCode || '').trim().toUpperCase();
  const cleanToken = String(statusToken || '').trim();
  if (!cleanCode || !cleanToken) {
    throw new DatabaseAdminError('MISSING_PARAMS', 'Code et jeton requis.', 400);
  }

  const row = await pbFirstOrNull<PbOrderRow>(
    'mo_orders',
    `order_code='${pbEscape(cleanCode)}'`
  );
  if (!row) {
    throw new DatabaseAdminError('ORDER_NOT_FOUND', 'Commande introuvable.', 404);
  }

  const order = mapOrderRow(row);
  const actualBuf = Buffer.from(cleanToken);
  const expectedBuf = Buffer.from(order.status_token || '');
  if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) {
    throw new DatabaseAdminError('INVALID_TOKEN', 'Accès refusé à cette commande.', 403);
  }

  let clubMemberCode: string | null = null;
  let clubPointsBalance: number | null = null;
  if (order.club_member_id) {
    const member = await pbGetOne<{ member_code: string; points_balance: number }>(
      'mo_club_members',
      order.club_member_id
    );
    if (member) {
      clubMemberCode = member.member_code;
      clubPointsBalance = Number(member.points_balance || 0);
    }
  }

  return {
    orderCode: order.order_code,
    branchId: order.branch_id,
    status: order.status,
    totalDzd: order.total_dzd,
    items: order.items,
    customerAddress: order.customer_address,
    pointsAwarded: order.points_awarded,
    clubMemberCode,
    clubPointsBalance,
    callingStartedAt: order.calling_started_at,
    acceptedAt: order.accepted_at,
    completedAt: order.completed_at,
    rejectedAt: order.rejected_at,
    rejectionReason: order.rejection_reason,
    createdAt: order.created_at
  };
}

export async function listStaffOrders(branchScope: string | null): Promise<{
  serverNow: string;
  orders: StaffOrderView[];
  summary: {
    pendingCount: number;
    callingCount: number;
    acceptedCount: number;
    completed24hCount: number;
    revenue24hDzd: number;
  };
}> {
  const scopeClause = branchScope ? `branch_id='${pbEscape(branchScope)}' && ` : '';
  const since24hPb = toPbDate(new Date(Date.now() - 24 * 60 * 60 * 1000));

  const [activeRes, recentDoneRes, completed24hAll] = await Promise.all([
    pbList<PbOrderRow>('mo_orders', {
      filter: `${scopeClause}(status='pending' || status='calling' || status='accepted')`,
      sort: 'created',
      page: 1,
      perPage: 120,
      skipTotal: true
    }),
    pbList<PbOrderRow>('mo_orders', {
      filter: `${scopeClause}(status='completed' || status='rejected') && created>='${pbEscape(
        since24hPb
      )}'`,
      sort: '-updated',
      page: 1,
      perPage: 50,
      skipTotal: true
    }),
    pbListAll<{ total_dzd: number }>('mo_orders', {
      filter: `${scopeClause}status='completed' && created>='${pbEscape(since24hPb)}'`,
      fields: 'total_dzd',
      maxRecords: 2000
    })
  ]);

  const activeRows = (activeRes.items || []).map(mapOrderRow);
  const recentDoneRows = (recentDoneRes.items || []).map(mapOrderRow);
  const combined = [...activeRows, ...recentDoneRows];

  const memberIds = Array.from(
    new Set(combined.map((o) => o.club_member_id).filter((id): id is string => Boolean(id)))
  );
  const memberMap = new Map<
    string,
    { member_code: string; points_balance: number; visits_count: number }
  >();

  if (memberIds.length > 0) {
    const safeIds = memberIds.filter((id) => isValidRecordId(id));
    if (safeIds.length > 0) {
      const idFilter = safeIds.map((id) => `id='${pbEscape(id)}'`).join(' || ');
      const members = await pbListAll<{
        id: string;
        member_code: string;
        points_balance: number;
        visits_count: number;
      }>('mo_club_members', {
        filter: idFilter,
        fields: 'id,member_code,points_balance,visits_count'
      });
      for (const m of members) {
        memberMap.set(m.id, {
          member_code: m.member_code,
          points_balance: Number(m.points_balance || 0),
          visits_count: Number(m.visits_count || 0)
        });
      }
    }
  }

  const orders: StaffOrderView[] = combined.map(
    ({ status_token: _omitToken, client_ip: _omitIp, ...row }) => ({
      ...row,
      clubMember: row.club_member_id ? memberMap.get(row.club_member_id) || null : null
    })
  );

  const pendingCount = activeRows.filter((o) => o.status === 'pending').length;
  const callingCount = activeRows.filter((o) => o.status === 'calling').length;
  const acceptedCount = activeRows.filter((o) => o.status === 'accepted').length;
  const revenue24hDzd = completed24hAll.reduce(
    (acc, row) => acc + Number(row.total_dzd || 0),
    0
  );

  return {
    serverNow: new Date().toISOString(),
    orders,
    summary: {
      pendingCount,
      callingCount,
      acceptedCount,
      completed24hCount: completed24hAll.length,
      revenue24hDzd
    }
  };
}

const orderLocks = new Map<string, Promise<void>>();

async function withOrderLock<T>(orderId: string, fn: () => Promise<T>): Promise<T> {
  const key = String(orderId || '').trim();
  const prev = orderLocks.get(key) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => current, () => current);
  orderLocks.set(key, chained);

  await prev.catch(() => {});
  try {
    return await fn();
  } finally {
    release();
    if (orderLocks.get(key) === chained) {
      orderLocks.delete(key);
    }
  }
}

export async function transitionStaffOrder(input: {
  orderId: string;
  nextStatus: OrderStatus;
  staffId: string;
  staffName: string;
  branchScope: string | null;
  rejectionReason?: string;
}): Promise<{
  order: StaffOrderView;
  walletSync: { synced: boolean; reason?: string } | null;
  autoEnrolled: boolean;
}> {
  return withOrderLock(input.orderId, async () => {
  const existingRow = await pbGetOne<PbOrderRow>('mo_orders', input.orderId);
  if (!existingRow) {
    throw new DatabaseAdminError('ORDER_NOT_FOUND', 'Commande introuvable.', 404);
  }
  const current = mapOrderRow(existingRow);

  if (input.branchScope && current.branch_id !== input.branchScope) {
    throw new DatabaseAdminError(
      'BRANCH_FORBIDDEN',
      'Vous ne pouvez gérer que les commandes de votre agence.',
      403
    );
  }

  // Enforce strict order lifecycle transitions
  const allowedNext: Record<OrderStatus, OrderStatus[]> = {
    pending: ['calling', 'accepted', 'rejected'],
    calling: ['pending', 'accepted', 'rejected'],
    accepted: ['completed', 'rejected'],
    completed: [],
    rejected: []
  };

  if (!allowedNext[current.status]?.includes(input.nextStatus)) {
    throw new DatabaseAdminError(
      'INVALID_TRANSITION',
      'Cette commande a déjà été mise à jour.',
      409
    );
  }

  const nowIso = new Date().toISOString();
  const patch: Record<string, unknown> = {
    status: input.nextStatus,
    handled_by: input.staffId || current.handled_by || '',
    handled_by_name: input.staffName?.trim() || current.handled_by_name || ''
  };

  if (input.nextStatus === 'calling') {
    patch.calling_started_at = current.calling_started_at || nowIso;
  } else if (input.nextStatus === 'pending') {
    patch.calling_started_at = '';
  } else if (input.nextStatus === 'accepted') {
    patch.accepted_at = current.accepted_at || nowIso;
  } else if (input.nextStatus === 'completed') {
    patch.completed_at = nowIso;
  } else if (input.nextStatus === 'rejected') {
    patch.rejected_at = nowIso;
    if (input.rejectionReason?.trim()) {
      patch.rejection_reason = input.rejectionReason.trim();
    }
  }

  let clubResultMember: MoClubMember | null = null;
  let autoEnrolled = false;

  if (input.nextStatus === 'completed' && current.points_awarded === 0 && current.club_opt_in) {
    let targetMember: MoClubMember | null = null;
    if (current.club_member_id) {
      const m = await pbGetOne<Parameters<typeof mapMemberRecord>[0]>(
        'mo_club_members',
        current.club_member_id
      );
      if (m) targetMember = mapMemberRecord(m);
    }

    if (!targetMember) {
      const enrolled = await createMemberWithWelcome({
        fullName: current.customer_name,
        phoneE164: current.customer_phone_e164,
        branchId: current.branch_id
      });
      targetMember = enrolled.member;
      autoEnrolled = !enrolled.isExisting;
    }

    const txRes = await applyMemberTransaction({
      memberId: targetMember.id,
      txType: 'earn',
      pointsDelta: current.total_dzd,
      amountDzd: current.total_dzd,
      branchId: current.branch_id,
      note: `Commande livrée ${current.order_code}`,
      staffId: input.staffId,
      staffName: input.staffName,
      orderId: current.id,
      idempotencyKey: `order_complete:${current.id}`
    });

    clubResultMember = txRes.member;
    patch.club_member_id = txRes.member.id;
    patch.points_awarded = current.total_dzd;
  }

  const updatedRaw = await pbUpdate<PbOrderRow>('mo_orders', current.id, patch);
  const finalOrder = mapOrderRow(updatedRaw);

  let walletSync: { synced: boolean; reason?: string } | null = null;
  let clubMember: StaffOrderView['clubMember'] = null;

  if (clubResultMember) {
    clubMember = {
      member_code: clubResultMember.member_code,
      points_balance: clubResultMember.points_balance,
      visits_count: clubResultMember.visits_count
    };
    if (!autoEnrolled && clubResultMember.google_wallet_object_id) {
      const previousPoints = Math.max(0, clubResultMember.points_balance - current.total_dzd);
      walletSync = await syncGoogleWalletPoints(clubResultMember, { previousPoints });
    }
  } else if (finalOrder.club_member_id) {
    const member = await pbGetOne<Parameters<typeof mapMemberRecord>[0]>(
      'mo_club_members',
      finalOrder.club_member_id
    );
    if (member) {
      clubMember = {
        member_code: member.member_code,
        points_balance: Number(member.points_balance || 0),
        visits_count: Number(member.visits_count || 0)
      };
    }
  }

  const { status_token: _omitToken, client_ip: _omitIp, ...cleanOrder } = finalOrder;
  return {
    order: { ...cleanOrder, clubMember },
    walletSync,
    autoEnrolled
  };
  });
}

export async function findRecentCompletedDeliveryOrder(
  phoneE164: string,
  hours = 3
): Promise<
  Pick<
    MoOrderRecord,
    'id' | 'order_code' | 'total_dzd' | 'points_awarded' | 'completed_at' | 'branch_id'
  > | null
> {
  const cutoffIso = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
  const row = await pbFirstOrNull<PbOrderRow>(
    'mo_orders',
    `customer_phone_e164='${pbEscape(phoneE164)}' && status='completed' && completed_at>='${pbEscape(
      cutoffIso
    )}'`,
    '-completed_at'
  );
  if (!row) return null;
  const mapped = mapOrderRow(row);
  return {
    id: mapped.id,
    order_code: mapped.order_code,
    total_dzd: mapped.total_dzd,
    points_awarded: mapped.points_awarded,
    completed_at: mapped.completed_at,
    branch_id: mapped.branch_id
  };
}

export async function findStaffUserByUsername(username: string): Promise<MoStaffUserRecord | null> {
  const clean = String(username || '').trim().toLowerCase();
  if (!clean) return null;
  const row = await pbFirstOrNull<PbStaffUserRow>(
    'mo_staff_users',
    `username='${pbEscape(clean)}'`
  );
  return row ? mapStaffRow(row) : null;
}

export async function listStaffUsers(): Promise<
  Array<Omit<MoStaffUserRecord, 'password_hash'>>
> {
  const rows = await pbListAll<PbStaffUserRow>('mo_staff_users', {
    sort: '-role,username'
  });
  return rows.map((row) => {
    const { password_hash: _omit, ...safe } = mapStaffRow(row);
    return safe;
  });
}

export async function updateStaffUser(input: {
  userId: string;
  newPassword?: string;
  isActive?: boolean;
}): Promise<Omit<MoStaffUserRecord, 'password_hash'>> {
  const patch: Record<string, unknown> = {};
  if (typeof input.newPassword === 'string' && input.newPassword.length > 0) {
    if (input.newPassword.length < 6 || input.newPassword.length > 64) {
      throw new DatabaseAdminError(
        'INVALID_PASSWORD',
        'Le mot de passe doit contenir entre 6 et 64 caractères.',
        400
      );
    }
    patch.password_hash = hashPassword(input.newPassword);
  }
  if (typeof input.isActive === 'boolean') {
    patch.is_active = input.isActive;
  }

  const updated = await pbUpdate<PbStaffUserRow>('mo_staff_users', input.userId, patch);
  invalidateStaffUserCache(input.userId);
  const { password_hash: _omit, ...safe } = mapStaffRow(updated);
  return safe;
}
