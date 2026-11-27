import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../core/admin/state.js';
import { loadRepoApp, loadRepoApps } from '../core/admin/repo.js';

test('state notifies subscribers with the change kind and can unsubscribe', () => {
  const state = createState({ config: { a: 1 }, from: null });
  const seen = [];
  const off = state.subscribe((s, kind) => seen.push([s.config.a, kind]));
  state.set({ config: { a: 2 }, from: null }, 'load');
  state.update((s) => ({ ...s, config: { a: s.config.a + 1 } }), 'text');
  state.update((s) => s);
  off();
  state.set({ config: { a: 9 }, from: null });
  assert.deepEqual(seen, [[2, 'load'], [3, 'text'], [3, 'structure']]);
  assert.equal(state.get().config.a, 9);
});

const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

test('loadRepoApps keeps only well-formed entries and never throws', async () => {
  const apps = await loadRepoApps(async () => json({ apps: [{ id: 'workout', title: 'W' }, { id: '../x', title: 'bad' }, { id: 'ok' }, null, { id: 'two', title: 'T' }] }));
  assert.deepEqual(apps.map((a) => a.id), ['workout', 'two']);
  assert.deepEqual(await loadRepoApps(async () => json({}, 404)), []);
  assert.deepEqual(await loadRepoApps(async () => { throw new Error('offline'); }), []);
  assert.deepEqual(await loadRepoApps(async () => json({ apps: 'nope' })), []);
});

test('loadRepoApp reads the config and, for a matrix app, its matrix file', async () => {
  const calls = [];
  const fetchFn = async (url) => {
    calls.push(url);
    if (url === '/apps/star/config.json') return json({ id: 'star', data_source: { type: 'local_matrix', file: 'sentences.json' } });
    if (url === '/apps/star/sentences.json') return json({ parts: [] });
    if (url === '/apps/workout/config.json') return json({ id: 'workout', data_source: { type: 'api' } });
    return json({}, 404);
  };
  assert.deepEqual(await loadRepoApp(fetchFn, 'star'), { config: { id: 'star', data_source: { type: 'local_matrix', file: 'sentences.json' } }, matrix: { parts: [] } });
  assert.equal((await loadRepoApp(fetchFn, 'workout')).matrix, undefined);
  assert.deepEqual(calls.filter((c) => c.includes('workout')), ['/apps/workout/config.json']);
  await assert.rejects(loadRepoApp(fetchFn, 'missing'), /Could not load/);
});

test('loadRepoApp refuses unsafe ids and unsafe matrix file names', async () => {
  const fetchFn = async () => json({ data_source: { type: 'local_matrix', file: '../../secret.json' } });
  for (const id of ['../x', 'a/b', '', 'A']) await assert.rejects(loadRepoApp(fetchFn, id), /valid app id/);
  await assert.rejects(loadRepoApp(fetchFn, 'evil'), /unsafe data file/);
});
