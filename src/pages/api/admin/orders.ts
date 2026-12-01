import type { APIRoute } from 'astro';
import { SupabaseAdminError } from '../../../lib/supabaseAdmin';
import { enforceBranchScope, requireActiveStaffSession } from '../../../lib/staffAuth';
import { listStaffOrders } from '../../../lib/ordersAdmin';

export const prerender = false;

export const GET: APIRoute = async ({ request }) => {
  const session = await requireActiveStaffSession(request);
  if (!session) {
    return new Response(JSON.stringify({ error: 'Session expirée.', code: 'UNAUTHORIZED' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
    });
  }

  const url = new URL(request.url);
  const requestedBranch = url.searchParams.get('branch');
  const branchScope = enforceBranchScope(session, requestedBranch);

  try {
    const payload = await listStaffOrders(branchScope);
    return new Response(
      JSON.stringify({
        ...payload,
        activeScope: branchScope || 'all'
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
      }
    );
  } catch (err) {
    if (err instanceof SupabaseAdminError) {
      return new Response(
        JSON.stringify({ error: err.message, code: err.code }),
        { status: err.status, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Unable to list orders.',
        code: 'LIST_ORDERS_ERROR'
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
