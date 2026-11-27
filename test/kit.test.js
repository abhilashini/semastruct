import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { callLine, placeholders, renderCall } from '../core/admin/call.js';
import { defineProvider, kitProblems } from '../api/_lib/kit.js';
import { providerParams, providers } from '../api/_providers/index.js';
import { fixtureFetch } from '../scripts/lib/fixture-fetch.js';
import { buildSamples } from '../scripts/lib/samples.js';
import { fill, get } from '../core/template.js';

const SECRET = 'real-key-value-123';
const env = { YT_DATA_KW: SECRET, OW_DATA_KW: SECRET };

// ---------- the shape check ----------
const minimal = () => ({
  id: 'demo', label: 'Demo', keyEnv: null, quota: 'Free.', run: async () => ({ items: [], meta: {} }),
  params: [{ name: 'q', type: 'text', required: true, help: 'Search text.' }],
  calls: [{ label: 'Search', method: 'GET', url: 'https://api.example.com/search', query: { q: '{{q}}' } }],
  resultFields: [{ label: 'Title', kind: 'text', path: 'title' }],
  sample: { items: [{ title: 'x' }], meta: {} },
});

test('a minimal kit is sound and gets allowedParams and help derived', () => {
  assert.deepEqual(kitProblems(minimal()), []);
  const p = defineProvider(minimal());
  assert.deepEqual(p.allowedParams, ['q']);
  assert.deepEqual(p.help, { q: 'Search text.' });
  assert.equal(Object.isFrozen(p), true);
});

test('each kind of mistake is reported in plain words', () => {
  const broken = (patch) => kitProblems({ ...minimal(), ...patch });
  const mention = (patch, re) => assert.match(broken(patch).join('\n'), re, JSON.stringify(patch).slice(0, 60));
  mention({ id: '' }, /id is required/);
  mention({ keyEnv: 'lowercase' }, /keyEnv/);
  mention({ run: null }, /run must be a function/);
  mention({ params: [] }, /params must be a non-empty list/);
  mention({ params: [{ name: 'q', type: 'text', required: true, help: 'a' }, { name: 'q', type: 'text', required: false, help: 'b' }] }, /duplicate name/);
  mention({ params: [{ name: 'q', type: 'blob', required: true, help: 'a' }] }, /type must be/);
  mention({ params: [{ name: 'q', type: 'text', help: 'a' }] }, /required must be true or false/);
  mention({ params: [{ name: 'q', type: 'text', required: true, help: '' }] }, /help is required/);
  mention({ params: [{ name: 'n', type: 'number', required: false, min: 5, max: 1, help: 'a' }] }, /min must be below max/);
  mention({ params: [{ name: 'n', type: 'number', required: false, min: 1, max: 5, default: 9, help: 'a' }] }, /default is outside/);
  mention({ params: [{ name: 'e', type: 'enum', required: false, help: 'a', values: [] }] }, /needs values/);
  mention({ params: [{ name: 'e', type: 'enum', required: false, help: 'a', values: [{ value: 'a', label: 'A' }, { value: 'a', label: 'B' }] }] }, /duplicate value/);
  mention({ params: [{ name: 'e', type: 'enum', required: false, help: 'a', values: [{ value: 'a', label: 'A' }], default: 'z' }] }, /default is not in values/);
  mention({ params: [{ name: 'e', type: 'enum', required: false, help: 'a', allowCustom: true, pattern: '(', values: [{ value: 'a', label: 'A' }] }] }, /valid pattern/);
  mention({ oneOf: [['nope']] }, /not a param/);
  mention({ oneOf: [['q']] }, /already required/);
  mention({ calls: [] }, /calls must be a non-empty list/);
  mention({ calls: [{ label: 'x', method: 'PUT', url: 'https://a.example/x' }] }, /GET or POST/);
  mention({ calls: [{ label: 'x', method: 'GET', url: 'http://a.example/x' }] }, /https/);
  mention({ calls: [{ label: 'x', method: 'GET', url: 'https://a.example/x', query: { z: '{{missing}}' } }] }, /{{missing}}.*not a param/);
  mention({ calls: [{ label: 'x', method: 'GET', url: 'https://a.example/x', query: { z: '{{prev.lat}}' } }] }, /first call has no previous call/);
  mention({ calls: [{ label: 'x', method: 'GET', url: 'https://a.example/x', query: { k: '{{key}}' } }] }, /no keyEnv/);
  mention({ resultFields: [{ label: 'T', kind: 'text' }] }, /exactly one of path or template/);
  mention({ resultFields: [{ label: 'T', kind: 'text', path: 'a', template: 'b' }] }, /exactly one of path or template/);
  mention({ resultFields: [{ label: 'T', kind: 'video', path: 'a' }] }, /kind must be/);
  mention({ sample: { items: 'no', meta: {} } }, /sample must be/);
});

