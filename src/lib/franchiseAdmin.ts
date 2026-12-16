import {
  DatabaseAdminError,
  pbCreate,
  pbEscape,
  pbFetchFile,
  pbGetOne,
  pbList,
  pbListAll,
  pbUpdate,
  toPbDate
} from './pocketbaseAdmin';
import { normalizeDzPhone } from './supabaseAdmin';

export type FranchiseStatus = 'new' | 'reviewing' | 'interview' | 'approved' | 'rejected';

export interface FranchiseApplicationRecord {
  id: string;
  application_code: string;
  civility: 'Mademoiselle' | 'Madame' | 'Monsieur';
  last_name: string;
  first_name: string;
  birth_date: string | null;
  postal_address: string;
  city: string;
  phone_e164: string;
  email: string;
  professional_status: 'Salarié' | 'Entrepreneur' | 'Autre';
  local_status:
    | "Propriétaire d'un local commercial"
    | "Locataire d'un local commercial"
    | "En cours d'acquisition d'un local commercial";
  surface_area: string | null;
  local_location: string | null;
  investment_dzd: string | null;
  project_description: string | null;
  local_photo: string | null;
  status: FranchiseStatus;
  hq_notes: string | null;
  reviewed_by_name: string | null;
  created_at: string;
  updated_at: string;
}

interface PbFranchiseRow {
  id: string;
  application_code: string;
  civility: 'Mademoiselle' | 'Madame' | 'Monsieur';
  last_name: string;
  first_name: string;
  birth_date?: string | null;
  postal_address: string;
  city: string;
  phone_e164: string;
  email: string;
  professional_status: 'Salarié' | 'Entrepreneur' | 'Autre';
  local_status:
    | "Propriétaire d'un local commercial"
    | "Locataire d'un local commercial"
    | "En cours d'acquisition d'un local commercial";
  surface_area?: string | null;
  local_location?: string | null;
  investment_dzd?: string | null;
  project_description?: string | null;
  local_photo?: string | null;
  status: FranchiseStatus;
  hq_notes?: string | null;
  reviewed_by_name?: string | null;
  client_ip?: string | null;
  created: string;
  updated: string;
}

const VALID_CIVILITIES = new Set(['Mademoiselle', 'Madame', 'Monsieur']);
const VALID_PROF_STATUSES = new Set(['Salarié', 'Entrepreneur', 'Autre']);
const VALID_LOCAL_STATUSES = new Set([
  "Propriétaire d'un local commercial",
  "Locataire d'un local commercial",
  "En cours d'acquisition d'un local commercial"
]);
const VALID_FRANCHISE_STATUSES = new Set<FranchiseStatus>([
  'new',
  'reviewing',
  'interview',
  'approved',
  'rejected'
]);

const ALLOWED_PHOTO_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf'
]);

function mapFranchiseRow(row: PbFranchiseRow): FranchiseApplicationRecord {
  return {
    id: row.id,
    application_code: row.application_code,
    civility: row.civility,
    last_name: row.last_name,
    first_name: row.first_name,
    birth_date: row.birth_date || null,
    postal_address: row.postal_address,
    city: row.city,
    phone_e164: row.phone_e164,
    email: row.email,
    professional_status: row.professional_status,
    local_status: row.local_status,
    surface_area: row.surface_area || null,
    local_location: row.local_location || null,
    investment_dzd: row.investment_dzd || null,
    project_description: row.project_description || null,
    local_photo: row.local_photo || null,
    status: row.status,
    hq_notes: row.hq_notes || null,
    reviewed_by_name: row.reviewed_by_name || null,
    created_at: row.created,
    updated_at: row.updated
  };
}

export function normalizeApplicantPhone(raw: string): string | null {
  const dz = normalizeDzPhone(raw);
  if (dz) return dz;
  const compact = String(raw || '').trim().replace(/[\s().-]+/g, '');
  if (/^\+\d{8,15}$/.test(compact)) return compact;
  return null;
}

async function checkFranchiseSpamLimit(clientIp: string): Promise<void> {
  const cleanIp = String(clientIp || '').trim();
  if (!cleanIp || cleanIp === 'unknown') return;

  const cutoffPb = toPbDate(new Date(Date.now() - 60 * 60 * 1000));
  const hits = await pbList<{ id: string }>('mo_franchise_applications', {
    filter: `client_ip='${pbEscape(cleanIp)}' && created>='${pbEscape(cutoffPb)}'`,
    fields: 'id',
    perPage: 4,
    skipTotal: true
  });

  if (hits.items.length >= 3) {
    throw new DatabaseAdminError(
      'RATE_LIMITED',
      'Trop de candidatures envoyées depuis cette connexion. Réessayez dans une heure.',
      429
    );
  }
}

