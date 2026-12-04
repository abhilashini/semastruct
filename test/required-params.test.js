import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../core/builtins.js';
import { providerNames, validateConfig } from '../core/validate.js';
import { providerSchema, providers } from '../api/_providers/index.js';
import { blankConfig, setIn } from '../core/admin/model.js';

const schema = providerSchema();
const issues = (config) => validateConfig(config, { providers: schema });
const withParams = (provider, params) => ({ ...blankConfig(), data_source: { type: 'api', provider, params } });
const needs = (config) => issues(config).filter((i) => /is required|needs /.test(i.message));

test('a required param that is missing, blank, or empty is reported at its own path', () => {
  for (const params of [{}, { q: '' }, { q: '   ' }, { maxResults: 6 }]) {
    const r = needs(withParams('youtube', params));
    assert.deepEqual(r.map((i) => i.path), ['$.data_source.params.q'], JSON.stringify(params));
    assert.match(r[0].message, /"q" is required by youtube\. Connect it to a question or give it a fixed value\./);
  }
});

test('a template, a fixed text, or a number all count as bound', () => {
  for (const q of ['{{topic}}', 'yoga', 'a {{topic}} b']) assert.deepEqual(needs(withParams('youtube', { q })), [], q);
  assert.deepEqual(needs(withParams('places', { city: 'Pune', tag: 'amenity=cafe', radius_m: 0 })), []);
});

test('every required param of a provider is reported, not just the first', () => {
  assert.deepEqual(needs(withParams('places', {})).map((i) => i.path).sort(), ['$.data_source.params.city', '$.data_source.params.tag']);
});

test('an either-or group: a city OR a latitude with a longitude', () => {
  const ok = [{ q: 'Pune' }, { lat: 12.9, lon: 77.6 }, { q: '{{city}}', units: 'metric' }, { q: 'Pune', lat: 1, lon: 2 }];
  for (const params of ok) assert.deepEqual(needs(withParams('openweather', params)), [], JSON.stringify(params));
  for (const params of [{}, { lat: 12.9 }, { lon: 77.6 }, { units: 'metric' }, { q: '' }]) {
    const r = needs(withParams('openweather', params));
    assert.equal(r.length, 1, JSON.stringify(params));
    assert.equal(r[0].path, '$.data_source.params');
    assert.equal(r[0].message, 'openweather needs "q", or "lat" and "lon".');
  }
});

test('the old list form still works, and gives no required-param errors', () => {
  const old = { youtube: ['q', 'maxResults'] };
  const config = withParams('youtube', {});
  assert.deepEqual(validateConfig(config, { providers: old }), []);
  assert.deepEqual(providerNames(schema).youtube, ['q', 'maxResults']);
  assert.deepEqual(providerNames(old).youtube, ['q', 'maxResults']);
  assert.deepEqual(providerNames(undefined), {});
});

test('a local matrix app has no provider rules to meet', () => {
  const config = { ...blankConfig(), data_source: { type: 'local_matrix', file: 'matrix.json' } };
  assert.deepEqual(needs(config), []);
});

test('the sample API apps still validate under the stricter rules', async () => {
  const { readdirSync, readFileSync, existsSync } = await import('node:fs');
  const dir = new URL('./fixtures/apps/', import.meta.url);
  const apps = readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(new URL(`${d.name}/config.json`, dir)));
  assert.deepEqual(apps.map((d) => d.name).sort(), ['adventure', 'star', 'workout']);
  for (const d of apps) {
    const config = JSON.parse(readFileSync(new URL(`${d.name}/config.json`, dir), 'utf8'));
    if (config.data_source.type !== 'api') continue;
    assert.deepEqual(needs(config), [], d.name);
  }
});

// ---------- Property 2: the kit and the validator agree on which params exist ----------
test('Property 2: the validator accepts exactly the params a kit lists', () => {
  for (const [id, p] of Object.entries(providers)) {
    for (const { name } of p.inputs) {
      const r = issues(withParams(id, { [name]: 'x' })).filter((i) => i.path === `$.data_source.params.${name}`);
      assert.deepEqual(r.filter((i) => /not allowed/.test(i.message)), [], `${id}.${name} should be accepted`);
    }
    for (const stranger of ['key', 'url', 'appid', 'part', '__proto__', 'constructor']) {
      const r = issues(withParams(id, { [stranger]: 'x' }));
      assert.ok(r.some((i) => i.path === `$.data_source.params.${stranger}` && /not allowed/.test(i.message)), `${id}.${stranger} should be refused`);
    }
  }
});

// ---------- Property 3: a config that validates has what the provider needs ----------
test('Property 3: over every combination of params, "valid" means required params and one whole group are bound', () => {
  let checked = 0;
  for (const [id, p] of Object.entries(providers)) {
    const names = p.inputs.map((x) => x.name);
    for (let mask = 0; mask < 1 << names.length; mask++) {
      const bound = names.filter((_, i) => mask & (1 << i));
      const params = Object.fromEntries(bound.map((n) => [n, p.inputs.find((x) => x.name === n).type === 'number' ? 5 : '{{topic}}']));
      // what the kit says is needed, worked out separately from the validator
      const requiredOk = p.inputs.filter((x) => x.required).every((x) => bound.includes(x.name));
      const groupOk = !(p.oneOf?.length) || p.oneOf.some((g) => g.every((n) => bound.includes(n)));
      const valid = needs(withParams(id, params)).length === 0;
      assert.equal(valid, requiredOk && groupOk, `${id} with [${bound.join(', ')}]`);
      checked++;
    }
  }
  assert.equal(checked, Object.values(providers).reduce((n, p) => n + 2 ** p.inputs.length, 0)); // every combination of every provider's params
});

test('switching provider in the model leaves required params to bind, and the validator says which', async () => {
  const { setProvider } = await import('../core/admin/model.js');
  const switched = setProvider(blankConfig(), 'places', schema.places.params);
  assert.deepEqual(needs(switched).map((i) => i.path).sort(), ['$.data_source.params.city', '$.data_source.params.tag']);
  const fixed = setIn(setIn(switched, ['data_source', 'params', 'city'], '{{topic}}'), ['data_source', 'params', 'tag'], 'amenity=cafe');
  assert.deepEqual(needs(fixed), []);
});
