import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../core/builtins.js';
import { sampleResults } from '../core/admin/sample-results.js';
import { providerInfo } from '../api/_providers/index.js';
import { blankConfig } from '../core/admin/model.js';

const info = JSON.parse(JSON.stringify(providerInfo({})));
const youtube = () => blankConfig();
const places = (extra = {}) => ({
  ...blankConfig(),
  questions: [{ id: 'city', type: 'text', label: 'City' }, { id: 'vibe', type: 'single', label: 'Vibe', options: [{ label: 'Calm', maps_to: 'leisure=park' }] }],
  data_source: { type: 'api', provider: 'places', params: { city: '{{city}}', tag: '{{vibe}}' } },
  results: { layout: 'list', fields: { title: 'name', subtitle: '{{distance_m}} m away' } },
  ...extra,
});

test('an API app shows the provider\'s saved sample, labelled as such', () => {
  const r = sampleResults(youtube(), undefined, info);
  assert.equal(r.items.length, info.youtube.sample.items.length);
  assert.match(r.note, /Sample data, not a live search\./);
  assert.match(r.note, /Run live/);
});

test('it never calls an API (no fetch is even available to it)', () => {
  const real = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('the sample must not fetch'); };
  try { assert.ok(sampleResults(places(), undefined, info)); } finally { globalThis.fetch = real; }
});

test('the app\'s own transform is applied to the sample: sort, limit', () => {
  const config = places({ transform: { sort: { path: 'distance_m', dir: 'asc' }, limit: 3 } });
  const r = sampleResults(config, undefined, info);
  assert.equal(r.items.length, 3);
  const d = r.items.map((i) => i.distance_m);
  assert.deepEqual(d, [...d].sort((a, b) => a - b));
  assert.equal(r.items[0].distance_m, Math.min(...info.places.sample.items.map((i) => i.distance_m)));
  assert.match(r.note, /refine settings were applied \(3 of 7 sample items\)/);
});

test('a filter that uses an answer is filled from the default answers', () => {
  const config = places({
    questions: [{ id: 'far', type: 'single', label: 'Far', options: [{ label: 'Close', maps_to: 800 }] }],
    transform: { filter: [{ path: 'distance_m', op: '<', value: '{{far}}' }] },
  });
  const r = sampleResults(config, undefined, info);
  assert.ok(r.items.length > 0 && r.items.every((i) => i.distance_m < 800));
});

test('a filter that removes everything says so, and gives an empty list', () => {
  const r = sampleResults(places({ transform: { filter: [{ path: 'distance_m', op: '<', value: 1 }] } }), undefined, info);
  assert.deepEqual(r.items, []);
  assert.match(r.note, /removes every item in the sample/);
  assert.match(r.note, /live search may still find results/);
});

test('a matrix app shows its output for the default answers', () => {
  const config = { ...blankConfig(), questions: [{ id: 'name', type: 'text', label: 'Name' }], data_source: { type: 'local_matrix', file: 'matrix.json' } };
  const r = sampleResults(config, { parts: [{ id: 'a', text: 'Hello {{name}}.' }] }, info);
  assert.equal(r.items[0].text, 'Hello <name>.');
  assert.match(r.note, /default answers/);
  assert.equal(sampleResults(config, undefined, info), null);
});

test('no kit, no sample, or a broken transform: nothing to show, and no crash', () => {
  assert.equal(sampleResults(youtube(), undefined, {}), null);
  assert.equal(sampleResults(youtube(), undefined, undefined), null);
  assert.equal(sampleResults(youtube(), undefined, { youtube: { sample: { items: [] } } }), null);
  assert.equal(sampleResults({ ...youtube(), transform: { filter: [{ path: 'a', op: 'nope', value: 1 }] } }, undefined, info), null);
  assert.equal(sampleResults(null, undefined, info), null);
  assert.equal(sampleResults({ data_source: { type: 'api', provider: 'unknown', params: {} } }, undefined, info), null);
});
