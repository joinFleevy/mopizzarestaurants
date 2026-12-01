import type { APIRoute } from 'astro';
import { SupabaseAdminError } from '../../../../lib/supabaseAdmin';
import { requireActiveStaffSession } from '../../../../lib/staffAuth';
import { deleteAdminCustomer } from '../../../../lib/customersAdmin';

export const prerender = false;

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store'
};

export const POST: APIRoute = async ({ request }) => {
  const session = await requireActiveStaffSession(request);
  if (!session) {
    return new Response(JSON.stringify({ error: 'Session expirée.', code: 'UNAUTHORIZED' }), {
      status: 401,
      headers: JSON_HEADERS
    });
  }

  let branchScope: string | null = null;
  if (session.role === 'branch') {
    if (!session.branchId) {
      return new Response(
        JSON.stringify({ error: 'Compte agence sans agence assignée.', code: 'FORBIDDEN' }),
        {
          status: 403,
          headers: JSON_HEADERS
        }
      );
    }
    branchScope = session.branchId;
  }

  let body: { phone?: unknown };
  try {
    body = (await request.json()) as { phone?: unknown };
  } catch {
    return new Response(
      JSON.stringify({ error: 'Corps JSON invalide.', code: 'INVALID_JSON' }),
      {
        status: 400,
        headers: JSON_HEADERS
      }
    );
  }

  const phone = typeof body?.phone === 'string' ? body.phone.trim() : '';
  if (!phone) {
    return new Response(
      JSON.stringify({ error: 'Numéro de téléphone requis.', code: 'MISSING_PHONE' }),
      {
        status: 400,
        headers: JSON_HEADERS
      }
    );
  }

  try {
    const result = await deleteAdminCustomer({
      phoneRaw: phone,
      branchScope
    });

    return new Response(JSON.stringify({ ok: true, ...result }), {
      status: 200,
      headers: JSON_HEADERS
    });
  } catch (err) {
    if (err instanceof SupabaseAdminError) {
      return new Response(
        JSON.stringify({ error: err.message, code: err.code }),
        {
          status: err.status,
          headers: JSON_HEADERS
        }
      );
    }
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Impossible de supprimer ce client.',
        code: 'CUSTOMER_DELETE_ERROR'
      }),
      {
        status: 500,
        headers: JSON_HEADERS
      }
    );
  }
};