test('defineProvider fails loudly and names the provider', () => {
  assert.throws(() => defineProvider({ ...minimal(), id: 'oops', params: [] }), /Provider "oops" has an invalid kit[\s\S]*params must be a non-empty list/);
});

// ---------- the three real kits ----------
test('the kits keep exactly the params the providers always accepted', () => {
  const original = { youtube: ['q', 'maxResults'], openweather: ['q', 'lat', 'lon', 'units'], places: ['city', 'tag', 'radius_m'] };
  for (const [id, names] of Object.entries(original)) assert.deepEqual(providerParams()[id], names, id); // a provider added later does not change these
});

test('required flags and either-or groups say what each API needs', () => {
  const required = (id) => providers[id].params.filter((p) => p.required).map((p) => p.name);
  assert.deepEqual(required('youtube'), ['q']);
  assert.deepEqual(required('places'), ['city', 'tag']);
  assert.deepEqual(required('openweather'), []);
  assert.deepEqual(providers.openweather.oneOf, [['q'], ['lat', 'lon']]);
});

test('a param with a list of values offers them, and open lists allow custom values', () => {
  const tag = providers.places.params.find((p) => p.name === 'tag');
  assert.ok(tag.values.length >= 10);
  assert.equal(tag.allowCustom, true);
  assert.ok(tag.values.every((v) => new RegExp(tag.pattern).test(v.value)), 'every preset passes the pattern the provider enforces');
  assert.ok(!providers.openweather.params.find((p) => p.name === 'units').allowCustom);
});

