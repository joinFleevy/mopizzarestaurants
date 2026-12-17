import fs from 'node:fs';
import path from 'node:path';
import { createHash, createHmac } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEBSITE_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(WEBSITE_DIR, 'public');

function loadDotEnv() {
  const envFile = path.join(WEBSITE_DIR, '.env');
  if (!fs.existsSync(envFile)) return;
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#') || !t.includes('=')) continue;
    const idx = t.indexOf('=');
    const k = t.slice(0, idx).trim();
    let v = t.slice(idx + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (!process.env[k]) process.env[k] = v;
  }
}

loadDotEnv();

const R2_ENDPOINT = (process.env.R2_ENDPOINT || '').trim().replace(/\/+$/, '');
const R2_ACCESS_KEY_ID = (process.env.R2_ACCESS_KEY_ID || '').trim();
const R2_SECRET_ACCESS_KEY = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
const R2_PUBLIC_BUCKET = (process.env.R2_PUBLIC_BUCKET || 'mopizza-media').trim();

if (!R2_ENDPOINT || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) {
  console.error('Missing R2_ENDPOINT, R2_ACCESS_KEY_ID, or R2_SECRET_ACCESS_KEY.');
  process.exit(1);
}

const MIME_TYPES = {
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.pdf': 'application/pdf'
};

function sha256Hex(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function hmac(key, msg) {
  return createHmac('sha256', key).update(msg).digest();
}

function encodeRfc3986Path(key) {
  return key
    .split('/')
    .map((seg) =>
      encodeURIComponent(seg).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
    )
    .join('/');
}

async function putObjectR2(objectKey, body, contentType) {
  const endpointUrl = new URL(R2_ENDPOINT);
  const host = endpointUrl.host;
  const canonicalUri = `/${R2_PUBLIC_BUCKET}/${encodeRfc3986Path(objectKey)}`;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = 'auto';
  const service = 's3';
  const payloadHash = sha256Hex(body);
  const cacheControl = 'public, max-age=31536000, immutable';

  const canonicalHeaders =
    `cache-control:${cacheControl}\n` +
    `content-type:${contentType}\n` +
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;

  const signedHeaders = 'cache-control;content-type;host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = [
    'PUT',
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest)
  ].join('\n');

  const kDate = hmac(`AWS4${R2_SECRET_ACCESS_KEY}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, 'aws4_request');
  const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${R2_ACCESS_KEY_ID}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(`${R2_ENDPOINT}${canonicalUri}`, {
    method: 'PUT',
    headers: {
      'Cache-Control': cacheControl,
      'Content-Type': contentType,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization
    },
    body
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`PUT ${objectKey} failed (${res.status}): ${errText}`);
  }
}

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

async function main() {
  const dirs = ['images', 'vids', 'docs'].map((d) => path.join(PUBLIC_DIR, d));
  const extraFiles = ['favicon-192x192.png']
    .map((f) => path.join(PUBLIC_DIR, f))
    .filter((f) => fs.existsSync(f));
  const files = [...dirs.flatMap(walkFiles), ...extraFiles];
  console.log(`Uploading ${files.length} files to R2 bucket "${R2_PUBLIC_BUCKET}"...`);

  for (const filePath of files) {
    const relKey = path.relative(PUBLIC_DIR, filePath).replace(/\\/g, '/');
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const body = fs.readFileSync(filePath);
    await putObjectR2(relKey, body, contentType);
    console.log(`[uploaded] ${relKey} (${(body.length / 1024).toFixed(1)} KB)`);
  }

  console.log(`Done. Uploaded ${files.length} assets to R2.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
