import type { APIRoute } from 'astro';
import {
  SupabaseAdminError,
  createMemberWithWelcome,
  normalizeBranchId,
  normalizeDzPhone,
  updateMemberWalletObjectId
} from '../../../lib/supabaseAdmin';
import { buildGoogleWalletSaveUrl } from '../../../lib/googleWallet';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  let body: { fullName?: unknown; phone?: unknown; branchId?: unknown };
  try {
    body = (await request.json()) as {
      fullName?: unknown;
      phone?: unknown;
      branchId?: unknown;
    };
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON request body.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const rawPhone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const branchId = normalizeBranchId(
    typeof body.branchId === 'string' ? body.branchId : undefined
  );

  if (fullName.length < 2 || fullName.length > 60) {
    return new Response(
      JSON.stringify({
        error: 'Veuillez saisir votre nom complet (2 à 60 caractères).',
        code: 'INVALID_NAME'
      }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const phoneE164 = normalizeDzPhone(rawPhone);
  if (!phoneE164) {
    return new Response(
      JSON.stringify({
        error: 'Numéro algérien invalide (ex: 05XX XX XX XX, 06XX..., 07XX...).',
        code: 'INVALID_PHONE'
      }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  try {
    const { member, transactions, isExisting } = await createMemberWithWelcome({
      fullName,
      phoneE164,
      branchId
    });

    const wallet = buildGoogleWalletSaveUrl(member);
    if (wallet.objectId && member.google_wallet_object_id !== wallet.objectId) {
      updateMemberWalletObjectId(member.id, wallet.objectId).catch(() => {});
      member.google_wallet_object_id = wallet.objectId;
    }

    return new Response(
      JSON.stringify({
        member,
        transactions,
        isExisting,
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
        error: err instanceof Error ? err.message : 'Server error while enrolling.',
        code: 'ENROLL_ERROR'
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
