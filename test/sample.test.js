import { test } from 'node:test';
import assert from 'node:assert/strict';
import { insertPlaceholder, runsTogether, sampleAnswers } from '../core/admin/sample.js';
import { buildParams } from '../core/run.js';

test('sampleAnswers picks defaults or first options and uses maps_to', () => {
  const config = { questions: [
    { id: 'diet', type: 'single', options: [{ label: 'Veg', maps_to: 'vegetarian' }, { label: 'Vegan' }] },
    { id: 'cuisine', type: 'single', default: 'Italian', options: [{ label: 'Chinese' }, { label: 'Italian' }] },
    { id: 'tags', type: 'multi', options: [{ label: 'Quick' }] },
    { id: 'minutes', type: 'slider', min: 10, max: 60 },
    { id: 'slow', type: 'slider', min: 10, max: 60, default: 45 },
    { id: 'topic', type: 'text' },
    { id: 'named', type: 'text', default: 'pasta' },
  ] };
  assert.deepEqual(sampleAnswers(config), { diet: 'vegetarian', cuisine: 'Italian', tags: ['Quick'], minutes: 10, slow: 45, topic: '<topic>', named: 'pasta' });
});

test('the recipe example: touching placeholders run together, spaced ones read well', () => {
  const answers = sampleAnswers({ questions: [
    { id: 'diet_choice', type: 'single', options: [{ label: 'Veg' }] },
    { id: 'prep_time', type: 'slider', min: 10, max: 60 },
    { id: 'cuisine', type: 'single', options: [{ label: 'Mediterranean' }] },
  ] });
  assert.equal(buildParams({ q: '{{diet_choice}}{{prep_time}}{{cuisine}}' }, answers).q, 'Veg10Mediterranean');
  assert.equal(buildParams({ q: '{{diet_choice}} {{cuisine}} recipe {{prep_time}} minutes' }, answers).q, 'Veg Mediterranean recipe 10 minutes');
  assert.equal(runsTogether('{{diet_choice}}{{prep_time}}'), true);
  assert.equal(runsTogether('{{diet_choice}} {{prep_time}}'), false);
  assert.equal(runsTogether('{{a}} recipe'), false);
});

test('insertPlaceholder adds spaces only where needed', () => {
  assert.deepEqual(insertPlaceholder('', 0, 0, 'a'), { text: '{{a}}', cursor: 5 });
  assert.deepEqual(insertPlaceholder('{{a}}', 5, 5, 'b'), { text: '{{a}} {{b}}', cursor: 11 });
  assert.deepEqual(insertPlaceholder('{{a}} ', 6, 6, 'b'), { text: '{{a}} {{b}}', cursor: 11 });
  assert.deepEqual(insertPlaceholder('x recipe', 1, 1, 'b'), { text: 'x {{b}} recipe', cursor: 7 });
  assert.deepEqual(insertPlaceholder('hello world', 6, 11, 'b'), { text: 'hello {{b}}', cursor: 11 });
});
