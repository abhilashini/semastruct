import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import '../core/builtins.js';
import { providerParams } from '../api/_providers/index.js';
import { blankConfig, setIn } from '../core/admin/model.js';
import { GenerateError, generateApp } from '../scripts/lib/generate.js';
import { readManifest, upsertApp } from '../scripts/lib/manifest.js';
import { validateApps } from '../scripts/validate-config.js';

const providers = providerParams();
const opts = { providers };
const workout = JSON.parse(readFileSync(new URL('./fixtures/apps/workout/config.json', import.meta.url), 'utf8'));
const matrixApp = () => ({
  config: { ...blankConfig(), id: 'star', title: 'STAR helper', data_source: { type: 'local_matrix', file: 'matrix.json' }, results: { layout: 'highlight', fields: { body: 'text' } } },
  matrix: { parts: [{ id: 'a', text: 'Hello {{topic}}.' }] },
});

/** A temp parent holding an apps/ folder, so we can prove nothing escapes it. */
function sandbox() {
  const parent = mkdtempSync(join(tmpdir(), 'gen-'));
  const apps = join(parent, 'apps');
  mkdirSync(apps);
  return { parent, apps };
}
const tree = (dir) => readdirSync(dir, { recursive: true }).sort();
const code = (fn) => { try { fn(); } catch (e) { return e instanceof GenerateError ? e.code : `other:${e.message}`; } return 'no error'; };

test('Property 3: a generated app is valid, runnable, and equal to its config', async () => {
  const { apps } = sandbox();
  const out = generateApp(apps, { config: workout }, opts);
  assert.deepEqual(out.files.sort(), ['workout/app.js', 'workout/config.json', 'workout/index.html']);
  assert.deepEqual(JSON.parse(readFileSync(join(apps, 'workout/config.json'), 'utf8')), workout);
  assert.match(readFileSync(join(apps, 'workout/app.js'), 'utf8'), /boot\(document\.getElementById\('app'\), \{ config: '\.\/config\.json' \}\)/);
  const results = await validateApps(apps);
  assert.deepEqual(results.flatMap((r) => r.problems), []);
  assert.equal(results.length, 1);
});

test('a matrix app writes its matrix to the declared file and validates', async () => {
  const { apps } = sandbox();
  const { config, matrix } = matrixApp();
  config.data_source.file = 'sentences.json';
  generateApp(apps, { config, matrix }, opts);
  assert.deepEqual(JSON.parse(readFileSync(join(apps, 'star/sentences.json'), 'utf8')), matrix);
  assert.deepEqual((await validateApps(apps)).flatMap((r) => r.problems), []);
});

test('Property 4: no silent overwrite; --force replaces generated files only', () => {
  const { apps } = sandbox();
  generateApp(apps, { config: workout }, opts);
  writeFileSync(join(apps, 'workout/extend.js'), '// mine');
  const before = readFileSync(join(apps, 'workout/config.json'), 'utf8');
  const changed = setIn(workout, ['title'], 'Changed');
  assert.equal(code(() => generateApp(apps, { config: changed }, opts)), 'exists');
  assert.equal(readFileSync(join(apps, 'workout/config.json'), 'utf8'), before);
  generateApp(apps, { config: changed }, { ...opts, force: true });
  assert.equal(JSON.parse(readFileSync(join(apps, 'workout/config.json'), 'utf8')).title, 'Changed');
  assert.equal(readFileSync(join(apps, 'workout/extend.js'), 'utf8'), '// mine');
});

test('forcing an app that dropped its matrix removes the stale matrix file', () => {
  const { apps } = sandbox();
  const { config, matrix } = matrixApp();
  generateApp(apps, { config, matrix }, opts);
  assert.ok(existsSync(join(apps, 'star/matrix.json')));
  generateApp(apps, { config: { ...blankConfig(), id: 'star' } }, { ...opts, force: true });
  assert.ok(!existsSync(join(apps, 'star/matrix.json')));
});

