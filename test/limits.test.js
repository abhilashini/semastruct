// @ts-check
// A provider's own `limits`: per-source cache time, per-IP rate and daily budget, and the older answer sent when the source
// cannot be asked. Everything runs offline with a fake clock and a fake fetch.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createBudget, createCache } from '../api/_lib/guard.js';
import { defineProvider } from '../api/_lib/kit.js';
import { createProxy } from '../api/proxy.js';
import youtube from '../api/_providers/youtube.js';
const DAY = 24 * 60 * 60 * 1000;
const START = Date.UTC(2026, 11, 3, 12, 0, 0);
/** @param {string} id @param {any} [limits] */
const provider = (id, limits) => defineProvider({
  id, label: id, keyEnv: null, quota: 'A test source.', ...(limits ? { limits } : {}),
  inputs: [{ name: 'q', label: 'Search', type: 'text', required: true, help: 'What to look for.' }],
  apiRequests: [{ label: 'Search', method: 'GET', url: 'https://example.test/search', query: { q: '{{q}}' } }],
  itemsPath: 'items', displayFields: [{ label: 'Title', kind: 'text', path: 'title' }],
  sample: { items: [{ title: 'a' }, { title: 'b' }, { title: 'c' }] },
});
/** A clock the test moves, and a fetch that counts what really goes out. @param {{fail?: boolean}} [mode] */
function world(mode = {}) {
  let t = START;
  const sent = /** @type {string[]} */ ([]);
  return {
    now: () => t,
    advance: (/** @type {number} */ ms) => { t += ms; },
    sent,
    mode,
    fetch: /** @type {any} */ (async (/** @type {any} */ url) => {
      sent.push(String(url));
      return mode.fail ? new Response('{}', { status: 500 }) : new Response(JSON.stringify({ items: [{ title: `answer ${sent.length}` }] }), { status: 200 });
    }),
  };
}
/** Call the handler directly, as one IP. @param {any} handler @param {string} query @param {string} [ip] */
async function ask(handler, query, ip = '1.1.1.1') {
  const headers = /** @type {Record<string, string>} */ ({});
  let status = 0;
  let body = '';
  await handler({ method: 'GET', url: `/api/proxy?${query}`, headers: { 'x-forwarded-for': ip }, socket: {} }, {
    set statusCode(v) { status = v; }, setHeader: (/** @type {string} */ k, /** @type {string} */ v) => { headers[k] = v; }, end: (/** @type {string} */ b) => { body = b; },
  });
  return { status, body: JSON.parse(body), headers };
}
const proxyFor = (/** @type {any} */ w, /** @type {Record<string, any>} */ providers, /** @type {any} */ extra = {}) => createProxy({ providers, fetch: w.fetch, env: {}, now: w.now, ...extra });
test('perMinute limits one source for one IP, and leaves other sources and other IPs alone', async () => {
  const w = world();
  const handler = proxyFor(w, { slow: provider('slow', { perMinute: 2 }), free: provider('free') });
  assert.equal((await ask(handler, 'provider=slow&q=a')).status, 200);
  assert.equal((await ask(handler, 'provider=slow&q=b')).status, 200);
  const third = await ask(handler, 'provider=slow&q=c');
  assert.equal(third.status, 429);
  assert.match(third.body.error, /Too many requests for this source/);
  assert.equal((await ask(handler, 'provider=free&q=a')).status, 200);
  assert.equal((await ask(handler, 'provider=slow&q=c', '2.2.2.2')).status, 200);
  w.advance(61 * 1000);
  assert.equal((await ask(handler, 'provider=slow&q=c')).status, 200);
});
test('cacheMs sets how long one source reuses an answer, and a source without it keeps the default', async () => {
  const w = world();
  const handler = proxyFor(w, { short: provider('short', { cacheMs: 1000 }), plain: provider('plain') });
  await ask(handler, 'provider=short&q=a');
  await ask(handler, 'provider=short&q=a');
  assert.equal(w.sent.length, 1);
  w.advance(1001);
  await ask(handler, 'provider=short&q=a');
  assert.equal(w.sent.length, 2);
  await ask(handler, 'provider=plain&q=a');
  w.advance(60 * 1000);
  await ask(handler, 'provider=plain&q=a');
  assert.equal(w.sent.length, 3, 'a source with no limits is still reused for the default five minutes');
});
test('perDay caps real requests, cached answers still flow, and a new day starts again', async () => {
  const w = world();
  const handler = proxyFor(w, { capped: provider('capped', { perDay: 2 }) });
  assert.equal((await ask(handler, 'provider=capped&q=a')).status, 200);
  assert.equal((await ask(handler, 'provider=capped&q=b')).status, 200);
  const spent = await ask(handler, 'provider=capped&q=c');
  assert.equal(spent.status, 429);
  assert.match(spent.body.error, /limit for today/);
  assert.equal(w.sent.length, 2, 'nothing more was sent to the source');
  assert.equal((await ask(handler, 'provider=capped&q=a')).status, 200, 'a fresh cached answer needs no request');
  w.advance(DAY);
  assert.equal((await ask(handler, 'provider=capped&q=c')).status, 200);
});
test('when the day is spent, an older answer for the same search is sent and marked', async () => {
  const w = world();
  const handler = proxyFor(w, { capped: provider('capped', { cacheMs: 1000, perDay: 1 }) });
  const first = await ask(handler, 'provider=capped&q=a');
  w.advance(5000);
  const again = await ask(handler, 'provider=capped&q=a');
  assert.equal(again.status, 200);
  assert.deepEqual(again.body, first.body);
  assert.equal(again.headers['x-semastruct-stale'], '1');
  assert.equal(first.headers['x-semastruct-stale'], undefined);
  assert.equal(w.sent.length, 1);
});
test('when the source fails, an older answer is sent if there is one, and otherwise the usual error', async () => {
  const w = world();
  const handler = proxyFor(w, { plain: provider('plain', { cacheMs: 1000 }) });
  const first = await ask(handler, 'provider=plain&q=a');
  w.advance(5000);
  w.mode.fail = true;
  const older = await ask(handler, 'provider=plain&q=a');
  assert.equal(older.status, 200);
  assert.deepEqual(older.body, first.body);
  assert.equal(older.headers['x-semastruct-stale'], '1');
  const none = await ask(handler, 'provider=plain&q=never-asked');
  assert.equal(none.status, 502);
  assert.ok(!/http|example\.test/.test(none.body.error), 'the error carries no address');
});
test('a request that fails still uses up the day, because the source may have counted it', async () => {
  const w = world({ fail: true });
  const handler = proxyFor(w, { capped: provider('capped', { perDay: 1 }) });
  assert.equal((await ask(handler, 'provider=capped&q=a')).status, 502);
  assert.equal((await ask(handler, 'provider=capped&q=b')).status, 429);
});
test('a source with no limits behaves as before: no daily cap, no stale marker', async () => {
  const w = world();
  const handler = proxyFor(w, { plain: provider('plain') });
  for (const q of ['a', 'b', 'c', 'd', 'e']) {
    const r = await ask(handler, `provider=plain&q=${q}`);
    assert.equal(r.status, 200);
    assert.equal(r.headers['x-semastruct-stale'], undefined);
  }
});
test('a mistake in `limits` is refused when the file loads', () => {
  for (const limits of [{ perDay: 0 }, { perDay: 1.5 }, { perMinute: '5' }, { cacheMs: 8 * DAY }, { perHour: 3 }, 'lots', []]) {
    assert.throws(() => provider('bad', limits), /is not valid/, JSON.stringify(limits));
  }
  assert.doesNotThrow(() => provider('good', { cacheMs: DAY, perMinute: 10, perDay: 80 }));
});
test('YouTube keeps its daily searches inside its 10,000 quota units, with room to spare', () => {
  const { cacheMs, perMinute, perDay } = /** @type {any} */ (youtube.limits);
  assert.equal(cacheMs, 12 * 60 * 60 * 1000);
  assert.equal(perMinute, 10);
  assert.equal(perDay, 80);
  assert.ok(perDay * 100 <= 8000 + 1, 'a search costs 100 units, and 2,000 of the 10,000 stay free for the author');
});
test('the cache keeps an expired answer for peek, and the budget starts again each UTC day', () => {
  let t = START;
  const cache = createCache({ ttlMs: 1000, now: () => t });
  cache.set('k', 'v');
  assert.equal(cache.get('k'), 'v');
  t += 1001;
  assert.equal(cache.get('k'), undefined);
  assert.equal(cache.peek('k'), 'v');
  const budget = createBudget({ perDay: 2, now: () => t });
  assert.deepEqual([budget.spend(), budget.spend(), budget.spend()], [true, true, false]);
  t += DAY;
  assert.equal(budget.spend(), true);
});
