import { getServerEnv } from './env';

export class DatabaseAdminError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status = 500) {
    super(message);
    this.name = 'DatabaseAdminError';
    this.code = code;
    this.status = status;
  }
}

export interface PocketBaseListResult<T> {
  page: number;
  perPage: number;
  totalItems: number;
  totalPages: number;
  items: T[];
}

interface CachedToken {
  token: string;
  expiresAt: number;
  cacheKey: string;
}

let cachedAuth: CachedToken | null = null;
let inflightAuth: Promise<string> | null = null;
const TOKEN_TTL_MS = 10 * 60 * 1000;

export function getPocketBaseConfig(): { url: string; email: string; password: string } {
  const url = getServerEnv('POCKETBASE_URL').trim().replace(/\/+$/, '');
  const email = getServerEnv('POCKETBASE_ADMIN_EMAIL').trim();
  const password = getServerEnv('POCKETBASE_ADMIN_PASSWORD');

  if (!url || !email || !password) {
    throw new DatabaseAdminError(
      'POCKETBASE_NOT_CONFIGURED',
      'POCKETBASE_URL, POCKETBASE_ADMIN_EMAIL, or POCKETBASE_ADMIN_PASSWORD is not configured on the server.',
      503
    );
  }

  return { url, email, password };
}

export function pbEscape(value: string): string {
  return String(value ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export function toPbDate(isoOrDate: string | Date): string {
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  return d.toISOString().replace('T', ' ');
}

export function isValidRecordId(id: string): boolean {
  return /^[a-z0-9_-]{8,40}$/i.test(String(id || '').trim());
}

async function authenticateSuperuser(forceRefresh = false): Promise<string> {
  const { url, email, password } = getPocketBaseConfig();
  const cacheKey = `${url}|${email}`;
  const now = Date.now();

  if (!forceRefresh && cachedAuth && cachedAuth.cacheKey === cacheKey && cachedAuth.expiresAt > now) {
    return cachedAuth.token;
  }

  if (!forceRefresh && inflightAuth) {
    return inflightAuth;
  }

  inflightAuth = (async () => {
    const res = await fetch(`${url}/api/collections/_superusers/auth-with-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identity: email, password })
    });

    const text = await res.text();
    let parsed: { token?: string; message?: string } = {};
    try {
      parsed = text ? (JSON.parse(text) as { token?: string; message?: string }) : {};
    } catch {
      parsed = { message: text || res.statusText };
    }

    if (!res.ok || !parsed.token) {
      cachedAuth = null;
      throw new DatabaseAdminError(
        'POCKETBASE_AUTH_FAILED',
        parsed.message || 'PocketBase superuser authentication failed.',
        res.status === 400 || res.status === 401 ? 503 : res.status || 503
      );
    }

    cachedAuth = {
      token: parsed.token,
      expiresAt: Date.now() + TOKEN_TTL_MS,
      cacheKey
    };
    return parsed.token;
  })();

  try {
    return await inflightAuth;
  } finally {
    inflightAuth = null;
  }
}

interface PbErrorPayload {
  status?: number;
  message?: string;
  data?: Record<string, { code?: string; message?: string }>;
}

function mapPocketBaseError(status: number, body: PbErrorPayload): DatabaseAdminError {
  const msg = String(body.message || 'Database request failed.');
  const fieldErrors = body.data ? Object.values(body.data) : [];

  for (const err of fieldErrors) {
    if (err?.code === 'validation_not_unique') {
      return new DatabaseAdminError('UNIQUE_CONFLICT', err.message || msg, 409);
    }
  }

  if (/not unique|unique constraint/i.test(msg)) {
    return new DatabaseAdminError('UNIQUE_CONFLICT', msg, 409);
  }

  if (status === 404) {
    return new DatabaseAdminError('NOT_FOUND', msg, 404);
  }

  if (status === 400) {
    return new DatabaseAdminError('BAD_REQUEST', msg, 400);
  }

  return new DatabaseAdminError('POCKETBASE_ERROR', msg, status || 500);
}

export async function pbRequest<T>(
  apiPath: string,
  init: RequestInit = {},
  retryOnAuth = true
): Promise<T> {
  const { url } = getPocketBaseConfig();
  const token = await authenticateSuperuser(false);

  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    ...((init.headers as Record<string, string>) || {})
  };
  if (!isFormData && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${url}${apiPath}`, {
    ...init,
    headers
  });

  if (res.status === 401 && retryOnAuth && !isFormData) {
    await authenticateSuperuser(true);
    return pbRequest<T>(apiPath, init, false);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = { message: text || res.statusText };
  }

  if (!res.ok) {
    throw mapPocketBaseError(res.status, (parsed || {}) as PbErrorPayload);
  }

  return parsed as T;
}

export async function pbList<T>(
  collection: string,
  opts: {
    filter?: string;
    sort?: string;
    page?: number;
    perPage?: number;
    fields?: string;
    skipTotal?: boolean;
  } = {}
): Promise<PocketBaseListResult<T>> {
  const params = new URLSearchParams();
  params.set('page', String(opts.page ?? 1));
  params.set('perPage', String(opts.perPage ?? 50));
  if (opts.filter) params.set('filter', opts.filter);
  if (opts.sort) params.set('sort', opts.sort);
  if (opts.fields) params.set('fields', opts.fields);
  if (opts.skipTotal) params.set('skipTotal', '1');

  return pbRequest<PocketBaseListResult<T>>(
    `/api/collections/${encodeURIComponent(collection)}/records?${params.toString()}`
  );
}

export async function pbListAll<T>(
  collection: string,
  opts: {
    filter?: string;
    sort?: string;
    fields?: string;
    maxRecords?: number;
  } = {}
): Promise<T[]> {
  const maxRecords = opts.maxRecords ?? 2000;
  const perPage = 200;
  const all: T[] = [];
  let page = 1;

  while (all.length < maxRecords) {
    const res = await pbList<T>(collection, {
      filter: opts.filter,
      sort: opts.sort,
      fields: opts.fields,
      page,
      perPage,
      skipTotal: false
    });
    const items = Array.isArray(res.items) ? res.items : [];
    all.push(...items);
    if (items.length < perPage || page >= res.totalPages) break;
    page += 1;
  }

  return all.slice(0, maxRecords);
}

export async function pbFirstOrNull<T>(
  collection: string,
  filter: string,
  sort?: string
): Promise<T | null> {
  const res = await pbList<T>(collection, {
    filter,
    sort,
    page: 1,
    perPage: 1,
    skipTotal: true
  });
  return res.items[0] || null;
}

export async function pbGetOne<T>(collection: string, id: string): Promise<T | null> {
  if (!isValidRecordId(id)) return null;
  try {
    return await pbRequest<T>(
      `/api/collections/${encodeURIComponent(collection)}/records/${encodeURIComponent(id)}`
    );
  } catch (err) {
    if (err instanceof DatabaseAdminError && err.code === 'NOT_FOUND') {
      return null;
    }
    throw err;
  }
}

export async function pbCreate<T>(
  collection: string,
  body: Record<string, unknown> | FormData
): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  return pbRequest<T>(`/api/collections/${encodeURIComponent(collection)}/records`, {
    method: 'POST',
    body: isFormData ? body : JSON.stringify(body)
  });
}

export async function pbUpdate<T>(
  collection: string,
  id: string,
  body: Record<string, unknown> | FormData
): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  return pbRequest<T>(
    `/api/collections/${encodeURIComponent(collection)}/records/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: isFormData ? body : JSON.stringify(body)
    }
  );
}

export async function pbDelete(collection: string, id: string): Promise<boolean> {
  try {
    await pbRequest<void>(
      `/api/collections/${encodeURIComponent(collection)}/records/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    return true;
  } catch (err) {
    if (err instanceof DatabaseAdminError && err.code === 'NOT_FOUND') {
      return false;
    }
    throw err;
  }
}

export async function pbFetchFile(
  collection: string,
  recordId: string,
  filename: string
): Promise<Response> {
  const { url } = getPocketBaseConfig();
  const token = await authenticateSuperuser(false);

  // Get a short-lived file token for protected files in PocketBase v0.23+/v0.42
  let fileToken = '';
  try {
    const tokenRes = await fetch(`${url}/api/files/token`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`
      }
    });
    if (tokenRes.ok) {
      const data = (await tokenRes.json()) as { token?: string };
      fileToken = data.token || '';
    }
  } catch {
    // Fallback to Authorization header below
  }

  const fileUrl = `${url}/api/files/${encodeURIComponent(collection)}/${encodeURIComponent(
    recordId
  )}/${encodeURIComponent(filename)}${fileToken ? `?token=${encodeURIComponent(fileToken)}` : ''}`;

  return fetch(fileUrl, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });
}
