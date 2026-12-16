import type { APIRoute } from 'astro';
import { DatabaseAdminError } from '../../../lib/pocketbaseAdmin';
import { createFranchiseApplication } from '../../../lib/franchiseAdmin';
import { checkMemoryRateLimit, getClientIp } from '../../../lib/rateLimit';

export const prerender = false;

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store'
};

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const clientIp = getClientIp(request, clientAddress);
  const limit = checkMemoryRateLimit('franchise_apply', clientIp, 5, 60_000);
  if (!limit.allowed) {
    return new Response(
      JSON.stringify({
        error: `Trop de tentatives. Réessayez dans ${limit.retryAfterSec}s.`,
        code: 'RATE_LIMITED'
      }),
      { status: 429, headers: JSON_HEADERS }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return new Response(
      JSON.stringify({ error: 'Format de formulaire invalide.', code: 'INVALID_FORM' }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  // Honeypot anti-bot check
  const honeypot = String(formData.get('website_url') || '').trim();
  if (honeypot) {
    return new Response(
      JSON.stringify({
        ok: true,
        applicationCode: 'FR-0000',
        createdAt: new Date().toISOString()
      }),
      { status: 201, headers: JSON_HEADERS }
    );
  }

  const getField = (name: string) => {
    const val = formData.get(name);
    return typeof val === 'string' ? val : '';
  };

  const rawPhoto = formData.get('local_photo');
  const localPhoto =
    rawPhoto && typeof rawPhoto === 'object' && 'size' in rawPhoto && rawPhoto.size > 0
      ? (rawPhoto as File)
      : null;

  try {
    const created = await createFranchiseApplication({
      civility: getField('civility'),
      lastName: getField('last_name'),
      firstName: getField('first_name'),
      birthDate: getField('birth_date'),
      postalAddress: getField('postal_address'),
      city: getField('city'),
      phoneRaw: getField('phone'),
      email: getField('email'),
      professionalStatus: getField('professional_status'),
      localStatus: getField('local_status'),
      surfaceArea: getField('surface_area'),
      localLocation: getField('local_location'),
      investmentDzd: getField('investment_dzd'),
      projectDescription: getField('project_description'),
      localPhoto,
      clientIp
    });

    return new Response(
      JSON.stringify({
        ok: true,
        applicationCode: created.application_code,
        createdAt: created.created_at,
        applicantName: `${created.first_name} ${created.last_name}`,
        city: created.city
      }),
      { status: 201, headers: JSON_HEADERS }
    );
  } catch (err) {
    if (err instanceof DatabaseAdminError) {
      return new Response(
        JSON.stringify({ error: err.message, code: err.code }),
        { status: err.status, headers: JSON_HEADERS }
      );
    }
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Erreur lors de l’envoi de la candidature.',
        code: 'FRANCHISE_APPLY_ERROR'
      }),
      { status: 500, headers: JSON_HEADERS }
    );
  }
};