async function generateNextApplicationCode(offset = 0): Promise<string> {
  const latest = await pbList<{ application_code?: string }>('mo_franchise_applications', {
    sort: '-created',
    fields: 'application_code',
    page: 1,
    perPage: 1,
    skipTotal: true
  });
  const lastCode = latest.items[0]?.application_code || '';
  const match = lastCode.match(/^FR-(\d+)$/i);
  const nextNum = (match ? Number(match[1]) + 1 : 1001) + offset;
  return `FR-${nextNum}`;
}

export async function createFranchiseApplication(input: {
  civility: string;
  lastName: string;
  firstName: string;
  birthDate?: string;
  postalAddress: string;
  city: string;
  phoneRaw: string;
  email: string;
  professionalStatus: string;
  localStatus: string;
  surfaceArea?: string;
  localLocation?: string;
  investmentDzd?: string;
  projectDescription?: string;
  localPhoto?: File | null;
  clientIp: string;
}): Promise<FranchiseApplicationRecord> {
  const lastName = input.lastName.trim();
  const firstName = input.firstName.trim();
  const postalAddress = input.postalAddress.trim();
  const city = input.city.trim();
  const email = input.email.trim().toLowerCase();

  if (lastName.length < 2 || lastName.length > 60) {
    throw new DatabaseAdminError('INVALID_LAST_NAME', 'Nom invalide (2 à 60 caractères).', 400);
  }
  if (firstName.length < 2 || firstName.length > 60) {
    throw new DatabaseAdminError('INVALID_FIRST_NAME', 'Prénom invalide (2 à 60 caractères).', 400);
  }
  if (!VALID_CIVILITIES.has(input.civility)) {
    throw new DatabaseAdminError('INVALID_CIVILITY', 'Civilité invalide.', 400);
  }
  if (postalAddress.length < 3 || postalAddress.length > 200) {
    throw new DatabaseAdminError(
      'INVALID_ADDRESS',
      'Adresse postale requise (3 à 200 caractères).',
      400
    );
  }
  if (city.length < 2 || city.length > 80) {
    throw new DatabaseAdminError('INVALID_CITY', 'Ville / Wilaya requise.', 400);
  }

  const phoneE164 = normalizeApplicantPhone(input.phoneRaw);
  if (!phoneE164) {
    throw new DatabaseAdminError(
      'INVALID_PHONE',
      'Numéro de téléphone invalide (ex : 05XX XX XX XX ou +213...).',
      400
    );
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
    throw new DatabaseAdminError('INVALID_EMAIL', 'Adresse e-mail invalide.', 400);
  }

  if (!VALID_PROF_STATUSES.has(input.professionalStatus)) {
    throw new DatabaseAdminError('INVALID_PROF_STATUS', 'Situation professionnelle invalide.', 400);
  }
  if (!VALID_LOCAL_STATUSES.has(input.localStatus)) {
    throw new DatabaseAdminError('INVALID_LOCAL_STATUS', 'Situation du local invalide.', 400);
  }

  if (input.localPhoto && input.localPhoto.size > 0) {
    if (input.localPhoto.size > 6 * 1024 * 1024) {
      throw new DatabaseAdminError(
        'FILE_TOO_LARGE',
        'La photo ou le dossier du local ne doit pas dépasser 6 Mo.',
        400
      );
    }
    const mime = String(input.localPhoto.type || '').toLowerCase();
    if (mime && !ALLOWED_PHOTO_TYPES.has(mime)) {
      throw new DatabaseAdminError(
        'INVALID_FILE_TYPE',
        'Format accepté : JPG, PNG, WebP ou PDF.',
        400
      );
    }
  }

  await checkFranchiseSpamLimit(input.clientIp);

  let createdRaw: PbFranchiseRow | null = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const applicationCode = await generateNextApplicationCode(attempt);
    const fd = new FormData();
    fd.set('application_code', applicationCode);
    fd.set('civility', input.civility);
    fd.set('last_name', lastName);
    fd.set('first_name', firstName);
    fd.set('birth_date', (input.birthDate || '').trim().slice(0, 32));
    fd.set('postal_address', postalAddress);
    fd.set('city', city);
    fd.set('phone_e164', phoneE164);
    fd.set('email', email);
    fd.set('professional_status', input.professionalStatus);
    fd.set('local_status', input.localStatus);
    fd.set('surface_area', (input.surfaceArea || '').trim().slice(0, 60));
    fd.set('local_location', (input.localLocation || '').trim().slice(0, 140));
    fd.set('investment_dzd', (input.investmentDzd || '').trim().slice(0, 60));
    fd.set('project_description', (input.projectDescription || '').trim().slice(0, 2000));
    fd.set('status', 'new');
    fd.set('hq_notes', '');
    fd.set('reviewed_by_name', '');
    fd.set('client_ip', input.clientIp || '');

    if (input.localPhoto && input.localPhoto.size > 0) {
      fd.set('local_photo', input.localPhoto, input.localPhoto.name || 'local-photo.jpg');
    }

    try {
      createdRaw = await pbCreate<PbFranchiseRow>('mo_franchise_applications', fd);
      break;
    } catch (err) {
      if (err instanceof DatabaseAdminError && err.code === 'UNIQUE_CONFLICT') {
        continue;
      }
      throw err;
    }
  }

  if (!createdRaw) {
    throw new DatabaseAdminError(
      'FRANCHISE_CREATE_FAILED',
      'Impossible d’enregistrer votre candidature pour le moment.',
      500
    );
  }

  return mapFranchiseRow(createdRaw);
}

