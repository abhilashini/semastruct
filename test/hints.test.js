import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupParams, paramHint, paramPlaceholder, refinePlaceholders, resultPlaceholders, templateExample } from '../core/admin/hints.js';
import { describeCalls } from '../core/admin/live-call.js';
import { callLine } from '../core/admin/call.js';
import { providerInfo } from '../api/_providers/index.js';
import { fill, get } from '../core/template.js';
import { blankConfig } from '../core/admin/model.js';

const info = JSON.parse(JSON.stringify(providerInfo({ YT_DATA_KW: 'x' })));
const adventure = () => ({
  ...blankConfig(),
  questions: [
    { id: 'city', type: 'text', label: 'Where?' },
    { id: 'vibe', type: 'single', label: 'Vibe', options: [{ label: 'Calm', maps_to: 'leisure=park' }, { label: 'Foodie', maps_to: 'amenity=cafe' }] },
    { id: 'time', type: 'single', label: 'Time', options: [{ label: 'Short', maps_to: 1500 }] },
  ],
  data_source: { type: 'api', provider: 'places', params: { city: '{{city}}', tag: '{{vibe}}', radius_m: '{{time}}' } },
});

// ---------- grouping ----------
test('params are grouped required first, then either-or groups, then the rest', () => {
  const names = (list) => list.map((p) => p.name);
  const places = groupParams(info.places);
  assert.deepEqual([names(places.required), places.groups, names(places.optional)], [['city', 'tag'], [], ['radius_m']]);
  const weather = groupParams(info.openweather);
  assert.deepEqual([names(weather.required), weather.groups.map(names), names(weather.optional)], [[], [['q'], ['lat', 'lon']], ['units']]);
  const youtube = groupParams(info.youtube);
  assert.deepEqual([names(youtube.required), names(youtube.optional)], [['q'], ['maxResults']]);
});

test('every param of every kit lands in exactly one place', () => {
  for (const [id, kit] of Object.entries(info)) {
    const g = groupParams(kit);
    const all = [...g.required, ...g.groups.flat(), ...g.optional].map((p) => p.name).sort();
    assert.deepEqual(all, kit.inputs.map((p) => p.name).sort(), id);
  }
});

test('grouping copes with no kit', () => {
  assert.deepEqual(groupParams(undefined), { required: [], groups: [], optional: [] });
});

// ---------- hints come from the provider and the questions, not from fixed text ----------
test('the template example uses this app\'s own questions', () => {
  assert.equal(templateExample(adventure()), '{{city}} {{vibe}}');
  assert.equal(templateExample({ questions: [{ id: 'only' }] }), '{{only}}');
  assert.equal(templateExample({ questions: [] }), '');
  assert.equal(templateExample({}), '');
  assert.equal(templateExample({ questions: [{ label: 'no id' }, null] }), '');
});

test('no hint mentions an example from another app', () => {
  const texts = [];
  for (const kit of Object.values(info)) for (const p of kit.inputs) texts.push(paramHint(p)); // the hints we write; a kit's own help text may say anything
  texts.push(templateExample(adventure()));
  for (const t of texts) assert.ok(!/recipe|diet|cuisine|workout/i.test(t), t);
});

test('placeholders for a param: a real value for lists and numbers, an answer for text', () => {
  const p = (name) => info.places.inputs.find((x) => x.name === name);
  assert.equal(paramPlaceholder(p('tag'), adventure()), 'leisure=park');
  assert.equal(paramPlaceholder(p('radius_m'), adventure()), '2000');
  assert.equal(paramPlaceholder(p('city'), adventure()), '{{city}}');
  assert.equal(paramPlaceholder(p('city'), { questions: [] }), '');
  assert.equal(paramPlaceholder({ type: 'number', min: 3 }, {}), '', 'a range is not an example value');
  assert.equal(paramPlaceholder({ type: 'number', min: 3, default: 5 }, {}), '5');
  assert.equal(paramPlaceholder(info.openweather.inputs.find((x) => x.name === 'lat'), {}), '');
});

test('the range and value hints say what a param takes', () => {
  const param = (id, name) => info[id].inputs.find((x) => x.name === name);
  assert.equal(paramHint(param('youtube', 'maxResults')), 'A number from 1 to 12 (default 6).');
  assert.ok(!/Pick one.*Pick one/s.test(`${param('places', 'tag').help} ${paramHint(param('places', 'tag'))}`), 'the tag text does not say "pick one" twice');
  assert.equal(paramHint(param('openweather', 'lat')), 'A number from -90 to 90.');
  assert.equal(paramHint(param('openweather', 'units')), 'Pick one: metric, imperial.');
  assert.match(paramHint(param('places', 'tag')), /^Pick one: leisure=park, leisure=garden, amenity=cafe, amenity=restaurant, amenity=ice_cream and 7 more\. You can also type your own\.$/);
  assert.equal(paramHint(param('youtube', 'q')), '');
  assert.equal(paramHint({ type: 'number', min: 5 }), 'A number, at least 5.');
  assert.equal(paramHint({ type: 'number', max: 5, default: 2 }), 'A number, at most 5 (default 2).');
});

