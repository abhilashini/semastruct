import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import '../core/builtins.js';
import { ACCENTS, DEFAULT_ACCENT, DEFAULT_LOOK, DOODLES, LOOKS, MODES, THEME_KEYS, applyTheme } from '../core/themes.js';
import { names, register } from '../core/registry.js';
import { validateConfig } from '../core/validate.js';
import { validateMatrix } from '../core/matrix.js';
import { runApp } from '../core/run.js';
import { providerParams } from '../api/_providers/index.js';

const workout = () => JSON.parse(readFileSync(new URL('./fixtures/apps/workout/config.json', import.meta.url), 'utf8'));
const check = (c) => validateConfig(c, { providers: providerParams() });

test('presets are registered: 5 accents and 3 modes', () => {
  assert.deepEqual(names('accent'), ACCENTS);
  assert.deepEqual(names('mode'), MODES);
  assert.equal(ACCENTS.length, 5);
});

test('every preset combination validates', () => {
  for (const accent of ACCENTS) for (const mode of MODES) {
    const c = workout();
    c.theme = { accent, mode };
    assert.deepEqual(check(c), [], `${accent}/${mode}`);
  }
});

test('theme accepts partial settings and rejects free colors and unknown keys', () => {
  const c = workout();
  c.theme = { accent: 'blush' };
  assert.deepEqual(check(c), []);
  c.theme = { accent: '#ff0000', mode: 'sepia', css: 'body{}' };
  assert.deepEqual(check(c).map((i) => i.path).sort(), ['$.theme.accent', '$.theme.css', '$.theme.mode']);
  c.theme = 'dark';
  assert.deepEqual(check(c).map((i) => i.path), ['$.theme']);
});

test('an extension can register a new accent that then validates', () => {
  register('accent', 'mint', {});
  const c = workout();
  c.theme = { accent: 'mint' };
  assert.deepEqual(check(c), []);
});

test('applyTheme sets data attributes with defaults', () => {
  const el = { dataset: {} };
  applyTheme(el, { accent: 'mist', mode: 'dark' });
  assert.equal(el.dataset.accent, 'mist');
  assert.equal(el.dataset.mode, 'dark');
  applyTheme(el, undefined);
  assert.deepEqual(el.dataset, { accent: DEFAULT_ACCENT, mode: 'auto', ...DEFAULT_LOOK });
});

test('runApp uses an inline matrix and never fetches the file', async () => {
  const config = { data_source: { type: 'local_matrix', file: 'matrix.json' } };
  const matrix = { parts: [{ id: 'a', text: 'Hello {{name}}.' }] };
  const fetchFn = async () => { throw new Error('should not fetch'); };
  const items = await runApp(config, { name: 'there' }, { fetch: fetchFn, matrix });
  assert.equal(items[0].text, 'Hello there.');
});

