import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { handler as ssrHandler } from './dist/server/entry.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIR = path.resolve(__dirname, 'dist', 'client');
const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.PORT || 3000);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff'
};

const COMPRESSIBLE_EXTS = new Set([
  '.html',
  '.js',
  '.mjs',
  '.css',
  '.json',
  '.svg',
  '.txt',
  '.xml'
]);

function applySecurityHeaders(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');
  const proto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (proto === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  }
}

function getCacheControl(urlPath, ext) {
  if (urlPath.startsWith('/_astro/')) {
    return 'public, max-age=31536000, immutable';
  }
  if (
    urlPath.startsWith('/images/') ||
    urlPath.startsWith('/vids/') ||
    urlPath.startsWith('/docs/') ||
    urlPath === '/logo.svg' ||
    urlPath.startsWith('/favicon') ||
    urlPath === '/apple-touch-icon.png'
  ) {
    return 'public, max-age=2592000, stale-while-revalidate=86400';
  }
  if (ext === '.html' || urlPath === '/robots.txt') {
    return 'public, max-age=0, must-revalidate';
  }
  return 'public, max-age=3600';
}

function resolveStaticFile(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }

  const normalized = path.posix.normalize(decoded);
  if (normalized.includes('..')) return null;

  const rel = normalized.replace(/^\/+/, '');
  const candidates = [];
  if (!rel) {
    candidates.push(path.join(CLIENT_DIR, 'index.html'));
  } else {
    candidates.push(path.join(CLIENT_DIR, rel));
    if (!path.extname(rel)) {
      candidates.push(path.join(CLIENT_DIR, rel, 'index.html'));
    }
  }

  for (const candidate of candidates) {
    const resolved = path.resolve(candidate);
    if (resolved !== CLIENT_DIR && !resolved.startsWith(`${CLIENT_DIR}${path.sep}`)) {
      continue;
    }
    try {
      const stat = fs.statSync(resolved);
      if (stat.isFile()) {
        return { filePath: resolved, stat };
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

function serveStatic(req, res, urlPath) {
  const hit = resolveStaticFile(urlPath);
  if (!hit) return false;

  const { filePath, stat } = hit;
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;

  applySecurityHeaders(req, res);
  res.setHeader('Content-Type', mime);
  res.setHeader('Cache-Control', getCacheControl(urlPath, ext));
  res.setHeader('ETag', etag);
  res.setHeader('Last-Modified', stat.mtime.toUTCString());

  if (req.headers['if-none-match'] === etag) {
    res.statusCode = 304;
    res.end();
    return true;
  }

  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  let encoding = null;
  if (COMPRESSIBLE_EXTS.has(ext) && stat.size >= 1024) {
    if (/\bbr\b/i.test(acceptEncoding)) encoding = 'br';
    else if (/\bgzip\b/i.test(acceptEncoding)) encoding = 'gzip';
  }

  if (encoding) {
    res.setHeader('Content-Encoding', encoding);
    res.setHeader('Vary', 'Accept-Encoding');
  } else {
    res.setHeader('Content-Length', stat.size);
  }

  if (req.method === 'HEAD') {
    res.statusCode = 200;
    res.end();
    return true;
  }

  res.statusCode = 200;
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.end('Internal Server Error');
    } else {
      res.destroy();
    }
  });

  if (encoding === 'br') {
    stream.pipe(zlib.createBrotliCompress()).pipe(res);
  } else if (encoding === 'gzip') {
    stream.pipe(zlib.createGzip()).pipe(res);
  } else {
    stream.pipe(res);
  }
  return true;
}

function isOriginAllowed(req) {
  const method = String(req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;

  const originHeader = req.headers.origin;
  if (!originHeader || originHeader === 'null') return true;

  let parsed;
  try {
    parsed = new URL(String(originHeader));
  } catch {
    return false;
  }

  const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const forwardedProto = String(req.headers['x-forwarded-proto'] || 'http')
    .split(',')[0]
    .trim()
    .toLowerCase();

  if (!forwardedHost) return true;
  return parsed.host.toLowerCase() === forwardedHost && parsed.protocol === `${forwardedProto}:`;
}

const server = http.createServer((req, res) => {
  const rawUrl = req.url || '/';
  const pathname = rawUrl.split('?')[0] || '/';

  if ((req.method === 'GET' || req.method === 'HEAD') && serveStatic(req, res, pathname)) {
    return;
  }

  applySecurityHeaders(req, res);

  if (!isOriginAllowed(req)) {
    res.statusCode = 403;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(
      JSON.stringify({
        error: 'Origine de requête non autorisée.',
        code: 'FORBIDDEN_ORIGIN'
      })
    );
    return;
  }

  ssrHandler(req, res, (err) => {
    if (err) {
      console.error('SSR handler error:', err);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end('Internal Server Error');
      }
      return;
    }
    if (!res.writableEnded) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end('Not Found');
    }
  });
});

server.listen(PORT, HOST, () => {
  console.log(`MO PIZZA server listening on http://${HOST}:${PORT}`);
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
