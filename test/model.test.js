import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../core/builtins.js';
import { validateConfig } from '../core/validate.js';
import { providerParams } from '../api/_providers/index.js';
import { addQuestion, blankConfig, moveQuestion, removeQuestion, renameQuestion, setIn, setProvider, uniqueId, updateQuestion, useMatrix } from '../core/admin/model.js';

const issues = (c) => validateConfig(c, { providers: providerParams() });
const ids = (c) => c.questions.map((q) => q.id);

test('the blank config is valid', () => {
  assert.deepEqual(issues(blankConfig()), []);
});

test('edits never mutate their input', () => {
  const c = blankConfig();
  const frozen = structuredClone(c);
  addQuestion(c, { type: 'text', label: 'x' });
  removeQuestion(c, 0);
  updateQuestion(c, 0, { label: 'y' });
  renameQuestion(c, 0, 'subject');
  setProvider(c, 'openweather', ['q']);
  setIn(c, ['results', 'layout'], 'list');
  assert.deepEqual(c, frozen);
});

test('addQuestion makes unique ids from the id or the type', () => {
  let c = blankConfig();
  c = addQuestion(c, { type: 'text', label: 'A' });
  c = addQuestion(c, { type: 'text', label: 'B' });
  c = addQuestion(c, { id: 'topic', type: 'text', label: 'C' });
  assert.deepEqual(ids(c), ['topic', 'text', 'text2', 'topic2']);
  assert.equal(uniqueId({ questions: [] }, '9 lives!'), 'q9_lives_');
});

test('move and remove', () => {
  let c = addQuestion(addQuestion(blankConfig(), { type: 'text', label: 'A' }), { type: 'slider', label: 'B', min: 0, max: 1 });
  assert.deepEqual(ids(moveQuestion(c, 2, 0)), ['slider', 'topic', 'text']);
  assert.equal(moveQuestion(c, 0, 9), c);
  assert.deepEqual(ids(removeQuestion(c, 1)), ['topic', 'slider']);
});

test('updateQuestion merges and removes emptied keys', () => {
  let c = blankConfig();
  c = updateQuestion(c, 0, { placeholder: 'e.g. yoga' });
  assert.equal(c.questions[0].placeholder, 'e.g. yoga');
  c = updateQuestion(c, 0, { placeholder: '', required: undefined });
  assert.ok(!('placeholder' in c.questions[0]) && !('required' in c.questions[0]));
});

test('renameQuestion carries placeholders in params and filters', () => {
  let c = blankConfig();
  c.transform = { filter: [{ path: 'a', op: '==', value: '{{topic}}' }] };
  c = renameQuestion(c, 0, 'subject');
  assert.equal(c.data_source.params.q, '{{subject}}');
  assert.equal(c.transform.filter[0].value, '{{subject}}');
  assert.deepEqual(issues(c), []);
});

test('a bad or taken rename changes only the id, so the validator reports it', () => {
  let c = addQuestion(blankConfig(), { type: 'text', label: 'A' });
  const taken = renameQuestion(c, 0, 'text');
  assert.equal(taken.data_source.params.q, '{{topic}}');
  assert.ok(issues(taken).some((i) => /Duplicate/.test(i.message)));
  const bad = renameQuestion(c, 0, 'Bad Id');
  assert.equal(bad.data_source.params.q, '{{topic}}');
  assert.ok(issues(bad).length > 0);
});

test('setProvider keeps allowed params only; useMatrix switches source', () => {
  let c = setProvider(blankConfig(), 'places', ['city', 'tag', 'radius_m']);
  assert.deepEqual(c.data_source, { type: 'api', provider: 'places', params: {} });
  c = setProvider(blankConfig(), 'openweather', ['q']);
  assert.deepEqual(c.data_source.params, { q: '{{topic}}' });
  assert.deepEqual(useMatrix(c).data_source, { type: 'local_matrix', file: 'matrix.json' });
});

test('setIn sets nested values, removes empty ones, and refuses prototype keys', () => {
  const c = blankConfig();
  assert.equal(setIn(c, ['results', 'layout'], 'list').results.layout, 'list');
  assert.equal(setIn(c, ['theme', 'accent'], 'teal').theme.accent, 'teal');
  assert.ok(!('subtitle' in setIn(c, ['results', 'fields', 'subtitle'], '').results.fields));
  assert.equal(setIn(c, ['questions', 0, 'label'], 'Q').questions[0].label, 'Q');
  assert.throws(() => setIn(c, ['__proto__', 'x'], 1), /Refusing/);
  assert.throws(() => setIn(c, ['constructor'], 1), /Refusing/);
  assert.equal({}.x, undefined);
});

test('duplicateConfig picks a free id and marks the title', async () => {
  const { duplicateConfig } = await import('../core/admin/model.js');
  const c = { ...blankConfig(), id: 'workout', title: 'Workout picker' };
  const copy = duplicateConfig(c, ['workout']);
  assert.equal(copy.id, 'workout-copy');
  assert.equal(copy.title, 'Workout picker (copy)');
  assert.equal(duplicateConfig(c, ['workout', 'workout-copy', 'workout-copy-2']).id, 'workout-copy-3');
  assert.deepEqual(issues(copy), []);
  copy.questions[0].label = 'changed';
  assert.notEqual(c.questions[0].label, 'changed'); // a deep copy, not a shared reference
});

test('transform helpers build rules and drop the transform when empty', async () => {
  const m = await import('../core/admin/model.js');
  let c = blankConfig();
  assert.equal('transform' in c, false);
  c = m.addFilter(c);
  c = m.updateFilter(c, 0, { path: 'clouds.all', op: '<', value: '{{max}}' });
  c = m.setSort(c, { path: 'clouds.all', dir: 'asc' });
  c = m.setLimit(c, 3);
  assert.deepEqual(c.transform, { filter: [{ path: 'clouds.all', op: '<', value: '{{max}}' }], sort: { path: 'clouds.all', dir: 'asc' }, limit: 3 });
  c = m.addFilter(c);
  assert.equal(c.transform.filter.length, 2);
  c = m.removeFilter(m.removeFilter(c, 1), 0);
  assert.deepEqual(c.transform, { sort: { path: 'clouds.all', dir: 'asc' }, limit: 3 });
  c = m.setLimit(m.setSort(c, undefined), undefined);
  assert.equal('transform' in c, false);
});

test('transform helpers never mutate their input', async () => {
  const m = await import('../core/admin/model.js');
  const c = m.setLimit(m.addFilter(blankConfig()), 2);
  const frozen = structuredClone(c);
  m.updateFilter(c, 0, { path: 'x' });
  m.removeFilter(c, 0);
  m.setSort(c, { path: 'y' });
  m.setLimit(c, undefined);
  assert.deepEqual(c, frozen);
});

test('toValue turns numeric text into numbers and leaves templates alone', async () => {
  const { toValue } = await import('../core/admin/model.js');
  assert.deepEqual(['12', '-3', '1.5', ' 7 ', '{{a}}', '1e3', '', 'abc1'].map(toValue), [12, -3, 1.5, 7, '{{a}}', '1e3', '', 'abc1']);
});

test('addQuestion puts id first so exported configs read naturally', () => {
  const c = addQuestion(blankConfig(), { type: 'slider', label: 'Minutes', min: 0, max: 5 });
  assert.deepEqual(Object.keys(c.questions[1]), ['id', 'type', 'label', 'min', 'max']);
});
