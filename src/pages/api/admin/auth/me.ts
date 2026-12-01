import type { APIRoute } from 'astro';
import { requireActiveStaffSession } from '../../../../lib/staffAuth';

export const prerender = false;

export const GET: APIRoute = async ({ request }) => {
  const session = await requireActiveStaffSession(request);
  if (!session) {
    return new Response(JSON.stringify({ authenticated: false, user: null }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
    });
  }

  return new Response(
    JSON.stringify({
      authenticated: true,
      user: {
        userId: session.userId,
        username: session.username,
        displayName: session.displayName,
        role: session.role,
        branchId: session.branchId
      }
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
    }
  );
};