test('validateMatrix reports shape problems', () => {
  assert.deepEqual(validateMatrix({ parts: [{ id: 'a', text: 'x' }, { id: 'b', by: 'k', text: { y: 'z' } }] }), []);
  assert.deepEqual(validateMatrix({ parts: [] }), []);
  assert.deepEqual(validateMatrix(null), ['matrix must be an object']);
  assert.deepEqual(validateMatrix({}), ['matrix needs an "entries" list (or the older "parts" list)']);
  const msgs = validateMatrix({ parts: [{ text: 'x' }, { id: 'b', text: { y: 'z' } }, { id: 'c', by: 'k', text: { y: 1 } }, { id: 'd', text: 5 }] });
  assert.equal(msgs.length, 4);
});
// ---------- the look: structure, layout, voice, backdrop, cover ----------
/** A workout app whose questions can be read as a sentence. */
const sentenceReady = (c) => { c.questions.forEach((q, n) => { q.phrase = `words ${n}`; }); return c; };
test('every combination of the look choices validates', () => {
  let count = 0;
  for (const structure of LOOKS.structure) for (const layout of LOOKS.layout) for (const voice of LOOKS.voice) for (const backdrop of LOOKS.backdrop) for (const cover of LOOKS.cover) {
    const c = sentenceReady(workout());
    c.theme = { structure, layout, voice, backdrop, cover };
    assert.deepEqual(check(c), [], `${structure}/${layout}/${voice}/${backdrop}/${cover}`);
    count++;
  }
  assert.equal(count, 5 * 5 * 5 * 5 * 7);
});
test('every results layout works with every page layout', () => {
  const layouts = names('layout').filter((l) => l !== 'response'); // the response layout is for matrix apps only
  assert.ok(layouts.includes('timeline'));
  for (const results of layouts) for (const layout of LOOKS.layout) {
    const c = workout();
    c.theme = { layout };
    c.results.layout = results;
    assert.deepEqual(check(c), [], `${layout}/${results}`);
  }
});
test('an unknown look name is refused with the known ones listed', () => {
  for (const key of Object.keys(LOOKS)) {
    const c = workout();
    c.theme = { [key]: 'sparkly' };
    const issues = check(c);
    assert.equal(issues.length, 1, key);
    assert.equal(issues[0].path, `$.theme.${key}`);
    assert.match(issues[0].message, new RegExp(LOOKS[key][0]));
  }
});
test('the old look names are gone', () => {
  for (const [key, name] of [['style', 'poster'], ['fields', 'tiles'], ['density', 'dense'], ['surface', 'flat'], ['flow', 'one']]) {
    const c = workout();
    c.theme = { [key]: name };
    assert.deepEqual(check(c).map((i) => i.path), [`$.theme.${key}`], key);
  }
});
test('every look has a default, and the default is one of its names', () => {
  assert.deepEqual(Object.keys(DEFAULT_LOOK).sort(), Object.keys(LOOKS).sort());
  for (const [key, name] of Object.entries(DEFAULT_LOOK)) assert.ok(LOOKS[key].includes(name), key);
  assert.ok(ACCENTS.includes(DEFAULT_ACCENT));
  assert.deepEqual(THEME_KEYS, ['accent', 'mode', ...Object.keys(LOOKS)]);
});
test('applyTheme marks the page with every choice, and fills in the defaults', () => {
  const target = { dataset: {} };
  applyTheme(target, { voice: 'studio', structure: 'stepper' });
  assert.deepEqual(target.dataset, { accent: DEFAULT_ACCENT, mode: 'auto', ...DEFAULT_LOOK, voice: 'studio', structure: 'stepper' });
});
test('every look name has CSS (so a name cannot exist without a look)', () => {
  const css = readFileSync(new URL('../core/looks.css', import.meta.url), 'utf8');
  for (const [key, list] of Object.entries(LOOKS)) {
    for (const name of list) {
      if (DEFAULT_LOOK[key] === name && ['layout', 'backdrop'].includes(key)) continue; // the plain page is the base style
      const attr = key === 'cover' ? 'data-art' : `data-${key}`; // a cover is drawn by the panel, which carries its name as data-art
      assert.ok(css.includes(`[${attr}="${name}"]`), `${key}="${name}" has no rule in looks.css`);
    }
  }
});
test('every cover drawing is a real file', () => {
  for (const name of DOODLES) {
    assert.ok(LOOKS.cover.includes(name), name);
    const file = new URL(`../core/covers/${name}.svg`, import.meta.url);
    assert.ok(existsSync(file), `${name}.svg is missing`);
    const text = readFileSync(file, 'utf8');
    assert.match(text, /^<\?xml|^<svg/, name);
    assert.doesNotMatch(text, /<script|\son\w+=|javascript:|<foreignObject|href="http/i, `${name}.svg must not carry anything active`);
  }
});
test('a page layout is not a results layout, and the other way round', () => {
  assert.deepEqual(names('layout').sort(), ['grid', 'highlight', 'list', 'response', 'timeline']);
  assert.deepEqual(names('page'), LOOKS.layout);
  const c = workout();
  c.results.layout = 'stack';
  assert.deepEqual(check(c).map((i) => i.path), ['$.results.layout']);
  const d = workout();
  d.theme = { layout: 'grid' };
  assert.deepEqual(check(d).map((i) => i.path), ['$.theme.layout']);
  assert.match(check(d)[0].message, /stack, beside, cover-left/);
});
