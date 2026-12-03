import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bindingOf, danglingQuestions, orderBySettings, questionUsage, questionsOf, readBindings, valueOf, writeBinding, writeBindings } from '../core/admin/bindings.js';
import { renameQuestion, addQuestion, blankConfig } from '../core/admin/model.js';
import { providers } from '../api/_providers/index.js';

// ---------- a small seeded generator, so a failure can be replayed (no dependency) ----------
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, list) => list[Math.floor(r() * list.length)];
const WORDS = ['recipe', 'quick', 'near', 'best', 'gentle', 'workout', 'minute', 'and', '50', 'a-b', 'x=y'];
const IDS = ['city', 'vibe', 'time', 'diet', 'cuisine', 'minutes', 'q1', 'topic_x'];

/** A random param value in canonical form: what the admin itself would write. */
function randomValue(r, param) {
  const kind = pick(r, ['absent', 'fixed', 'fixedNumber', 'question', 'text', 'text']);
  if (kind === 'absent') return undefined;
  if (kind === 'fixedNumber') return Math.floor(r() * 1000);
  if (kind === 'fixed') return pick(r, WORDS);
  if (kind === 'question') return `{{${pick(r, IDS)}}}`;
  // words and answers, one space between pieces, at least one answer; a lone answer is a "question", so add a word
  const parts = [];
  const n = 2 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) parts.push(r() < 0.5 ? `{{${pick(r, IDS)}}}` : pick(r, WORDS));
  if (!parts.some((p) => p.startsWith('{{'))) parts[0] = `{{${pick(r, IDS)}}}`;
  if (parts.length === 1) parts.push(pick(r, WORDS));
  return parts.join(' ');
}

function randomConfig(r) {
  const [id, kit] = pick(r, Object.entries(providers));
  const params = {};
  for (const p of kit.inputs) {
    const v = randomValue(r, p);
    if (v !== undefined) params[p.name] = v;
  }
  return { id: 'x', title: 'X', questions: [], data_source: { type: 'api', provider: id, params }, results: { layout: 'grid', fields: {} } };
}

const SEEDS = process.env.PBT_SEED ? [Number(process.env.PBT_SEED)] : [1, 2, 3, 4, 5];
const CASES = 120;
/** Run a property over many generated cases. On failure, say which seed and case to replay. */
function property(name, fn) {
  test(name, () => {
    for (const seed of SEEDS) {
      const r = rng(seed);
      for (let i = 0; i < CASES; i++) {
        const config = randomConfig(r);
        try { fn(config, r); } catch (e) { e.message = `${e.message}\n  replay: PBT_SEED=${seed}, case ${i}\n  config: ${JSON.stringify(config.data_source)}`; throw e; }
      }
    }
  });
}

// ---------- Property 1: bindings round trip ----------
property('Property 1: reading a config\'s bindings and writing them back gives the same config', (config) => {
  const kit = providers[config.data_source.provider];
  const back = writeBindings(config, readBindings(config, kit));
  assert.deepEqual(back, config);
});

property('Property 1 (other direction): a binding that is written reads back the same', (config) => {
  const kit = providers[config.data_source.provider];
  for (const b of readBindings(config, kit)) {
    const { required, groups, ...binding } = b;
    const again = readBindings(writeBinding(config, binding), kit).find((x) => x.param === b.param);
    assert.deepEqual({ ...again, required, groups }, b);
  }
});

property('Reading is stable: write then read then write changes nothing more', (config) => {
  const kit = providers[config.data_source.provider];
  const once = writeBindings(config, readBindings(config, kit));
  const twice = writeBindings(once, readBindings(once, kit));
  assert.deepEqual(twice, once);
});

property('every answer in a template is listed, once, in order of first use', (config) => {
  for (const [param, value] of Object.entries(config.data_source.params)) {
    const expected = typeof value === 'string' ? [...new Set([...value.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]))] : [];
    assert.deepEqual(questionsOf(bindingOf(param, value)), expected, param);
  }
});

property('questionUsage and danglingQuestions agree with the templates', (config) => {
  const used = new Set(Object.keys(questionUsage(config)));
  const fromTemplates = new Set(Object.values(config.data_source.params).flatMap((v) => (typeof v === 'string' ? [...v.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]) : [])));
  assert.deepEqual([...used].sort(), [...fromTemplates].sort());
  assert.deepEqual(danglingQuestions(config).sort(), [...fromTemplates].sort()); // this config defines no questions
});

// ---------- plain examples ----------
test('the four kinds', () => {
  assert.deepEqual(bindingOf('q', undefined), { param: 'q', kind: 'unbound' });
  assert.deepEqual(bindingOf('q', ''), { param: 'q', kind: 'unbound' });
  assert.deepEqual(bindingOf('q', '   '), { param: 'q', kind: 'unbound' });
  assert.deepEqual(bindingOf('n', 9), { param: 'n', kind: 'fixed', value: 9 });
  assert.deepEqual(bindingOf('u', 'metric'), { param: 'u', kind: 'fixed', value: 'metric' });
  assert.deepEqual(bindingOf('tag', '{{vibe}}'), { param: 'tag', kind: 'question', question: 'vibe' });
  assert.deepEqual(bindingOf('q', '{{diet}} {{cuisine}} recipe'), { param: 'q', kind: 'text', template: '{{diet}} {{cuisine}} recipe' });
  assert.deepEqual(bindingOf('q', 'best {{diet}}'), { param: 'q', kind: 'text', template: 'best {{diet}}' });
});

