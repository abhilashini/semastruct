import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import '../core/builtins.js';
import { providerParams } from '../api/_providers/index.js';
import { makeBundle } from '../core/admin/bundle.js';
import { blankConfig, setIn } from '../core/admin/model.js';
import { devRequestOk } from '../scripts/lib/dev-endpoint.js';
import { createServer } from '../server.js';

const providers = providerParams();
const bundleOf = (config, matrix) => makeBundle(config, matrix, { providers }).text;

/** Start the real server against a temp apps folder and return a request helper. */
async function start(options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'dev-'));
  const appsDir = join(dir, 'apps');
  mkdirSync(appsDir);
  const server = createServer({ appsDir, ...options }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const port = server.address().port;
  const host = `127.0.0.1:${port}`;
  /** @returns {Promise<{status: number, body: any}>} */
  const request = (method, path, { headers = {}, body, raw } = {}) => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path, headers: { host, ...headers } }, (res) => {
      let text = '';
      res.on('data', (c) => (text += c));
      res.on('end', () => { let parsed; try { parsed = JSON.parse(text); } catch { parsed = text; } resolve({ status: res.statusCode, body: parsed }); });
    });
    req.on('error', reject);
    req.end(raw ?? (body === undefined ? undefined : JSON.stringify(body)));
  });
  const good = { origin: `http://${host}`, 'x-semastruct-dev': '1', 'content-type': 'application/json' };
  return { appsDir, host, request, good, close: () => server.close() };
}
const app = (id, title = id) => ({ ...blankConfig(), id, title });

test('devRequestOk: loopback, Host, Origin, header, and Sec-Fetch-Site are all required', () => {
  const base = { socket: { remoteAddress: '127.0.0.1' }, headers: { host: 'localhost:3000', origin: 'http://localhost:3000', 'x-semastruct-dev': '1' } };
  assert.equal(devRequestOk(base, { write: true }).ok, true);
  const refused = (patch, why) => {
    const req = { socket: { ...base.socket, ...patch.socket }, headers: { ...base.headers, ...patch.headers } };
    for (const k of Object.keys(req.headers)) if (req.headers[k] === undefined) delete req.headers[k];
    const r = devRequestOk(req, { write: true });
    assert.equal(r.ok, false, why);
  };
  refused({ socket: { remoteAddress: '192.168.1.20' } }, 'a LAN address');
  refused({ socket: { remoteAddress: undefined } }, 'no address');
  refused({ headers: { host: 'evil.example' } }, 'foreign host (DNS rebinding)');
  refused({ headers: { host: 'localhost.evil.example' } }, 'lookalike host');
  refused({ headers: { origin: 'http://evil.example' } }, 'foreign origin');
  refused({ headers: { origin: undefined } }, 'no origin');
  refused({ headers: { origin: 'https://localhost:3000' } }, 'wrong scheme');
  refused({ headers: { 'x-semastruct-dev': undefined } }, 'no custom header');
  refused({ headers: { 'x-semastruct-dev': 'yes' } }, 'wrong header value');
  refused({ headers: { 'sec-fetch-site': 'cross-site' } }, 'browser says cross-site');
  assert.equal(devRequestOk({ ...base, headers: { ...base.headers, 'sec-fetch-site': 'same-origin' } }, { write: true }).ok, true);
  for (const addr of ['::1', '::ffff:127.0.0.1']) assert.equal(devRequestOk({ ...base, socket: { remoteAddress: addr } }, { write: true }).ok, true, addr);
  assert.equal(devRequestOk({ socket: { remoteAddress: '127.0.0.1' }, headers: { host: '[::1]:3000' } }, { write: false }).ok, true);
});

test('ping answers on localhost and looks like a missing page otherwise', async () => {
  const s = await start();
  try {
    assert.deepEqual((await s.request('GET', '/__dev/ping')).body, { dev: true });
    assert.equal((await s.request('GET', '/__dev/ping', { headers: { host: 'evil.example' } })).status, 404);
    assert.equal((await s.request('POST', '/__dev/ping')).status, 405);
    assert.equal((await s.request('GET', '/__dev/nothing')).status, 404);
  } finally { s.close(); }
});

test('the endpoints do not exist at all when dev is off (as on Vercel)', async () => {
  const s = await start({ dev: false });
  try {
    assert.equal((await s.request('GET', '/__dev/ping')).status, 404);
    const r = await s.request('POST', '/__dev/generate', { headers: s.good, body: { bundle: bundleOf(app('x')) } });
    assert.equal(r.status, 404);
    assert.deepEqual(readdirSync(s.appsDir), []);
  } finally { s.close(); }
});

