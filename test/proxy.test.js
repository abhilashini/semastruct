import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { createProxy } from '../api/proxy.js';
import providersEndpoint from '../api/providers.js';
import { providerSchema } from '../api/_providers/index.js';
import { applyTransform } from '../core/transform.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));
const SECRET = 'test-secret-value';
const env = { YT_DATA_KW: SECRET, OW_DATA_KW: SECRET };

/** A fake fetch that serves saved samples and records every upstream URL. */
function fakeFetch(overrides = {}) {
  const calls = [];
  const fn = async (url, init = {}) => {
    const href = String(url);
    calls.push({ href, init });
    const route = Object.keys(overrides).find((host) => href.includes(host));
    if (route) return overrides[route](href);
    const pick = [
      ['googleapis.com/youtube', 'youtube-search'],
      ['openweathermap.org', 'openweather-forecast'],
      ['nominatim.openstreetmap.org', 'nominatim-search'],
      ['overpass-api.de', 'overpass-places'],
    ].find(([host]) => href.includes(host));
    return new Response(JSON.stringify(fixture(pick[1])), { status: 200 });
  };
  fn.calls = calls;
  return fn;
}

async function withServer(handler, run) {
  const server = http.createServer(handler).listen(0);
  await new Promise((r) => server.once('listening', r));
  try {
    await run(`http://localhost:${server.address().port}`);
  } finally {
    server.close();
  }
}

const json = async (url) => {
  const res = await fetch(url);
  return { status: res.status, body: await res.json() };
};

test('youtube: returns items, adds the key upstream, never leaks it', async () => {
  const f = fakeFetch();
  await withServer(createProxy({ fetch: f, env }), async (base) => {
    const { status, body } = await json(`${base}/?provider=youtube&q=gentle+yoga&maxResults=3`);
    assert.equal(status, 200);
    assert.equal(body.items.length, 3);
    assert.ok(body.items[0].snippet.title);
    assert.ok(f.calls[0].href.includes(`key=${SECRET}`));
    assert.ok(f.calls[0].href.includes('q=gentle+yoga'));
    assert.ok(!JSON.stringify(body).includes(SECRET));
  });
});

test('unknown providers and methods are rejected', async () => {
  await withServer(createProxy({ fetch: fakeFetch(), env }), async (base) => {
    for (const p of ['nope', '__proto__', 'constructor', '']) {
      assert.equal((await json(`${base}/?provider=${p}`)).status, 400, p);
    }
    const post = await fetch(`${base}/?provider=youtube&q=x`, { method: 'POST' });
    assert.equal(post.status, 405);
  });
});

test('params outside the allowlist are dropped', async () => {
  const f = fakeFetch();
  await withServer(createProxy({ fetch: f, env }), async (base) => {
    await json(`${base}/?provider=youtube&q=yoga&key=attacker&part=contentDetails&url=http://evil.example`);
    const upstream = f.calls[0].href;
    assert.ok(!upstream.includes('attacker') && !upstream.includes('evil') && !upstream.includes('contentDetails'));
  });
});

test('a missing server key gives a clear error', async () => {
  await withServer(createProxy({ fetch: fakeFetch(), env: {} }), async (base) => {
    const { status, body } = await json(`${base}/?provider=youtube&q=yoga`);
    assert.equal(status, 500);
    assert.match(body.error, /YT_DATA_KW/);
  });
});

test('identical requests are cached', async () => {
  const f = fakeFetch();
  await withServer(createProxy({ fetch: f, env }), async (base) => {
    await json(`${base}/?provider=youtube&q=yoga`);
    await json(`${base}/?provider=youtube&q=yoga`);
    assert.equal(f.calls.length, 1);
    await json(`${base}/?provider=youtube&q=pilates`);
    assert.equal(f.calls.length, 2);
  });
});

test('requests over the rate limit get 429', async () => {
  await withServer(createProxy({ fetch: fakeFetch(), env, limit: 2 }), async (base) => {
    const statuses = [];
    for (let i = 0; i < 3; i++) statuses.push((await json(`${base}/?provider=youtube&q=q${i}`)).status);
    assert.deepEqual(statuses, [200, 200, 429]);
  });
});

test('upstream quota errors become 503 without upstream details', async () => {
  const f = fakeFetch({ 'googleapis.com': () => new Response('{"error":"quota key=abc"}', { status: 403 }) });
  await withServer(createProxy({ fetch: f, env }), async (base) => {
    const { status, body } = await json(`${base}/?provider=youtube&q=yoga`);
    assert.equal(status, 503);
    assert.match(body.error, /quota/);
    assert.ok(!JSON.stringify(body).includes('abc'));
  });
});

