import type { APIRoute } from 'astro';
import { getServerEnv } from '../../lib/env';

export const prerender = false;

const NO_STORE = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store'
};

export const GET: APIRoute = async () => {
  const pbUrl = getServerEnv('POCKETBASE_URL').trim().replace(/\/+$/, '');
  if (!pbUrl) {
    return new Response(
      JSON.stringify({ ok: false, pocketbase: 'not_configured', timestamp: new Date().toISOString() }),
      { status: 503, headers: NO_STORE }
    );
  }

  try {
    const res = await fetch(`${pbUrl}/api/health`, {
      signal: AbortSignal.timeout(3000)
    });
    if (!res.ok) {
      return new Response(
        JSON.stringify({ ok: false, pocketbase: 'unhealthy', timestamp: new Date().toISOString() }),
        { status: 503, headers: NO_STORE }
      );
    }

    return new Response(
      JSON.stringify({ ok: true, pocketbase: 'ok', timestamp: new Date().toISOString() }),
      { status: 200, headers: NO_STORE }
    );
  } catch {
    return new Response(
      JSON.stringify({ ok: false, pocketbase: 'unreachable', timestamp: new Date().toISOString() }),
      { status: 503, headers: NO_STORE }
    );
  }
};
