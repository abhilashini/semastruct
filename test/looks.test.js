import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../core/builtins.js';
import { PRESETS, applyPreset, lookOf, presetOf, setLook } from '../core/admin/looks.js';
import { LOOKS, DEFAULT_LOOK } from '../core/themes.js';
import { names } from '../core/registry.js';
import { validateConfig } from '../core/validate.js';
import { providerParams } from '../api/_providers/index.js';
const adventure = () => JSON.parse(readFileSync(new URL('../apps/adventure/config.json', import.meta.url), 'utf8'));
const check = (c) => validateConfig(c, { providers: providerParams() });
test('every preset is made only of names the core knows, and validates on a real app', () => {
  for (const p of PRESETS) {
    for (const key of Object.keys(LOOKS)) assert.ok(LOOKS[key].includes(p.look[key]), `${p.id}.${key}=${p.look[key]}`);
    assert.ok(names('layout').includes(p.look.layout), `${p.id} layout`);
    assert.deepEqual(check(applyPreset(adventure(), p.id)), [], p.id);
  }
});
test('presets are different from each other, and each is recognised after it is applied', () => {
  assert.equal(new Set(PRESETS.map((p) => JSON.stringify(p.look))).size, PRESETS.length);
  for (const p of PRESETS) assert.equal(presetOf(applyPreset(adventure(), p.id)), p.id);
});
test('choices equal to the default are left out, so a plain app stays small', () => {
  const plain = applyPreset(adventure(), 'plain');
  assert.equal(plain.theme?.voice, undefined);
  assert.deepEqual(plain.theme, { accent: 'green' }); // the accent is not part of a preset
  const poster = applyPreset(adventure(), 'poster');
  assert.deepEqual(poster.theme, { accent: 'green', voice: 'poster', fields: 'tiles', surface: 'raised' });
  assert.equal(poster.results.layout, 'list');
});
test('a preset leaves the accent and mode alone, and the questions untouched', () => {
  const base = { ...adventure(), theme: { accent: 'rose', mode: 'dark' } };
  const out = applyPreset(base, 'concierge');
  assert.equal(out.theme.accent, 'rose');
  assert.equal(out.theme.mode, 'dark');
  assert.deepEqual(out.questions, base.questions);
});
test('after one fine-tune change no preset matches; changing it back matches again', () => {
  const c = applyPreset(adventure(), 'guide');
  const tweaked = setLook(c, 'density', 'dense');
  assert.equal(presetOf(tweaked), null);
  assert.equal(presetOf(setLook(tweaked, 'density', 'spacious')), 'guide');
});
test('an empty theme is removed rather than left as {}', () => {
  const c = { ...adventure() };
  delete c.theme;
  assert.equal('theme' in setLook(setLook(c, 'voice', 'poster'), 'voice', 'plain'), false);
});
test('lookOf fills in the defaults, and every look choice has a default', () => {
  const c = adventure();
  assert.deepEqual(lookOf(c), { ...DEFAULT_LOOK, layout: 'list' });
});
test('an unknown preset changes nothing', () => {
  const c = adventure();
  assert.deepEqual(applyPreset(c, 'nope'), c);
});
