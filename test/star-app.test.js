import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../core/builtins.js';
import { coverage } from '../core/admin/coverage.js';
import { buildMatrix, validateMatrix } from '../core/matrix.js';
import { validateConfig } from '../core/validate.js';
const read = (f) => JSON.parse(readFileSync(new URL(`./fixtures/apps/star/${f}`, import.meta.url), 'utf8'));
const config = read('config.json');
const matrix = read('matrix.json');
test('the STAR app is a valid matrix app, and every match names a real question and answer', () => {
  assert.deepEqual(validateConfig(config, { providers: {} }), []);
  assert.deepEqual(validateMatrix(matrix, config.questions), []);
  assert.equal(config.results.layout, 'response');
});
test('every combination of answers has a response of its own', () => {
  const c = coverage(matrix, config.questions);
  assert.deepEqual([c.total, c.covered, c.missing], [30, 30, []]);
});
test('every visitor gets the four STAR steps, one piece of advice for their question, and a note for their level and length', () => {
  const answers = { competency: 'Failure', level: 'Mid-level', length: 60 };
  const items = buildMatrix(matrix, answers, config.questions);
  assert.deepEqual(items.map((i) => i.type), ['steps', 'recommendation', 'text', 'warning']);
  assert.equal(items[0].items.length, 4);
  assert.deepEqual(items[1].because, ['Failure']);
});
test('a conflict answer also carries the warning about blaming people', () => {
  const items = buildMatrix(matrix, { competency: 'Conflict', level: 'Junior', length: 120 }, config.questions);
  assert.ok(items.some((i) => i.type === 'warning' && /blame/.test(i.text)));
});
