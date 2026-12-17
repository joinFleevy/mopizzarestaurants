import type { APIRoute } from 'astro';
import {
  listGoogleWalletClassMessages,
  sendGoogleWalletClassBroadcast
} from '../../../../lib/googleWallet';
import { requireActiveStaffSession } from '../../../../lib/staffAuth';
import { checkMemoryRateLimit } from '../../../../lib/rateLimit';

export const prerender = false;

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store'
};

export const GET: APIRoute = async ({ request }) => {
  const session = await requireActiveStaffSession(request);
  if (!session) {
    return new Response(
      JSON.stringify({ error: 'Session expirée ou non autorisée.', code: 'UNAUTHORIZED' }),
      { status: 401, headers: JSON_HEADERS }
    );
  }
  if (session.role !== 'super_admin') {
    return new Response(
      JSON.stringify({ error: 'Accès réservé au Super-Admin HQ.', code: 'FORBIDDEN' }),
      { status: 403, headers: JSON_HEADERS }
    );
  }

  const status = await listGoogleWalletClassMessages();
  return new Response(JSON.stringify(status), { status: 200, headers: JSON_HEADERS });
};

export const POST: APIRoute = async ({ request }) => {
  const session = await requireActiveStaffSession(request);
  if (!session) {
    return new Response(
      JSON.stringify({ error: 'Session expirée ou non autorisée.', code: 'UNAUTHORIZED' }),
      { status: 401, headers: JSON_HEADERS }
    );
  }
  if (session.role !== 'super_admin') {
    return new Response(
      JSON.stringify({ error: 'Accès réservé au Super-Admin HQ.', code: 'FORBIDDEN' }),
      { status: 403, headers: JSON_HEADERS }
    );
  }

  const limit = checkMemoryRateLimit('admin_wallet_broadcast', session.userId, 6, 10 * 60_000);
  if (!limit.allowed) {
    return new Response(
      JSON.stringify({
        error: `Trop d’envois. Réessayez dans ${limit.retryAfterSec}s.`,
        code: 'RATE_LIMITED'
      }),
      { status: 429, headers: JSON_HEADERS }
    );
  }

  let body: { header?: unknown; body?: unknown; notify?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return new Response(JSON.stringify({ error: 'Requête JSON invalide.', code: 'INVALID_JSON' }), {
      status: 400,
      headers: JSON_HEADERS
    });
  }

  const header = typeof body.header === 'string' ? body.header.trim() : '';
  const messageBody = typeof body.body === 'string' ? body.body.trim() : '';
  const notify = body.notify !== false;

  if (header.length < 2 || header.length > 60) {
    return new Response(
      JSON.stringify({
        error: 'Le titre de la notification doit contenir entre 2 et 60 caractères.',
        code: 'INVALID_HEADER'
      }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  if (messageBody.length < 4 || messageBody.length > 240) {
    return new Response(
      JSON.stringify({
        error: 'Le message doit contenir entre 4 et 240 caractères.',
        code: 'INVALID_BODY'
      }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  const result = await sendGoogleWalletClassBroadcast({
    header,
    body: messageBody,
    notify
  });

  if (!result.ok) {
    return new Response(
      JSON.stringify({ error: result.error, code: result.code }),
      { status: result.status, headers: JSON_HEADERS }
    );
  }

  const status = await listGoogleWalletClassMessages();
  return new Response(
    JSON.stringify({
      ok: true,
      messageId: result.messageId,
      ...status
    }),
    { status: 200, headers: JSON_HEADERS }
  );
};
