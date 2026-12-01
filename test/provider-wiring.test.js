import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import health from '../api/health.js';
import providerInfoEndpoint from '../api/provider-info.js';
import { keyStatus, providerInfo, providers } from '../api/_providers/index.js';

const envExample = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
const SECRET = 'super-secret-value-123';

async function get(handler, env = {}) {
  const saved = { ...process.env };
  Object.assign(process.env, env);
  const server = http.createServer(handler).listen(0);
  await new Promise((r) => server.once('listening', r));
  try {
    const res = await fetch(`http://localhost:${server.address().port}/`);
    return { body: await res.text(), headers: res.headers };
  } finally {
    server.close();
    for (const k of Object.keys(env)) delete process.env[k];
    Object.assign(process.env, saved);
  }
}

test('every provider declares its metadata', () => {
  for (const [id, p] of Object.entries(providers)) {
    assert.equal(p.id, id);
    assert.ok(p.label && p.quota, `${id} label and quota`);
    assert.ok(p.keyEnv === null || /^[A-Z][A-Z0-9_]+$/.test(p.keyEnv), `${id} keyEnv`);
    for (const param of p.allowedInputs) assert.ok(p.help[param], `${id}.${param} has help text`);
    assert.deepEqual(Object.keys(p.help).sort(), [...p.allowedInputs].sort(), `${id} help covers exactly the allowed params`);
  }
});

test('wiring check: every provider key is listed in .env.example', () => {
  const keys = Object.values(providers).map((p) => p.keyEnv).filter(Boolean);
  assert.ok(keys.length >= 2);
  for (const key of keys) assert.match(envExample, new RegExp(`^${key}=`, 'm'), `${key} missing from .env.example`);
});

test('wiring check: .env.example lists no key that no provider uses', () => {
  const listed = [...envExample.matchAll(/^([A-Z][A-Z0-9_]+)=/gm)].map((m) => m[1]);
  const used = new Set(Object.values(providers).map((p) => p.keyEnv));
  for (const name of listed) assert.ok(used.has(name), `${name} is in .env.example but no provider declares it`);
});

test('health reports each provider key by name and true/false only', async () => {
  const { body } = await get(health, { YT_DATA_KW: SECRET });
  const parsed = JSON.parse(body);
  assert.equal(parsed.ok, true);
  assert.deepEqual(Object.keys(parsed.keys).sort(), ['OW_DATA_KW', 'YT_DATA_KW']);
  assert.equal(parsed.keys.YT_DATA_KW, true);
  assert.ok(!body.includes(SECRET));
});

test('keyStatus follows the env it is given', () => {
  assert.deepEqual(keyStatus({ YT_DATA_KW: 'x' }), { YT_DATA_KW: true, OW_DATA_KW: false });
  assert.deepEqual(keyStatus({}), { YT_DATA_KW: false, OW_DATA_KW: false });
});

test('provider-info describes providers and key status, never a key value', async () => {
  const { body, headers } = await get(providerInfoEndpoint, { YT_DATA_KW: SECRET });
  assert.ok(!body.includes(SECRET));
  assert.equal(headers.get('cache-control'), 'no-store');
  const info = JSON.parse(body);
  assert.deepEqual(info.youtube.key, { env: 'YT_DATA_KW', configured: true });
  assert.equal(info.places.key, null);
  assert.match(info.youtube.quota, /100 of the 10,000/);
  assert.equal(info.youtube.help.q.length > 0, true);
  assert.deepEqual(providerInfo({}).youtube.key, { env: 'YT_DATA_KW', configured: false });
});

// ---------- the kit as served to the admin ----------
test('provider-info serves the whole kit: params with required flags, calls, result fields, and a sample', async () => {
  const { body } = await get(providerInfoEndpoint, {});
  const info = JSON.parse(body);
  for (const [id, p] of Object.entries(providers)) {
    const served = info[id];
    assert.deepEqual(served.inputs, p.inputs, `${id} params`);
    assert.deepEqual(served.oneOf, p.oneOf ?? [], `${id} oneOf`);
    assert.deepEqual(served.apiRequests, p.apiRequests, `${id} calls`);
    assert.deepEqual(served.displayFields, p.displayFields, `${id} result fields`);
    assert.ok(served.sample.items.length >= 3, `${id} sample`);
    assert.deepEqual(Object.keys(served.help).sort(), p.allowedInputs.slice().sort(), `${id} help`);
  }
  assert.deepEqual(info.places.inputs.filter((x) => x.required).map((x) => x.name), ['city', 'tag']);
  assert.equal(info.places.inputs.find((x) => x.name === 'tag').values.length >= 10, true);
});

test('Property 4: whatever the environment holds, the served kit never contains a key value', async () => {
  const values = ['k', 'AIzaSyD-test-key-value-0123456789', 'a'.repeat(40), 'x y z'];
  for (const value of values) {
    const { body } = await get(providerInfoEndpoint, { YT_DATA_KW: value, OW_DATA_KW: value });
    // a one-character key would match anywhere, so test the longer ones against the whole body
    if (value.length > 3) assert.ok(!body.includes(value), `a key of length ${value.length} leaked`);
    const info = JSON.parse(body);
    assert.deepEqual(info.youtube.key, { env: 'YT_DATA_KW', configured: true });
    for (const call of info.youtube.apiRequests) assert.ok(Object.values(call.query).includes('{{key}}'), 'the key stays a placeholder');
  }
});
