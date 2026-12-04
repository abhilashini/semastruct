import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../core/builtins.js';
import { PRESETS, applyPreset, lookOf, presetOf, setLook } from '../core/admin/looks.js';
import { DEFAULT_ACCENT, DEFAULT_LOOK, LOOKS } from '../core/themes.js';
import { names } from '../core/registry.js';
import { validateConfig } from '../core/validate.js';
import { providerParams } from '../api/_providers/index.js';
const adventure = () => JSON.parse(readFileSync(new URL('./fixtures/apps/adventure/config.json', import.meta.url), 'utf8'));
const star = () => JSON.parse(readFileSync(new URL('./fixtures/apps/star/config.json', import.meta.url), 'utf8'));
const check = (c) => validateConfig(c, { providers: providerParams() });
/** Sentence presets need words before each answer; a real app has them. */
const withWords = (c) => { for (const [n, q] of c.questions.entries()) q.phrase ??= `words ${n}`; return c; };
test('every starting point is made only of names the core knows, and validates on a real app', () => {
  for (const p of PRESETS) {
    for (const key of Object.keys(DEFAULT_LOOK)) assert.ok(LOOKS[key].includes(p.look[key]), `${p.id}.${key}=${p.look[key]}`);
    assert.ok(names('accent').includes(p.look.accent), `${p.id} accent`);
    assert.ok(names('layout').includes(p.look.results) && p.look.results !== 'response', `${p.id} results layout`);
    assert.deepEqual(check(withWords(applyPreset(adventure(), p.id))), [], p.id);
  }
});
test('starting points are different from each other, and each is recognised after it is applied', () => {
  assert.equal(new Set(PRESETS.map((p) => JSON.stringify(p.look))).size, PRESETS.length);
  for (const p of PRESETS) assert.equal(presetOf(applyPreset(adventure(), p.id)), p.id);
});
test('choices equal to the default are left out, so a plain app stays small', () => {
  const plain = setLook(setLook(adventure(), 'accent', 'lagoon'), 'voice', 'sans');
  assert.equal(plain.theme, undefined);
  const studio = applyPreset(adventure(), 'studio');
  assert.deepEqual(studio.theme, { accent: 'blush', structure: 'sentence', layout: 'cover-right', voice: 'studio', backdrop: 'zigzag', cover: 'running' });
  assert.equal(studio.results.layout, 'highlight');
});
test('a starting point leaves the light or dark mode alone, and the questions untouched', () => {
  const base = { ...adventure(), theme: { accent: 'blush', mode: 'dark' } };
  const out = applyPreset(base, 'sticker-book');
  assert.equal(out.theme.mode, 'dark');
  assert.equal(out.theme.accent, 'tangerine');
  assert.deepEqual(out.questions, base.questions);
});
test('an app that writes its own replies keeps its results layout', () => {
  const out = applyPreset(star(), 'studio');
  assert.equal(out.results.layout, 'response');
  assert.equal(presetOf(out), 'studio');
});
test('after one fine-tune change no starting point matches; changing it back matches again', () => {
  const c = applyPreset(adventure(), 'two-tone');
  const tweaked = setLook(c, 'backdrop', 'dots');
  assert.equal(presetOf(tweaked), null);
  assert.equal(presetOf(setLook(tweaked, 'backdrop', 'wash')), 'two-tone');
});
test('an empty theme is removed rather than left as {}', () => {
  const c = { ...adventure() };
  delete c.theme;
  assert.equal('theme' in setLook(setLook(c, 'voice', 'studio'), 'voice', 'sans'), false);
});
test('the results layout is a look choice that lives in results.layout', () => {
  const out = setLook(adventure(), 'results', 'grid');
  assert.equal(out.results.layout, 'grid');
  assert.equal(lookOf(out).results, 'grid');
  assert.equal(out.theme.layout, undefined); // not the page layout
});
test('lookOf fills in the defaults, and every look choice has a default', () => {
  const c = { ...adventure() };
  delete c.theme;
  assert.deepEqual(lookOf(c), { ...DEFAULT_LOOK, accent: DEFAULT_ACCENT, results: 'list' });
});
test('an unknown starting point changes nothing', () => {
  const c = adventure();
  assert.deepEqual(applyPreset(c, 'nope'), c);
});
test('the swatches in the admin are the real accent colours', async () => {
  const { ACCENT_FILL } = await import('../core/admin/looks.js');
  const css = readFileSync(new URL('../core/style.css', import.meta.url), 'utf8');
  assert.deepEqual(Object.keys(ACCENT_FILL), names('accent'));
  for (const [name, fill] of Object.entries(ACCENT_FILL)) {
    const block = new RegExp(`\\[data-accent="${name}"\\]\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? new RegExp(`:root, \\[data-accent="${name}"\\]\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
    assert.equal(/--a-l:\s*(#[0-9a-f]{6})/i.exec(block)?.[1].toLowerCase(), fill, name);
  }
});
test('the quote keeps only what was written, and no quote at all when nothing was', async () => {
  const { setQuote } = await import('../core/admin/looks.js');
  let c = setQuote(adventure(), 'text', 'It just shows me one.');
  c = setQuote(c, 'by', 'Priya');
  assert.deepEqual(c.quote, { text: 'It just shows me one.', by: 'Priya' });
  assert.deepEqual(check({ ...c, theme: { cover: 'quote' } }), []);
  c = setQuote(c, 'by', '  ');
  assert.deepEqual(c.quote, { text: 'It just shows me one.' });
  assert.equal('quote' in setQuote(c, 'text', ''), false);
  assert.equal('quote' in adventure(), false);
});
test('the Look step can say how many questions still need words for a sentence', async () => {
  const { sentenceWords, setLook } = await import('../core/admin/looks.js');
  const plain = adventure();
  assert.deepEqual(sentenceWords(plain), { asked: false, total: 3, missing: 3 });
  const ask = setLook(plain, 'structure', 'sentence');
  assert.deepEqual(sentenceWords(ask), { asked: true, total: 3, missing: 3 });
  ask.questions[0].phrase = 'I am in';
  ask.questions[1].phrase = '   ';
  assert.equal(sentenceWords(ask).missing, 2);
  assert.equal(sentenceWords({ ...ask, questions: [...ask.questions, { id: 'm', type: 'multi', label: 'x', options: [{ label: 'a' }] }] }).total, 3); // multiple choice stays outside the sentence
});
test('size: three names, medium is the default and is left out of the file, and the old Mono voice is gone', () => {
  assert.deepEqual(LOOKS.size, ['small', 'medium', 'large']);
  assert.equal(DEFAULT_LOOK.size, 'medium');
  assert.equal('size' in (setLook(setLook(adventure(), 'size', 'small'), 'size', 'medium').theme ?? {}), false);
  assert.equal(setLook(adventure(), 'size', 'large').theme.size, 'large');
  assert.equal(LOOKS.voice.includes('mono'), false);
  assert.equal(LOOKS.voice.includes('poster'), true);
  const c = withWords(adventure());
  c.theme = { voice: 'mono' };
  assert.equal(check(c)[0].path, '$.theme.voice');
});