export async function listFranchiseApplications(opts: {
  status?: string;
  q?: string;
} = {}): Promise<{
  serverNow: string;
  summary: {
    total: number;
    newCount: number;
    reviewingCount: number;
    interviewCount: number;
    approvedCount: number;
    rejectedCount: number;
  };
  applications: FranchiseApplicationRecord[];
}> {
  const allRows = await pbListAll<PbFranchiseRow>('mo_franchise_applications', {
    sort: '-created',
    maxRecords: 1000
  });
  const all = allRows.map(mapFranchiseRow);

  const summary = {
    total: all.length,
    newCount: all.filter((a) => a.status === 'new').length,
    reviewingCount: all.filter((a) => a.status === 'reviewing').length,
    interviewCount: all.filter((a) => a.status === 'interview').length,
    approvedCount: all.filter((a) => a.status === 'approved').length,
    rejectedCount: all.filter((a) => a.status === 'rejected').length
  };

  let filtered = all;
  if (opts.status && opts.status !== 'all' && VALID_FRANCHISE_STATUSES.has(opts.status as FranchiseStatus)) {
    filtered = filtered.filter((a) => a.status === opts.status);
  }

  const q = String(opts.q || '').trim().toLowerCase();
  if (q) {
    filtered = filtered.filter(
      (a) =>
        a.application_code.toLowerCase().includes(q) ||
        a.last_name.toLowerCase().includes(q) ||
        a.first_name.toLowerCase().includes(q) ||
        a.city.toLowerCase().includes(q) ||
        a.phone_e164.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q)
    );
  }

  return {
    serverNow: new Date().toISOString(),
    summary,
    applications: filtered
  };
}

export async function updateFranchiseApplication(input: {
  id: string;
  status?: string;
  hqNotes?: string;
  staffName: string;
}): Promise<FranchiseApplicationRecord> {
  const existing = await pbGetOne<PbFranchiseRow>('mo_franchise_applications', input.id);
  if (!existing) {
    throw new DatabaseAdminError('NOT_FOUND', 'Candidature introuvable.', 404);
  }

  const patch: Record<string, unknown> = {
    reviewed_by_name: input.staffName.trim()
  };

  if (typeof input.status === 'string' && input.status.trim()) {
    const nextStatus = input.status.trim() as FranchiseStatus;
    if (!VALID_FRANCHISE_STATUSES.has(nextStatus)) {
      throw new DatabaseAdminError('INVALID_STATUS', 'Statut de candidature invalide.', 400);
    }
    patch.status = nextStatus;
  }

  if (typeof input.hqNotes === 'string') {
    patch.hq_notes = input.hqNotes.trim().slice(0, 2000);
  }

  const updated = await pbUpdate<PbFranchiseRow>('mo_franchise_applications', existing.id, patch);
  return mapFranchiseRow(updated);
}

export async function getFranchiseApplicationPhotoResponse(id: string): Promise<Response> {
  const existing = await pbGetOne<PbFranchiseRow>('mo_franchise_applications', id);
  if (!existing || !existing.local_photo) {
    throw new DatabaseAdminError('NOT_FOUND', 'Photo du local introuvable.', 404);
  }

  const fileRes = await pbFetchFile('mo_franchise_applications', existing.id, existing.local_photo);
  if (!fileRes.ok) {
    throw new DatabaseAdminError(
      'FILE_FETCH_FAILED',
      'Impossible de récupérer la photo du local.',
      fileRes.status || 502
    );
  }

  return fileRes;
}
