import { randomBytes, timingSafeEqual } from 'node:crypto';
import menuData from '../data/menu.json';
import { LOYALTY_CONFIG } from './loyaltyConfig';
import {
  SupabaseAdminError,
  applyMemberTransaction,
  createMemberWithWelcome,
  findMemberByPhone,
  parseStrictBranchId,
  supabaseRest,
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
    throw new SupabaseAdminError('INVALID_ITEMS', 'Panier vide ou trop volumineux.', 400);
  }

  const merged = new Map<string, number>();
  for (const entry of rawItems) {
    const id = typeof entry?.id === 'string' ? entry.id.trim() : '';
    const qty = Math.round(Number(entry?.quantity));
    if (!id || !MENU_BY_ID.has(id) || !Number.isFinite(qty) || qty < 1 || qty > 20) {
      throw new SupabaseAdminError('INVALID_ITEMS', 'Article ou quantité invalide dans le panier.', 400);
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
    throw new SupabaseAdminError('INVALID_TOTAL', 'Montant total invalide.', 400);
  }

  return { items: verifiedItems, totalDzd };
}

export async function checkOrderSpamLimit(phoneE164: string, clientIp: string): Promise<void> {
  const cutoffIso = new Date(Date.now() - 15 * 60 * 1000).toISOString();

  const phoneHits = await supabaseRest<Array<{ id: string }>>(
    `mo_orders?customer_phone_e164=eq.${encodeURIComponent(
      phoneE164
    )}&created_at=gte.${encodeURIComponent(cutoffIso)}&select=id&limit=4`
  );

  if (phoneHits.length >= 3) {
    throw new SupabaseAdminError(
      'RATE_LIMITED',
      'Limite atteinte : max 3 commandes par 15 min avec ce numéro. Appelez directement l’agence si besoin.',
      429
    );
  }

  const cleanIp = String(clientIp || '').trim();
  if (cleanIp && cleanIp !== 'unknown') {
    const ipHits = await supabaseRest<Array<{ id: string }>>(
      `mo_orders?client_ip=eq.${encodeURIComponent(
        cleanIp
      )}&created_at=gte.${encodeURIComponent(cutoffIso)}&select=id&limit=4`
    );

    if (ipHits.length >= 3) {
      throw new SupabaseAdminError(
        'RATE_LIMITED',
        'Limite atteinte : max 3 commandes par 15 min. Appelez directement l’agence si besoin.',
        429
      );
    }
  }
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
    throw new SupabaseAdminError('INVALID_BRANCH', 'Agence sélectionnée invalide.', 400);
  }
  const { items, totalDzd } = sanitizeOrderItems(input.items);
  if (totalDzd < LOYALTY_CONFIG.minDeliveryOrderDzd) {
    throw new SupabaseAdminError(
      'MIN_ORDER_NOT_MET',
      `Commande minimum en livraison : ${LOYALTY_CONFIG.minDeliveryOrderDzd} DA.`,
      400
    );
  }

  await checkOrderSpamLimit(input.phoneE164, input.clientIp);

  const existingMember = input.clubOptIn ? await findMemberByPhone(input.phoneE164) : null;
  const statusToken = randomBytes(12).toString('hex');

  const inserted = await supabaseRest<MoOrderRecord[]>('mo_orders', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      branch_id: branchId,
      customer_name: input.customerName.trim(),
      customer_phone_e164: input.phoneE164,
      customer_address: input.address.trim(),
      customer_note: input.note?.trim() || null,
      items,
      total_dzd: totalDzd,
      status: 'pending',
      club_opt_in: Boolean(input.clubOptIn),
      club_member_id: input.clubOptIn && existingMember ? existingMember.id : null,
      points_awarded: 0,
      client_ip: input.clientIp || null,
      status_token: statusToken
    })
  });

  const created = inserted[0];
  if (!created) {
    throw new SupabaseAdminError('ORDER_CREATE_FAILED', 'Impossible de créer la commande.', 500);
  }

  const { client_ip: _omitIp, ...safeOrder } = created;
  return { order: safeOrder };
}

