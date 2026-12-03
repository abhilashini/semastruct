import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liveFor, sampleAnswer } from '../core/admin/pop-live.js';
import { whenParts } from '../core/layouts/timeline.js';
test('a sample answer follows the question type', () => {
  assert.equal(sampleAnswer({ type: 'text', placeholder: 'e.g. Lisbon' }), 'Lisbon');
  assert.equal(sampleAnswer({ type: 'text' }), '[your answer]');
  assert.equal(sampleAnswer({ type: 'slider', min: 1, max: 6, default: 2, unit: 'hours' }), '2 hours');
  assert.equal(sampleAnswer({ type: 'single', options: [{ label: 'Running' }, { label: 'Walking' }] }), 'running');
  assert.equal(sampleAnswer({ type: 'single', options: [{ label: 'Running', say: 'a run' }] }), 'a run');
});
test('the lead-in reads with the question as it is now, and asks for words when there are none', () => {
  let q = { type: 'text', placeholder: 'e.g. Lisbon' };
  const live = liveFor('phrase', () => q);
  assert.equal(live.show('I am in'), '\u201cI am in Lisbon\u201d');
  assert.match(live.empty, /Type the words/);
  q = { type: 'text', placeholder: 'e.g. Paris' };
  assert.equal(live.show(' I am in '), '\u201cI am in Paris\u201d', 'read at the time, not when the field was made');
});
test('the other fields say what their value does', () => {
  const q = { type: 'slider', min: 0, max: 60, step: 5, default: 20, unit: 'min', phrase: 'for at least' };
  assert.equal(liveFor('unit', () => q).show('minutes'), '\u201c20 minutes\u201d');
  assert.equal(liveFor('step', () => q).show('5'), '0, 5, 10\u2026');
  assert.equal(liveFor('step', () => q).show('0'), null);
  assert.equal(liveFor('say', () => q).show('a run'), '\u201cfor at least a run\u201d');
  assert.equal(liveFor('say', () => ({})).show('a run'), '\u201ca run\u201d');
  assert.equal(liveFor('maxLength', () => q).show('60'), 'Answers stop at 60 characters.');
  assert.equal(liveFor('nothing', () => q), undefined);
});
test('the timeline reads ISO dates and times, and leaves everything else as words', () => {
  const p = whenParts('2026-12-04T13:00');
  assert.deepEqual([p.day, p.time], ['4', '13:00']);
  assert.deepEqual(whenParts('2026-12-24').time, '');
  assert.equal(whenParts('2026-02-31'), null, 'a day that does not exist');
  assert.equal(whenParts('Fri 4 Dec 13:00\u201315:00'), null);
  assert.equal(whenParts(''), null);
});
