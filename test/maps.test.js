import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../core/builtins.js';
import { rank } from '../core/admin/search.js';
import { checkMapsTo, choicesFor, paramsByQuestion, questionFromParam, usedValues } from '../core/admin/maps.js';
import { blankConfig, addQuestion, uniqueId } from '../core/admin/model.js';
import { providerInfo } from '../api/_providers/index.js';
import { validateConfig, providerNames } from '../core/validate.js';
import { providerSchema } from '../api/_providers/index.js';
const PBT_SEED = Number(process.env.PBT_SEED ?? 7);
function rng(seed) { let a = seed >>> 0; return (n) => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n); }; }
const kits = JSON.parse(JSON.stringify(providerInfo({})));
const list = [{ value: 'amenity=cafe', label: 'Cafe' }, { value: 'amenity=ice_cream', label: 'Ice cream' }, { value: 'leisure=park', label: 'Park' }, { value: 'tourism=museum', label: 'Museum' }];
test('rank: exact, then prefix, then word start, then contains', () => {
  const c = [{ value: 'x1', label: 'Big cafe' }, { value: 'x2', label: 'Decafe' }, { value: 'x3', label: 'Cafe' }, { value: 'x4', label: 'Cafeteria' }];
  assert.deepEqual(rank('cafe', c).map((r) => r.value), ['x3', 'x4', 'x1', 'x2']);
});
test('rank: matches the value too, ignores case, empty keeps all, no match is empty', () => {
  assert.deepEqual(rank('IS=', list), []);
  assert.deepEqual(rank('tourism', list).map((r) => r.label), ['Museum']);
  assert.equal(rank('  ', list).length, 4);
  assert.deepEqual(rank('zzz', list), []);
});
test('rank never invents or duplicates choices (random queries)', () => {
  const next = rng(PBT_SEED);
  for (let i = 0; i < 200; i++) {
    const q = Array.from({ length: next(4) }, () => 'acemiprt= '[next(10)]).join('');
    const out = rank(q, list);
    assert.ok(out.every((c) => list.includes(c)), `PBT_SEED=${PBT_SEED} query "${q}"`);
    assert.equal(new Set(out).size, out.length);
  }
});
test('checkMapsTo: listed values, custom values with a pattern, numbers in range', () => {
  const tag = kits.places.inputs.find((p) => p.name === 'tag');
  assert.equal(checkMapsTo(tag, 'leisure=park'), '');
  assert.equal(checkMapsTo(tag, 'shop=bakery'), '');
  assert.match(checkMapsTo(tag, 'Bakery!'), /Not a valid tag/);
  const strict = { name: 'units', type: 'enum', values: [{ value: 'metric', label: 'Metric' }] };
  assert.match(checkMapsTo(strict, 'kelvin'), /only accepts/);
  const n = kits.youtube.inputs.find((p) => p.name === 'maxResults');
  assert.equal(checkMapsTo(n, '6'), '');
  assert.match(checkMapsTo(n, '13'), /at most 12/);
  assert.match(checkMapsTo(n, '0'), /at least 1/);
  assert.match(checkMapsTo(n, 'many'), /must be a number/);
  assert.equal(checkMapsTo(n, ''), '');
});
test('paramsByQuestion: only a question that fills a param on its own', () => {
  const config = { ...blankConfig(), data_source: { type: 'api', provider: 'places', params: { tag: '{{vibe}}', city: '{{where}} city' } } };
  const found = paramsByQuestion(config, kits.places);
  assert.deepEqual(Object.keys(found), ['vibe']);
  assert.equal(found.vibe.name, 'tag');
  assert.deepEqual(paramsByQuestion({ data_source: { type: 'local_matrix' } }, kits.places), {});
});
test('usedValues counts the label when there is no maps_to, and skips the option being edited', () => {
  const used = usedValues([{ label: 'A', maps_to: 'a1' }, { label: 'B' }, { label: 'C', maps_to: 'c1' }], 2);
  assert.deepEqual([...used].sort(), ['B', 'a1']);
});
test('choicesFor adds a custom current value once', () => {
  const tag = kits.places.inputs.find((p) => p.name === 'tag');
  assert.equal(choicesFor(tag, 'shop=bakery')[0].value, 'shop=bakery');
  assert.equal(choicesFor(tag, 'leisure=park').length, tag.values.length);
});
test('a question made from any param of any kit is a valid question that satisfies the param', () => {
  for (const [provider, kit] of Object.entries(kits)) {
    for (const p of kit.inputs) {
      const q = questionFromParam(p);
      let config = { ...blankConfig(), data_source: { type: 'api', provider, params: {} } };
      config = addQuestion(config, { id: p.name, ...q });
      const id = config.questions.at(-1).id;
      config.data_source.params = { [p.name]: `{{${id}}}` };
      const issues = validateConfig(config, { providers: providerSchema() }).filter((i) => i.path.startsWith('$.questions'));
      assert.deepEqual(issues, [], `${provider}.${p.name}`);
      for (const o of q.options ?? []) assert.equal(checkMapsTo(p, o.maps_to), '', `${provider}.${p.name} option ${o.label}`);
    }
  }
});
test('questionFromParam picks the type from the param', () => {
  assert.equal(questionFromParam(kits.places.inputs.find((p) => p.name === 'tag')).type, 'single');
  assert.equal(questionFromParam(kits.youtube.inputs.find((p) => p.name === 'maxResults')).type, 'slider');
  assert.equal(questionFromParam(kits.youtube.inputs.find((p) => p.name === 'q')).type, 'text');
  assert.equal(uniqueId({ questions: [{ id: 'tag' }] }, 'tag'), 'tag2');
});
