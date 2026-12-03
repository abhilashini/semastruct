import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../core/builtins.js';
import { providerParams } from '../api/_providers/index.js';
import { createStore } from '../core/admin/store.js';
import { blankConfig, setIn } from '../core/admin/model.js';

const providers = providerParams();
const opts = { providers };

function fakeStorage(limit = Infinity) {
  const data = new Map();
  return {
    data,
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem(k, v) { if ([...data.values()].join('').length + v.length > limit) throw new DOMException('full', 'QuotaExceededError'); data.set(k, v); },
    removeItem: (k) => data.delete(k),
  };
}
const app = (id, title) => ({ ...blankConfig(), id, title });
let tick = 0;
const clock = () => new Date(Date.UTC(2026, 10, 25, 12, 0, tick++)).toISOString();

test('save, list (newest first), get, and remove', () => {
  const store = createStore(fakeStorage(), { now: clock });
  assert.equal(store.save(app('one', 'First'), undefined, opts).ok, true);
  assert.equal(store.save(app('two', 'Second'), undefined, opts).ok, true);
  assert.deepEqual(store.list().map((a) => a.id), ['two', 'one']);
  assert.equal(store.get('one').config.title, 'First');
  assert.equal(store.save(app('one', 'First v2'), undefined, opts).ok, true);
  assert.deepEqual(store.list().map((a) => a.title), ['First v2', 'Second']);
  store.remove('two');
  assert.deepEqual(store.list().map((a) => a.id), ['one']);
  assert.equal(store.get('two'), undefined);
});

test('Property 2: invalid apps are refused and nothing is written', () => {
  const storage = fakeStorage();
  const store = createStore(storage);
  const bad = setIn(app('bad', 'Bad'), ['results', 'layout'], 'wall');
  const r = store.save(bad, undefined, opts);
  assert.equal(r.ok, false);
  assert.equal(r.issues[0].path, '$.results.layout');
  assert.equal(storage.data.size, 0);
});

test('ids like "constructor" are ordinary keys', () => {
  const store = createStore(fakeStorage());
  assert.equal(store.get('constructor'), undefined);
  assert.equal(store.get('__proto__'), undefined);
  assert.equal(store.save(app('constructor', 'Odd'), undefined, opts).ok, true);
  assert.equal(store.get('constructor').config.title, 'Odd');
  assert.deepEqual(store.list().map((a) => a.id), ['constructor']);
});

test('full or blocked storage returns a clear error and keeps working', () => {
  const store = createStore(fakeStorage(50));
  const r = store.save(app('big', 'Big'), undefined, opts);
  assert.equal(r.ok, false);
  assert.match(r.error, /full or blocked/);
  assert.equal(store.setDraft({ config: blankConfig() }).ok, false);
  const blocked = createStore({ getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } });
  assert.deepEqual(blocked.list(), []);
  assert.equal(blocked.save(app('x', 'X'), undefined, opts).ok, false);
  assert.doesNotThrow(() => blocked.clearDraft());
});

test('draft round trips, may be invalid, and can be cleared', () => {
  const store = createStore(fakeStorage());
  assert.equal(store.getDraft(), undefined);
  const draft = { config: { id: 'half done' }, from: 'workout' };
  assert.equal(store.setDraft(draft).ok, true);
  assert.deepEqual(store.getDraft(), draft);
  store.clearDraft();
  assert.equal(store.getDraft(), undefined);
});

test('corrupted storage reads as empty', () => {
  const storage = fakeStorage();
  storage.data.set('semastruct.library', '{ not json');
  storage.data.set('semastruct.draft', '[1,2]');
  const store = createStore(storage);
  assert.deepEqual(store.list(), []);
  assert.equal(store.getDraft(), undefined);
  assert.equal(store.save(app('ok', 'Ok'), undefined, opts).ok, true);
});

test('a local_matrix app is saved with its matrix', () => {
  const store = createStore(fakeStorage());
  const config = { ...blankConfig(), id: 'star', data_source: { type: 'local_matrix', file: 'matrix.json' } };
  const matrix = { parts: [{ id: 'a', text: 'Hi {{topic}}' }] };
  assert.equal(store.save(config, undefined, opts).ok, false);
  assert.equal(store.save(config, matrix, opts).ok, true);
  assert.deepEqual(store.get('star').matrix, matrix);
});
test('saving a renamed app moves it: the old entry goes in the same write, and nothing is lost if the save is refused', () => {
  const storage = fakeStorage();
  const store = createStore(storage, { now: () => '2025-01-01T00:00:00.000Z' });
  const first = { ...blankConfig(), id: 'git-rescue-v1', title: 'Git rescue v1' };
  const other = { ...blankConfig(), id: 'other', title: 'Other' };
  const mk = (c) => setIn(setIn(c, ['data_source'], { type: 'api', provider: 'youtube', params: { q: 'x' } }), ['questions'], c.questions);
  assert.equal(store.save(mk(first), undefined, opts).ok, true);
  assert.equal(store.save(mk(other), undefined, opts).ok, true);
  // an invalid rename is refused and the app is still saved under its old name
  const broken = { ...first, id: 'git-rescue-v2', title: '' };
  assert.equal(store.save(broken, undefined, { ...opts, replaces: 'git-rescue-v1' }).ok, false);
  assert.deepEqual(store.list().map((a) => a.id).sort(), ['git-rescue-v1', 'other']);
  // a valid rename replaces the old entry
  const renamed = { ...first, id: 'git-rescue-v2', title: 'Git rescue v2' };
  assert.equal(store.save(mk(renamed), undefined, { ...opts, replaces: 'git-rescue-v1' }).ok, true);
  assert.deepEqual(store.list().map((a) => a.id).sort(), ['git-rescue-v2', 'other']);
  assert.equal(store.get('git-rescue-v1'), undefined);
  // asking to replace itself, or something that is not there, changes nothing else
  assert.equal(store.save(mk(renamed), undefined, { ...opts, replaces: 'git-rescue-v2' }).ok, true);
  assert.equal(store.save(mk(renamed), undefined, { ...opts, replaces: 'nope' }).ok, true);
  assert.deepEqual(store.list().map((a) => a.id).sort(), ['git-rescue-v2', 'other']);
});
test('the stash keeps one set-aside working copy, even an unfinished one, and can be cleared', () => {
  const store = createStore(fakeStorage(), { now: clock });
  assert.equal(store.getStash(), undefined);
  const unfinished = { ...app('half', 'Half done'), questions: [] }; // not a valid app, and still kept
  assert.equal(store.setStash({ config: unfinished, from: null }).ok, true);
  assert.equal(store.getStash().config.title, 'Half done');
  store.setStash({ config: app('next', 'Next one'), matrix: { entries: [] }, from: 'next' });
  assert.deepEqual([store.getStash().config.title, store.getStash().from, store.getStash().matrix], ['Next one', 'next', { entries: [] }]);
  assert.deepEqual(store.list(), []); // the library is not touched
  store.clearStash();
  assert.equal(store.getStash(), undefined);
});
