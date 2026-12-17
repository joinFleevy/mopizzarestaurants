import type { APIRoute } from 'astro';
import { SupabaseAdminError } from '../../../lib/supabaseAdmin';
import { getCustomerOrderStatus } from '../../../lib/ordersAdmin';
import { checkMemoryRateLimit, getClientIp } from '../../../lib/rateLimit';

export const prerender = false;

export const GET: APIRoute = async ({ request, clientAddress }) => {
  const clientIp = getClientIp(request, clientAddress);
  const limit = checkMemoryRateLimit('order_status', clientIp, 40, 60_000);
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
  const code = url.searchParams.get('code')?.trim() || '';
  const token = url.searchParams.get('token')?.trim() || '';

  try {
    const statusPayload = await getCustomerOrderStatus(code, token);
    return new Response(JSON.stringify(statusPayload), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
    });
  } catch (err) {
    if (err instanceof SupabaseAdminError) {
      return new Response(
        JSON.stringify({ error: err.message, code: err.code }),
        { status: err.status, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Unable to fetch order status.',
        code: 'ORDER_STATUS_ERROR'
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
