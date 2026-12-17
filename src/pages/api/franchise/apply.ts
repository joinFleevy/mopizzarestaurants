import type { APIRoute } from 'astro';
import { DatabaseAdminError } from '../../../lib/pocketbaseAdmin';
import { createFranchiseApplication, type FranchiseApplicationRecord } from '../../../lib/franchiseAdmin';
import { checkMemoryRateLimit, getClientIp } from '../../../lib/rateLimit';
import { getServerEnv } from '../../../lib/env';

async function notifyFranchiseSubmission(app: FranchiseApplicationRecord): Promise<void> {
  const webhookUrl = getServerEnv('FRANCHISE_WEBHOOK_URL').trim();
  const tgToken = getServerEnv('TELEGRAM_BOT_TOKEN').trim();
  const tgChatId = getServerEnv('TELEGRAM_CHAT_ID').trim();

  const tasks: Promise<unknown>[] = [];

  const displayName = [app.civility, app.first_name, app.last_name].filter(Boolean).join(' ');

  if (webhookUrl) {
    tasks.push(
      fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'franchise_application_created',
          applicationCode: app.application_code,
          name: displayName,
          city: app.city,
          phone: app.phone_e164,
          email: app.email,
          localStatus: app.local_status,
          surfaceArea: app.surface_area,
          investmentDzd: app.investment_dzd
        }),
        signal: AbortSignal.timeout(4000)
      }).catch(() => {})
    );
  }

  if (tgToken && tgChatId) {
    const text = [
      `🍕 Nouvelle demande Franchise MO PIZZA (${app.application_code})`,
      `• Contact : ${displayName}`,
      `• Ville : ${app.city}`,
      `• Tél : ${app.phone_e164}`,
      `• Local : ${app.local_status}${app.surface_area ? ` (${app.surface_area})` : ''}`
    ].join('\n');

    tasks.push(
      fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: tgChatId, text }),
        signal: AbortSignal.timeout(4000)
      }).catch(() => {})
    );
  }

  if (tasks.length > 0) {
    await Promise.allSettled(tasks);
  }
}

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
      fullName: getField('full_name'),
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

    notifyFranchiseSubmission(created).catch(() => {});

    const applicantName = [created.first_name, created.last_name].filter(Boolean).join(' ');

    return new Response(
      JSON.stringify({
        ok: true,
        applicationCode: created.application_code,
        createdAt: created.created_at,
        applicantName,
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
