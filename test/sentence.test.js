import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../core/builtins.js';
import { SENTENCE_TYPES } from '../core/themes.js';
import { validateConfig } from '../core/validate.js';
import { providerParams } from '../api/_providers/index.js';
const workout = () => JSON.parse(readFileSync(new URL('./fixtures/apps/workout/config.json', import.meta.url), 'utf8'));
const check = (c) => validateConfig(c, { providers: providerParams() });
const paths = (c) => check(c).map((i) => i.path);
test('a sentence needs words before every answer it can hold', () => {
  const c = workout();
  c.theme = { structure: 'sentence' };
  const types = c.questions.map((q) => q.type);
  assert.ok(types.every((t) => SENTENCE_TYPES.includes(t)));
  assert.deepEqual(paths(c), c.questions.map((_, i) => `$.questions[${i}].phrase`));
  c.questions.forEach((q) => { q.phrase = 'I am'; });
  assert.deepEqual(check(c), []);
});
test('without a sentence, words are optional', () => {
  const c = workout();
  assert.deepEqual(check(c), []);
  c.questions[0].phrase = 'I am feeling';
  assert.deepEqual(check(c), []);
});
test('multiple choice stays outside the sentence, so it needs no words', () => {
  const c = workout();
  c.theme = { structure: 'sentence' };
  c.questions.forEach((q) => { q.phrase = 'with'; });
  c.questions.push({ id: 'extras', type: 'multi', label: 'Anything else?', options: [{ label: 'Music' }, { label: 'Timer' }] });
  assert.deepEqual(check(c), []);
});
test('words, a choice wording and a unit are short text', () => {
  const c = workout();
  c.questions[0].phrase = 'x'.repeat(61);
  assert.deepEqual(paths(c), ['$.questions[0].phrase']);
  c.questions[0].phrase = 'ok';
  c.questions[0].options[0].say = 7;
  assert.match(check(c)[0].message, /options\[0\]\.say must be text/);
  delete c.questions[0].options[0].say;
  const slider = c.questions.find((q) => q.type === 'slider');
  slider.unit = 'm'.repeat(21);
  assert.match(check(c)[0].message, /unit must be text/);
  slider.unit = 'minutes';
  assert.deepEqual(check(c), []);
});
test('a quote is words, a name and a role, kept short', () => {
  const c = workout();
  c.theme = { cover: 'quote' };
  c.quote = { text: 'It just shows me one.', by: 'Priya', role: 'Runner' };
  assert.deepEqual(check(c), []);
  c.quote = { text: 'x'.repeat(281) };
  assert.deepEqual(paths(c), ['$.quote.text']);
  c.quote = { text: '' };
  assert.deepEqual(paths(c), ['$.quote.text']);
  c.quote = { text: 'ok', by: 'p'.repeat(61), mood: 'happy' };
  assert.deepEqual(paths(c).sort(), ['$.quote.by', '$.quote.mood']);
  c.quote = 'a string';
  assert.deepEqual(paths(c), ['$.quote']);
});
test('the quote is fixed in the Look step, and the sentence words in the Questions step', async () => {
  const { stepOfPath } = await import('../core/admin/steps.js');
  assert.equal(stepOfPath('$.quote.text'), 'look');
  assert.equal(stepOfPath('$.questions[2].phrase'), 'questions');
});
