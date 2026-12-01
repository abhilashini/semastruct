// Minimal local dev server: static files + /api/<name> handlers. No dependencies.
// Only the folders in PUBLIC_DIRS (and index.html) are served, so .env*, .git and .kiro stay private.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { handleDev } from './scripts/lib/dev-endpoint.js';
import { isMain } from './scripts/lib/is-main.js';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const PUBLIC_DIRS = ['core', 'apps', 'mock']; // 'mock' holds throwaway design mocks, served on this machine only
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function send(res, status, body, type = 'text/plain; charset=utf-8') {
  res.statusCode = status;
  res.setHeader('content-type', type);
  res.end(body);
}

async function serveApi(name, req, res) {
  if (!/^[a-z0-9-]+$/i.test(name)) return send(res, 404, 'Not found');
  try {
    const mod = await import(pathToFileURL(join(ROOT, 'api', `${name}.js`)).href);
    return await mod.default(req, res);
  } catch (err) {
    if (err.code === 'ERR_MODULE_NOT_FOUND') return send(res, 404, 'Not found');
    console.error(err);
    return send(res, 500, 'Internal error');
  }
}

async function serveStatic(pathname, res) {
  let rel = normalize(decodeURIComponent(pathname)).replace(/^[/\\]+/, '');
  if (rel === '' || rel.endsWith(sep)) rel = join(rel, 'index.html');
  const top = rel.split(sep)[0];
  if (rel !== 'index.html' && !PUBLIC_DIRS.includes(top)) return send(res, 404, 'Not found');
  const file = resolve(ROOT, rel);
  if (!file.startsWith(ROOT + sep)) return send(res, 404, 'Not found');
  try {
    const data = await readFile(file);
    return send(res, 200, data, TYPES[extname(file)] ?? 'application/octet-stream');
  } catch (err) {
    // /apps/workout -> /apps/workout/ so relative links in index.html resolve
    if (err.code === 'EISDIR') {
      res.statusCode = 301;
      res.setHeader('location', pathname + '/');
      return res.end();
    }
    return send(res, 404, 'Not found');
  }
}

/**
 * @param {{appsDir?: string, dev?: boolean}} [options] `dev` turns on the local-only /__dev endpoints.
 *   It is off whenever VERCEL is set. `appsDir` is where Generate writes (tests point it at a temp folder).
 */
export function createServer({ appsDir = join(ROOT, 'apps'), dev = !process.env.VERCEL } = {}) {
  return http.createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname.startsWith('/__dev/')) return dev ? handleDev(req, res, { appsDir }) : send(res, 404, 'Not found');
    if (pathname === '/admin' || pathname === '/admin/') { // the admin moved under core/; keep old bookmarks working
      res.statusCode = 302;
      res.setHeader('location', '/core/admin/');
      return res.end();
    }
    if (pathname.startsWith('/api/')) return serveApi(pathname.slice(5), req, res);
    return serveStatic(pathname, res);
  });
}

if (isMain(import.meta.url)) {
  const port = Number(process.env.PORT) || 3000;
  createServer().listen(port, () => console.log(`semastruct dev server: http://localhost:${port}`));
}