test('generate refuses requests that do not prove they came from this page', async () => {
  const s = await start();
  const body = { bundle: bundleOf(app('sneaky')) };
  try {
    const attempts = {
      'no origin and no header': {},
      'no custom header': { origin: `http://${s.host}` },
      'no origin': { 'x-semastruct-dev': '1' },
      'foreign origin': { origin: 'http://evil.example', 'x-semastruct-dev': '1' },
      'foreign host': { ...s.good, host: 'evil.example' },
      'cross-site fetch': { ...s.good, 'sec-fetch-site': 'cross-site' },
    };
    for (const [why, headers] of Object.entries(attempts)) {
      const r = await s.request('POST', '/__dev/generate', { headers: { 'content-type': 'application/json', ...headers }, body });
      assert.equal(r.status, 403, why);
    }
    assert.deepEqual(readdirSync(s.appsDir), [], 'nothing was written');
  } finally { s.close(); }
});

test('generate writes the app and the manifest; the same id again is a 409 until forced', async () => {
  const s = await start();
  try {
    const first = await s.request('POST', '/__dev/generate', { headers: s.good, body: { bundle: bundleOf(app('recipes', 'Recipes')) } });
    assert.equal(first.status, 200);
    assert.deepEqual([first.body.id, first.body.url, first.body.files.sort()], ['recipes', '/apps/recipes/', ['recipes/app.js', 'recipes/config.json', 'recipes/index.html']]);
    assert.equal(JSON.parse(readFileSync(join(s.appsDir, 'recipes/config.json'), 'utf8')).title, 'Recipes');
    assert.deepEqual(JSON.parse(readFileSync(join(s.appsDir, 'index.json'), 'utf8')).apps.map((a) => a.id), ['recipes']);

    const changed = bundleOf(app('recipes', 'Changed'));
    const second = await s.request('POST', '/__dev/generate', { headers: s.good, body: { bundle: changed } });
    assert.deepEqual([second.status, second.body.code], [409, 'exists']);
    assert.equal(JSON.parse(readFileSync(join(s.appsDir, 'recipes/config.json'), 'utf8')).title, 'Recipes');
    const forced = await s.request('POST', '/__dev/generate', { headers: s.good, body: { bundle: changed, force: true } });
    assert.equal(forced.status, 200);
    assert.equal(JSON.parse(readFileSync(join(s.appsDir, 'recipes/config.json'), 'utf8')).title, 'Changed');
  } finally { s.close(); }
});

test('generate validates: invalid apps, bad bodies, hostile ids, and oversize bodies are refused', async () => {
  const s = await start();
  const post = (body, extra = {}) => s.request('POST', '/__dev/generate', { headers: { ...s.good, ...extra }, ...(typeof body === 'string' ? { raw: body } : { body }) });
  try {
    const invalid = await post({ bundle: JSON.stringify({ semastruct: 1, config: setIn(app('bad'), ['results', 'layout'], 'wall') }) });
    assert.deepEqual([invalid.status, invalid.body.issues[0].path], [400, '$.results.layout']);
    assert.equal((await post('{ nope')).status, 400);
    assert.equal((await post({ nothing: 1 })).status, 400);
    assert.equal((await post({ bundle: 5 })).status, 400);
    assert.equal((await post({ bundle: bundleOf(app('ok')), force: 'yes' })).status, 400);
    assert.equal((await post({ bundle: 'not a bundle' })).status, 400);
    for (const id of ['../escape', '..', 'a/b', '/etc/x', '__proto__']) {
      const hostile = await post({ bundle: JSON.stringify({ semastruct: 1, config: { ...app('x'), id } }) });
      assert.equal(hostile.status, 400, id);
    }
    assert.equal((await post(JSON.stringify({ bundle: 'x'.repeat(400 * 1024) }))).status, 413);
    assert.equal((await s.request('GET', '/__dev/generate', { headers: s.good })).status, 405);
    assert.deepEqual(readdirSync(s.appsDir), [], 'nothing was written by any refused request');
  } finally { s.close(); }
});

test('a generated matrix app is served by the same server and its files are valid', async () => {
  const s = await start();
  try {
    const config = { ...app('greeter', 'Greeter'), data_source: { type: 'local_matrix', file: 'matrix.json' } };
    const r = await s.request('POST', '/__dev/generate', { headers: s.good, body: { bundle: bundleOf(config, { parts: [{ id: 'a', text: 'Hi {{topic}}' }] }) } });
    assert.equal(r.status, 200);
    assert.ok(existsSync(join(s.appsDir, 'greeter/matrix.json')));
  } finally { s.close(); }
});

