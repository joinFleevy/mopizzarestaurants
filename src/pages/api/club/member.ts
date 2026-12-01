import type { APIRoute } from 'astro';
import {
  SupabaseAdminError,
  findMemberByQuery,
  getMemberTransactions
} from '../../../lib/supabaseAdmin';
import { buildGoogleWalletSaveUrl } from '../../../lib/googleWallet';

export const prerender = false;

export const GET: APIRoute = async ({ request }) => {
  const url = new URL(request.url);
  const query = url.searchParams.get('q')?.trim() || '';

  if (!query) {
    return new Response(
      JSON.stringify({ error: 'Code membre ou numéro requis.', code: 'MISSING_QUERY' }),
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

    const transactions = await getMemberTransactions(member.id, 10);
    const wallet = buildGoogleWalletSaveUrl(member);

    return new Response(
      JSON.stringify({
        member,
        transactions,
        walletConfigured: wallet.configured,
        googleWalletUrl: wallet.saveUrl
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      }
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
        error: err instanceof Error ? err.message : 'Unable to fetch member.',
        code: 'LOOKUP_ERROR'
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
