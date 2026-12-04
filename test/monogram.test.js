// @ts-check
// The tile an app's card shows when it has no picture.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { TINTS, monogram, tintOf } from '../core/monogram.js';
test('a monogram is the first letters of the first two words, upper case', () => {
  assert.equal(monogram('Craving guide'), 'CG');
  assert.equal(monogram('STAR Answer Coach'), 'SA');
  assert.equal(monogram('Semastruct'), 'S');
  assert.equal(monogram('best window'), 'BW');
});
test('a version tag is not a word to show, and nothing at all still gives something', () => {
  assert.equal(monogram('Git rescue v1'), 'GR');
  assert.equal(monogram('Resume Star v1'), 'RS');
  for (const empty of ['', '   ', '--', undefined, null]) assert.equal(monogram(/** @type {any} */ (empty)), '\u2022');
});
test('letters beyond the basic alphabet are kept whole', () => {
  assert.equal(monogram('\u00c9cole de yoga'), '\u00c9D');
  assert.equal(monogram('\u{1d4d0}bc'), '\u{1d4d0}'.toUpperCase());
});
test('the same app always gets the same tint, and the repo\'s apps do not all share one', () => {
  assert.equal(tintOf('craving-guide'), tintOf('craving-guide'));
  const ids = JSON.parse(readFileSync(new URL('../apps/index.json', import.meta.url), 'utf8')).apps.map((/** @type {any} */ a) => a.id);
  for (const id of ids) assert.ok(TINTS.includes(tintOf(id)), id);
  assert.ok(new Set(ids.map(tintOf)).size >= 3, 'at least three different tints across the apps');
});
test('every tint has a rule in home.css, so a new one cannot ship without its colours', () => {
  const css = readFileSync(new URL('../core/home.css', import.meta.url), 'utf8');
  for (const tint of TINTS) assert.ok(css.includes(`.mono[data-tint="${tint}"]`), tint);
});
