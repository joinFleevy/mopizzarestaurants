import type { APIRoute } from 'astro';
import { SupabaseAdminError } from '../../../lib/supabaseAdmin';
import { requireActiveStaffSession } from '../../../lib/staffAuth';
import { listStaffUsers, updateStaffUser } from '../../../lib/ordersAdmin';

export const prerender = false;

export const GET: APIRoute = async ({ request }) => {
  const session = await requireActiveStaffSession(request);
  if (!session) {
    return new Response(JSON.stringify({ error: 'Session expirée.', code: 'UNAUTHORIZED' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' }
    });
  }
  if (session.role !== 'super_admin') {
    return new Response(JSON.stringify({ error: 'Accès réservé au Super-Admin.', code: 'FORBIDDEN' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  try {
    const users = await listStaffUsers();
    return new Response(JSON.stringify({ users }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
    });
  } catch (err) {
    if (err instanceof SupabaseAdminError) {
      return new Response(
        JSON.stringify({ error: err.message, code: err.code }),
        { status: err.status, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({ error: 'Impossible de charger les comptes.', code: 'USERS_LIST_ERROR' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

export const POST: APIRoute = async ({ request }) => {
  const session = await requireActiveStaffSession(request);
  if (!session) {
    return new Response(JSON.stringify({ error: 'Session expirée.', code: 'UNAUTHORIZED' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' }
    });
  }
  if (session.role !== 'super_admin') {
    return new Response(JSON.stringify({ error: 'Accès réservé au Super-Admin.', code: 'FORBIDDEN' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  let body: { userId?: unknown; newPassword?: unknown; isActive?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return new Response(JSON.stringify({ error: 'Requête JSON invalide.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
  if (!userId) {
    return new Response(JSON.stringify({ error: 'userId requis.', code: 'MISSING_USER_ID' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  if (userId === session.userId && body.isActive === false) {
    return new Response(
      JSON.stringify({ error: 'Impossible de désactiver votre propre compte HQ.', code: 'SELF_DISABLE' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  try {
    const user = await updateStaffUser({
      userId,
      newPassword: typeof body.newPassword === 'string' ? body.newPassword : undefined,
      isActive: typeof body.isActive === 'boolean' ? body.isActive : undefined
    });
    return new Response(JSON.stringify({ user }), {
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
      JSON.stringify({ error: 'Mise à jour impossible.', code: 'USER_UPDATE_ERROR' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
