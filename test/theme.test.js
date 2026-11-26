import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../core/builtins.js';
import { ACCENTS, MODES, applyTheme } from '../core/themes.js';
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
  assert.deepEqual(el.dataset, { accent: 'rose', mode: 'dark' });
  applyTheme(el, undefined);
  assert.deepEqual(el.dataset, { accent: 'violet', mode: 'auto' });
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
  assert.deepEqual(validateMatrix({}), ['matrix needs a "parts" list']);
  const msgs = validateMatrix({ parts: [{ text: 'x' }, { id: 'b', text: { y: 'z' } }, { id: 'c', by: 'k', text: { y: 1 } }, { id: 'd', text: 5 }] });
  assert.equal(msgs.length, 4);
});
