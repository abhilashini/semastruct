import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../core/builtins.js';
import { providerSchema } from '../api/_providers/index.js';
import { checkApp } from '../core/admin/bundle.js';
import { blankConfig, setIn } from '../core/admin/model.js';
import { describe, plainMessage, refine, targetFor } from '../core/admin/problems.js';
const providers = providerSchema();
test('a question type\'s own problems are tied to the part they name', () => {
  assert.equal(refine({ path: '$.questions[1]', message: 'options[2].label is required' }), '$.questions[1].options[2].label');
  assert.equal(refine({ path: '$.questions[0]', message: 'min and max must be numbers with min < max' }), '$.questions[0].min');
  assert.equal(refine({ path: '$.questions[0]', message: 'default must match an option label' }), '$.questions[0].default');
  assert.equal(refine({ path: '$.questions[0]', message: 'Something else entirely' }), '$.questions[0]');
  assert.equal(refine({ path: '$.title', message: 'Title is required' }), '$.title');
});
test('the common problems are said in plain words, and the rest keep the validator\'s words', () => {
  const say = (path, message) => plainMessage({ path, message }, refine({ path, message }));
  assert.equal(say('$.title', 'Title is required'), 'Give your app a name.');
  assert.equal(plainMessage({ path: '$.questions', message: 'At least one question is required' }, '$.questions', true), 'Add at least one question.');
  assert.match(say('$.questions', 'At least one question is required'), /Nothing asks the visitor anything yet/);
  assert.equal(say('$.questions[0]', 'options[1].label is required'), 'Option 2 needs a label.');
  assert.equal(say('$.questions[0]', 'options must be a non-empty list'), 'Add at least one option.');
  assert.equal(say('$.data_source.params.city', '"city" is required by openmeteo. Connect it to a question or give it a fixed value.'), 'Choose who fills in "city": ask the visitor, or decide it yourself.');
  assert.equal(say('$.transform.limit', 'limit must be a positive integer'), 'How many items to show must be a whole number above 0.');
  assert.equal(say('$.theme', 'Unknown key "zzz"'), 'Unknown key "zzz"');
});
test('a problem is shown at its own part, or the nearest part around it', () => {
  const marked = new Set(['$.title', '$.questions[0]', '$.questions[0].options[1]', '$.data_source.params.city']);
  assert.equal(targetFor('$.title', marked), '$.title');
  assert.equal(targetFor('$.questions[0].options[1].label', marked), '$.questions[0].options[1]');
  assert.equal(targetFor('$.questions[0].options[0].label', marked), '$.questions[0]');
  assert.equal(targetFor('$.questions[3].label', marked), null, 'no part for it: it is only listed at the top of the step');
  assert.equal(targetFor('$.questions[3].label', new Set(['$'])), '$');
});
test('real problems from the validator land on the step and part an author would expect', () => {
  const c = setIn(setIn({ ...blankConfig(), data_source: { type: 'api', provider: 'openmeteo', params: {} } }, ['title'], ''), ['questions', 0, 'label'], '');
  const found = describe(checkApp(c, undefined, { providers }), false);
  const by = Object.fromEntries(found.map((p) => [p.path, p]));
  assert.equal(by['$.title'].step, 'idea');
  assert.equal(by['$.questions[0].label'].step, 'questions');
  assert.equal(by['$.data_source.params.city'].step, 'questions');
  assert.match(by['$.data_source.params.city'].message, /Choose who fills in "city"/);
});