// Every other test file imports builtins.js itself, which can hide a missing import in the code under test.
// These run the real entry points in a fresh process with nothing pre-loaded, the way the server does.
import { spawnSync } from 'node:child_process';
const root = new URL('..', import.meta.url).pathname;
// In a terminal, Node colours the numbers a child prints (FORCE_COLOR). The children here print plain numbers that we read back.
const plainEnv = { ...process.env, FORCE_COLOR: '0' };

test('a fresh process can generate a valid app (the generator loads its own dependencies)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fresh-'));
  const script = `
    import { generateApp } from './scripts/lib/generate.js';
    const config = ${JSON.stringify(app('fresh'))};
    const out = generateApp(${JSON.stringify(dir)}, { config }, { providers: { youtube: ['q', 'maxResults'] } });
    console.log(out.files.length);`;
  const r = spawnSync('node', ['--input-type=module', '-e', script], { cwd: root, encoding: 'utf8', env: plainEnv });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), '3');
});

test('a fresh server process generates over HTTP (the real dev setup, nothing pre-registered)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'fresh-http-'));
  const apps = join(dir, 'apps');
  mkdirSync(apps);
  const script = `
    import { createServer } from './server.js';
    const s = createServer({ appsDir: ${JSON.stringify(apps)} }).listen(0, '127.0.0.1', () => console.log(s.address().port));`;
  const { spawn } = await import('node:child_process');
  const child = spawn('node', ['--input-type=module', '-e', script], { cwd: root, env: plainEnv });
  try {
    const port = await new Promise((resolve, reject) => {
      child.stdout.once('data', (d) => resolve(Number(String(d).trim())));
      child.once('error', reject);
      setTimeout(() => reject(new Error('server did not start')), 5000);
    });
    const host = `127.0.0.1:${port}`;
    const res = await fetch(`http://${host}/__dev/generate`, {
      method: 'POST',
      headers: { host, origin: `http://${host}`, 'x-semastruct-dev': '1', 'content-type': 'application/json' },
      body: JSON.stringify({ bundle: bundleOf(app('over-http')) }),
    });
    const body = await res.json();
    assert.equal(res.status, 200, JSON.stringify(body));
    assert.ok(existsSync(join(apps, 'over-http/config.json')));
  } finally {
    child.kill();
  }
});
test('remove moves the folder to apps/.trash/ and takes it out of the list; it is refused from anywhere else', async () => {
  const s = await start();
  const post = (body, headers = s.good) => s.request('POST', '/__dev/remove', { headers, body });
  try {
    for (const id of ['keep', 'drop']) await s.request('POST', '/__dev/generate', { headers: s.good, body: { bundle: bundleOf(app(id, id)) } });
    const refused = await post({ id: 'drop' }, { 'content-type': 'application/json', origin: 'http://evil.example', 'x-semastruct-dev': '1' });
    assert.equal(refused.status, 403);
    assert.equal(existsSync(join(s.appsDir, 'drop/config.json')), true, 'a refused request removes nothing');
    const done = await post({ id: 'drop' });
    assert.deepEqual([done.status, done.body.trashed], [200, '.trash/drop']);
    assert.equal(existsSync(join(s.appsDir, 'drop')), false);
    assert.equal(existsSync(join(s.appsDir, '.trash/drop/config.json')), true, 'kept, so it can be moved back');
    assert.deepEqual(JSON.parse(readFileSync(join(s.appsDir, 'index.json'), 'utf8')).apps.map((a) => a.id), ['keep']);
    assert.equal(existsSync(join(s.appsDir, 'keep/config.json')), true);
    assert.equal((await post({ id: 'drop' })).status, 404, 'already gone');
    // the same id again later does not overwrite what is in the trash
    await s.request('POST', '/__dev/generate', { headers: s.good, body: { bundle: bundleOf(app('drop', 'drop')) } });
    assert.equal((await post({ id: 'drop' })).body.trashed, '.trash/drop-2');
    for (const id of ['../keep', '..', '.trash', 'a/b', '/etc', '', 5, null]) assert.equal((await post({ id })).status, 400, String(id));
    assert.equal((await post({})).status, 400);
    assert.equal(existsSync(join(s.appsDir, 'keep/config.json')), true);
    assert.equal((await s.request('GET', '/__dev/remove', { headers: s.good })).status, 405);
  } finally { s.close(); }
});
test('remove does not exist when dev is off (as on Vercel)', async () => {
  const s = await start({ dev: false });
  try {
    assert.equal((await s.request('POST', '/__dev/remove', { headers: s.good, body: { id: 'x' } })).status, 404);
  } finally { s.close(); }
});
