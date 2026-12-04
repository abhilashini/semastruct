import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validateApps } from '../scripts/validate-config.js';

const workout = readFileSync(new URL('./fixtures/apps/workout/config.json', import.meta.url), 'utf8');

function appsDir(apps) {
  const dir = mkdtempSync(join(tmpdir(), 'apps-'));
  for (const [name, files] of Object.entries(apps)) {
    mkdirSync(join(dir, name));
    for (const [file, content] of Object.entries(files)) writeFileSync(join(dir, name, file), content);
  }
  return dir;
}

test('the sample apps are all valid (the apps in the repo are checked by npm run validate)', async () => {
  const results = await validateApps(new URL('./fixtures/apps', import.meta.url).pathname);
  assert.deepEqual(results.map((r) => r.app).sort(), ['adventure', 'star', 'workout']);
  assert.deepEqual(results.flatMap((r) => r.problems), []);
});

test('reports bad JSON and schema errors with paths', async () => {
  const bad = JSON.parse(workout);
  bad.results.layout = 'wall';
  const dir = appsDir({ good: { 'config.json': workout }, broken: { 'config.json': '{ nope' }, wrong: { 'config.json': JSON.stringify(bad) } });
  const byApp = Object.fromEntries((await validateApps(dir)).map((r) => [r.app, r.problems]));
  assert.deepEqual(byApp.good, []);
  assert.match(byApp.broken[0], /not valid JSON/);
  assert.match(byApp.wrong[0], /^\$\.results\.layout: Unknown layout "wall"/);
});

test('checks that a local_matrix file exists and has parts', async () => {
  const cfg = JSON.parse(workout);
  cfg.data_source = { type: 'local_matrix', file: 'matrix.json' };
  cfg.questions = [cfg.questions[0]];
  const dir = appsDir({
    missing: { 'config.json': JSON.stringify(cfg) },
    empty: { 'config.json': JSON.stringify(cfg), 'matrix.json': '{}' },
    ok: { 'config.json': JSON.stringify(cfg), 'matrix.json': '{"parts": []}' },
  });
  const byApp = Object.fromEntries((await validateApps(dir)).map((r) => [r.app, r.problems]));
  assert.match(byApp.missing[0], /matrix\.json: cannot be read/);
  assert.match(byApp.empty[0], /needs an "entries" list/);
  assert.deepEqual(byApp.ok, []);
});

test('an app extend.js can register a new layout that then validates', async () => {
  const cfg = JSON.parse(workout);
  cfg.results.layout = 'ticker';
  const extend = `export default ({ register }) => register('layout', 'ticker', { render() {} });`;
  const dir = appsDir({ fancy: { 'config.json': JSON.stringify(cfg), 'extend.js': extend } });
  assert.deepEqual((await validateApps(dir))[0].problems, []);
});

test('CLI exits 0 for valid apps and prints a tick', () => {
  const out = execFileSync('node', ['scripts/validate-config.js', '--dir', 'test/fixtures/apps', 'workout'], { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' });
  assert.match(out, /✔ apps\/workout\/config\.json/);
});

test('CLI exits 1 and explains when a config is invalid', () => {
  const broken = JSON.parse(workout);
  broken.questions[2].min = 99;
  const dir = appsDir({ workout: { 'config.json': JSON.stringify(broken) } });
  const run = spawnSync('node', ['scripts/validate-config.js', '--dir', dir], { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /✖ apps\/workout\/config\.json/);
  assert.match(run.stderr, /min and max must be numbers/);
});
