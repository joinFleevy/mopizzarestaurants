import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEBSITE_DIR = path.resolve(__dirname, '..');

function loadDotEnv() {
  const envFile = path.join(WEBSITE_DIR, '.env');
  if (!fs.existsSync(envFile)) return;
  const raw = fs.readFileSync(envFile, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadDotEnv();

const PB_URL = (process.env.POCKETBASE_URL || '').replace(/\/+$/, '');
const PB_EMAIL = (process.env.POCKETBASE_ADMIN_EMAIL || '').trim();
const PB_PASSWORD = process.env.POCKETBASE_ADMIN_PASSWORD || '';

if (!PB_URL || !PB_EMAIL || !PB_PASSWORD) {
  console.error('Missing POCKETBASE_URL, POCKETBASE_ADMIN_EMAIL, or POCKETBASE_ADMIN_PASSWORD.');
  process.exit(1);
}

const AUTODATE_FIELDS = [
  { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
  { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true }
];

const SEEDED_STAFF = [
  {
    username: 'admin',
    display_name: 'Super-Admin HQ',
    role: 'super_admin',
    branch_id: '',
    password_hash: 'scrypt$c7b01418e0748e372efe3ada2ed80ce4$75792eeeaf9417a350a32bd76a79fb60c7f7f4d9fda2342f560d2f4b26f3049a',
    is_active: true
  },
  {
    username: 'oran',
    display_name: 'Oran (Akid Lotfi)',
    role: 'branch',
    branch_id: 'oran',
    password_hash: 'scrypt$68cad1cbb8dbc64c5acb09bf75d1f7a4$486934bf611ae97a4f302614f47674642fb057e98a2f54d419e876460c4f024d',
    is_active: true
  },
  {
    username: 'kouba',
    display_name: 'Alger (Kouba)',
    role: 'branch',
    branch_id: 'kouba',
    password_hash: 'scrypt$1200c81420ab1459a1a94f67823ef203$add226277b0363fde025a8d3064d7fc49b1a9d72bc88575cb6f4c6743ca8df39',
    is_active: true
  },
  {
    username: 'sidiyahia',
    display_name: 'Alger (Sidi Yahia)',
    role: 'branch',
    branch_id: 'sidiyahia',
    password_hash: 'scrypt$b39ce3a6e47669ee5db9d959312bfeeb$9fac07a6d5c7814937e9aac7a6774e5eb827cd4eb61edf099b734bd6f22b208b',
    is_active: true
  },
  {
    username: 'batna',
    display_name: 'Batna (Centre)',
    role: 'branch',
    branch_id: 'batna',
    password_hash: 'scrypt$b1a5184fe755e8e6cffd1268b234b349$49cce6c1a7b93eff6bbce94270e193ae47dc774d3098a424d452f9695597e744',
    is_active: true
  },
  {
    username: 'mostaganem',
    display_name: 'Mostaganem (Salamandre)',
    role: 'branch',
    branch_id: 'mostaganem',
    password_hash: 'scrypt$4b9fb07ebb27a15ba83c11c960c8084b$f5c7d6d0eb4201b51c52d2440336bcf9a778e0f1d15db2c38772b835c52a9932',
    is_active: true
  }
];

async function pbFetch(apiPath, token, init = {}) {
  const headers = {
    ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(init.headers || {})
  };
  const res = await fetch(`${PB_URL}${apiPath}`, { ...init, headers });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text };
  }
  if (!res.ok) {
    throw new Error(`PB ${init.method || 'GET'} ${apiPath} -> ${res.status}: ${JSON.stringify(data)}`);
  }
  return data;
}

async function authenticate() {
  const res = await pbFetch('/api/collections/_superusers/auth-with-password', null, {
    method: 'POST',
    body: JSON.stringify({ identity: PB_EMAIL, password: PB_PASSWORD })
  });
  if (!res?.token) throw new Error('Superuser authentication returned no token.');
  return res.token;
}

async function ensureCollection(token, existingMap, def) {
  const existing = existingMap.get(def.name);
  if (!existing) {
    const created = await pbFetch('/api/collections', token, {
      method: 'POST',
      body: JSON.stringify({
        name: def.name,
        type: 'base',
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [...def.fields, ...AUTODATE_FIELDS],
        indexes: def.indexes || []
      })
    });
    existingMap.set(def.name, created);
    console.log(`[created] collection ${def.name} (${created.id})`);
    return created;
  }

  // Ensure any missing fields are patched cleanly
  const existingFieldNames = new Set((existing.fields || []).map((f) => f.name));
  const desiredFields = [...def.fields, ...AUTODATE_FIELDS];
  const missingFields = desiredFields.filter((f) => !existingFieldNames.has(f.name));

  if (missingFields.length > 0) {
    const updated = await pbFetch(`/api/collections/${existing.id}`, token, {
      method: 'PATCH',
      body: JSON.stringify({
        fields: [...existing.fields, ...missingFields]
      })
    });
    existingMap.set(def.name, updated);
    console.log(`[patched] collection ${def.name} (+${missingFields.map((f) => f.name).join(', ')})`);
    return updated;
  }

  console.log(`[ok] collection ${def.name} (${existing.id})`);
  return existing;
}

async function main() {
  const token = await authenticate();
  const listRes = await pbFetch('/api/collections?perPage=200', token);
  const existingMap = new Map((listRes.items || []).map((c) => [c.name, c]));

  await ensureCollection(token, existingMap, {
    name: 'mo_staff_users',
    fields: [
      { name: 'username', type: 'text', required: true },
      { name: 'display_name', type: 'text', required: true },
      { name: 'role', type: 'select', values: ['super_admin', 'branch'], maxSelect: 1, required: true },
      { name: 'branch_id', type: 'text' },
      { name: 'password_hash', type: 'text', required: true },
      { name: 'is_active', type: 'bool' }
    ],
    indexes: ['CREATE UNIQUE INDEX idx_mo_staff_username ON mo_staff_users (username)']
  });

  const membersCol = await ensureCollection(token, existingMap, {
    name: 'mo_club_members',
    fields: [
      { name: 'member_code', type: 'text', required: true },
      { name: 'full_name', type: 'text', required: true },
      { name: 'phone_e164', type: 'text', required: true },
      { name: 'preferred_branch', type: 'text', required: true },
      { name: 'points_balance', type: 'number', onlyInt: true, min: 0 },
      { name: 'lifetime_points', type: 'number', onlyInt: true, min: 0 },
      { name: 'visits_count', type: 'number', onlyInt: true, min: 0 },
      { name: 'google_wallet_object_id', type: 'text' }
    ],
    indexes: [
      'CREATE UNIQUE INDEX idx_mo_club_member_code ON mo_club_members (member_code)',
      'CREATE UNIQUE INDEX idx_mo_club_phone_e164 ON mo_club_members (phone_e164)'
    ]
  });

  await ensureCollection(token, existingMap, {
    name: 'mo_club_transactions',
    fields: [
      {
        name: 'member_id',
        type: 'relation',
        collectionId: membersCol.id,
        cascadeDelete: true,
        maxSelect: 1,
        required: true
      },
      {
        name: 'tx_type',
        type: 'select',
        values: ['welcome', 'earn', 'redeem', 'adjust'],
        maxSelect: 1,
        required: true
      },
      { name: 'points_delta', type: 'number', onlyInt: true },
      { name: 'amount_dzd', type: 'number', onlyInt: true, min: 0 },
      { name: 'branch_id', type: 'text', required: true },
      { name: 'note', type: 'text' },
      { name: 'staff_id', type: 'text' },
      { name: 'staff_name', type: 'text' },
      { name: 'order_id', type: 'text' },
      { name: 'idempotency_key', type: 'text' }
    ],
    indexes: [
      'CREATE INDEX idx_mo_club_tx_member_created ON mo_club_transactions (member_id, created)',
      'CREATE INDEX idx_mo_club_tx_branch_created ON mo_club_transactions (branch_id, created)',
      "CREATE UNIQUE INDEX idx_mo_club_tx_idempotency ON mo_club_transactions (idempotency_key) WHERE idempotency_key != ''"
    ]
  });

  await ensureCollection(token, existingMap, {
    name: 'mo_orders',
    fields: [
      { name: 'order_code', type: 'text', required: true },
      { name: 'branch_id', type: 'text', required: true },
      { name: 'customer_name', type: 'text', required: true },
      { name: 'customer_phone_e164', type: 'text', required: true },
      { name: 'customer_address', type: 'text', required: true },
      { name: 'customer_note', type: 'text' },
      { name: 'items', type: 'json', maxSize: 200000, required: true },
      { name: 'total_dzd', type: 'number', onlyInt: true, min: 1 },
      {
        name: 'status',
        type: 'select',
        values: ['pending', 'calling', 'accepted', 'completed', 'rejected'],
        maxSelect: 1,
        required: true
      },
      { name: 'club_opt_in', type: 'bool' },
      { name: 'club_member_id', type: 'text' },
      { name: 'points_awarded', type: 'number', onlyInt: true, min: 0 },
      { name: 'client_ip', type: 'text' },
      { name: 'status_token', type: 'text', required: true },
      { name: 'calling_started_at', type: 'text' },
      { name: 'accepted_at', type: 'text' },
      { name: 'completed_at', type: 'text' },
      { name: 'rejected_at', type: 'text' },
      { name: 'handled_by', type: 'text' },
      { name: 'handled_by_name', type: 'text' },
      { name: 'rejection_reason', type: 'text' }
    ],
    indexes: [
      'CREATE UNIQUE INDEX idx_mo_orders_code ON mo_orders (order_code)',
      'CREATE INDEX idx_mo_orders_branch_status ON mo_orders (branch_id, status, created)',
      'CREATE INDEX idx_mo_orders_phone_created ON mo_orders (customer_phone_e164, created)'
    ]
  });

  await ensureCollection(token, existingMap, {
    name: 'mo_franchise_applications',
    fields: [
      { name: 'application_code', type: 'text', required: true },
      {
        name: 'civility',
        type: 'select',
        values: ['Mademoiselle', 'Madame', 'Monsieur'],
        maxSelect: 1,
        required: true
      },
      { name: 'last_name', type: 'text', required: true },
      { name: 'first_name', type: 'text', required: true },
      { name: 'birth_date', type: 'text' },
      { name: 'postal_address', type: 'text', required: true },
      { name: 'city', type: 'text', required: true },
      { name: 'phone_e164', type: 'text', required: true },
      { name: 'email', type: 'email', required: true },
      {
        name: 'professional_status',
        type: 'select',
        values: ['Salarié', 'Entrepreneur', 'Autre'],
        maxSelect: 1,
        required: true
      },
      {
        name: 'local_status',
        type: 'select',
        values: [
          "Propriétaire d'un local commercial",
          "Locataire d'un local commercial",
          "En cours d'acquisition d'un local commercial"
        ],
        maxSelect: 1,
        required: true
      },
      { name: 'surface_area', type: 'text' },
      { name: 'local_location', type: 'text' },
      { name: 'investment_dzd', type: 'text' },
      { name: 'project_description', type: 'text' },
      {
        name: 'local_photo',
        type: 'file',
        maxSelect: 1,
        maxSize: 6291456,
        mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
      },
      {
        name: 'status',
        type: 'select',
        values: ['new', 'reviewing', 'interview', 'approved', 'rejected'],
        maxSelect: 1,
        required: true
      },
      { name: 'hq_notes', type: 'text' },
      { name: 'reviewed_by_name', type: 'text' },
      { name: 'client_ip', type: 'text' }
    ],
    indexes: [
      'CREATE UNIQUE INDEX idx_mo_franchise_code ON mo_franchise_applications (application_code)',
      'CREATE INDEX idx_mo_franchise_status_created ON mo_franchise_applications (status, created)'
    ]
  });

  // Seed 6 staff accounts
  const existingStaffRes = await pbFetch('/api/collections/mo_staff_users/records?perPage=50', token);
  const existingUsernames = new Set((existingStaffRes.items || []).map((u) => u.username));

  for (const staff of SEEDED_STAFF) {
    if (existingUsernames.has(staff.username)) {
      console.log(`[ok] staff user @${staff.username} exists`);
      continue;
    }
    await pbFetch('/api/collections/mo_staff_users/records', token, {
      method: 'POST',
      body: JSON.stringify(staff)
    });
    console.log(`[seeded] staff user @${staff.username}`);
  }

  console.log('PocketBase setup complete.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
