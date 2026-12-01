import type { APIRoute } from 'astro';
import { SupabaseAdminError } from '../../../../lib/supabaseAdmin';
import { enforceBranchScope, requireActiveStaffSession } from '../../../../lib/staffAuth';
import { getAdminCustomerDetail } from '../../../../lib/customersAdmin';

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
  const phone = url.searchParams.get('phone')?.trim() || '';
  if (!phone) {
    return new Response(
      JSON.stringify({ error: 'Numéro de téléphone requis.', code: 'MISSING_PHONE' }),
      { status: 400, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }

  const requestedBranch = url.searchParams.get('branch');
  const branchScope = enforceBranchScope(session, requestedBranch);

  try {
    const payload = await getAdminCustomerDetail({
      phoneRaw: phone,
      branchScope,
      isSuperAdmin: session.role === 'super_admin'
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
        error: err instanceof Error ? err.message : 'Unable to load customer details.',
        code: 'CUSTOMER_DETAIL_ERROR'
      }),
      { status: 500, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }
};
