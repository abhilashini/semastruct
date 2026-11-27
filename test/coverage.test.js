import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../core/builtins.js';
import { coverage } from '../core/admin/coverage.js';
const questions = [
  { id: 'mood', type: 'single', label: 'Mood', options: [{ label: 'Anxious' }, { label: 'Tired' }, { label: 'Restless', maps_to: 'wired' }] },
  { id: 'time', type: 'single', label: 'Time', options: [{ label: 'Quick', maps_to: 5 }, { label: 'Long', maps_to: 15 }] },
  { id: 'stress', type: 'slider', label: 'Stress', min: 0, max: 10 },
];
const entry = (match) => ({ match, content: [{ type: 'text', text: 'x' }] });
test('every combination of the single-choice questions is counted', () => {
  const c = coverage({ entries: [] }, questions);
  assert.equal(c.total, 6);
  assert.equal(c.covered, 0);
  assert.deepEqual(c.missing.slice(0, 2), ['Anxious + Quick', 'Anxious + Long']);
});
test('an entry for one answer covers every combination with it', () => {
  const c = coverage({ entries: [entry({ mood: 'Anxious' })] }, questions);
  assert.deepEqual([c.covered, c.missing.length], [2, 4]);
});
test('an entry for both answers covers just that one; any-of covers several', () => {
  assert.equal(coverage({ entries: [entry({ mood: 'Tired', time: 15 })] }, questions).covered, 1);
  assert.equal(coverage({ entries: [entry({ mood: ['Tired', 'wired'] })] }, questions).covered, 4);
});
test('"always" does not count: it is the response nobody asked for in particular', () => {
  assert.equal(coverage({ entries: [entry({})] }, questions).covered, 0);
});
test('all covered means nothing missing', () => {
  const c = coverage({ entries: [entry({ mood: ['Anxious', 'Tired', 'wired'] })] }, questions);
  assert.deepEqual([c.covered, c.total, c.missing], [6, 6, []]);
});
test('an entry that needs a slider answer is not counted, and the older format or no choices say why', () => {
  assert.equal(coverage({ entries: [entry({ mood: 'Anxious', stress: { min: 5 } })] }, questions).covered, 0);
  assert.equal(coverage({ parts: [] }, questions).applicable, false);
  assert.equal(coverage({ entries: [] }, [questions[2]]).applicable, false);
});
test('too many combinations are not listed', () => {
  const many = Array.from({ length: 4 }, (_, i) => ({ id: `q${i}`, type: 'single', label: 'q', options: Array.from({ length: 6 }, (_, j) => ({ label: `o${j}` })) }));
  const c = coverage({ entries: [] }, many);
  assert.equal(c.applicable, false);
  assert.match(c.reason, /1296/);
});
test('junk entries do not throw', () => {
  assert.doesNotThrow(() => coverage({ entries: [null, 5, { match: [] }, { match: null }] }, questions));
});
