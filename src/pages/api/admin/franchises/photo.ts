import type { APIRoute } from 'astro';
import { DatabaseAdminError } from '../../../../lib/pocketbaseAdmin';
import { requireActiveStaffSession } from '../../../../lib/staffAuth';
import { getFranchiseApplicationPhotoResponse } from '../../../../lib/franchiseAdmin';

export const prerender = false;

export const GET: APIRoute = async ({ request }) => {
  const session = await requireActiveStaffSession(request);
  if (!session) {
    return new Response(JSON.stringify({ error: 'Session expirée.', code: 'UNAUTHORIZED' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
    });
  }

  if (session.role !== 'super_admin') {
    return new Response(
      JSON.stringify({ error: 'Accès réservé au Super-Admin HQ.', code: 'FORBIDDEN' }),
      { status: 403, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }

  const url = new URL(request.url);
  const id = url.searchParams.get('id')?.trim() || '';
  if (!id) {
    return new Response(JSON.stringify({ error: 'Identifiant requis.', code: 'MISSING_ID' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
    });
  }

  try {
    const fileRes = await getFranchiseApplicationPhotoResponse(id);
    const contentType = fileRes.headers.get('content-type') || 'application/octet-stream';
    return new Response(fileRes.body, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=300'
      }
    });
  } catch (err) {
    if (err instanceof DatabaseAdminError) {
      return new Response(
        JSON.stringify({ error: err.message, code: err.code }),
        { status: err.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
      );
    }
    return new Response(
      JSON.stringify({ error: 'Unable to fetch photo.', code: 'PHOTO_FETCH_ERROR' }),
      { status: 500, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }
};
