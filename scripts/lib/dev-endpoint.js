// @ts-check
// Dev-only endpoints used by the admin's Generate button and by deleting an example. They exist only in server.js (local),
// never in api/, and not at all when VERCEL is set. Writing files on request is dangerous, so every
// request has to prove it came from this machine, from this page, on purpose:
//   - the socket address is loopback            (not reachable from the network)
//   - the Host header is localhost              (blocks DNS-rebinding)
//   - Origin equals this server                 (blocks other websites posting here)
//   - the header x-semastruct-dev: 1            (a custom header forces a CORS preflight we never answer)
import { MAX_BYTES, parseBundle } from '../../core/admin/bundle.js';
import { providerSchema } from '../../api/_providers/index.js';
import '../../core/builtins.js'; // parseBundle validates, which needs the built-ins registered
import { GenerateError, generateApp } from './generate.js';
import { RemoveError, removeApp } from './remove.js';

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/;
const BODY_LIMIT = MAX_BYTES + 4096; // the bundle, plus the JSON around it

/**
 * @param {{socket: {remoteAddress?: string}, headers: Record<string, string | string[] | undefined>}} req
 * @param {{write: boolean}} o `write` also requires the Origin and the custom header
 * @returns {{ok: true} | {ok: false, reason: string}}
 */
export function devRequestOk(req, { write }) {
  if (!LOOPBACK.has(req.socket.remoteAddress ?? '')) return { ok: false, reason: 'not a local connection' };
  const host = String(req.headers.host ?? '');
  if (!LOCAL_HOST.test(host)) return { ok: false, reason: 'not a localhost Host header' };
  if (!write) return { ok: true };
  if (req.headers.origin !== `http://${host}`) return { ok: false, reason: 'Origin does not match this server' };
  const site = req.headers['sec-fetch-site'];
  if (site !== undefined && site !== 'same-origin') return { ok: false, reason: 'cross-site request' };
  if (req.headers['x-semastruct-dev'] !== '1') return { ok: false, reason: 'missing x-semastruct-dev header' };
  return { ok: true };
}

/** @param {import('node:http').ServerResponse} res @param {number} status @param {any} body */
function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
}

/** Read a request body up to `limit` bytes. Resolves null when it is too big. @param {import('node:http').IncomingMessage} req @param {number} limit */
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    /** @type {Buffer[]} */
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        resolve(null);
        req.resume(); // drain and ignore the rest
      } else chunks.push(chunk);
    });
    req.on('end', () => resolve(size > limit ? null : Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/**
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {{appsDir: string}} o
 */
export async function handleDev(req, res, { appsDir }) {
  const { pathname } = new URL(req.url ?? '/', 'http://localhost');
  const write = pathname === '/__dev/generate' || pathname === '/__dev/remove';
  if (pathname !== '/__dev/ping' && !write) return json(res, 404, { error: 'Not found' });

  const allowed = devRequestOk(/** @type {any} */ (req), { write });
  // A refused request looks like a missing page, so nothing is revealed to a stranger.
  if (!allowed.ok) return json(res, write ? 403 : 404, { error: write ? `Refused: ${allowed.reason}.` : 'Not found' });

  if (!write) return req.method === 'GET' ? json(res, 200, { dev: true }) : json(res, 405, { error: 'Use GET' });
  if (req.method !== 'POST') return json(res, 405, { error: 'Use POST' });

  let raw;
  try {
    raw = await readBody(req, BODY_LIMIT);
  } catch {
    return json(res, 400, { error: 'The request could not be read.' });
  }
  if (raw === null) return json(res, 413, { error: 'The app is larger than 200 KB.' });

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json(res, 400, { error: 'The request body is not valid JSON.' });
  }
  if (pathname === '/__dev/remove') {
    if (!body || typeof body.id !== 'string') return json(res, 400, { error: 'Send { "id": "<app id>" }.' });
    try {
      return json(res, 200, { ok: true, id: body.id, ...removeApp(appsDir, body.id) });
    } catch (err) {
      if (err instanceof RemoveError) return json(res, err.code === 'missing' ? 404 : 400, { ok: false, code: err.code, error: err.message });
      console.error('remove failed:', err instanceof Error ? err.message : err);
      return json(res, 500, { ok: false, error: 'Could not remove the app.' });
    }
  }
  if (!body || typeof body.bundle !== 'string' || (body.force !== undefined && typeof body.force !== 'boolean')) {
    return json(res, 400, { error: 'Send { "bundle": "<app file text>", "force": true|false }.' });
  }

  const providers = providerSchema();
  const parsed = parseBundle(body.bundle, { providers });
  if (!parsed.ok) return json(res, 400, { ok: false, code: 'invalid', error: 'The app is not valid.', issues: parsed.issues });

  try {
    const { files } = generateApp(appsDir, { config: parsed.config, matrix: parsed.matrix }, { force: body.force === true, providers });
    return json(res, 200, { ok: true, id: parsed.config.id, files, url: `/apps/${parsed.config.id}/` });
  } catch (err) {
    if (err instanceof GenerateError) return json(res, err.code === 'exists' ? 409 : 400, { ok: false, code: err.code, error: err.message, issues: err.issues });
    console.error('generate failed:', err instanceof Error ? err.message : err);
    return json(res, 500, { ok: false, error: 'Could not write the app folder.' });
  }
}