export async function getCustomerOrderStatus(orderCode: string, statusToken: string) {
  const cleanCode = String(orderCode || '').trim().toUpperCase();
  const cleanToken = String(statusToken || '').trim();
  if (!cleanCode || !cleanToken) {
    throw new SupabaseAdminError('MISSING_PARAMS', 'Code et jeton requis.', 400);
  }

  const rows = await supabaseRest<MoOrderRecord[]>(
    `mo_orders?order_code=eq.${encodeURIComponent(cleanCode)}&select=*&limit=1`
  );
  const order = rows[0];
  if (!order) {
    throw new SupabaseAdminError('ORDER_NOT_FOUND', 'Commande introuvable.', 404);
  }

  const actualBuf = Buffer.from(cleanToken);
  const expectedBuf = Buffer.from(order.status_token || '');
  if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) {
    throw new SupabaseAdminError('INVALID_TOKEN', 'Accès refusé à cette commande.', 403);
  }

  let clubMemberCode: string | null = null;
  let clubPointsBalance: number | null = null;
  if (order.club_member_id) {
    const members = await supabaseRest<Array<Pick<MoClubMember, 'member_code' | 'points_balance'>>>(
      `mo_club_members?id=eq.${encodeURIComponent(
        order.club_member_id
      )}&select=member_code,points_balance&limit=1`
    );
    if (members[0]) {
      clubMemberCode = members[0].member_code;
      clubPointsBalance = members[0].points_balance;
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
  const scopeFilter = branchScope ? `branch_id=eq.${encodeURIComponent(branchScope)}&` : '';
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const [activeRows, recentDoneRows] = await Promise.all([
    supabaseRest<MoOrderRecord[]>(
      `mo_orders?${scopeFilter}status=in.(pending,calling,accepted)&select=id,order_code,branch_id,customer_name,customer_phone_e164,customer_address,customer_note,items,total_dzd,status,club_opt_in,club_member_id,points_awarded,calling_started_at,accepted_at,completed_at,rejected_at,handled_by,handled_by_name,rejection_reason,created_at,updated_at&order=created_at.asc&limit=120`
    ),
    supabaseRest<MoOrderRecord[]>(
      `mo_orders?${scopeFilter}status=in.(completed,rejected)&created_at=gte.${encodeURIComponent(
        since24h
      )}&select=id,order_code,branch_id,customer_name,customer_phone_e164,customer_address,customer_note,items,total_dzd,status,club_opt_in,club_member_id,points_awarded,calling_started_at,accepted_at,completed_at,rejected_at,handled_by,handled_by_name,rejection_reason,created_at,updated_at&order=updated_at.desc&limit=50`
    )
  ]);

  const combined = [...activeRows, ...recentDoneRows];

  // Batch enrich linked MO CLUB member points
  const memberIds = Array.from(
    new Set(combined.map((o) => o.club_member_id).filter((id): id is string => Boolean(id)))
  );
  const memberMap = new Map<string, { member_code: string; points_balance: number; visits_count: number }>();

  if (memberIds.length > 0) {
    const safeIds = memberIds.filter((id) => /^[0-9a-f-]{36}$/i.test(id));
    if (safeIds.length > 0) {
      const members = await supabaseRest<
        Array<Pick<MoClubMember, 'id' | 'member_code' | 'points_balance' | 'visits_count'>>
      >(
        `mo_club_members?id=in.(${safeIds.join(',')})&select=id,member_code,points_balance,visits_count`
      );
      for (const m of members) {
        memberMap.set(m.id, {
          member_code: m.member_code,
          points_balance: m.points_balance,
          visits_count: m.visits_count
        });
      }
    }
  }

  const orders: StaffOrderView[] = combined.map((row) => ({
    ...row,
    clubMember: row.club_member_id ? memberMap.get(row.club_member_id) || null : null
  }));

  const pendingCount = activeRows.filter((o) => o.status === 'pending').length;
  const callingCount = activeRows.filter((o) => o.status === 'calling').length;
  const acceptedCount = activeRows.filter((o) => o.status === 'accepted').length;
  const completedRows = recentDoneRows.filter((o) => o.status === 'completed');
  const revenue24hDzd = completedRows.reduce((acc, row) => acc + (row.total_dzd || 0), 0);

  return {
    serverNow: new Date().toISOString(),
    orders,
    summary: {
      pendingCount,
      callingCount,
      acceptedCount,
      completed24hCount: completedRows.length,
      revenue24hDzd
    }
  };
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
  const existingRows = await supabaseRest<MoOrderRecord[]>(
    `mo_orders?id=eq.${encodeURIComponent(input.orderId)}&select=*&limit=1`
  );
  const current = existingRows[0];
  if (!current) {
    throw new SupabaseAdminError('ORDER_NOT_FOUND', 'Commande introuvable.', 404);
  }
  if (input.branchScope && current.branch_id !== input.branchScope) {
    throw new SupabaseAdminError(
      'BRANCH_FORBIDDEN',
      'Vous ne pouvez gérer que les commandes de votre agence.',
      403
    );
  }

  const rpcRes = await supabaseRest<{
    order: MoOrderRecord;
    club: { member: MoClubMember } | null;
    auto_enrolled?: boolean;
  }>('rpc/mo_order_transition', {
    method: 'POST',
    body: JSON.stringify({
      p_order_id: input.orderId,
      p_next_status: input.nextStatus,
      p_staff_id: input.staffId,
      p_staff_name: input.staffName,
      p_branch_scope: input.branchScope,
      p_rejection_reason: input.rejectionReason || null,
      p_club_member_id: current.club_opt_in ? current.club_member_id : null
    })
  });

  let finalOrder = rpcRes.order;
  let clubResultMember: MoClubMember | null = rpcRes.club?.member || null;
  let autoEnrolled = Boolean(rpcRes.auto_enrolled);

  // Pre-003 fallback: only enroll AFTER mo_order_transition succeeds (prevents orphaned accounts on 409/403)
  if (
    typeof rpcRes.auto_enrolled === 'undefined' &&
    input.nextStatus === 'completed' &&
    finalOrder.points_awarded === 0 &&
    finalOrder.club_opt_in
  ) {
    const enrolled = await createMemberWithWelcome({
      fullName: finalOrder.customer_name,
      phoneE164: finalOrder.customer_phone_e164,
      branchId: finalOrder.branch_id
    });
    autoEnrolled = !enrolled.isExisting;

    const txRes = await applyMemberTransaction({
      memberId: enrolled.member.id,
      txType: 'earn',
      pointsDelta: finalOrder.total_dzd,
      amountDzd: finalOrder.total_dzd,
      branchId: finalOrder.branch_id,
      note: `Commande livrée ${finalOrder.order_code}`,
      staffId: input.staffId,
      staffName: input.staffName,
      orderId: finalOrder.id,
      idempotencyKey: `order_complete:${finalOrder.id}`
    });
    clubResultMember = txRes.member;

    try {
      const patched = await supabaseRest<MoOrderRecord[]>(
        `mo_orders?id=eq.${encodeURIComponent(finalOrder.id)}`,
        {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify({
            club_member_id: txRes.member.id,
            points_awarded: finalOrder.total_dzd,
            updated_at: new Date().toISOString()
          })
        }
      );
      if (patched[0]) finalOrder = patched[0];
    } catch {
      finalOrder = {
        ...finalOrder,
        club_member_id: txRes.member.id,
        points_awarded: finalOrder.total_dzd
      };
    }
  }

  let walletSync: { synced: boolean; reason?: string } | null = null;
  let clubMember: StaffOrderView['clubMember'] = null;

  if (clubResultMember) {
    clubMember = {
      member_code: clubResultMember.member_code,
      points_balance: clubResultMember.points_balance,
      visits_count: clubResultMember.visits_count
    };
    if (!autoEnrolled && clubResultMember.google_wallet_object_id) {
      walletSync = await syncGoogleWalletPoints(clubResultMember);
    }
  } else if (finalOrder.club_member_id) {
    const members = await supabaseRest<
      Array<Pick<MoClubMember, 'member_code' | 'points_balance' | 'visits_count'>>
    >(
      `mo_club_members?id=eq.${encodeURIComponent(
        finalOrder.club_member_id
      )}&select=member_code,points_balance,visits_count&limit=1`
    );
    if (members[0]) {
      clubMember = members[0];
    }
  }

  const { status_token: _omitToken, client_ip: _omitIp, ...cleanOrder } = finalOrder;
  return {
    order: { ...cleanOrder, clubMember },
    walletSync,
    autoEnrolled
  };
}

export async function findRecentCompletedDeliveryOrder(
  phoneE164: string,
  hours = 3
): Promise<Pick<MoOrderRecord, 'id' | 'order_code' | 'total_dzd' | 'points_awarded' | 'completed_at' | 'branch_id'> | null> {
  const cutoffIso = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
  const rows = await supabaseRest<
    Array<
      Pick<
        MoOrderRecord,
        'id' | 'order_code' | 'total_dzd' | 'points_awarded' | 'completed_at' | 'branch_id'
      >
    >
  >(
    `mo_orders?customer_phone_e164=eq.${encodeURIComponent(
      phoneE164
    )}&status=eq.completed&completed_at=gte.${encodeURIComponent(
      cutoffIso
    )}&select=id,order_code,total_dzd,points_awarded,completed_at,branch_id&order=completed_at.desc&limit=1`
  );
  return rows[0] || null;
}

export async function findStaffUserByUsername(username: string): Promise<MoStaffUserRecord | null> {
  const clean = String(username || '').trim().toLowerCase();
  if (!clean) return null;
  const rows = await supabaseRest<MoStaffUserRecord[]>(
    `mo_staff_users?username=eq.${encodeURIComponent(clean)}&select=*&limit=1`
  );
  return rows[0] || null;
}

export async function listStaffUsers(): Promise<
  Array<Omit<MoStaffUserRecord, 'password_hash'>>
> {
  return supabaseRest<Array<Omit<MoStaffUserRecord, 'password_hash'>>>(
    'mo_staff_users?select=id,username,display_name,role,branch_id,is_active,created_at,updated_at&order=role.desc,username.asc'
  );
}

export async function updateStaffUser(input: {
  userId: string;
  newPassword?: string;
  isActive?: boolean;
}): Promise<Omit<MoStaffUserRecord, 'password_hash'>> {
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof input.newPassword === 'string' && input.newPassword.length > 0) {
    if (input.newPassword.length < 6 || input.newPassword.length > 64) {
      throw new SupabaseAdminError(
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

  const updated = await supabaseRest<Array<Omit<MoStaffUserRecord, 'password_hash'>>>(
    `mo_staff_users?id=eq.${encodeURIComponent(input.userId)}&select=id,username,display_name,role,branch_id,is_active,created_at,updated_at`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(patch)
    }
  );
  if (!updated[0]) {
    throw new SupabaseAdminError('USER_NOT_FOUND', 'Utilisateur introuvable.', 404);
  }
  invalidateStaffUserCache(input.userId);
  return updated[0];
}
