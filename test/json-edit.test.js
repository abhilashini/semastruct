import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../core/builtins.js';
import { providerParams } from '../api/_providers/index.js';
import { validateConfig } from '../core/validate.js';
import { applyConfigText, applyTransformText, notDrawable, parseJson, toText } from '../core/admin/json-edit.js';
import { blankConfig, setIn, updateQuestion, setProvider, addFilter } from '../core/admin/model.js';

const workout = JSON.parse(readFileSync(new URL('./fixtures/apps/workout/config.json', import.meta.url), 'utf8'));

test('parseJson returns the parser message on a syntax error', () => {
  assert.equal(parseJson('{"a":1}').ok, true);
  const bad = parseJson('{ nope');
  assert.equal(bad.ok, false);
  assert.ok(bad.message.length > 5);
});

test('the whole-config box: round trip is lossless', () => {
  const result = applyConfigText(toText(workout));
  assert.equal(result.ok, true);
  assert.deepEqual(result.config, workout);
  assert.deepEqual(validateConfig(result.config, { providers: providerParams() }), []);
});

test('a syntax error never produces a config (so the form state cannot be overwritten)', () => {
  for (const text of ['', '{', '{"questions": [', 'undefined', '{"a": 1,}']) assert.equal(applyConfigText(text).ok, false, JSON.stringify(text));
});

test('configs the form cannot draw are refused with a reason', () => {
  const cases = {
    'null': /must be an object/, '[]': /must be an object/, '"text"': /must be an object/,
    '{}': /"questions" must be a list/,
    '{"questions": "x"}': /"questions" must be a list/,
    '{"questions": [null]}': /Every question/,
    '{"questions": [{"id": "a"}]}': /Every question/,
    '{"questions": [], "data_source": []}': /"data_source" must be an object/,
    '{"questions": [], "data_source": {}}': /"results" must be an object/,
    '{"questions": [], "data_source": {}, "results": {"fields": 5}}': /results\.fields/,
    '{"questions": [], "data_source": {}, "results": {}, "transform": {"filter": 3}}': /transform\.filter/,
    '{"questions": [], "data_source": {}, "results": {}, "theme": "dark"}': /"theme"/,
  };
  for (const [text, reason] of Object.entries(cases)) {
    const r = applyConfigText(text);
    assert.equal(r.ok, false, text);
    assert.match(r.message, reason, text);
  }
});

test('a drawable but invalid config IS applied, so the validator can list its problems', () => {
  const c = structuredClone(workout);
  c.results.layout = 'wall';
  c.secret = 'x';
  const r = applyConfigText(JSON.stringify(c));
  assert.equal(r.ok, true);
  const paths = validateConfig(r.config, { providers: providerParams() }).map((i) => i.path).sort();
  assert.deepEqual(paths, ['$.results.layout', '$.secret']);
});

test('the transform box sets, replaces, and clears the transform', () => {
  const base = blankConfig();
  let r = applyTransformText(base, '{ "limit": 2, "sort": { "path": "a" } }');
  assert.deepEqual(r.config.transform, { limit: 2, sort: { path: 'a' } });
  r = applyTransformText(r.config, '{ "limit": 5 }');
  assert.deepEqual(r.config.transform, { limit: 5 });
  for (const text of ['', '   ', 'null', '{}']) assert.equal('transform' in applyTransformText(r.config, text).config, false, JSON.stringify(text));
  assert.equal(applyTransformText(base, '[1]').ok, false);
  assert.equal(applyTransformText(base, '"x"').ok, false);
  assert.equal(applyTransformText(base, '{ nope').ok, false);
  assert.equal(applyTransformText(base, '{"filter": 3}').ok, false);
  assert.ok(!('transform' in base)); // input untouched
});

test('Requirement 6.3: form edits keep keys the form has no field for', () => {
  let c = structuredClone(workout);
  c.questions[0].note = 'internal'; // a key no form field exists for
  c.questions[0].vendor = { x: 1 };
  c = updateQuestion(c, 0, { label: 'Changed' });
  c = addFilter(c);
  c = setIn(c, ['results', 'layout'], 'list');
  assert.deepEqual([c.questions[0].note, c.questions[0].vendor, c.questions[0].label], ['internal', { x: 1 }, 'Changed']);
  // ...and they survive a trip through the JSON box
  assert.deepEqual(applyConfigText(toText(c)).config.questions[0].vendor, { x: 1 });
});

test('notDrawable accepts every config the model can produce', () => {
  let c = blankConfig();
  c = setProvider(c, 'places', ['city', 'tag', 'radius_m']);
  c = addFilter(c);
  assert.equal(notDrawable(c), null);
  assert.equal(notDrawable(workout), null);
});

test('toText prints undefined as empty and objects pretty', () => {
  assert.equal(toText(undefined), '');
  assert.equal(toText({ a: 1 }), '{\n  "a": 1\n}');
});