test('spaces inside the braces are tolerated and tidied when written back', () => {
  assert.deepEqual(bindingOf('tag', '{{ vibe }}'), { param: 'tag', kind: 'question', question: 'vibe' });
  assert.equal(valueOf(bindingOf('tag', '{{ vibe }}')), '{{vibe}}');
});

test('junk values never throw and are treated as fixed', () => {
  for (const junk of [null, true, false, 0, [], ['{{a}}'], { a: 1 }, NaN]) {
    assert.doesNotThrow(() => bindingOf('p', junk), String(junk));
  }
  assert.equal(bindingOf('p', null).kind, 'unbound');
  assert.equal(bindingOf('p', 0).kind, 'fixed');
  assert.equal(bindingOf('p', false).kind, 'fixed');
});

test('readBindings lists every param of the kit in order, with required flags and either-or groups', () => {
  const config = { data_source: { type: 'api', provider: 'openweather', params: { q: '{{city}}', units: 'imperial' } } };
  const rows = readBindings(config, providers.openweather);
  assert.deepEqual(rows.map((r) => [r.param, r.kind, r.groups]), [['q', 'question', [0]], ['lat', 'unbound', [1]], ['lon', 'unbound', [1]], ['units', 'fixed', []]]);
  const places = readBindings({ data_source: { type: 'api', provider: 'places', params: {} } }, providers.places);
  assert.deepEqual(places.map((r) => [r.param, r.required]), [['city', true], ['tag', true], ['radius_m', false]]);
});

test('a matrix app has no bindings to read, and writing to it changes nothing', () => {
  const config = { data_source: { type: 'local_matrix', file: 'matrix.json' } };
  assert.ok(readBindings(config, providers.places).every((r) => r.kind === 'unbound'));
  assert.equal(writeBinding(config, { param: 'city', kind: 'fixed', value: 'x' }), config);
});

test('writing keeps the other params and their order, does not mutate, and unbound removes the key', () => {
  const config = { data_source: { type: 'api', provider: 'places', params: { city: '{{city}}', tag: '{{vibe}}', radius_m: 1500 } } };
  const frozen = structuredClone(config);
  const next = writeBinding(config, { param: 'tag', kind: 'text', template: 'best {{vibe}}' });
  assert.deepEqual(Object.keys(next.data_source.params), ['city', 'tag', 'radius_m']);
  assert.equal(next.data_source.params.tag, 'best {{vibe}}');
  assert.deepEqual(config, frozen);
  assert.deepEqual(writeBinding(config, { param: 'radius_m', kind: 'unbound' }).data_source.params, { city: '{{city}}', tag: '{{vibe}}' });
});

test('renaming a question keeps its bindings pointing at it', () => {
  let config = { ...blankConfig(), data_source: { type: 'api', provider: 'youtube', params: { q: '{{topic}} workout', maxResults: 6 } } };
  assert.deepEqual(questionUsage(config), { topic: ['q'] });
  config = renameQuestion(config, 0, 'subject');
  assert.deepEqual(questionUsage(config), { subject: ['q'] });
  assert.deepEqual(danglingQuestions(config), []);
  assert.deepEqual(danglingQuestions({ ...config, questions: [] }), ['subject']);
});

test('a question used by several params lists all of them', () => {
  const config = { questions: [{ id: 'city' }], data_source: { type: 'api', provider: 'places', params: { city: '{{city}}', tag: 'x {{city}}' } } };
  assert.deepEqual(questionUsage(config), { city: ['city', 'tag'] });
});
test('orderBySettings puts the questions in the order of the settings, and leaves the others where they are', () => {
  const q = (id) => ({ id, type: 'text', label: id });
  const config = { data_source: { type: 'api', params: { city: '{{where}}', activity: '{{what}}', note: 'x {{why}}' } }, questions: [q('what'), q('extra'), q('where'), q('why')] };
  const out = orderBySettings(config, ['city', 'activity', 'note']);
  assert.deepEqual(out.questions.map((x) => x.id), ['where', 'extra', 'what', 'why']);
  assert.deepEqual(config.questions.map((x) => x.id), ['what', 'extra', 'where', 'why'], 'the original is not changed');
  assert.equal(orderBySettings(out, ['city', 'activity', 'note']), out, 'already in order: the same object comes back');
  assert.deepEqual(orderBySettings(config, ['activity', 'city']).questions.map((x) => x.id).slice(0, 3), ['what', 'extra', 'where'], 'a different list order gives a different result');
});
