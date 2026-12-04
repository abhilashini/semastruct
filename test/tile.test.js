// @ts-check
// The picture on an app's card when it has no drawing, shared by the home page and the admin library.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PATTERNS, TINTS, tileLook } from '../core/tile.js';
const read = (/** @type {string} */ path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const ids = Array.from({ length: 25 }, (_, i) => `app-${String.fromCharCode(97 + i)}`);
test('the first 25 apps each get a different look', () => {
  const looks = ids.map((id) => tileLook(id, ids));
  assert.equal(new Set(looks.map((l) => `${l.pattern}/${l.tint}`)).size, 25);
});
test('neighbouring apps never share a pattern, and never share a tint', () => {
  const looks = ids.map((id) => tileLook(id, ids));
  for (let i = 1; i < looks.length; i++) {
    assert.notEqual(looks[i].pattern, looks[i - 1].pattern, `pattern at ${i}`);
    assert.notEqual(looks[i].tint, looks[i - 1].tint, `tint at ${i}`);
  }
});
test('the look comes from the app\'s place in the project\'s list, so every page that reads that list agrees', () => {
  assert.deepEqual(tileLook('app-c', ids), { pattern: PATTERNS[2], tint: TINTS[4] });
  assert.deepEqual(tileLook('app-c', [...ids]), tileLook('app-c', ids));
  assert.notDeepEqual(tileLook('app-c', [...ids].reverse()), tileLook('app-c', ids), 'a different order is a different place');
});
test('an app that is not in the project\'s list still gets a valid look, the same every time', () => {
  const copy = tileLook('craving-guide-copy', ids);
  assert.deepEqual(copy, tileLook('craving-guide-copy', ids));
  assert.ok(PATTERNS.includes(copy.pattern) && TINTS.includes(copy.tint));
  for (const odd of ['', 'x', 'a'.repeat(300), '\u00e9cole', undefined]) {
    const l = tileLook(/** @type {any} */ (odd), ids);
    assert.ok(PATTERNS.includes(l.pattern) && TINTS.includes(l.tint), String(odd));
  }
});
test('every pattern and every tint has a rule in tile.css, so a new one cannot ship without its drawing', () => {
  const css = read('core/tile.css');
  for (const t of TINTS) assert.ok(css.includes(`.art[data-tint="${t}"]`), t);
  for (const p of PATTERNS) assert.ok(css.includes(`data-pat="${p}"]`), p);
});
test('both pages link the same stylesheet, and both draw the card from tileLook', () => {
  assert.match(read('index.html'), /href="core\/tile\.css"/);
  assert.match(read('core/admin/index.html'), /href="\.\.\/tile\.css"/);
  assert.match(read('core/home.js'), /tileLook\(/);
  assert.match(read('core/admin/ui/library.js'), /tileLook\(/);
});
test('the old letter tile is gone', () => {
  assert.ok(!/\.mono\b/.test(read('core/home.css')));
  assert.ok(!/monogram/.test(read('core/home.js')));
});