test('every result field resolves in the sample, so the preview has something to show', () => {
  for (const [id, p] of Object.entries(providers)) {
    assert.ok(p.sample.items.length >= 3, `${id} sample has items`);
    for (const f of p.resultFields) {
      const value = (item) => (f.template ? fill(f.template, item) : get(item, f.path));
      const found = p.sample.items.filter((item) => { const v = value(item); return v !== undefined && v !== '' && !(typeof v === 'string' && /\{\{|undefined/.test(v)); });
      assert.ok(found.length > 0, `${id}: "${f.label}" never resolves in the sample`);
    }
  }
});

test('committed samples are what the real providers return today (run `npm run samples` if this fails)', async () => {
  const fresh = JSON.parse(JSON.stringify(await buildSamples()));
  for (const [id, p] of Object.entries(providers)) if (id in fresh) assert.deepEqual(p.sample, fresh[id], `${id} sample is out of date`); // a provider with no saved upstream response ships a sample saved by hand
});

// ---------- Property 5: described calls match real calls ----------
const redactedKey = '‹set on server›';
const defaultsOf = (p) => Object.fromEntries(p.params.filter((x) => x.default !== undefined).map((x) => [x.name, x.default]));
const queryOf = (href) => Object.fromEntries(new URL(href).searchParams);
const baseOf = (href) => { const u = new URL(href); return `${u.origin}${u.pathname}`; };
/** The kit's description, with the key put back so it can be compared with what was sent. */
const described = (provider, values, prev) => provider.calls.map((c) => renderCall(c, values, { defaults: defaultsOf(provider), key: SECRET, prev }));

test('Property 5 (youtube): the described call is the call that is sent', async () => {
  const values = { q: 'gentle 20 minute workout', maxResults: '6' };
  const f = fixtureFetch();
  await providers.youtube.run(values, { env, fetch: f });
  const [real] = f.calls;
  const [call] = described(providers.youtube, values);
  assert.deepEqual([real.method, baseOf(real.href), queryOf(real.href)], [call.method, call.url, call.query]);
});

test('Property 5 (youtube): the default for maxResults is shown when none is given', async () => {
  const f = fixtureFetch();
  await providers.youtube.run({ q: 'yoga' }, { env, fetch: f });
  assert.deepEqual(queryOf(f.calls[0].href), described(providers.youtube, { q: 'yoga' })[0].query);
  assert.equal(queryOf(f.calls[0].href).maxResults, '6');
});

test('Property 5 (openweather): by city, by coordinates, and with imperial units', async () => {
  for (const values of [{ q: 'Bangalore' }, { lat: '12.97', lon: '77.59' }, { q: 'Pune', units: 'imperial' }]) {
    const f = fixtureFetch();
    await providers.openweather.run(values, { env, fetch: f });
    const [call] = described(providers.openweather, values);
    assert.deepEqual([f.calls[0].method, baseOf(f.calls[0].href), queryOf(f.calls[0].href)], [call.method, call.url, call.query], JSON.stringify(values));
  }
});

test('Property 5 (places): both calls, with the first call feeding the second', async () => {
  const values = { city: 'Zorbaville', tag: 'leisure=park', radius_m: '3000' };
  const f = fixtureFetch();
  await providers.places.run(values, { env, fetch: f });
  const geocode = JSON.parse(readFileSync(new URL('./fixtures/nominatim-search.json', import.meta.url), 'utf8'))[0];
  const [first, second] = described(providers.places, values, { lat: Number(geocode.lat), lon: Number(geocode.lon) });
  const [realFirst, realSecond] = f.calls;
  assert.equal(f.calls.length, 2);
  assert.deepEqual([realFirst.method, baseOf(realFirst.href), queryOf(realFirst.href)], [first.method, first.url, first.query]);
  assert.deepEqual([realSecond.method, realSecond.href, Object.fromEntries(new URLSearchParams(realSecond.body))], [second.method, second.url, second.form]);
});

test('the description never holds the key, and an unbound required param shows up as left out', () => {
  const [call] = providers.youtube.calls.map((c) => renderCall(c, { q: 'yoga' }, { key: redactedKey }));
  assert.equal(call.query.key, redactedKey);
  assert.ok(!JSON.stringify(call).includes(SECRET));
  const empty = renderCall(providers.youtube.calls[0], {}, { defaults: defaultsOf(providers.youtube), key: redactedKey });
  assert.deepEqual(empty.omitted, ['q']);
  assert.ok(!('q' in empty.query));
});

// ---------- the call renderer ----------
test('renderCall fills params, defaults, key, and the previous call; it leaves out what has no value', () => {
  const call = { label: 'x', method: 'GET', url: 'https://a.example/s', query: { a: '{{a}}', b: '{{b}}', k: '{{key}}', lit: 'fixed', p: '{{prev.id}}' } };
  const r = renderCall(call, { a: '1' }, { defaults: { b: 'dflt' }, key: 'KEY', prev: { id: 7 } });
  assert.deepEqual(r.query, { a: '1', b: 'dflt', k: 'KEY', lit: 'fixed', p: '7' });
  assert.deepEqual(renderCall(call, {}).omitted, ['a', 'b']);
  assert.equal(renderCall(call, { a: 1 }, { defaults: { b: 2 } }).query.p, '‹id from the previous call›');
});

test('renderCall splits key=value, and leaves the entry out when there is no "="', () => {
  const call = { label: 'x', method: 'POST', url: 'https://a.example/s', form: { data: '["{{tag|key}}"="{{tag|value}}"]' } };
  assert.equal(renderCall(call, { tag: 'leisure=park' }).form.data, '["leisure"="park"]');
  assert.deepEqual(renderCall(call, { tag: 'nonsense' }).form, {});
  assert.deepEqual(placeholders('{{a}} and {{ b.c }} and {{d|key}}'), ['a', 'b.c', 'd']);
});

test('callLine reads like the request', () => {
  const r = renderCall({ label: 'x', method: 'GET', url: 'https://a.example/s', query: { q: '{{q}}', n: '{{n}}' } }, { q: 'a b', n: 3 });
  assert.equal(callLine(r), 'GET https://a.example/s?q=a b&n=3');
});
