import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../core/builtins.js';
import { buildMatrix, hash, pickOne, pickWord, sayAnswers, validateMatrix, wordValues } from '../core/matrix.js';
const questions = [
  { id: 'role', type: 'single', label: 'Role', options: [{ label: 'Engineering' }, { label: 'Leadership' }] },
  { id: 'improved', type: 'multi', label: 'What improved', options: [{ label: 'Speed' }, { label: 'Scale' }] },
  { id: 'action', type: 'text', label: 'What did you do?' },
];
const words = { verb: { by: ['role', 'improved'], fallback: ['Delivered'], table: { Engineering: { Speed: ['Accelerated', 'Automated', 'Streamlined'], Scale: ['Scaled'] }, Leadership: { Speed: ['Unblocked', 'Aligned'] } } } };
const text = (t, extra = {}) => ({ type: 'text', text: t, ...extra });
// ---------- several ways to say a reply ----------
test('a text block may be one text or a list of ways to say it; an empty or blank list is refused', () => {
  const ok = (t) => validateMatrix({ entries: [{ match: {}, content: [text(t)] }] }, questions);
  assert.deepEqual(ok('one'), []);
  assert.deepEqual(ok(['one', 'two']), []);
  assert.match(ok([])[0], /text is required/);
  assert.match(ok(['one', ' '])[0], /text is required/);
  assert.match(ok(5)[0], /text is required/);
  assert.match(validateMatrix({ entries: [{ match: {}, content: [text('x', { heading: 5 })] }] })[0], /heading must be text/);
});
test('a warning may have ways to say it too', () => {
  assert.deepEqual(validateMatrix({ entries: [{ match: {}, content: [{ type: 'warning', text: ['a', 'b'] }] }] }), []);
});
test('one way is chosen by the seed: the same seed always gives the same, and different seeds reach every way', () => {
  const m = { entries: [{ match: {}, content: [text(['A', 'B', 'C'])] }] };
  const at = (seed) => buildMatrix(m, {}, questions, seed)[0].text;
  assert.equal(at('7'), at('7'));
  assert.deepEqual(new Set(Array.from({ length: 60 }, (_, i) => at(String(i)))), new Set(['A', 'B', 'C']));
});
test('a block with a single text is left exactly as written, and the heading is kept', () => {
  const [item] = buildMatrix({ entries: [{ match: {}, content: [text('Hello {{action}}', { heading: 'Greeting' })] }] }, { action: 'there' }, questions, 's');
  assert.deepEqual([item.text, item.heading], ['Hello there', 'Greeting']);
});
// ---------- words ----------
test('a word comes from the table for the answers, the first of several answers is used, and the same seed gives the same word', () => {
  const w = words.verb;
  const pick = (a, seed = '1') => pickWord(w, 'verb', a, seed);
  assert.ok(['Accelerated', 'Automated', 'Streamlined'].includes(pick({ role: 'Engineering', improved: ['Speed'] })));
  assert.equal(pick({ role: 'Engineering', improved: ['Scale', 'Speed'] }), 'Scaled');
  assert.equal(pick({ role: 'Engineering', improved: ['Speed'] }), pick({ role: 'Engineering', improved: ['Speed'] }));
  assert.equal(pick({ role: 'Leadership', improved: ['Scale'] }), 'Delivered'); // no words for this: the fallback
  assert.equal(pick({}), 'Delivered');
  assert.equal(pickWord({ by: ['role'], table: {} }, 'x', { role: 'Engineering' }, '1'), ''); // nothing and no fallback
});
test('different seeds reach every word in a cell, and a seed is remembered by a known value', () => {
  const seen = new Set(Array.from({ length: 80 }, (_, i) => pickWord(words.verb, 'verb', { role: 'Engineering', improved: ['Speed'] }, String(i))));
  assert.deepEqual(seen, new Set(['Accelerated', 'Automated', 'Streamlined']));
  assert.equal(pickWord(words.verb, 'verb', { role: 'Engineering', improved: ['Speed'] }, '48151623'), 'Streamlined'); // pinned: a link made today must read the same tomorrow
  assert.equal(hash('a|b'), hash('a|b'));
  assert.notEqual(hash('a|b'), hash('a|c'));
});
test('a one-way table works too, and pickOne never leaves its list', () => {
  const one = { by: ['role'], table: { Engineering: ['x', 'y'] } };
  assert.ok(['x', 'y'].includes(pickWord(one, 'n', { role: 'Engineering' }, '3')));
  for (let i = 0; i < 100; i++) assert.ok(['p', 'q'].includes(pickOne(['p', 'q'], 'k', String(i))));
});
test('words fill into the reply, several answers read as a sentence, and matching still uses the real answers', () => {
  assert.deepEqual(sayAnswers({ a: ['X'], b: ['X', 'Y'], c: ['X', 'Y', 'Z'], d: 'plain', e: [] }), { a: 'X', b: 'X and Y', c: 'X, Y and Z', d: 'plain', e: '' });
  const m = { words, entries: [{ match: { improved: 'Speed' }, content: [text('{{verb}} {{action}}, improving {{improved}}.')] }] };
  const out = buildMatrix(m, { role: 'Engineering', improved: ['Speed', 'Scale'], action: 'the build' }, questions, '48151623');
  assert.equal(out[0].text, 'Streamlined the build, improving Speed and Scale.');
  assert.deepEqual(out[0].because, ['Speed, Scale']);
  assert.deepEqual(wordValues(m, { role: 'Engineering', improved: ['Speed'] }, '48151623'), { verb: 'Streamlined' });
});
// ---------- checking ----------
test('a table of words is checked: the questions it depends on, and every cell', () => {
  const bad = (w) => validateMatrix({ words: { verb: w }, entries: [] }, questions);
  assert.deepEqual(validateMatrix({ words, entries: [] }, questions), []);
  assert.match(bad({ by: ['action'], table: {} })[0], /one or two questions that have a list of answers/);
  assert.match(bad({ by: ['nope'], table: {} })[0], /one or two questions/);
  assert.match(bad({ by: ['role', 'improved', 'role'], table: {} })[0], /one or two questions/);
  assert.match(bad({ by: ['role'] })[0], /table is required/);
  assert.match(bad({ by: ['role'], table: { Engineering: ['ok', 5] } })[0], /must be a list of words/);
  assert.match(bad({ by: ['role', 'improved'], table: { Engineering: { Speed: 'fast' } } })[0], /Engineering\.Speed must be a list of words/);
  assert.match(bad({ by: ['role'], table: {}, fallback: 'x' })[0], /fallback must be a list of words/);
  assert.match(validateMatrix({ words: { role: { by: ['role'], table: {} } }, entries: [] }, questions)[0], /a question already has this name/);
  assert.match(validateMatrix({ words: { 'bad name': { by: ['role'], table: {} } }, entries: [] }, questions)[0], /letters, digits and underscores/);
});
test('a name in the text that is neither a question nor a word is an error, so it can never print as nothing', () => {
  const run = (t, w) => validateMatrix({ words: w, entries: [{ match: {}, content: [text(t)] }] }, questions);
  assert.deepEqual(run('{{role}} {{action}} {{improved}}'), []);
  assert.deepEqual(run('{{verb}}', words), []);
  assert.match(run('{{verb}}')[0], /\{\{verb\}\} is not one of the questions or words/);
  assert.match(run(['fine', 'but {{situation}}'])[0], /\{\{situation\}\}/);
  assert.deepEqual(validateMatrix({ entries: [{ match: {}, content: [text('{{anything}}')] }] }), []); // without the questions there is nothing to check against
});
test('random junk in words and text never throws', () => {
  let seed = Number(process.env.PBT_SEED ?? 9);
  const next = (n) => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed % n; };
  const pieces = [null, undefined, 0, 'x', [], {}, { by: [] }, { by: ['role'], table: null }, { by: ['role'], table: { Engineering: null } }, { by: ['role', 'role'], table: { a: { b: [1] } } }, ['a', 5], true];
  for (let i = 0; i < 300; i++) {
    const m = { words: { w: pieces[next(pieces.length)] }, entries: [{ match: {}, content: [{ type: 'text', text: pieces[next(pieces.length)] }] }] };
    assert.doesNotThrow(() => validateMatrix(m, questions), `PBT_SEED=${process.env.PBT_SEED ?? 9}`);
  }
});
