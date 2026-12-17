import type { APIRoute } from 'astro';
import { LOYALTY_CONFIG } from '../../../../lib/loyaltyConfig';
import {
  SupabaseAdminError,
  applyMemberTransaction,
  findMemberById,
  findMemberByQuery,
  getMemberTransactions,
  normalizeBranchId,
  normalizeMemberCode
} from '../../../../lib/supabaseAdmin';
import { findRecentCompletedDeliveryOrder } from '../../../../lib/ordersAdmin';
import { syncGoogleWalletPoints } from '../../../../lib/googleWallet';
import { enforceBranchScope, requireActiveStaffSession } from '../../../../lib/staffAuth';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  const session = await requireActiveStaffSession(request);
  if (!session) {
    return new Response(
      JSON.stringify({
        error: 'Session expirée ou non autorisée. Connectez-vous sur /admin.',
        code: 'UNAUTHORIZED'
      }),
      { status: 401, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }

  let body: {
    action?: unknown;
    query?: unknown;
    memberId?: unknown;
    amountDzd?: unknown;
    pointsDelta?: unknown;
    rewardType?: unknown;
    verifiedMemberCode?: unknown;
    idempotencyKey?: unknown;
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

  const action = typeof body.action === 'string' ? body.action.trim() : '';
  const query = typeof body.query === 'string' ? body.query.trim() : '';
  const memberId = typeof body.memberId === 'string' ? body.memberId.trim() : '';
  const requestedBranch = typeof body.branchId === 'string' ? body.branchId : undefined;
  const scopedBranch = enforceBranchScope(session, requestedBranch);
  const branchId = normalizeBranchId(scopedBranch || requestedBranch || session.branchId);
  const note =
    typeof body.note === 'string' && body.note.trim()
      ? body.note.trim().slice(0, 120)
      : undefined;
  const idempotencyKey =
    typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()
      ? body.idempotencyKey.trim().slice(0, 80)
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
      const lookupBy = normalizeMemberCode(query) ? 'code' : 'phone';
      const [transactions, recentDeliveryOrder] = await Promise.all([
        getMemberTransactions(member.id, 10),
        findRecentCompletedDeliveryOrder(member.phone_e164, 3)
      ]);
      return new Response(
        JSON.stringify({ member, transactions, lookupBy, recentDeliveryOrder }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
        }
      );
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
      if (
        !Number.isFinite(parsedAmount) ||
        parsedAmount < LOYALTY_CONFIG.minEarnDzd ||
        parsedAmount > LOYALTY_CONFIG.maxEarnDzd
      ) {
        return new Response(
          JSON.stringify({
            error: `Montant invalide (entre ${LOYALTY_CONFIG.minEarnDzd} et ${LOYALTY_CONFIG.maxEarnDzd.toLocaleString(
              'fr-FR'
            )} DA).`,
            code: 'INVALID_AMOUNT'
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }

      const amountDzd = Math.round(parsedAmount);
      const result = await applyMemberTransaction({
        memberId: member.id,
        txType: 'earn',
        pointsDelta: amountDzd * LOYALTY_CONFIG.pointsPerDzd,
        amountDzd,
        branchId,
        note: note || `Achat en agence (${amountDzd.toLocaleString('fr-FR')} DA)`,
        staffId: session.userId,
        staffName: session.displayName,
        idempotencyKey
      });

      const [walletSync, transactions] = await Promise.all([
        result.member.google_wallet_object_id && !result.duplicate
          ? syncGoogleWalletPoints(result.member, {
              previousPoints: Math.max(
                0,
                result.member.points_balance - amountDzd * LOYALTY_CONFIG.pointsPerDzd
              )
            })
          : Promise.resolve(null),
        getMemberTransactions(result.member.id, 10)
      ]);

      return new Response(
        JSON.stringify({
          member: result.member,
          transaction: result.transaction,
          transactions,
          duplicate: Boolean(result.duplicate),
          walletSync
        }),
        { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
      );
    }

    if (action === 'redeem') {
      const verifiedCode = normalizeMemberCode(
        typeof body.verifiedMemberCode === 'string' ? body.verifiedMemberCode : ''
      );
      if (!verifiedCode || verifiedCode !== member.member_code) {
        return new Response(
          JSON.stringify({
            error:
              'Scannez le QR code ou saisissez le code membre (MO-...) présenté par le client pour valider l’échange.',
            code: 'CODE_VERIFICATION_REQUIRED'
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }

      const rewardType = body.rewardType === 'vip' ? 'vip' : 'classic';
      const cost =
        rewardType === 'vip' ? LOYALTY_CONFIG.vipRewardPts : LOYALTY_CONFIG.classicRewardPts;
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
        note: note || rewardLabel,
        staffId: session.userId,
        staffName: session.displayName,
        idempotencyKey
      });

      const [walletSync, transactions] = await Promise.all([
        result.member.google_wallet_object_id && !result.duplicate
          ? syncGoogleWalletPoints(result.member)
          : Promise.resolve(null),
        getMemberTransactions(result.member.id, 10)
      ]);

      return new Response(
        JSON.stringify({
          member: result.member,
          transaction: result.transaction,
          transactions,
          duplicate: Boolean(result.duplicate),
          walletSync
        }),
        { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
      );
    }

    if (action === 'adjust') {
      if (session.role !== 'super_admin') {
        return new Response(
          JSON.stringify({
            error: 'Ajustement réservé au Super-Admin HQ.',
            code: 'FORBIDDEN'
          }),
          { status: 403, headers: { 'Content-Type': 'application/json' } }
        );
      }

      const rawDelta = Number(body.pointsDelta);
      const pointsDelta = Math.round(rawDelta);
      if (
        !Number.isFinite(rawDelta) ||
        pointsDelta === 0 ||
        Math.abs(pointsDelta) > LOYALTY_CONFIG.maxAdjustPts
      ) {
        return new Response(
          JSON.stringify({
            error: `Variation de points invalide (entre -${LOYALTY_CONFIG.maxAdjustPts} et +${LOYALTY_CONFIG.maxAdjustPts}, non nul).`,
            code: 'INVALID_DELTA'
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (!note || note.length < 4) {
        return new Response(
          JSON.stringify({
            error: 'Motif d’ajustement obligatoire (min 4 caractères).',
            code: 'NOTE_REQUIRED'
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (pointsDelta < 0 && member.points_balance + pointsDelta < 0) {
        return new Response(
          JSON.stringify({
            error: `Solde insuffisant (${member.points_balance} pts disponibles).`,
            code: 'INSUFFICIENT_POINTS'
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }

      const targetBranch = scopedBranch || member.preferred_branch || 'oran';
      const result = await applyMemberTransaction({
        memberId: member.id,
        txType: 'adjust',
        pointsDelta,
        amountDzd: 0,
        branchId: targetBranch,
        note,
        staffId: session.userId,
        staffName: session.displayName,
        idempotencyKey
      });

      const [walletSync, transactions] = await Promise.all([
        result.member.google_wallet_object_id && !result.duplicate
          ? syncGoogleWalletPoints(
              result.member,
              pointsDelta > 0
                ? { previousPoints: Math.max(0, result.member.points_balance - pointsDelta) }
                : undefined
            )
          : Promise.resolve(null),
        getMemberTransactions(result.member.id, 10)
      ]);

      return new Response(
        JSON.stringify({
          member: result.member,
          transaction: result.transaction,
          transactions,
          duplicate: Boolean(result.duplicate),
          walletSync
        }),
        { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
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
