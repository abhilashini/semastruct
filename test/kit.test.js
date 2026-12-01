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
  inputs: [{ name: 'q', label: 'Search text', type: 'text', required: true, help: 'Search text.' }],
  apiRequests: [{ label: 'Search', method: 'GET', url: 'https://api.example.com/search', query: { q: '{{q}}' } }],
  displayFields: [{ label: 'Title', kind: 'text', path: 'title' }],
  sample: { items: [{ title: 'x' }], meta: {} },
});

test('a minimal kit is sound and gets allowedInputs and help derived', () => {
  assert.deepEqual(kitProblems(minimal()), []);
  const p = defineProvider(minimal());
  assert.deepEqual(p.allowedInputs, ['q']);
  assert.deepEqual(p.help, { q: 'Search text.' });
  assert.equal(Object.isFrozen(p), true);
});

test('each kind of mistake is reported in plain words', () => {
  const broken = (patch) => kitProblems({ ...minimal(), ...patch });
  const mention = (patch, re) => assert.match(broken(patch).join('\n'), re, JSON.stringify(patch).slice(0, 60));
  mention({ id: '' }, /id is required/);
  mention({ keyEnv: 'lowercase' }, /keyEnv/);
  mention({ run: null }, /run must be a function/);
  mention({ inputs: [] }, /inputs must be a non-empty list/);
  mention({ inputs: [{ name: 'q', type: 'text', required: true, help: 'a' }, { name: 'q', type: 'text', required: false, help: 'b' }] }, /duplicate name/);
  mention({ inputs: [{ name: 'q', type: 'blob', required: true, help: 'a' }] }, /type must be/);
  mention({ inputs: [{ name: 'q', type: 'text', help: 'a' }] }, /required must be true or false/);
  mention({ inputs: [{ name: 'q', type: 'text', required: true, help: '' }] }, /help is required/);
  mention({ inputs: [{ name: 'n', type: 'number', required: false, min: 5, max: 1, help: 'a' }] }, /min must be below max/);
  mention({ inputs: [{ name: 'n', type: 'number', required: false, min: 1, max: 5, default: 9, help: 'a' }] }, /default is outside/);
  mention({ inputs: [{ name: 'e', type: 'enum', required: false, help: 'a', values: [] }] }, /needs values/);
  mention({ inputs: [{ name: 'e', type: 'enum', required: false, help: 'a', values: [{ value: 'a', label: 'A' }, { value: 'a', label: 'B' }] }] }, /duplicate value/);
  mention({ inputs: [{ name: 'e', type: 'enum', required: false, help: 'a', values: [{ value: 'a', label: 'A' }], default: 'z' }] }, /default is not in values/);
  mention({ inputs: [{ name: 'e', type: 'enum', required: false, help: 'a', allowCustom: true, pattern: '(', values: [{ value: 'a', label: 'A' }] }] }, /valid pattern/);
  mention({ oneOf: [['nope']] }, /not an input/);
  mention({ oneOf: [['q']] }, /already required/);
  mention({ apiRequests: [] }, /apiRequests must be a non-empty list/);
  mention({ apiRequests: [{ label: 'x', method: 'PUT', url: 'https://a.example/x' }] }, /GET or POST/);
  mention({ apiRequests: [{ label: 'x', method: 'GET', url: 'http://a.example/x' }] }, /https/);
  mention({ apiRequests: [{ label: 'x', method: 'GET', url: 'https://a.example/x', query: { z: '{{missing}}' } }] }, /{{missing}}.*not an input/);
  mention({ apiRequests: [{ label: 'x', method: 'GET', url: 'https://a.example/x', query: { z: '{{prev.lat}}' } }] }, /first request has no previous request/);
  mention({ apiRequests: [{ label: 'x', method: 'GET', url: 'https://a.example/x', query: { k: '{{key}}' } }] }, /no keyEnv/);
  mention({ displayFields: [{ label: 'T', kind: 'text' }] }, /exactly one of path or template/);
  mention({ displayFields: [{ label: 'T', kind: 'text', path: 'a', template: 'b' }] }, /exactly one of path or template/);
  mention({ displayFields: [{ label: 'T', kind: 'video', path: 'a' }] }, /kind must be/);
  mention({ sample: { items: 'no', meta: {} } }, /sample must be/);
});

