import type { APIRoute } from 'astro';
import {
  SupabaseAdminError,
  findMemberByQuery,
  updateMemberWalletObjectId
} from '../../../lib/supabaseAdmin';
import { buildGoogleWalletSaveUrl } from '../../../lib/googleWallet';

export const prerender = false;

export const GET: APIRoute = async ({ request }) => {
  const url = new URL(request.url);
  const query = url.searchParams.get('code')?.trim() || url.searchParams.get('q')?.trim() || '';
  const shouldRedirect = url.searchParams.get('redirect') === '1';

  if (!query) {
    return new Response(
      JSON.stringify({ error: 'Paramètre code requis.', code: 'MISSING_CODE' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  try {
    const member = await findMemberByQuery(query);
    if (!member) {
      return new Response(
        JSON.stringify({ error: 'Membre MO CLUB introuvable.', code: 'MEMBER_NOT_FOUND' }),
        { status: 404, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const wallet = buildGoogleWalletSaveUrl(member);
    if (wallet.objectId && member.google_wallet_object_id !== wallet.objectId) {
      updateMemberWalletObjectId(member.id, wallet.objectId).catch(() => {});
    }

    if (shouldRedirect && wallet.saveUrl) {
      return Response.redirect(wallet.saveUrl, 302);
    }

    return new Response(
      JSON.stringify({
        configured: wallet.configured,
        saveUrl: wallet.saveUrl,
        objectId: wallet.objectId
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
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
        error: err instanceof Error ? err.message : 'Unable to generate Google Wallet link.',
        code: 'WALLET_ERROR'
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
