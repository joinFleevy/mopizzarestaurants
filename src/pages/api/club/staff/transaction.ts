import { createHash, timingSafeEqual } from 'node:crypto';
import type { APIRoute } from 'astro';
import { getServerEnv } from '../../../../lib/env';
import {
  SupabaseAdminError,
  applyMemberTransaction,
  findMemberById,
  findMemberByQuery,
  getMemberTransactions,
  normalizeBranchId
} from '../../../../lib/supabaseAdmin';
import { syncGoogleWalletPoints } from '../../../../lib/googleWallet';
import { enforceBranchScope, getStaffSessionFromRequest } from '../../../../lib/staffAuth';

export const prerender = false;

function verifyStaffPin(candidate: string): boolean {
  const expected = (getServerEnv('STAFF_PIN') || '2025').trim();
  const actual = String(candidate || '').trim();
  if (!expected || !actual) return false;

  const expectedDigest = createHash('sha256').update(expected).digest();
  const actualDigest = createHash('sha256').update(actual).digest();
  return timingSafeEqual(expectedDigest, actualDigest);
}

export const POST: APIRoute = async ({ request }) => {
  let body: {
    pin?: unknown;
    useSession?: unknown;
    action?: unknown;
    query?: unknown;
    memberId?: unknown;
    amountDzd?: unknown;
    rewardType?: unknown;
    branchId?: unknown;
    note?: unknown;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON request body.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const session = getStaffSessionFromRequest(request);
  const suppliedPin =
    typeof body.pin === 'string' && body.pin.trim()
      ? body.pin
      : request.headers.get('x-staff-pin') || '';

  const hasValidSession = Boolean(session);
  const hasValidPin = Boolean(suppliedPin) && verifyStaffPin(suppliedPin);

  if (!hasValidSession && !hasValidPin) {
    return new Response(
      JSON.stringify({ error: 'Accès caisse refusé.', code: 'INVALID_PIN' }),
      { status: 401, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const action = typeof body.action === 'string' ? body.action.trim() : '';

  if (action === 'verify') {
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const query = typeof body.query === 'string' ? body.query.trim() : '';
  const memberId = typeof body.memberId === 'string' ? body.memberId.trim() : '';
  const requestedBranch = typeof body.branchId === 'string' ? body.branchId : undefined;
  const branchId = session
    ? normalizeBranchId(enforceBranchScope(session, requestedBranch) || requestedBranch)
    : normalizeBranchId(requestedBranch);
  const note =
    typeof body.note === 'string' && body.note.trim()
      ? body.note.trim().slice(0, 120)
      : undefined;

  try {
    if (action === 'lookup') {
      if (!query) {
        return new Response(
          JSON.stringify({ error: 'Code QR ou numéro requis.', code: 'MISSING_QUERY' }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }
      const member = await findMemberByQuery(query);
      if (!member) {
        return new Response(
          JSON.stringify({ error: 'Membre introuvable.', code: 'MEMBER_NOT_FOUND' }),
          { status: 404, headers: { 'Content-Type': 'application/json' } }
        );
      }
      const transactions = await getMemberTransactions(member.id, 10);
      return new Response(JSON.stringify({ member, transactions }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const member = memberId
      ? await findMemberById(memberId)
      : query
      ? await findMemberByQuery(query)
      : null;

    if (!member) {
      return new Response(
        JSON.stringify({ error: 'Membre introuvable.', code: 'MEMBER_NOT_FOUND' }),
        { status: 404, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (action === 'earn') {
      const parsedAmount = Number(body.amountDzd);
      if (!Number.isFinite(parsedAmount) || parsedAmount < 50 || parsedAmount > 200000) {
        return new Response(
          JSON.stringify({
            error: 'Montant invalide (entre 50 et 200 000 DA).',
            code: 'INVALID_AMOUNT'
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }

      const amountDzd = Math.round(parsedAmount);
      const result = await applyMemberTransaction({
        memberId: member.id,
        txType: 'earn',
        pointsDelta: amountDzd,
        amountDzd,
        branchId,
        note: note || `Achat en agence (${amountDzd.toLocaleString('fr-FR')} DA)`
      });

      const [walletSync, transactions] = await Promise.all([
        syncGoogleWalletPoints(result.member),
        getMemberTransactions(result.member.id, 10)
      ]);

      return new Response(
        JSON.stringify({
          member: result.member,
          transaction: result.transaction,
          transactions,
          walletSync
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (action === 'redeem') {
      const rewardType = body.rewardType === 'vip' ? 'vip' : 'classic';
      const cost = rewardType === 'vip' ? 3500 : 2000;
      const rewardLabel =
        rewardType === 'vip' ? 'Pizza VIP Gratuite' : 'Pizza Classique Gratuite';

      if (member.points_balance < cost) {
        return new Response(
          JSON.stringify({
            error: `Solde insuffisant (${member.points_balance} / ${cost} pts).`,
            code: 'INSUFFICIENT_POINTS'
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }

      const result = await applyMemberTransaction({
        memberId: member.id,
        txType: 'redeem',
        pointsDelta: -cost,
        amountDzd: 0,
        branchId,
        note: note || rewardLabel
      });

      const [walletSync, transactions] = await Promise.all([
        syncGoogleWalletPoints(result.member),
        getMemberTransactions(result.member.id, 10)
      ]);

      return new Response(
        JSON.stringify({
          member: result.member,
          transaction: result.transaction,
          transactions,
          walletSync
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ error: 'Action staff non reconnue.', code: 'INVALID_ACTION' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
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
        error: err instanceof Error ? err.message : 'Staff transaction failed.',
        code: 'STAFF_TX_ERROR'
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