test('defineProvider fails loudly and names the provider', () => {
  assert.throws(() => defineProvider({ ...minimal(), id: 'oops', inputs: [] }), /Provider "oops" is not valid[\s\S]*inputs must be a non-empty list/);
});

// ---------- the three real kits ----------
test('the kits keep exactly the params the providers always accepted', () => {
  const original = { youtube: ['q', 'maxResults'], openweather: ['q', 'lat', 'lon', 'units'], places: ['city', 'tag', 'radius_m'] };
  for (const [id, names] of Object.entries(original)) assert.deepEqual(providerParams()[id], names, id); // a provider added later does not change these
});

test('required flags and either-or groups say what each API needs', () => {
  const required = (id) => providers[id].inputs.filter((p) => p.required).map((p) => p.name);
  assert.deepEqual(required('youtube'), ['q']);
  assert.deepEqual(required('places'), ['city', 'tag']);
  assert.deepEqual(required('openweather'), []);
  assert.deepEqual(providers.openweather.oneOf, [['q'], ['lat', 'lon']]);
});

test('a param with a list of values offers them, and open lists allow custom values', () => {
  const tag = providers.places.inputs.find((p) => p.name === 'tag');
  assert.ok(tag.values.length >= 10);
  assert.equal(tag.allowCustom, true);
  assert.ok(tag.values.every((v) => new RegExp(tag.pattern).test(v.value)), 'every preset passes the pattern the provider enforces');
  assert.ok(!providers.openweather.inputs.find((p) => p.name === 'units').allowCustom);
});

