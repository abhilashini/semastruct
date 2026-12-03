import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STEPS, STEP_OF_SECTION, neighbour, problemsByStep, stepOfPath, stepsFor } from '../core/admin/steps.js';
import { directionLabels, distinctSample, fieldChoices, matchChoice, opLabel, refineChoices, sampleOf, slotChoices } from '../core/admin/fields.js';
import { providerInfo } from '../api/_providers/index.js';
import { blankConfig } from '../core/admin/model.js';
import { validateConfig, providerNames } from '../core/validate.js';
import { providerSchema } from '../api/_providers/index.js';

const info = JSON.parse(JSON.stringify(providerInfo({})));
const api = (provider) => ({ ...blankConfig(), data_source: { type: 'api', provider, params: {} } });

// ---------- steps ----------
test('there are six steps, in order, each with a hint; "Replies" is only for a matrix', () => {
  assert.deepEqual(STEPS.map((s) => s.id), ['idea', 'questions', 'notes', 'results', 'look', 'publish']);
  assert.deepEqual(stepsFor(api('places')).map((s) => s.id), ['idea', 'questions', 'results', 'look', 'publish']);
  assert.deepEqual(stepsFor({ data_source: { type: 'local_matrix' } }).map((s) => s.id), ['idea', 'questions', 'notes', 'look', 'publish']); // a matrix app has no Results step
  assert.ok(STEPS.every((s) => s.label && s.hint.length > 10));
});

test('every editor section belongs to a step that exists', () => {
  const ids = new Set(STEPS.map((s) => s.id));
  for (const [section, step] of Object.entries(STEP_OF_SECTION)) assert.ok(ids.has(step), `${section} -> ${step}`);
  assert.deepEqual([STEP_OF_SECTION.questions, STEP_OF_SECTION.settings, STEP_OF_SECTION.transform, STEP_OF_SECTION.look], ['questions', 'questions', 'results', 'look']);
});

test('a problem is sent to the step where it is fixed', () => {
  const at = Object.entries({
    '$.id': 'idea', '$.title': 'idea', '$.description': 'idea', '$.data_source.provider': 'idea', '$.data_source.type': 'idea',
    '$.data_source.file': 'idea', '$.matrix': 'notes',
    '$.questions[0].type': 'questions', '$.questions': 'questions', '$.data_source.params.q': 'questions', '$.data_source.params': 'questions',
    '$.transform.filter[0].op': 'results', '$.transform': 'results', '$.results.fields.title': 'results', '$.results': 'results',
    '$.results.layout': 'look', '$.theme.accent': 'look', '$.theme': 'look',
    '$.script': 'results', '$': 'results',
  });
  for (const [path, step] of at) assert.equal(stepOfPath(path), step, path);
  assert.equal(stepOfPath('$.script', true), 'notes', 'a matrix app has no Results step, so its JSON editor is in Replies');
  assert.equal(problemsByStep([{ path: '$.script' }], true).notes, 1);
});

test('every problem the validator can report lands in exactly one step', () => {
  const broken = { id: 'Bad Id', title: '', script: 1, theme: { accent: 'x' }, questions: [{ id: 'a', type: 'nope' }], data_source: { type: 'api', provider: 'places', params: { zzz: 1 } }, transform: { filter: [{ op: '~' }] }, results: { layout: 'wall', fields: { title: 5 } } };
  const issues = validateConfig(broken, { providers: providerSchema() });
  assert.ok(issues.length >= 8);
  const counts = problemsByStep(issues);
  assert.equal(Object.values(counts).reduce((a, b) => a + b, 0), issues.length);
  assert.ok(counts.idea > 0 && counts.questions > 0 && counts.results > 0 && counts.look > 0, JSON.stringify(counts));
  assert.deepEqual(problemsByStep([]), { idea: 0, questions: 0, notes: 0, results: 0, look: 0, publish: 0 });
});

test('neighbours stop at the ends', () => {
  assert.deepEqual([neighbour('idea', -1), neighbour('idea', 1), neighbour('look', 1), neighbour('publish', 1), neighbour('publish', -1)], [null, 'questions', 'publish', null, 'look']);
  assert.equal(neighbour('questions', 1, stepsFor(api('places'))), 'results'); // no notes step without a matrix
  assert.equal(neighbour('nonsense', 1), 'idea'); // an unknown step goes to the first
});

