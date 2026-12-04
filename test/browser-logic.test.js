import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildMatrix } from '../core/matrix.js';
import { buildParams, runApp } from '../core/run.js';
import { resolveFields, safeUrl } from '../core/fields.js';
import { validateConfig } from '../core/validate.js';
import '../core/builtins.js';
import { decodeEntities } from '../api/_lib/provider.js';
import { providerParams } from '../api/_providers/index.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));
const workout = JSON.parse(readFileSync(new URL('./fixtures/apps/workout/config.json', import.meta.url), 'utf8'));

const star = {
  parts: [
    { id: 'situation', by: 'situation_type', text: { project: 'On a project, {{context}}.', incident: 'During an incident, {{context}}.' } },
    { id: 'result', by: 'result_type', text: { time: 'This cut time by {{metric}}.', default: 'The outcome: {{metric}}.' } },
  ],
};

test('matrix: picks text per answer, fills it, joins the parts', () => {
  const [item] = buildMatrix(star, { situation_type: 'project', context: 'I led a migration', result_type: 'time', metric: '30%' });
  assert.equal(item.text, 'On a project, I led a migration. This cut time by 30%.');
  assert.deepEqual(item.parts.map((p) => p.id), ['situation', 'result']);
});

test('matrix: uses default, skips parts with no match, and returns nothing when empty', () => {
  const [item] = buildMatrix(star, { situation_type: 'incident', context: 'I fixed an outage', result_type: 'cost', metric: '$5k' });
  assert.equal(item.text, 'During an incident, I fixed an outage. The outcome: $5k.');
  assert.equal(buildMatrix(star, { situation_type: 'other', result_type: 'time', metric: '1h' })[0].parts.length, 1);
  assert.deepEqual(buildMatrix({ parts: [{ id: 'a', by: 'x', text: { y: 'z' } }] }, { x: 'q' }), []);
  assert.deepEqual(buildMatrix({ parts: [{ id: 'a', by: 'x', text: { y: 'z' } }] }, { x: 'constructor' }), []);
  assert.throws(() => buildMatrix({}, {}), /parts/);
});

test('buildParams fills templates and drops empty params', () => {
  assert.deepEqual(buildParams({ q: '{{a}} {{b}} workout', n: 6, skip: '{{missing}}' }, { a: 'gentle', b: 20 }), { q: 'gentle 20 workout', n: 6 });
});

test('workout config is valid against the real providers and built-ins', () => {
  assert.deepEqual(validateConfig(workout, { providers: providerParams() }), []);
});

test('runApp: api path sends mapped params through the proxy and returns items', async () => {
  const calls = [];
  const fetchFn = async (url) => {
    calls.push(String(url));
    return new Response(JSON.stringify({ items: fixture('youtube-search').items }), { status: 200 });
  };
  const answers = { energy: 'gentle', goal: 'relaxing', minutes: 20, equipment: 'no equipment' };
  const items = await runApp(workout, answers, { fetch: fetchFn, proxyUrl: 'http://x/api/proxy' });
  assert.equal(items.length, 3);
  const q = new URL(calls[0]).searchParams;
  assert.equal(q.get('provider'), 'youtube');
  assert.equal(q.get('q'), 'gentle relaxing no equipment 20 minute workout');
  assert.equal(q.get('maxResults'), '9');
});

test('runApp: surfaces the proxy error message', async () => {
  const fetchFn = async () => new Response(JSON.stringify({ error: 'Too many requests' }), { status: 429 });
  await assert.rejects(runApp(workout, {}, { fetch: fetchFn, proxyUrl: 'http://x/p' }), /Too many requests/);
});

test('runApp: local_matrix loads the file next to the config and applies transform', async () => {
  const config = { data_source: { type: 'local_matrix', file: 'matrix.json' }, transform: { limit: 1 } };
  let requested;
  const fetchFn = async (url) => {
    requested = String(url);
    return new Response(JSON.stringify(star), { status: 200 });
  };
  const items = await runApp(config, { situation_type: 'project', context: 'I shipped it', result_type: 'time', metric: '2x' }, { fetch: fetchFn, configUrl: 'http://localhost:3000/apps/sample-matrix/config.json' });
  assert.equal(requested, 'http://localhost:3000/apps/sample-matrix/matrix.json');
  assert.match(items[0].text, /I shipped it/);
});

test('fields: paths and templates resolve, unsafe urls are dropped', () => {
  const item = { id: { videoId: 'abc' }, snippet: { title: 'Yoga', thumbnails: { medium: { url: 'javascript:alert(1)' } } } };
  const f = resolveFields({ title: 'snippet.title', image: 'snippet.thumbnails.medium.url', link: 'https://youtu.be/{{id.videoId}}', body: 'nope' }, item);
  assert.equal(f.title, 'Yoga');
  assert.equal(f.link, 'https://youtu.be/abc');
  assert.equal(f.image, '');
  assert.equal(f.body, '');
  assert.equal(safeUrl('data:text/html,hi'), '');
  assert.equal(safeUrl('https://example.com/a?b=1'), 'https://example.com/a?b=1');
});

test('fields: markup in data stays as text and is never re-evaluated', () => {
  const f = resolveFields({ title: 'name', body: 'Hi {{name}}' }, { name: '<img src=x onerror=alert(1)> {{secret}}', secret: 'no' });
  assert.equal(f.title, '<img src=x onerror=alert(1)> {{secret}}');
  assert.equal(f.body, 'Hi <img src=x onerror=alert(1)> {{secret}}');
});

test('question types validate their own settings', () => {
  const issues = (config) => validateConfig(config, { providers: providerParams() }).map((i) => i.message);
  const base = () => structuredClone(workout);
  const c = base();
  c.questions[0].options = [];
  c.questions[2].min = 90;
  c.questions[3].default = 'Kettlebell';
  const msgs = issues(c);
  assert.ok(msgs.some((m) => /options must be a non-empty list/.test(m)));
  assert.ok(msgs.some((m) => /min and max/.test(m)));
  assert.ok(msgs.some((m) => /default must match an option label/.test(m)));
});

test('decodeEntities handles YouTube-style escapes once', () => {
  assert.equal(decodeEntities('Tom &amp; Jerry&#39;s &quot;Workout&quot; &#x1F4AA;'), "Tom & Jerry's \"Workout\" 💪");
  assert.equal(decodeEntities('&amp;lt;b&amp;gt;'), '&lt;b&gt;');
  assert.equal(decodeEntities('&#99999999;'), '&#99999999;');
  assert.equal(decodeEntities(undefined), undefined);
});
