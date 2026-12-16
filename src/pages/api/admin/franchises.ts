import type { APIRoute } from 'astro';
import { DatabaseAdminError } from '../../../lib/pocketbaseAdmin';
import { requireActiveStaffSession } from '../../../lib/staffAuth';
import { listFranchiseApplications } from '../../../lib/franchiseAdmin';

export const prerender = false;

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store'
};

export const GET: APIRoute = async ({ request }) => {
  const session = await requireActiveStaffSession(request);
  if (!session) {
    return new Response(JSON.stringify({ error: 'Session expirée.', code: 'UNAUTHORIZED' }), {
      status: 401,
      headers: JSON_HEADERS
    });
  }

  if (session.role !== 'super_admin') {
    return new Response(
      JSON.stringify({ error: 'Accès réservé au Super-Admin HQ.', code: 'FORBIDDEN' }),
      { status: 403, headers: JSON_HEADERS }
    );
  }

  const url = new URL(request.url);
  const status = url.searchParams.get('status') || undefined;
  const q = url.searchParams.get('q') || undefined;

  try {
    const payload = await listFranchiseApplications({ status, q });
    return new Response(JSON.stringify(payload), { status: 200, headers: JSON_HEADERS });
  } catch (err) {
    if (err instanceof DatabaseAdminError) {
      return new Response(
        JSON.stringify({ error: err.message, code: err.code }),
        { status: err.status, headers: JSON_HEADERS }
      );
    }
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Unable to list franchise applications.',
        code: 'LIST_FRANCHISES_ERROR'
      }),
      { status: 500, headers: JSON_HEADERS }
    );
  }
};