test('result suggestions come from the provider and really resolve in its sample', () => {
  for (const [id, kit] of Object.entries(info)) {
    const s = resultPlaceholders(kit);
    assert.ok(s.title, `${id} has a title suggestion`);
    for (const [slot, value] of Object.entries(s)) {
      if (!value) continue;
      const found = kit.sample.items.some((item) => { const v = value.includes('{{') ? fill(value, item) : get(item, value); return v !== undefined && v !== '' && !/\{\{/.test(String(v)); });
      assert.ok(found, `${id}.${slot} "${value}" never resolves in the sample`);
    }
  }
  assert.equal(resultPlaceholders(info.youtube).title, 'snippet.title');
  assert.equal(resultPlaceholders(info.places).link, 'https://www.openstreetmap.org/{{osm}}');
  assert.deepEqual(resultPlaceholders(undefined), { title: '', subtitle: '', image: '', link: '', body: '' });
});

test('refine suggestions use a numeric result field and one of the app\'s answers', () => {
  assert.deepEqual(refinePlaceholders(info.places, adventure()), { path: 'distance_m', answer: '{{city}}' });
  assert.equal(refinePlaceholders(info.openweather, {}).path, 'clouds.all');
  assert.deepEqual(refinePlaceholders(undefined, {}), { path: '', answer: '' });
});

// ---------- the live call ----------
test('the adventure app\'s call, with example answers, in the order a person reads it', () => {
  const d = describeCalls(adventure(), info.places);
  assert.equal(d.calls.length, 2);
  assert.equal(callLine(d.calls[0]), 'GET https://nominatim.openstreetmap.org/search?q=<city>&format=jsonv2&limit=1');
  assert.equal(d.calls[1].method, 'POST');
  assert.equal(d.calls[1].form.data, '[out:json][timeout:20];nwr["leisure"="park"]["name"](around:1500,‹lat from the previous call›,‹lon from the previous call›);out center 40;');
  assert.deepEqual([d.unbound, d.groupMissing, d.keyState], [[], null, 'none']);
});

test('the key is shown as set or not set, and never as a value', () => {
  const yt = { ...blankConfig() };
  const set = describeCalls(yt, info.youtube);
  assert.equal(set.calls[0].query.key, '‹key: set on the server›');
  assert.equal(set.keyState, 'set');
  const missing = describeCalls(yt, providerInfo({}).youtube);
  assert.equal(missing.calls[0].query.key, '‹key: NOT SET on the server›');
  assert.equal(missing.keyState, 'missing');
  assert.ok(!JSON.stringify([set, missing]).includes('YT_DATA_KW=') && !/AIza/.test(JSON.stringify([set, missing])));
});

test('defaults are shown when a param is not connected, and required params left out are listed', () => {
  const config = { ...blankConfig(), data_source: { type: 'api', provider: 'youtube', params: {} } };
  const d = describeCalls(config, info.youtube);
  assert.equal(d.calls[0].query.maxResults, '6');
  assert.ok(!('q' in d.calls[0].query));
  assert.deepEqual([d.unbound, d.calls[0].omitted], [['q'], ['q']]);
});

test('an either-or provider reports the missing group, and is happy with either group', () => {
  const base = { ...blankConfig(), data_source: { type: 'api', provider: 'openweather', params: {} } };
  assert.deepEqual(describeCalls(base, info.openweather).groupMissing, [['q'], ['lat', 'lon']]);
  const byCity = describeCalls({ ...base, data_source: { ...base.data_source, params: { q: 'Pune' } } }, info.openweather);
  assert.equal(byCity.groupMissing, null);
  assert.deepEqual(Object.keys(byCity.calls[0].query), ['q', 'units', 'appid']);
  const byCoords = describeCalls({ ...base, data_source: { ...base.data_source, params: { lat: 12.9, lon: 77.6 } } }, info.openweather);
  assert.deepEqual([byCoords.groupMissing, Object.keys(byCoords.calls[0].query)], [null, ['lat', 'lon', 'units', 'appid']]);
});

test('a matrix app, a missing kit, and junk params give nothing or stay calm', () => {
  assert.equal(describeCalls({ data_source: { type: 'local_matrix', file: 'm.json' } }, info.places), null);
  assert.equal(describeCalls(blankConfig(), undefined), null);
  assert.equal(describeCalls(blankConfig(), { inputs: [], apiRequests: [] }), null);
  assert.doesNotThrow(() => describeCalls({ ...blankConfig(), data_source: { type: 'api', provider: 'youtube', params: null } }, info.youtube));
});

test('it follows the answers: the first option\'s value is what the example shows', () => {
  const config = adventure();
  config.questions[1].options = [{ label: 'Foodie', maps_to: 'amenity=cafe' }];
  assert.equal(describeCalls(config, info.places).calls[1].form.data.includes('nwr["amenity"="cafe"]'), true);
});
