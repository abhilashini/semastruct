import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../core/builtins.js';
import { MAX_BLOCKS, MAX_ENTRIES, buildMatrix, matches, validateMatrix } from '../core/matrix.js';
import { get, names } from '../core/registry.js';
import { validateConfig } from '../core/validate.js';
import { runApp } from '../core/run.js';
const questions = [
  { id: 'mood', type: 'single', label: 'How are you feeling?', options: [{ label: 'Anxious' }, { label: 'Tired' }, { label: 'Restless', maps_to: 'wired' }] },
  { id: 'time', type: 'single', label: 'How long?', options: [{ label: 'Under 5 min', maps_to: 5 }, { label: '15 min', maps_to: 15 }] },
  { id: 'level', type: 'slider', label: 'Stress', min: 0, max: 10 },
  { id: 'extras', type: 'multi', label: 'Extras', options: [{ label: 'Music' }, { label: 'Tea' }] },
];
const text = (t) => ({ type: 'text', text: t });
// ---------- matching ----------
test('a match is exact, any-of, a range, several keys at once, or {} for always', () => {
  assert.equal(matches({ mood: 'Anxious' }, { mood: 'Anxious' }), true);
  assert.equal(matches({ mood: 'Anxious' }, { mood: 'Tired' }), false);
  assert.equal(matches({ mood: ['Anxious', 'Tired'] }, { mood: 'Tired' }), true);
  assert.equal(matches({ mood: ['Anxious', 'Tired'] }, { mood: 'wired' }), false);
  assert.equal(matches({ level: { min: 4, max: 7 } }, { level: 5 }), true);
  assert.equal(matches({ level: { min: 4, max: 7 } }, { level: 8 }), false);
  assert.equal(matches({ level: { min: 4 } }, { level: 99 }), true);
  assert.equal(matches({ level: { max: 4 } }, { level: 5 }), false);
  assert.equal(matches({ mood: 'Anxious', time: 5 }, { mood: 'Anxious', time: 5 }), true); // all keys
  assert.equal(matches({ mood: 'Anxious', time: 5 }, { mood: 'Anxious', time: 15 }), false);
  assert.equal(matches({}, {}), true);
  assert.equal(matches({}, { mood: 'x' }), true);
});
test('a number and its text are the same answer; a multi-choice matches when any pick does', () => {
  assert.equal(matches({ time: 5 }, { time: '5' }), true);
  assert.equal(matches({ time: '5' }, { time: 5 }), true);
  assert.equal(matches({ extras: 'Tea' }, { extras: ['Music', 'Tea'] }), true);
  assert.equal(matches({ extras: 'Tea' }, { extras: [] }), false);
});
test('a missing answer matches only {}, and nonsense never matches', () => {
  assert.equal(matches({ mood: 'Anxious' }, {}), false);
  assert.equal(matches({ level: { min: 0 } }, { level: '' }), false);
  assert.equal(matches({ mood: { oops: 1 } }, { mood: 'x' }), false);
  assert.equal(matches(null, {}), false);
  assert.equal(matches(['a'], {}), false);
});
// ---------- building ----------
const entries = [
  { match: {}, content: [{ type: 'steps', items: ['Sit down.', 'Breathe.'] }] },
  { match: { mood: 'Anxious' }, content: [{ type: 'recommendation', title: 'Box breathing', description: 'For {{time}} minutes.' }] },
  { match: { mood: ['Anxious', 'Tired'], time: 5 }, content: [text('Quick one.'), { type: 'warning', text: 'Stop if dizzy.' }] },
];
test('every matching entry contributes its blocks, in file order, filled from the answers', () => {
  const items = buildMatrix({ entries }, { mood: 'Anxious', time: 5 }, questions);
  assert.deepEqual(items.map((i) => i.type), ['steps', 'recommendation', 'text', 'warning']);
  assert.equal(items[1].description, 'For 5 minutes.');
  assert.deepEqual(items.map((i) => i.entry), [0, 1, 2, 2]);
});
test('nothing matches, nothing shows', () => {
  assert.deepEqual(buildMatrix({ entries: [entries[1]] }, { mood: 'Tired' }, questions), []);
  assert.deepEqual(buildMatrix({ entries: [] }, {}, questions), []);
});
test('each response says what it came from, in the visitor\'s words', () => {
  const items = buildMatrix({ entries }, { mood: 'wired', time: 5 }, questions);
  assert.equal(items.length, 1);
  const tired = buildMatrix({ entries }, { mood: 'Tired', time: 5 }, questions);
  assert.deepEqual(tired.at(-1).because, ['Tired', 'Under 5 min']);
  assert.deepEqual(buildMatrix({ entries }, { mood: 'Tired', time: 5 }).at(-1).because, ['Tired', '5']); // no questions: the values
  assert.deepEqual(buildMatrix({ entries }, { mood: 'wired' }, questions)[0].because, []); // {} came from nothing in particular
});
test('answers filled into text cannot add new blocks or keys', () => {
  const out = buildMatrix({ entries: [{ match: {}, content: [text('Hi {{name}}')] }] }, { name: '{"type":"warning"}' }, questions);
  assert.equal(out.length, 1);
  assert.equal(out[0].type, 'text');
});
test('the first format still works exactly as before', () => {
  const parts = { parts: [{ id: 'a', text: 'Hello {{mood}}.' }, { id: 'b', by: 'mood', text: { Anxious: 'Breathe.', default: 'Rest.' } }] };
  assert.deepEqual(buildMatrix(parts, { mood: 'Anxious' }), [{ text: 'Hello Anxious. Breathe.', parts: [{ id: 'a', text: 'Hello Anxious.' }, { id: 'b', text: 'Breathe.' }] }]);
  assert.deepEqual(validateMatrix(parts), []);
});
test('a file with neither format is refused, and so is a non-object', () => {
  assert.throws(() => buildMatrix({}, {}), /entries/);
  assert.deepEqual(validateMatrix([]), ['matrix must be an object']);
  assert.match(validateMatrix({})[0], /entries/);
});
// ---------- validation ----------
test('a good file is valid, with and without the questions', () => {
  assert.deepEqual(validateMatrix({ entries }), []);
  assert.deepEqual(validateMatrix({ entries }, questions), []);
  assert.deepEqual(validateMatrix({ entries: [{ match: { level: { min: 1, max: 3 } }, content: [text('x')] }] }, questions), []);
});
test('a typo in a question or an answer is reported, so a match cannot silently never fire', () => {
  const bad = (match) => validateMatrix({ entries: [{ match, content: [text('x')] }] }, questions);
  assert.match(bad({ moood: 'Anxious' })[0], /there is no question "moood"/);
  assert.match(bad({ mood: 'Anxous' })[0], /"Anxous" is not one of the answers to "mood"/);
  assert.match(bad({ mood: ['Tired', 'Tierd'] })[0], /"Tierd"/);
  assert.match(bad({ mood: { min: 1 } })[0], /range only fits a slider/);
  assert.equal(bad({ time: 5 }).length, 0);
  assert.equal(bad({ time: 6 }).length, 1);
});
test('bad matches, bad content and unknown blocks are all explained', () => {
  const run = (entry) => validateMatrix({ entries: [entry] });
  assert.match(run({ content: [text('x')] })[0], /match must be an object/);
  assert.match(run({ match: [], content: [text('x')] })[0], /match must be an object/);
  assert.match(run({ match: { a: {} }, content: [text('x')] })[0], /must be a value, a list of values, or \{min, max\}/);
  assert.match(run({ match: { a: [] }, content: [text('x')] })[0], /must be a value/);
  assert.match(run({ match: { a: { min: 5, max: 1 } }, content: [text('x')] })[0], /must be a value/);
  assert.match(run({ match: {} })[0], /content needs at least one block/);
  assert.match(run({ match: {}, content: [] })[0], /content needs at least one block/);
  assert.match(run({ match: {}, content: [{ type: 'confetti' }] })[0], /unknown \(known: text, recommendation, steps, warning\)/);
  assert.match(run({ match: {}, content: [{ type: 'text' }] })[0], /text is required/);
  assert.match(run({ match: {}, content: [{ type: 'steps', items: [] }] })[0], /at least one/);
  assert.match(run({ match: {}, content: [text('x')], extra: 1 })[0], /extra is not allowed/);
  assert.match(run({ match: {}, content: ['x'] })[0], /type is required/);
});
test('a file cannot be made huge', () => {
  const many = Array.from({ length: MAX_ENTRIES + 1 }, () => ({ match: {}, content: [text('x')] }));
  assert.match(validateMatrix({ entries: many })[0], /more than 500 entries/);
  const blocks = Array.from({ length: MAX_BLOCKS + 1 }, () => text('x'));
  assert.match(validateMatrix({ entries: [{ match: {}, content: blocks }] })[0], /more than 20 blocks/);
});
test('random garbage in a matrix never throws', () => {
  let seed = Number(process.env.PBT_SEED ?? 5);
  const next = (n) => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed % n; };
  const pieces = [null, undefined, 0, 'x', [], {}, { type: 'text', text: 'y' }, { min: 1 }, [{}], { match: {}, content: [] }, { entries: [{}] }, true];
  for (let i = 0; i < 300; i++) {
    const m = { entries: Array.from({ length: next(4) }, () => ({ match: pieces[next(pieces.length)], content: pieces[next(pieces.length)] })) };
    assert.doesNotThrow(() => validateMatrix(m, questions), `PBT_SEED=${process.env.PBT_SEED ?? 5}`);
    assert.doesNotThrow(() => { try { buildMatrix(m, { mood: 'x' }, questions); } catch (e) { if (!/entries|reading|not iterable|content/.test(String(e))) throw e; } });
  }
});
// ---------- the app around it ----------
const config = (extra = {}) => ({ id: 'calm', title: 'Calm', questions: questions.slice(0, 2).map((q) => ({ ...q, required: true })), data_source: { type: 'local_matrix', file: 'matrix.json' }, results: { layout: 'response', fields: {} }, ...extra });
test('a matrix app with the response layout is valid; the response layout is not for an API app', () => {
  assert.deepEqual(validateConfig(config(), { providers: {} }), []);
  assert.ok(names('layout').includes('response'));
  const api = { ...config(), data_source: { type: 'api', provider: 'p', params: { q: 'x' } } };
  const issues = validateConfig(api, { providers: { p: ['q'] } });
  assert.equal(issues.length, 1);
  assert.match(issues[0].message, /for apps that use a matrix/);
});
test('runApp builds a matrix v2 response from an inline matrix, and applies the refine rules', async () => {
  const items = await runApp(config({ transform: { limit: 2 } }), { mood: 'Anxious', time: 5 }, { matrix: { entries } });
  assert.deepEqual(items.map((i) => i.type), ['steps', 'recommendation']);
  assert.deepEqual(items[1].because, ['Anxious']);
});
test('every block type has an editor description, a check and a renderer, and the four are known', () => {
  assert.deepEqual(names('block'), ['text', 'recommendation', 'steps', 'warning']);
  for (const name of names('block')) {
    const kind = get('block', name);
    assert.ok(kind.editor.name && kind.editor.fields.length > 0, name);
    assert.equal(typeof kind.validate, 'function', name);
    assert.equal(typeof kind.render, 'function', name);
  }
});
