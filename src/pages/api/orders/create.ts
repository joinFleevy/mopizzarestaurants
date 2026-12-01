import type { APIRoute } from 'astro';
import {
  SupabaseAdminError,
  normalizeDzPhone,
  parseStrictBranchId
} from '../../../lib/supabaseAdmin';
import { createDeliveryOrder } from '../../../lib/ordersAdmin';
import { getBranchStatus } from '../../../utils/businessHours.js';
import { getClientIp } from '../../../lib/rateLimit';

export const prerender = false;

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const { isOpen } = getBranchStatus();
  if (!isOpen) {
    return new Response(
      JSON.stringify({
        error:
          'Nos agences sont actuellement fermées (horaires : 11h30 – 01h00). Revenez dès 11h30 !',
        code: 'BRANCH_CLOSED'
      }),
      { status: 403, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }

  let body: {
    branchId?: unknown;
    customerName?: unknown;
    phone?: unknown;
    address?: unknown;
    note?: unknown;
    items?: unknown;
    clubOptIn?: unknown;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return new Response(JSON.stringify({ error: 'Requête JSON invalide.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
    });
  }

  const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
  const rawPhone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const address = typeof body.address === 'string' ? body.address.trim() : '';
  const note =
    typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 140) : undefined;
  const branchId = parseStrictBranchId(
    typeof body.branchId === 'string' ? body.branchId : undefined
  );
  if (!branchId) {
    return new Response(
      JSON.stringify({
        error: 'Agence sélectionnée invalide.',
        code: 'INVALID_BRANCH'
      }),
      { status: 400, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }
  const clubOptIn = body.clubOptIn !== false;

  if (customerName.length < 2 || customerName.length > 60) {
    return new Response(
      JSON.stringify({
        error: 'Veuillez entrer votre nom complet (2 à 60 caractères).',
        code: 'INVALID_NAME'
      }),
      { status: 400, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }

  const phoneE164 = normalizeDzPhone(rawPhone);
  if (!phoneE164) {
    return new Response(
      JSON.stringify({
        error: 'Numéro algérien invalide (ex : 05XX XX XX XX, 06XX..., 07XX...).',
        code: 'INVALID_PHONE'
      }),
      { status: 400, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }

  if (address.length < 3 || address.length > 140) {
    return new Response(
      JSON.stringify({
        error: 'Veuillez saisir votre quartier ou adresse courte (3 à 140 caractères).',
        code: 'INVALID_ADDRESS'
      }),
      { status: 400, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }

  const clientIp = getClientIp(request, clientAddress);

  try {
    const { order } = await createDeliveryOrder({
      branchId,
      customerName,
      phoneE164,
      address,
      note,
      items: Array.isArray(body.items) ? body.items : [],
      clubOptIn,
      clientIp
    });

    return new Response(
      JSON.stringify({
        orderCode: order.order_code,
        statusToken: order.status_token,
        branchId: order.branch_id,
        status: order.status,
        totalDzd: order.total_dzd,
        items: order.items,
        customerAddress: order.customer_address,
        createdAt: order.created_at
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
        error: err instanceof Error ? err.message : 'Impossible d’enregistrer la commande.',
        code: 'ORDER_CREATE_ERROR'
      }),
      { status: 500, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }
};
