import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../core/builtins.js';
import { ACCENTS, DEFAULT_LOOK, LOOKS, MODES, THEME_KEYS, applyTheme } from '../core/themes.js';
import { names, register } from '../core/registry.js';
import { validateConfig } from '../core/validate.js';
import { validateMatrix } from '../core/matrix.js';
import { runApp } from '../core/run.js';
import { providerParams } from '../api/_providers/index.js';

const workout = () => JSON.parse(readFileSync(new URL('../apps/workout/config.json', import.meta.url), 'utf8'));
const check = (c) => validateConfig(c, { providers: providerParams() });

test('presets are registered: 6 accents and 3 modes', () => {
  assert.deepEqual(names('accent'), ACCENTS);
  assert.deepEqual(names('mode'), MODES);
  assert.equal(ACCENTS.length * MODES.length * 3, 54); // x 3 layouts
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
  c.theme = { accent: 'teal' };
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
  applyTheme(el, { accent: 'rose', mode: 'dark' });
  assert.equal(el.dataset.accent, 'rose');
  assert.equal(el.dataset.mode, 'dark');
  applyTheme(el, undefined);
  assert.deepEqual(el.dataset, { accent: 'violet', mode: 'auto', ...DEFAULT_LOOK });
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
// ---------- the look: style, fields, density, surface, flow ----------
test('every combination of the look choices validates, with every layout', () => {
  const layouts = names('layout').filter((l) => l !== 'response'); // the response layout is for matrix apps only
  assert.ok(layouts.includes('timeline'));
  let count = 0;
  for (const style of LOOKS.style) for (const fields of LOOKS.fields) for (const density of LOOKS.density) for (const surface of LOOKS.surface) for (const flow of LOOKS.flow) for (const layout of layouts) {
    const c = workout();
    c.theme = { style, fields, density, surface, flow };
    c.results.layout = layout;
    assert.deepEqual(check(c), [], `${style}/${fields}/${density}/${surface}/${flow}/${layout}`);
    count++;
  }
  assert.equal(count, 6 * 5 * 3 * 4 * 2 * layouts.length);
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
test('every look has a default, and the default is one of its names', () => {
  assert.deepEqual(Object.keys(DEFAULT_LOOK).sort(), Object.keys(LOOKS).sort());
  for (const [key, name] of Object.entries(DEFAULT_LOOK)) assert.ok(LOOKS[key].includes(name), key);
  assert.deepEqual(THEME_KEYS, ['accent', 'mode', ...Object.keys(LOOKS)]);
});
test('applyTheme marks the page with every choice, and fills in the defaults', () => {
  const target = { dataset: {} };
  applyTheme(target, { style: 'terminal', flow: 'one' });
  assert.deepEqual(target.dataset, { accent: 'violet', mode: 'auto', style: 'terminal', fields: 'pills', density: 'balanced', surface: 'card', flow: 'one' });
});
test('every look name has CSS (so a name cannot exist without a look)', () => {
  const css = readFileSync(new URL('../core/looks.css', import.meta.url), 'utf8');
  for (const [key, list] of Object.entries(LOOKS)) {
    for (const name of list) {
      if (DEFAULT_LOOK[key] === name || key === 'flow') continue; // flow is behaviour, done in boot.js // the default is the base style in style.css
      assert.ok(css.includes(`[data-${key}="${name}"]`), `${key}="${name}" has no rule in looks.css`);
    }
  }
});