test('every result field resolves in the sample, so the preview has something to show', () => {
  for (const [id, p] of Object.entries(providers)) {
    assert.ok(p.sample.items.length >= 3, `${id} sample has items`);
    for (const f of p.displayFields) {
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
const defaultsOf = (p) => Object.fromEntries(p.inputs.filter((x) => x.default !== undefined).map((x) => [x.name, x.default]));
const queryOf = (href) => Object.fromEntries(new URL(href).searchParams);
const baseOf = (href) => { const u = new URL(href); return `${u.origin}${u.pathname}`; };
/** The kit's description, with the key put back so it can be compared with what was sent. */
const described = (provider, values, prev) => provider.apiRequests.map((c) => renderCall(c, values, { defaults: defaultsOf(provider), key: SECRET, prev }));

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
  const [call] = providers.youtube.apiRequests.map((c) => renderCall(c, { q: 'yoga' }, { key: redactedKey }));
  assert.equal(call.query.key, redactedKey);
  assert.ok(!JSON.stringify(call).includes(SECRET));
  const empty = renderCall(providers.youtube.apiRequests[0], {}, { defaults: defaultsOf(providers.youtube), key: redactedKey });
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
// ---------- a provider with no code, and input checking done once for every provider ----------
import { checkInputs } from '../api/_lib/kit.js';
const plain = (patch = {}) => ({ ...minimal(), run: undefined, itemsPath: 'data.list', ...patch });
const answer = (body) => async () => new Response(JSON.stringify(body), { status: 200 });
test('with an itemsPath and one GET request, run is made for you: it sends that request and returns the list', async () => {
  const seen = [];
  const p = defineProvider(plain());
  const out = await p.run({ q: 'tea' }, { env: {}, fetch: async (u) => { seen.push(String(u)); return answer({ data: { list: [{ a: 1 }, { a: 2 }] } })(); } });
  assert.deepEqual(out.items, [{ a: 1 }, { a: 2 }]);
  assert.deepEqual(seen, ['https://api.example.com/search?q=tea']);
});
test('a made run returns an empty list when the API has none, and never invents one', async () => {
  const p = defineProvider(plain());
  for (const body of [{ data: { list: null } }, { data: {} }, {}, { data: { list: 'x' } }]) assert.deepEqual((await p.run({ q: 'x' }, { env: {}, fetch: answer(body) })).items, []);
});
test('a made run puts the key where the request says, and fails plainly when it is missing', async () => {
  const p = defineProvider(plain({ keyEnv: 'EX_KEY', apiRequests: [{ label: 'Search', method: 'GET', url: 'https://api.example.com/search', query: { q: '{{q}}', appid: '{{key}}' } }] }));
  const seen = [];
  await p.run({ q: 'x' }, { env: { EX_KEY: 'k1' }, fetch: async (u) => { seen.push(String(u)); return answer({})(); } });
  assert.match(seen[0], /appid=k1/);
  await assert.rejects(p.run({ q: 'x' }, { env: {}, fetch: answer({}) }), /missing EX_KEY/);
});
test('without run, the provider says what it still needs', () => {
  assert.match(kitProblems({ ...minimal(), run: undefined }).join('\n'), /give run, or give itemsPath/);
  assert.match(kitProblems(plain({ apiRequests: [{ label: 'a', method: 'POST', url: 'https://a.example/x' }] })).join('\n'), /one GET request/);
  assert.match(kitProblems(plain({ inputs: [{ name: 'q', type: 'text', required: true, help: 'x' }] })).join('\n'), /label is required/);
});
const spec = { inputs: [
  { name: 'kind', label: 'Kind of dish', type: 'enum', required: true, help: 'x', values: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] },
  { name: 'tag', label: 'Tag', type: 'enum', required: false, help: 'x', allowCustom: true, pattern: '^[a-z]+=[a-z]+$', values: [{ value: 'k=v', label: 'KV' }] },
  { name: 'n', label: 'How many', type: 'number', required: false, min: 1, max: 5, help: 'x' },
  { name: 'q', label: 'Search', type: 'text', required: false, help: 'x' },
] };
test('checkInputs: a required input is needed, a listed value is accepted, an unlisted one is refused in plain words', () => {
  assert.deepEqual(checkInputs(spec, { kind: 'a' }), { kind: 'a' });
  assert.throws(() => checkInputs(spec, {}), /"Kind of dish" is required/);
  assert.throws(() => checkInputs(spec, { kind: '' }), /"Kind of dish" is required/);
  assert.throws(() => checkInputs(spec, { kind: 'zzz' }), /"Kind of dish" must be one of the listed values/);
});
test('checkInputs: a typed value is accepted only when the list allows it and the pattern fits', () => {
  assert.equal(checkInputs(spec, { kind: 'a', tag: 'x=y' }).tag, 'x=y');
  assert.throws(() => checkInputs(spec, { kind: 'a', tag: 'X!' }), /"Tag"/);
});
test('checkInputs: a number must be a number, and is moved into its range', () => {
  assert.equal(checkInputs(spec, { kind: 'a', n: '3' }).n, '3');
  assert.equal(checkInputs(spec, { kind: 'a', n: '99' }).n, '5');
  assert.equal(checkInputs(spec, { kind: 'a', n: '-4' }).n, '1');
  assert.throws(() => checkInputs(spec, { kind: 'a', n: 'many' }), /"How many" must be a number/);
});
test('checkInputs: names it does not know are dropped, and an either-or group is enforced', () => {
  assert.deepEqual(checkInputs(spec, { kind: 'a', evil: 'x' }), { kind: 'a' });
  const either = { inputs: [{ name: 'q', label: 'City', type: 'text', required: false, help: 'x' }, { name: 'lat', label: 'Lat', type: 'number', required: false, help: 'x' }, { name: 'lon', label: 'Lon', type: 'number', required: false, help: 'x' }], oneOf: [['q'], ['lat', 'lon']] };
  assert.throws(() => checkInputs(either, {}), /Not enough/);
  assert.throws(() => checkInputs(either, { lat: '1' }), /Not enough/);
  assert.deepEqual(checkInputs(either, { lat: '1', lon: '2' }), { lat: '1', lon: '2' });
  assert.deepEqual(checkInputs(either, { q: 'Pune' }), { q: 'Pune' });
});
test('TheMealDB has no run of its own, yet refuses an unlisted category and asks the API for a listed one', async () => {
  const { providers: all } = await import('../api/_providers/index.js');
  const seen = [];
  const out = await all.mealdb.run(checkInputs(all.mealdb, { category: 'Seafood' }), { env: {}, fetch: async (u) => { seen.push(String(u)); return answer({ meals: [{ strMeal: 'x' }] })(); } });
  assert.deepEqual([seen, out.items.length], [['https://www.themealdb.com/api/json/v1/1/filter.php?c=Seafood'], 1]);
  assert.throws(() => checkInputs(all.mealdb, { category: 'Fish' }), /"Kind of dish"/);
});
