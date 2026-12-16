import type { APIRoute } from 'astro';
import { DatabaseAdminError } from '../../../../lib/pocketbaseAdmin';
import { requireActiveStaffSession } from '../../../../lib/staffAuth';
import { updateFranchiseApplication } from '../../../../lib/franchiseAdmin';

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

  if (session.role !== 'super_admin') {
    return new Response(
      JSON.stringify({ error: 'Accès réservé au Super-Admin HQ.', code: 'FORBIDDEN' }),
      { status: 403, headers: JSON_HEADERS }
    );
  }

  let body: { id?: unknown; status?: unknown; hqNotes?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return new Response(JSON.stringify({ error: 'JSON invalide.', code: 'INVALID_JSON' }), {
      status: 400,
      headers: JSON_HEADERS
    });
  }

  const id = typeof body.id === 'string' ? body.id.trim() : '';
  if (!id) {
    return new Response(JSON.stringify({ error: 'Identifiant requis.', code: 'MISSING_ID' }), {
      status: 400,
      headers: JSON_HEADERS
    });
  }

  try {
    const application = await updateFranchiseApplication({
      id,
      status: typeof body.status === 'string' ? body.status : undefined,
      hqNotes: typeof body.hqNotes === 'string' ? body.hqNotes : undefined,
      staffName: session.displayName
    });
    return new Response(JSON.stringify({ ok: true, application }), {
      status: 200,
      headers: JSON_HEADERS
    });
  } catch (err) {
    if (err instanceof DatabaseAdminError) {
      return new Response(
        JSON.stringify({ error: err.message, code: err.code }),
        { status: err.status, headers: JSON_HEADERS }
      );
    }
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Unable to update application.',
        code: 'UPDATE_FRANCHISE_ERROR'
      }),
      { status: 500, headers: JSON_HEADERS }
    );
  }
};
