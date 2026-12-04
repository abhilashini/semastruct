import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { blockedPath, isSecretFile } from '../scripts/guard-env.js';

test('secret files are .env and .env.*, except .env.example', () => {
  for (const p of ['.env', '.env.local', '/a/b/.env.production', 'x\\.env.local']) assert.equal(isSecretFile(p), true, p);
  for (const p of ['.env.example', 'a/.env.example', 'docs/env.md', 'my.env.txt', 'src/.environment', '.envrc']) assert.equal(isSecretFile(p), false, p);
});

test('only path fields are inspected, not file content', () => {
  assert.equal(blockedPath({ tool_input: { path: '/repo/.env.local', text: 'x' } }), '/repo/.env.local');
  assert.equal(blockedPath({ tool_input: { file_path: '.env' } }), '.env');
  assert.equal(blockedPath({ tool_input: { paths: ['a.js', '.env.local'] } }), '.env.local');
  assert.equal(blockedPath({ tool_input: { path: '.kiro/steering/tech.md', text: 'Local values live in .env.local' } }), undefined);
  assert.equal(blockedPath({ tool_input: { path: '.env.example' } }), undefined);
  assert.equal(blockedPath({}), undefined);
  assert.equal(blockedPath(null), undefined);
});

function run(stdin) {
  return spawnSync('node', ['scripts/guard-env.js'], { cwd: new URL('..', import.meta.url).pathname, input: stdin, encoding: 'utf8' });
}

test('CLI blocks with exit 2 and a message', () => {
  const r = run(JSON.stringify({ tool_name: 'read_file', tool_input: { path: '/x/.env.local' } }));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Blocked/);
  assert.ok(!r.stderr.includes('KW='));
});

test('CLI allows normal files and fails open on bad input', () => {
  assert.equal(run(JSON.stringify({ tool_input: { path: 'core/validate.js' } })).status, 0);
  assert.equal(run('not json').status, 0);
  assert.equal(run('').status, 0);
});

test('a script started through a symlinked path still runs (it must not exit 0 and do nothing)', async () => {
  const { mkdtempSync, symlinkSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const root = new URL('..', import.meta.url).pathname;
  const link = join(mkdtempSync(join(tmpdir(), 'link-')), 'repo');
  symlinkSync(root, link);
  for (const [script, args, expectCode, expectText] of [
    ['scripts/create-app.js', [], 2, /Usage: npm run create-app/],
    ['scripts/validate-config.js', ['--dir', join(link, 'test/fixtures/apps')], 0, /apps\/workout\/config\.json/],
  ]) {
    const r = spawnSync('node', [join(link, script), ...args], { encoding: 'utf8' });
    assert.equal(r.status, expectCode, `${script}: ${r.stderr}`);
    assert.match(r.stdout + r.stderr, expectText, `${script} printed nothing`);
  }
  const blocked = spawnSync('node', [join(link, 'scripts/guard-env.js')], { input: JSON.stringify({ tool_input: { path: '.env.local' } }), encoding: 'utf8' });
  assert.equal(blocked.status, 2);
});
