import type { APIRoute } from 'astro';
import { SupabaseAdminError } from '../../../lib/supabaseAdmin';
import { getCustomerOrderStatus } from '../../../lib/ordersAdmin';

export const prerender = false;

export const GET: APIRoute = async ({ request }) => {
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
