import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../core/builtins.js';
import { providerParams } from '../api/_providers/index.js';
import { openSaved } from '../core/admin/runner.js';
import { createStore } from '../core/admin/store.js';
import { blankConfig, setIn } from '../core/admin/model.js';

const providers = providerParams();
function storage() {
  const data = new Map();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) };
}

test('opens a saved app with its matrix', () => {
  const store = createStore(storage());
  const config = { ...blankConfig(), id: 'star', data_source: { type: 'local_matrix', file: 'matrix.json' } };
  const matrix = { parts: [{ id: 'a', text: 'Hi' }] };
  store.save(config, matrix, { providers });
  const r = openSaved(store, 'star', providers);
  assert.equal(r.ok, true);
  assert.deepEqual(r.matrix, matrix);
  assert.equal(r.config.id, 'star');
});

test('unknown, missing, and prototype-like ids give plain messages', () => {
  const store = createStore(storage());
  assert.match(openSaved(store, 'nope', providers).message, /No saved app named "nope"/);
  assert.match(openSaved(store, null, providers).message, /No app was chosen/);
  assert.match(openSaved(store, '', providers).message, /No app was chosen/);
  assert.match(openSaved(store, 'constructor', providers).message, /No saved app/);
});

test('a saved app that no longer validates is refused with the reason', () => {
  const s = storage();
  const store = createStore(s);
  store.save({ ...blankConfig(), id: 'old' }, undefined, { providers });
  // Simulate a provider that has since been removed.
  const r = openSaved(store, 'old', { openweather: ['q'] });
  assert.equal(r.ok, false);
  assert.match(r.message, /no longer passes validation.*\$\.data_source\.provider/);
});