test('openweather: adds local_time and city meta; transform runs on the items', async () => {
  await withServer(createProxy({ fetch: fakeFetch(), env }), async (base) => {
    const { status, body } = await json(`${base}/?provider=openweather&q=Bangalore`);
    assert.equal(status, 200);
    assert.equal(body.items.length, 40);
    assert.equal(body.meta.city, 'Bengaluru');
    assert.match(body.items[0].local_time, /\d{1,2}:\d{2}\s?(am|pm)/i);
    const best = applyTransform(body.items, {
      sort: { path: 'clouds.all', dir: 'asc' },
      limit: 1,
    });
    assert.equal(best.length, 1);
  });
});

test('openweather: needs a city or coordinates', async () => {
  await withServer(createProxy({ fetch: fakeFetch(), env }), async (base) => {
    assert.equal((await json(`${base}/?provider=openweather`)).status, 400);
    assert.equal((await json(`${base}/?provider=openweather&lat=abc&lon=1`)).status, 400);
  });
});

test('places: geocodes, queries Overpass, returns distances, sends a User-Agent', async () => {
  const f = fakeFetch();
  await withServer(createProxy({ fetch: f, env }), async (base) => {
    const { status, body } = await json(`${base}/?provider=places&city=Bangalore&tag=leisure=park&radius_m=3000`);
    assert.equal(status, 200);
    // 8 sample elements; one way's centre lies just outside the radius and is dropped.
    assert.equal(body.items.length, 7);
    assert.ok(body.items.every((i) => i.name && Number.isInteger(i.distance_m) && i.distance_m <= 3000 && /^(node|way|relation)\/\d+$/.test(i.osm)));
    assert.ok(f.calls.every((c) => c.init.headers?.['user-agent']));
    assert.match(String(f.calls[1].init.body), /around%3A3000|around:3000/);
  });
});

test('places: rejects tags that could alter the Overpass query', async () => {
  const f = fakeFetch();
  await withServer(createProxy({ fetch: f, env }), async (base) => {
    for (const tag of ['leisure=park"];out;', 'leisure', 'a=b=c', '=park']) {
      const res = await json(`${base}/?provider=places&city=Bangalore&tag=${encodeURIComponent(tag)}`);
      assert.equal(res.status, 400, tag);
    }
    assert.equal(f.calls.length, 0);
  });
});

test('places: falls back to a Nominatim search when Overpass is down', async () => {
  const f = fakeFetch({
    'overpass-api.de': () => new Response('busy', { status: 502 }),
    'bounded=1': () => new Response(JSON.stringify(fixture('nominatim-places')), { status: 200 }),
  });
  await withServer(createProxy({ fetch: f, env }), async (base) => {
    const { status, body } = await json(`${base}/?provider=places&city=Bangalore&tag=leisure=park&radius_m=2000`);
    assert.equal(status, 200);
    // 8 sample rows: one is unnamed and two fall in the box corners beyond the radius.
    assert.equal(body.items.length, 5);
    assert.ok(body.items.every((i) => i.name && i.distance_m <= 2000));
    assert.ok(f.calls.some((c) => c.href.includes('bounded=1')));
  });
});

test('places: reports busy when both Overpass and the fallback fail', async () => {
  const f = fakeFetch({
    'overpass-api.de': () => new Response('busy', { status: 502 }),
    'bounded=1': () => new Response('busy', { status: 502 }),
  });
  await withServer(createProxy({ fetch: f, env }), async (base) => {
    const { status, body } = await json(`${base}/?provider=places&city=Bangalore&tag=amenity=bar`);
    assert.equal(status, 503);
    assert.match(body.error, /busy/);
  });
});

test('places: unknown city is a 404', async () => {
  const f = fakeFetch({ nominatim: () => new Response('[]', { status: 200 }) });
  await withServer(createProxy({ fetch: f, env }), async (base) => {
    const { status } = await json(`${base}/?provider=places&city=Zzzzzz&tag=leisure=park`);
    assert.equal(status, 404);
  });
});

test('/api/providers lists each provider\'s params, required params, either-or groups and its credit line only', async () => {
  await withServer(providersEndpoint, async (base) => {
    const { body } = await json(base);
    assert.deepEqual(body, providerSchema());
    for (const id of ['openweather', 'places', 'youtube']) assert.ok(id in body, id);
    assert.deepEqual(Object.keys(body).sort(), Object.keys(providerSchema()).sort());
    const { attribution, ...youtube } = body.youtube;
    assert.deepEqual(youtube, { params: ['q', 'maxResults'], required: ['q'], oneOf: [] });
    assert.deepEqual(Object.keys(attribution).sort(), ['text', 'url']);
    assert.deepEqual(body.places.required, ['city', 'tag']);
    assert.deepEqual(body.openweather.oneOf, [['q'], ['lat', 'lon']]);
    // No address and no key name leaves this endpoint, except a provider's public credit link, which has no query string for a key to hide in.
    const bare = Object.values(body).map(({ attribution: a, ...rest }) => ({ rest, a }));
    for (const { rest, a } of bare) {
      assert.ok(!JSON.stringify(rest).match(/https?:|KW/));
      assert.match(a.url, /^https:\/\/[^?#\s]+$/);
    }
  });
});
