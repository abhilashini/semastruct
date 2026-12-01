// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { choiceQuestions, exampleBase, exampleFor, fillText, keepWays, summary, waysOf } from '../core/admin/replies.js';
const questions = [
  { id: 'role', type: 'single', label: 'Role', options: [{ label: 'Engineering' }, { label: 'Design' }] },
  { id: 'gain', type: 'single', label: 'Gain', options: [{ label: 'Speed' }, { label: 'Quality' }] },
  { id: 'what', type: 'text', label: 'What problem existed?' },
  { id: 'n', type: 'slider', label: 'How many', min: 1, max: 5 },
];
const config = { questions };
test('only questions with a list of answers can drive a reply', () => {
  assert.deepEqual(choiceQuestions(questions).map((q) => q.id), ['role', 'gain']);
});
test('examples use the first answers, and show a typed answer as its question', () => {
  const base = exampleBase(config);
  assert.equal(base.role, 'Engineering');
  assert.equal(base.what, '‹What problem existed?›');
  assert.equal(base.n, 1);
});
test('an example moves to answers the reply applies to, and says which', () => {
  const matrix = { entries: [{ match: { role: 'Design' }, content: [] }, { match: {}, content: [] }] };
  const base = exampleBase(config);
  assert.equal(exampleFor(matrix, questions, 1, base).label, null);
  const moved = exampleFor(matrix, questions, 0, base);
  assert.equal(moved.answers.role, 'Design');
  assert.equal(moved.label, 'Design + Speed');
});
test('text reads with answers and words filled in, and the same seed reads the same', () => {
  const matrix = { words: { verb: { by: ['role', 'gain'], table: { Engineering: { Speed: ['Streamlined', 'Sped up'] } }, fallback: ['Improved'] } }, entries: [] };
  const answers = { role: 'Engineering', gain: 'Speed' };
  const a = fillText('{{verb}} for {{role}}', matrix, answers, '48151623');
  assert.equal(a, fillText('{{verb}} for {{role}}', matrix, answers, '48151623'));
  assert.match(a, /^(Streamlined|Sped up) for Engineering$/);
  assert.equal(fillText('{{verb}}', matrix, { role: 'Design', gain: 'Quality' }, '1'), 'Improved');
});
test('ways are a list; one way is stored as plain text', () => {
  assert.deepEqual(waysOf({ text: 'a' }), ['a']);
  assert.deepEqual(waysOf({ text: ['a', 'b'] }), ['a', 'b']);
  assert.equal(keepWays(['a']), 'a');
  assert.deepEqual(keepWays(['a', 'b']), ['a', 'b']);
});
test('a reply is summed up in one line, with how many ways and blocks it has', () => {
  assert.equal(summary({ content: [{ type: 'text', heading: 'Why', text: ['one', 'two'] }, { type: 'warning', text: 'x' }] }), 'Why: one  (+1 more)  (2 ways)');
  assert.equal(summary({ content: [{ type: 'steps', items: ['a', 'b'] }] }), 'a b');
});
