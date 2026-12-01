import type { APIRoute } from 'astro';
import { SupabaseAdminError } from '../../../../lib/supabaseAdmin';
import { findStaffUserByUsername } from '../../../../lib/ordersAdmin';
import { buildSessionCookie, verifyPassword } from '../../../../lib/staffAuth';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  let body: { username?: unknown; password?: unknown };
  try {
    body = (await request.json()) as { username?: unknown; password?: unknown };
  } catch {
    return new Response(JSON.stringify({ error: 'Requête JSON invalide.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!username || !password) {
    return new Response(
      JSON.stringify({ error: 'Identifiant et mot de passe requis.', code: 'MISSING_CREDENTIALS' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  try {
    const user = await findStaffUserByUsername(username);
    if (!user || !user.is_active || !verifyPassword(password, user.password_hash)) {
      return new Response(
        JSON.stringify({ error: 'Identifiant ou mot de passe incorrect.', code: 'INVALID_LOGIN' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const sessionPayload = {
      userId: user.id,
      username: user.username,
      displayName: user.display_name,
      role: user.role,
      branchId: user.branch_id
    };

    const cookie = buildSessionCookie(sessionPayload, request);
    return new Response(JSON.stringify({ user: sessionPayload }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Set-Cookie': cookie
      }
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
        error: err instanceof Error ? err.message : 'Erreur de connexion.',
        code: 'AUTH_ERROR'
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
