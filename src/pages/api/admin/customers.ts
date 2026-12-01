import type { APIRoute } from 'astro';
import { SupabaseAdminError } from '../../../lib/supabaseAdmin';
import { enforceBranchScope, requireActiveStaffSession } from '../../../lib/staffAuth';
import { listAdminCustomers } from '../../../lib/customersAdmin';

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
  const q = url.searchParams.get('q') || undefined;
  const segment = url.searchParams.get('segment') || undefined;
  const sort = url.searchParams.get('sort') || undefined;
  const rawLimit = url.searchParams.get('limit');
  const limit = rawLimit !== null ? Number(rawLimit) : undefined;

  try {
    const payload = await listAdminCustomers({
      branchScope,
      q,
      segment,
      sort,
      limit
    });

    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
    });
  } catch (err) {
    if (err instanceof SupabaseAdminError) {
      return new Response(
        JSON.stringify({ error: err.message, code: err.code }),
        { status: err.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
      );
    }
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Unable to list customers.',
        code: 'LIST_CUSTOMERS_ERROR'
      }),
      { status: 500, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }
};
