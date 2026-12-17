import type { APIRoute } from 'astro';
import {
  SupabaseAdminError,
  findMemberByCode,
  getMemberTransactions,
  maskDzPhone,
  normalizeMemberCode
} from '../../../lib/supabaseAdmin';
import { buildGoogleWalletSaveUrl } from '../../../lib/googleWallet';
import { getRequestOrigin } from '../../../lib/siteConfig';
import { checkMemoryRateLimit, getClientIp } from '../../../lib/rateLimit';

export const prerender = false;

export const GET: APIRoute = async ({ request, clientAddress }) => {
  const clientIp = getClientIp(request, clientAddress);
  const limit = checkMemoryRateLimit('club_member_lookup', clientIp, 15, 60_000);
  if (!limit.allowed) {
    return new Response(
      JSON.stringify({
        error: `Trop de recherches. Réessayez dans ${limit.retryAfterSec}s.`,
        code: 'RATE_LIMITED'
      }),
      { status: 429, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }

  const url = new URL(request.url);
  const query = url.searchParams.get('q')?.trim() || '';

  if (!query) {
    return new Response(
      JSON.stringify({ error: 'Code membre MO-... requis.', code: 'MISSING_QUERY' }),
      { status: 400, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }

  const memberCode = normalizeMemberCode(query);
  if (!memberCode) {
    return new Response(
      JSON.stringify({
        error: 'Par sécurité, saisissez votre code membre MO-... (ou scannez votre QR).',
        code: 'CODE_ONLY_LOOKUP'
      }),
      { status: 400, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const member = await findMemberByCode(memberCode);
    if (!member) {
      return new Response(
        JSON.stringify({ error: 'Carte MO CLUB introuvable.', code: 'MEMBER_NOT_FOUND' }),
        { status: 404, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
      );
    }

    const transactions = await getMemberTransactions(member.id, 10);
    const wallet = buildGoogleWalletSaveUrl(member, getRequestOrigin(request));

    return new Response(
      JSON.stringify({
        member: {
          ...member,
          phone_e164: maskDzPhone(member.phone_e164)
        },
        transactions,
        walletConfigured: wallet.configured,
        googleWalletUrl: wallet.saveUrl
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
      }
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
        error: err instanceof Error ? err.message : 'Unable to fetch member.',
        code: 'LOOKUP_ERROR'
      }),
      { status: 500, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }
};