// ---------- field choices ----------
test('an API app can pick from its provider\'s result fields', () => {
  const choices = fieldChoices(api('places'), info);
  assert.deepEqual(choices.map((c) => c.value), ['name', 'distance_m', 'kind', 'https://www.openstreetmap.org/{{osm}}', 'lat', 'lon']);
  assert.deepEqual(choices[0], { label: 'Name', kind: 'text', value: 'name' });
});

test('a matrix app can pick the text it builds; with no kit there is nothing to pick', () => {
  assert.deepEqual(fieldChoices({ data_source: { type: 'local_matrix' } }, info).map((c) => c.value), ['text']);
  assert.deepEqual(fieldChoices(api('places'), undefined), []);
  assert.deepEqual(fieldChoices(api('unknown'), info), []);
  assert.deepEqual(fieldChoices(null, info), []);
});

test('each slot offers only the kinds that suit it', () => {
  const choices = fieldChoices(api('youtube'), info);
  assert.deepEqual(slotChoices('image', choices).map((c) => c.label), ['Thumbnail']);
  assert.deepEqual(slotChoices('link', choices).map((c) => c.label), ['Watch link']);
  assert.deepEqual(slotChoices('title', choices).map((c) => c.label), ['Video title', 'Channel', 'Description']);
  assert.equal(slotChoices('subtitle', fieldChoices(api('places'), info)).some((c) => c.label === 'Distance in metres'), true, 'a number can be a subtitle');
});

test('refine rules can use plain paths to text and numbers only', () => {
  const c = refineChoices(fieldChoices(api('openweather'), info));
  assert.ok(c.every((x) => !x.value.includes('{{') && ['text', 'number'].includes(x.kind)));
  assert.ok(c.some((x) => x.value === 'clouds.all') && !c.some((x) => x.kind === 'image'));
});

test('matching a value finds its choice, and a custom value finds none', () => {
  const choices = fieldChoices(api('places'), info);
  assert.equal(matchChoice('distance_m', choices).label, 'Distance in metres');
  assert.equal(matchChoice('something.else', choices), undefined);
  assert.equal(matchChoice('', choices), undefined);
});

test('every choice of every provider shows a real value from its sample', () => {
  for (const [id, kit] of Object.entries(info)) {
    for (const c of fieldChoices(api(id), info)) assert.ok(sampleOf(c.value, kit.sample.items) !== '', `${id}: "${c.label}" has no sample value`);
  }
});

test('sampleOf shortens long values and copes with nothing', () => {
  assert.equal(sampleOf('a', [{ a: 'x'.repeat(100) }], 10), `${'x'.repeat(9)}…`);
  assert.equal(sampleOf('a', [{}, { a: 'second' }]), 'second', 'it uses the first item that has a value');
  assert.equal(sampleOf('a', []), '');
  assert.equal(sampleOf('a', undefined), '');
  assert.equal(sampleOf('{{x}}-{{y}}', [{ x: 1, y: 2 }]), '1-2');
  assert.equal(sampleOf('{{x}}-{{missing}}', [{ x: 1 }]), '');
  assert.equal(sampleOf('list', [{ list: ['a', 'b'] }]), 'a, b');
});

test('the different sample values of a field, for suggesting test values', () => {
  assert.deepEqual(distinctSample('weather[0].main', info.openweather.sample.items).sort(), ['Clear', 'Clouds', 'Rain'].filter((v) => info.openweather.sample.items.some((i) => i.weather[0].main === v)).sort());
  assert.equal(distinctSample('sys.pod', info.openweather.sample.items).length, 2);
  assert.deepEqual(distinctSample('n', [{ n: 1 }, { n: 1 }, { n: 2 }]), ['1', '2']);
  assert.equal(distinctSample('n', Array.from({ length: 30 }, (_, i) => ({ n: i }))).length, 8);
  assert.deepEqual(distinctSample('n', undefined), []);
});

test('operators and directions in plain words', () => {
  assert.deepEqual(['<', '>', '==', 'in'].map(opLabel), ['is less than', 'is more than', 'is exactly', 'is one of']);
  assert.equal(opLabel('startsWith'), 'startsWith', 'an operator an extension added is shown as it is');
  assert.deepEqual(directionLabels('number'), { asc: 'lowest first', desc: 'highest first' });
  assert.deepEqual(directionLabels('text'), { asc: 'A to Z', desc: 'Z to A' });
  assert.deepEqual(directionLabels(undefined), { asc: 'lowest first', desc: 'highest first' });
});
