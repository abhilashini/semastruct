import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { validateConfig } from '../core/validate.js';
import { register } from '../core/registry.js';

const providers = { youtube: ['q', 'maxResults'], openweather: ['q'], places: ['city', 'tag', 'radius_m'] };
const check = (c) => validateConfig(c, { providers });
const paths = (issues) => issues.map((i) => i.path);

const workout = () => ({
  id: 'workout',
  title: 'Workout picker',
  questions: [
    { id: 'energy', type: 'single', label: 'Energy?', options: [{ label: 'Drained', maps_to: 'gentle' }] },
    { id: 'minutes', type: 'slider', label: 'Minutes', min: 10, max: 60 },
  ],
  data_source: { type: 'api', provider: 'youtube', params: { q: '{{energy}} {{minutes}} workout', maxResults: 6 } },
  results: { layout: 'grid', fields: { title: 'snippet.title', link: 'https://youtu.be/{{id.videoId}}' } },
});

before(() => {
  // Stubs stand in for built-in question types and layouts until those modules exist.
  register('question', 'single', {});
  register('question', 'slider', { validate: (q, bad) => q.min < q.max || bad('min must be less than max') });
  register('layout', 'grid', {});
  register('layout', 'list', {});
});

test('a valid workout config passes', () => {
  assert.deepEqual(check(workout()), []);
});

test('a valid stargazing-style config with transform passes', () => {
  const c = workout();
  c.questions.push({ id: 'max_clouds', type: 'single', label: 'Gear?' });
  c.data_source = { type: 'api', provider: 'openweather', params: { q: '{{energy}}' } };
  c.transform = {
    filter: [{ path: 'clouds.all', op: '<', value: '{{max_clouds}}' }, { path: 'sys.pod', op: 'in', value: ['n'] }],
    sort: { path: 'clouds.all', dir: 'asc' },
    limit: 3,
  };
  assert.deepEqual(check(c), []);
});

test('errors carry JSON paths', () => {
  const c = workout();
  c.questions[0].type = 'dial';
  c.questions[1].min = 99;
  c.results.layout = 'wall';
  c.data_source.provider = 'bing';
  const issues = check(c);
  assert.ok(paths(issues).includes('$.questions[0].type'));
  assert.ok(paths(issues).includes('$.questions[1]'));
  assert.ok(paths(issues).includes('$.results.layout'));
  assert.ok(paths(issues).includes('$.data_source.provider'));
});

test('urls, keys, and unknown params are rejected', () => {
  const c = workout();
  c.data_source.url = 'https://evil.example';
  c.data_source.params.key = 'abc';
  assert.deepEqual(paths(check(c)).sort(), ['$.data_source.params.key', '$.data_source.url']);
});

test('unknown operators are rejected', () => {
  const c = workout();
  c.transform = { filter: [{ path: 'a', op: 'eval', value: 1 }] };
  assert.deepEqual(paths(check(c)), ['$.transform.filter[0].op']);
});

test('placeholders must name a question', () => {
  const c = workout();
  c.data_source.params.q = '{{mood}} workout';
  assert.deepEqual(paths(check(c)), ['$.data_source.params.q']);
});

test('duplicate ids and bad ids are rejected', () => {
  const c = workout();
  c.questions[1].id = 'energy';
  c.data_source.params.q = '{{energy}}';
  c.id = 'Bad Id';
  assert.deepEqual(paths(check(c)).sort(), ['$.id', '$.questions[1].id']);
});

test('local_matrix needs a plain json filename', () => {
  const c = workout();
  c.data_source = { type: 'local_matrix', file: 'matrix.json' };
  assert.deepEqual(check(c), []);
  for (const file of ['../secrets.json', '/etc/passwd', 'a/b.json', 'matrix.js']) {
    c.data_source = { type: 'local_matrix', file };
    assert.deepEqual(paths(check(c)), ['$.data_source.file'], file);
  }
});

test('non-objects and unknown top-level keys are rejected', () => {
  assert.equal(check(null)[0].path, '$');
  const c = workout();
  c.script = 'alert(1)';
  assert.deepEqual(paths(check(c)), ['$.script']);
});