test('Property 5: nothing is ever written outside apps/<id>/', () => {
  const { parent, apps } = sandbox();
  const snapshot = tree(parent);
  for (const id of ['../evil', '..', '.', 'a/b', '/etc/x', '', 'Bad Id', '..\\evil', 'x/../../y', '__proto__']) {
    assert.equal(code(() => generateApp(apps, { config: { ...blankConfig(), id } }, opts)), 'invalid', JSON.stringify(id));
  }
  const m = matrixApp();
  for (const file of ['../x.json', '/tmp/x.json', 'a/b.json']) {
    assert.equal(code(() => generateApp(apps, { config: { ...m.config, data_source: { type: 'local_matrix', file } }, matrix: m.matrix }, opts)), 'invalid', file);
  }
  assert.deepEqual(tree(parent), snapshot);
});

test('invalid apps are refused with their issues, and nothing is written', () => {
  const { apps } = sandbox();
  try {
    generateApp(apps, { config: setIn(blankConfig(), ['results', 'layout'], 'wall') }, opts);
    assert.fail('should throw');
  } catch (e) {
    assert.equal(e.code, 'invalid');
    assert.equal(e.issues[0].path, '$.results.layout');
  }
  assert.deepEqual(tree(apps), []);
});

test('the title is escaped in index.html', () => {
  const { apps } = sandbox();
  generateApp(apps, { config: { ...blankConfig(), id: 'xss', title: '<script>alert(1)</script> & "q"' } }, opts);
  const html = readFileSync(join(apps, 'xss/index.html'), 'utf8');
  assert.ok(!html.includes('<script>alert'));
  assert.match(html, /<title>&lt;script&gt;alert\(1\)&lt;\/script&gt; &amp; &quot;q&quot;<\/title>/);
});

test('generate adds the app to the manifest, sorted by title', () => {
  const { apps } = sandbox();
  generateApp(apps, { config: { ...blankConfig(), id: 'zeta', title: 'Zeta' } }, opts);
  generateApp(apps, { config: { ...blankConfig(), id: 'alpha', title: 'Alpha', description: 'First' } }, opts);
  assert.deepEqual(readManifest(apps).apps, [{ id: 'alpha', title: 'Alpha', description: 'First' }, { id: 'zeta', title: 'Zeta' }]);
  generateApp(apps, { config: { ...blankConfig(), id: 'zeta', title: 'Aardvark' } }, { ...opts, force: true });
  assert.deepEqual(readManifest(apps).apps.map((a) => a.id), ['zeta', 'alpha']);
});

test('manifest: missing file reads as empty; a corrupt one is never overwritten', () => {
  const { apps } = sandbox();
  assert.deepEqual(readManifest(apps), { apps: [] });
  writeFileSync(join(apps, 'index.json'), '{ nope');
  assert.throws(() => upsertApp(apps, { id: 'a', title: 'A' }), /not valid JSON/);
  assert.equal(readFileSync(join(apps, 'index.json'), 'utf8'), '{ nope');
  writeFileSync(join(apps, 'index.json'), '{"x":1}');
  assert.throws(() => readManifest(apps), /"apps" list/);
});

test('the manifest lists every app the generator wrote, and nothing else', async () => {
  const { apps } = sandbox();
  generateApp(apps, { config: workout }, opts);
  generateApp(apps, { config: { ...workout, id: 'second', title: 'Second' } }, opts);
  const listed = readManifest(apps).apps.map((a) => a.id).sort();
  const present = (await validateApps(apps)).map((r) => r.app).sort();
  assert.deepEqual(listed, present);
  assert.deepEqual(listed, ['second', 'workout']);
});
test('an app with a drawing as its cover gets that drawing as its thumbnail; any other app has none', () => {
  const dir = mkdtempSync(join(tmpdir(), 'semastruct-thumb-'));
  const base = JSON.parse(readFileSync(new URL('./fixtures/apps/workout/config.json', import.meta.url), 'utf8'));
  generateApp(dir, { config: { ...base, id: 'with-drawing', theme: { cover: 'running' } } }, { providers: providerParams() });
  generateApp(dir, { config: { ...base, id: 'with-pattern', theme: { cover: 'rings' } } }, { providers: providerParams() });
  generateApp(dir, { config: { ...base, id: 'with-nothing' } }, { providers: providerParams() });
  const byId = Object.fromEntries(readManifest(dir).apps.map((a) => [a.id, a]));
  assert.equal(byId['with-drawing'].image, '/core/covers/running.svg');
  assert.equal('image' in byId['with-pattern'], false);
  assert.equal('image' in byId['with-nothing'], false);
});
