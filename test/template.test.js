import { test } from 'node:test';
import assert from 'node:assert/strict';
import { get, fill, fillDeep, tokens } from '../core/template.js';

test('get reads dotted paths and array indexes', () => {
  const o = { weather: [{ main: 'Clear' }], a: { b: 0 } };
  assert.equal(get(o, 'weather[0].main'), 'Clear');
  assert.equal(get(o, 'a.b'), 0);
  assert.equal(get(o, 'a.x.y'), undefined);
  assert.equal(get(o, ''), undefined);
});

test('get ignores inherited properties', () => {
  assert.equal(get({}, 'constructor'), undefined);
  assert.equal(get({}, '__proto__.polluted'), undefined);
  assert.equal(get([], 'length'), 0);
});

test('fill replaces placeholders and collapses spaces', () => {
  assert.equal(fill('{{energy}} {{minutes}} minute workout', { energy: 'gentle', minutes: 20 }), 'gentle 20 minute workout');
  assert.equal(fill('{{a}} {{b}} yoga', { b: 'hot' }), 'hot yoga');
});

test('a lone placeholder keeps its type', () => {
  assert.equal(fill('{{n}}', { n: 5 }), 5);
  assert.deepEqual(fill('{{xs}}', { xs: ['a', 'b'] }), ['a', 'b']);
  assert.equal(fill('{{missing}}', {}), '');
});

test('arrays inside text are joined with spaces', () => {
  assert.equal(fill('go {{xs}} now', { xs: ['a', 'b'] }), 'go a b now');
});

test('fill leaves non-strings and plain text alone', () => {
  assert.equal(fill(7, {}), 7);
  assert.equal(fill('plain  text', {}), 'plain  text');
});

test('fillDeep walks arrays and objects', () => {
  const out = fillDeep({ q: '{{a}} x', n: ['{{b}}', 3], k: { z: '{{b}}' } }, { a: 'hi', b: 2 });
  assert.deepEqual(out, { q: 'hi x', n: [2, 3], k: { z: 2 } });
});

test('tokens lists placeholder paths', () => {
  assert.deepEqual(tokens('{{a}} and {{ b.c }}'), ['a', 'b.c']);
});
