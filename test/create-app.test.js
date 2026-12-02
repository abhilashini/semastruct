import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import '../core/builtins.js';
import { providerParams } from '../api/_providers/index.js';
import { makeBundle } from '../core/admin/bundle.js';
import { blankConfig, setIn } from '../core/admin/model.js';
import { loadApps } from '../core/manifest.js';
import { run } from '../scripts/create-app.js';

const providers = providerParams();
const root = new URL('..', import.meta.url).pathname;

function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'create-'));
  const apps = join(dir, 'apps');
  mkdirSync(apps);
  return { dir, apps };
}
function bundleFile(dir, config, matrix, name = 'app.app.json') {
  const made = makeBundle(config, matrix, { providers });
  assert.equal(made.ok, true);
  const file = join(dir, name);
  writeFileSync(file, made.text);
  return file;
}
/** Run the command in-process and capture what it prints. */
function cli(args, apps) {
  const out = [], err = [];
  const code = run([...args], { appsDir: apps, out: (l) => out.push(l), err: (l) => err.push(l) });
  return { code, out: out.join('\n'), err: err.join('\n') };
}
const app = (id, title) => ({ ...blankConfig(), id, title });

test('creates the folder, lists the files, and adds the app to the manifest', () => {
  const { dir, apps } = sandbox();
  const r = cli([bundleFile(dir, app('recipes', 'Recipe Suggestor'))], apps);
  assert.equal(r.code, 0);
  assert.match(r.out, /Created apps\/recipes\//);
  for (const f of ['index.html', 'app.js', 'config.json']) assert.ok(existsSync(join(apps, 'recipes', f)), f);
  assert.deepEqual(JSON.parse(readFileSync(join(apps, 'index.json'), 'utf8')).apps.map((a) => a.id), ['recipes']);
});

test('a matrix app also writes its matrix file', () => {
  const { dir, apps } = sandbox();
  const config = { ...app('star', 'STAR'), data_source: { type: 'local_matrix', file: 'matrix.json' } };
  const r = cli([bundleFile(dir, config, { parts: [{ id: 'a', text: 'Hi' }] })], apps);
  assert.equal(r.code, 0);
  assert.deepEqual(JSON.parse(readFileSync(join(apps, 'star/matrix.json'), 'utf8')), { parts: [{ id: 'a', text: 'Hi' }] });
});

test('refuses to overwrite without --force, and says how', () => {
  const { dir, apps } = sandbox();
  const file = bundleFile(dir, app('recipes', 'One'));
  assert.equal(cli([file], apps).code, 0);
  const again = bundleFile(dir, app('recipes', 'Two'), undefined, 'two.app.json');
  const refused = cli([again], apps);
  assert.equal(refused.code, 1);
  assert.match(refused.err, /already exists.*--force/);
  assert.equal(JSON.parse(readFileSync(join(apps, 'recipes/config.json'), 'utf8')).title, 'One');
  assert.equal(cli([again, '--force'], apps).code, 0);
  assert.equal(JSON.parse(readFileSync(join(apps, 'recipes/config.json'), 'utf8')).title, 'Two');
});

test('invalid, unreadable, and malformed files exit 1 with a reason and write nothing', () => {
  const { dir, apps } = sandbox();
  const bad = join(dir, 'bad.app.json');
  writeFileSync(bad, JSON.stringify({ semastruct: 1, config: setIn(app('x', 'X'), ['results', 'layout'], 'wall') }));
  let r = cli([bad], apps);
  assert.equal(r.code, 1);
  assert.match(r.err, /\$\.results\.layout/);
  writeFileSync(bad, '{ nope');
  assert.match(cli([bad], apps).err, /Not valid JSON/);
  assert.match(cli([join(dir, 'missing.json')], apps).err, /Cannot read/);
  assert.equal(readFileSync(join(apps, '..', 'bad.app.json'), 'utf8'), '{ nope');
  assert.ok(!existsSync(join(apps, 'x')) && !existsSync(join(apps, 'index.json')));
});

test('usage errors exit 2', () => {
  const { apps } = sandbox();
  assert.equal(cli([], apps).code, 2);
  assert.match(cli([], apps).err, /Usage: npm run create-app/);
  assert.equal(cli(['a.json', 'b.json'], apps).code, 2);
});

test('the real command works end to end: npm script, --dir, exit codes', () => {
  const { dir, apps } = sandbox();
  const file = bundleFile(dir, app('cli-test', 'CLI test'));
  const ok = spawnSync('npm', ['run', '--silent', 'create-app', '--', file, '--dir', apps], { cwd: root, encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /Created apps\/cli-test\//);
  const again = spawnSync('npm', ['run', '--silent', 'create-app', '--', file, '--dir', apps], { cwd: root, encoding: 'utf8' });
  assert.equal(again.status, 1);
  assert.match(again.stderr, /--force/);
});

test('loadApps (home page and admin) keeps well-formed entries and never throws', async () => {
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
  const apps = await loadApps(async () => json({ apps: [{ id: 'a', title: 'A' }, { id: '../x', title: 'bad' }, { id: 'c' }, null] }));
  assert.deepEqual(apps.map((a) => a.id), ['a']);
  assert.deepEqual(await loadApps(async () => json({}, 404)), []);
  assert.deepEqual(await loadApps(async () => { throw new Error('offline'); }), []);
});
test('a picture on a card is a plain file on this site, or nothing', async () => {
  const { loadApps, safeImage } = await import('../core/manifest.js');
  for (const ok of ['/core/covers/running.svg', 'apps/x/cover.png']) assert.equal(safeImage(ok), ok, ok);
  for (const bad of ['https://evil.example/x.png', '//evil.example/x.png', '../secret.png', '/core/../x.png', 'javascript:alert(1).png', 'x.svg?a=b', '', 7, null, undefined, '/core/covers/a b.svg']) assert.equal(safeImage(bad), '', String(bad));
  const apps = await loadApps(async () => ({ ok: true, json: async () => ({ apps: [{ id: 'a', title: 'A', image: '/core/covers/running.svg' }, { id: 'b', title: 'B', image: 'https://evil.example/x.png' }, { id: 'c', title: 'C' }] }) }));
  assert.deepEqual(apps.map((a) => [a.id, a.image ?? null]), [['a', '/core/covers/running.svg'], ['b', null], ['c', null]]);
});
