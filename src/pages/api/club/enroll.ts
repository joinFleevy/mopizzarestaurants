import type { APIRoute } from 'astro';
import {
  SupabaseAdminError,
  createMemberWithWelcome,
  maskDzPhone,
  normalizeDzPhone,
  parseStrictBranchId,
  updateMemberWalletObjectId
} from '../../../lib/supabaseAdmin';
import { buildGoogleWalletSaveUrl } from '../../../lib/googleWallet';
import { getRequestOrigin } from '../../../lib/siteConfig';
import { checkMemoryRateLimit, getClientIp } from '../../../lib/rateLimit';

export const prerender = false;

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const clientIp = getClientIp(request, clientAddress);
  const limit = checkMemoryRateLimit('club_enroll', clientIp, 10, 10 * 60_000);
  if (!limit.allowed) {
    return new Response(
      JSON.stringify({
        error: `Trop de tentatives. Réessayez dans ${limit.retryAfterSec}s.`,
        code: 'RATE_LIMITED'
      }),
      { status: 429, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }

  let body: {
    fullName?: unknown;
    firstName?: unknown;
    lastName?: unknown;
    phone?: unknown;
    branchId?: unknown;
  };
  try {
    body = (await request.json()) as {
      fullName?: unknown;
      firstName?: unknown;
      lastName?: unknown;
      phone?: unknown;
      branchId?: unknown;
    };
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON request body.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : '';
  const lastName = typeof body.lastName === 'string' ? body.lastName.trim() : '';
  const explicitFullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const fullName = explicitFullName || [firstName, lastName].filter(Boolean).join(' ').trim();
  const rawPhone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const rawBranch = typeof body.branchId === 'string' ? body.branchId.trim() : '';

  let branchId = 'oran';
  if (rawBranch) {
    const strict = parseStrictBranchId(rawBranch);
    if (!strict) {
      return new Response(
        JSON.stringify({ error: 'Agence sélectionnée invalide.', code: 'INVALID_BRANCH' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }
    branchId = strict;
  }

  if (fullName.length < 2 || fullName.length > 60) {
    return new Response(
      JSON.stringify({
        error: 'Veuillez saisir votre nom et prénom (2 à 60 caractères).',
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

    if (isExisting) {
      return new Response(
        JSON.stringify({
          error:
            'Ce numéro possède déjà une carte MO CLUB. Retrouvez-la dans « Déjà inscrit ? » avec votre code membre (MO-...).',
          code: 'ALREADY_ENROLLED'
        }),
        { status: 409, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
      );
    }

    const wallet = buildGoogleWalletSaveUrl(member, getRequestOrigin(request));
    if (wallet.objectId && member.google_wallet_object_id !== wallet.objectId) {
      updateMemberWalletObjectId(member.id, wallet.objectId).catch(() => {});
      member.google_wallet_object_id = wallet.objectId;
    }

    return new Response(
      JSON.stringify({
        member: {
          ...member,
          phone_e164: maskDzPhone(member.phone_e164)
        },
        transactions,
        isExisting: false,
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
        error: err instanceof Error ? err.message : 'Server error while enrolling.',
        code: 'ENROLL_ERROR'
      }),
      { status: 500, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }
};
