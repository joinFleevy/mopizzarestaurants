import type { APIRoute } from 'astro';
import {
  SupabaseAdminError,
  findMemberByCode,
  normalizeMemberCode,
  updateMemberWalletObjectId
} from '../../../lib/supabaseAdmin';
import { buildGoogleWalletSaveUrl } from '../../../lib/googleWallet';
import { getRequestOrigin } from '../../../lib/siteConfig';
import { checkMemoryRateLimit, getClientIp } from '../../../lib/rateLimit';

export const prerender = false;

export const GET: APIRoute = async ({ request, clientAddress }) => {
  const clientIp = getClientIp(request, clientAddress);
  const limit = checkMemoryRateLimit('wallet_google', clientIp, 15, 60_000);
  if (!limit.allowed) {
    return new Response(
      JSON.stringify({
        error: `Trop de requêtes. Réessayez dans ${limit.retryAfterSec}s.`,
        code: 'RATE_LIMITED'
      }),
      { status: 429, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }

  const url = new URL(request.url);
  const query = url.searchParams.get('code')?.trim() || url.searchParams.get('q')?.trim() || '';
  const shouldRedirect = url.searchParams.get('redirect') === '1';

  if (!query) {
    return new Response(
      JSON.stringify({ error: 'Paramètre code membre requis.', code: 'MISSING_CODE' }),
      { status: 400, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }

  const memberCode = normalizeMemberCode(query);
  if (!memberCode) {
    return new Response(
      JSON.stringify({
        error: 'Code membre MO-... requis pour Google Wallet.',
        code: 'CODE_ONLY_LOOKUP'
      }),
      { status: 400, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const member = await findMemberByCode(memberCode);
    if (!member) {
      return new Response(
        JSON.stringify({ error: 'Membre MO CLUB introuvable.', code: 'MEMBER_NOT_FOUND' }),
        { status: 404, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
      );
    }

    const wallet = buildGoogleWalletSaveUrl(member, getRequestOrigin(request));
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
      { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    if (err instanceof SupabaseAdminError) {
      return new Response(
        JSON.stringify({ error: err.message, code: err.code }),
        { status: err.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
      );
    }
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Unable to generate Google Wallet link.',
        code: 'WALLET_ERROR'
      }),
      { status: 500, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }
};
