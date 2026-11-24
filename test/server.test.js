import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../server.js';

function start() {
  return new Promise((resolve) => {
    const server = createServer().listen(0, () => resolve(server));
  });
}

test('serves index.html and /api/health', async () => {
  const server = await start();
  const base = `http://localhost:${server.address().port}`;
  try {
    const page = await fetch(base + '/');
    assert.equal(page.status, 200);

    const health = await fetch(base + '/api/health');
    const body = await health.json();
    assert.equal(health.status, 200);
    assert.equal(body.ok, true);
    assert.equal(typeof body.keys.YT_DATA_KW, 'boolean');
  } finally {
    server.close();
  }
});

test('does not serve private files', async () => {
  const server = await start();
  const base = `http://localhost:${server.address().port}`;
  try {
    for (const path of ['/.env.local', '/.git/config', '/package.json', '/server.js', '/../server.js', '/.kiro/x']) {
      const r = await fetch(base + path);
      assert.equal(r.status, 404, path);
    }
  } finally {
    server.close();
  }
});
