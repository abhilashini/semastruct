import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sortNote } from '../core/sort-note.js';
import { validateConfig } from '../core/validate.js';
import { providerSchema } from '../api/_providers/index.js';
import '../core/builtins.js';
const items = [{ score: 98, name: 'Run', start: '2026-12-04T13:00' }, { score: 41, name: 'Walk', start: '2026-12-03T15:00' }];
const config = (sort, when) => ({ transform: { sort }, results: { layout: 'timeline', fields: when ? { when } : {} } });
test('the note says what the results are sorted by, in the words that suit the values', () => {
  assert.equal(sortNote(config({ path: 'score', dir: 'desc', label: 'Score (0 to 100)' }), items).text, 'Sorted by Score (0 to 100), highest first.');
  assert.equal(sortNote(config({ path: 'score' }), items).text, 'Sorted by score, lowest first.');
  assert.equal(sortNote(config({ path: 'name', dir: 'desc' }), items).text, 'Sorted by name, Z to A.');
  assert.equal(sortNote(config({ path: 'start' }), items).text, 'Sorted by start, earliest first.');
  assert.equal(sortNote(config({ path: 'distance_m' }), [{ distance_m: 5 }]).text, 'Sorted by distance m, lowest first.');
  assert.equal(sortNote(config({ path: 'strMeal' }), [{ strMeal: 'Soup' }]).text, 'Sorted by str meal, A to Z.');
});
test('there is no note when nothing is sorted, and a timeline knows when it is sorted by its own time', () => {
  assert.equal(sortNote({ results: {} }, items), null);
  assert.equal(sortNote(config({ path: 'score' }), []), null);
  assert.equal(sortNote(config({ path: 'start' }, 'start'), items).byTime, true);
  assert.equal(sortNote(config({ path: 'score', dir: 'desc' }, 'start'), items).byTime, false);
});
test('a sort label is text of at most 60 characters', () => {
  const base = { id: 'x', title: 'X', questions: [{ id: 'q', type: 'text', label: 'Q' }], data_source: { type: 'api', provider: 'places', params: { q: '{{q}}' } }, results: { layout: 'list', fields: { title: 'name' } } };
  const issues = (label) => validateConfig({ ...base, transform: { sort: { path: 'score', dir: 'desc', label } } }, { providers: providerSchema() }).filter((i) => i.path.includes('sort'));
  assert.deepEqual(issues('Score'), []);
  assert.equal(issues('x'.repeat(61))[0].path, '$.transform.sort.label');
  assert.equal(issues(5)[0].path, '$.transform.sort.label');
});
