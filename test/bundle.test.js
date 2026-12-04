import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import '../core/builtins.js';
import { providerParams } from '../api/_providers/index.js';
import { MAX_BYTES, makeBundle, parseBundle } from '../core/admin/bundle.js';
import { blankConfig, setIn } from '../core/admin/model.js';

const providers = providerParams();
const opts = { providers };
// The sample apps in test/fixtures/apps (an API app with a sort, one without, and a matrix app), so this holds whatever apps/ contains.
const appsDir = new URL('./fixtures/apps/', import.meta.url);
const repoApps = readdirSync(appsDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(new URL(`${d.name}/config.json`, appsDir)))
  .map((d) => {
    const config = JSON.parse(readFileSync(new URL(`${d.name}/config.json`, appsDir), 'utf8'));
    const file = config.data_source.type === 'local_matrix' ? config.data_source.file : undefined;
    return { name: d.name, config, matrix: file ? JSON.parse(readFileSync(new URL(`${d.name}/${file}`, appsDir), 'utf8')) : undefined };
  });

const matrixConfig = () => ({ ...blankConfig(), data_source: { type: 'local_matrix', file: 'matrix.json' } });
const matrix = { parts: [{ id: 'a', text: 'Hello {{topic}}.' }] };

test('Property 1: every sample app survives state -> bundle -> parse unchanged', () => {
  assert.deepEqual(repoApps.map((a) => a.name).sort(), ['adventure', 'star', 'workout']);
  for (const { name, config, matrix: m } of repoApps) {
    const state = setIn(config, ['title'], config.title); // pass through the model, a no-op edit
    const made = makeBundle(state, m, opts);
    assert.equal(made.ok, true, name);
    const parsed = parseBundle(made.text, opts);
    assert.equal(parsed.ok, true, name);
    assert.deepEqual(parsed.config, config, name);
    assert.deepEqual(parsed.matrix, m, name);
  }
});

test('Property 2: invalid apps are never bundled or parsed', () => {
  const bad = setIn(blankConfig(), ['results', 'layout'], 'wall');
  const made = makeBundle(bad, undefined, opts);
  assert.equal(made.ok, false);
  assert.equal(made.issues[0].path, '$.results.layout');
  const text = JSON.stringify({ semastruct: 1, config: bad });
  assert.equal(parseBundle(text, opts).ok, false);
});

test('matrix is required for local_matrix and refused otherwise', () => {
  assert.equal(makeBundle(matrixConfig(), undefined, opts).ok, false);
  assert.equal(makeBundle(matrixConfig(), matrix, opts).ok, true);
  assert.deepEqual(makeBundle(blankConfig(), matrix, opts).issues.map((i) => i.path), ['$.matrix']);
  assert.equal(makeBundle(matrixConfig(), { nope: 1 }, opts).ok, false);
});

test('parse refuses bad JSON, wrong versions, extra keys, and oversize files', () => {
  assert.match(parseBundle('{ nope', opts).issues[0].message, /Not valid JSON/);
  assert.equal(parseBundle('[]', opts).ok, false);
  assert.equal(parseBundle('null', opts).ok, false);
  assert.equal(parseBundle(JSON.stringify({ semastruct: 2, config: blankConfig() }), opts).issues[0].path, '$.semastruct');
  assert.equal(parseBundle(JSON.stringify({ semastruct: 1, config: blankConfig(), script: 'x' }), opts).issues[0].path, '$.script');
  assert.match(parseBundle('x'.repeat(MAX_BYTES + 1), opts).issues[0].message, /200 KB/);
  assert.equal(parseBundle(42, opts).ok, false);
});

test('a bundle cannot smuggle a url or key into a data source', () => {
  const c = blankConfig();
  c.data_source = { ...c.data_source, url: 'https://evil.example', params: { q: 'x', key: 'secret' } };
  const r = parseBundle(JSON.stringify({ semastruct: 1, config: c }), opts);
  assert.equal(r.ok, false);
  assert.deepEqual(r.issues.map((i) => i.path).sort(), ['$.data_source.params.key', '$.data_source.url']);
});

test('oversize apps are refused on export', () => {
  const big = matrixConfig();
  const huge = { parts: [{ id: 'a', text: 'x'.repeat(MAX_BYTES) }] };
  assert.match(makeBundle(big, huge, opts).issues[0].message, /200 KB/);
});
