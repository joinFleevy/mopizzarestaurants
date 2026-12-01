import type { APIRoute } from 'astro';
import { SupabaseAdminError } from '../../../../lib/supabaseAdmin';
import { enforceBranchScope, requireActiveStaffSession } from '../../../../lib/staffAuth';
import { transitionStaffOrder, type OrderStatus } from '../../../../lib/ordersAdmin';

export const prerender = false;

const VALID_NEXT_STATUS = new Set<OrderStatus>([
  'pending',
  'calling',
  'accepted',
  'completed',
  'rejected'
]);

export const POST: APIRoute = async ({ request }) => {
  const session = await requireActiveStaffSession(request);
  if (!session) {
    return new Response(JSON.stringify({ error: 'Session expirée.', code: 'UNAUTHORIZED' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  let body: {
    orderId?: unknown;
    nextStatus?: unknown;
    rejectionReason?: unknown;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return new Response(JSON.stringify({ error: 'Requête JSON invalide.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
  const nextStatus =
    typeof body.nextStatus === 'string' ? (body.nextStatus.trim() as OrderStatus) : '';
  const rejectionReason =
    typeof body.rejectionReason === 'string' && body.rejectionReason.trim()
      ? body.rejectionReason.trim().slice(0, 120)
      : undefined;

  if (!orderId || !nextStatus || !VALID_NEXT_STATUS.has(nextStatus)) {
    return new Response(
      JSON.stringify({ error: 'Action ou commande invalide.', code: 'INVALID_ACTION' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // Strictly enforces branch ownership for branch users; null lets super_admin manage all branches.
  const branchScope = enforceBranchScope(session, null);

  try {
    const result = await transitionStaffOrder({
      orderId,
      nextStatus,
      staffId: session.userId,
      staffName: session.displayName,
      branchScope,
      rejectionReason
    });

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    if (err instanceof SupabaseAdminError) {
      return new Response(
        JSON.stringify({ error: err.message, code: err.code }),
        { status: err.status, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Erreur lors de la mise à jour.',
        code: 'ORDER_ACTION_ERROR'
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
