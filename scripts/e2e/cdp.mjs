// Tiny browser-test helpers: start the dev server, start headless Chrome, talk to it over the DevTools
// protocol. No dependencies. macOS Chrome by default; set CHROME_BIN to use another browser.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function freePort() {
  return new Promise((resolve, reject) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
    s.on('error', reject);
  });
}

/** Start `node server.js` in `cwd`. Pass envFile to load .env.local (real API keys). */
export function startServer({ cwd, port, env = {}, envFile = false }) {
  const args = [...(envFile ? ['--env-file-if-exists=.env.local'] : []), 'server.js'];
  return spawn('node', args, { cwd, env: { ...process.env, PORT: String(port), ...env }, stdio: 'ignore' });
}

/** Compare values ignoring object key order. */
export function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map((k) => [k, canonical(value[k])]));
  return value;
}

export function checker() {
  let fails = 0;
  return {
    check(name, got, want) {
      const ok = JSON.stringify(canonical(got)) === JSON.stringify(canonical(want));
      if (!ok) fails++;
      console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : `\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`);
    },
    failures: () => fails,
  };
}

export async function openBrowser({ width = 1300, height = 900 , steps = false } = {}) {
  const debugPort = await freePort();
  const chrome = spawn(process.env.CHROME_BIN ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ['--headless=new', `--remote-debugging-port=${debugPort}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'semastruct-chrome-'))}`, '--no-first-run', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
  let targets;
  for (let i = 0; i < 60; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json(); if (targets.length) break; } catch { /* still starting */ }
    await sleep(250);
  }
  if (!targets?.length) { chrome.kill(); throw new Error('Chrome did not start. Set CHROME_BIN to a Chrome or Chromium binary.'); }
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') errors.push(JSON.stringify(m.params.exceptionDetails).slice(0, 300));
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 500));
    return r.result.value;
  };
  const waitFor = async (expr, ms = 10000) => {
    const t = Date.now();
    while (Date.now() - t < ms) { if (await ev(expr)) return true; await sleep(100); }
    throw new Error(`timed out waiting for: ${expr}`);
  };
  await send('Page.enable'); await send('Runtime.enable');
  // The old long-form flow is the default for the scripts; pass steps: true to see the stepper.
  if (!steps) await send('Page.addScriptToEvaluateOnNewDocument', { source: "try { localStorage.setItem('semastruct.steps', 'all'); } catch {}" });
  // The admin's preview is a window of its own. PV() is its document, so a check can look inside it as it would the page.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: "window.PV = () => document.getElementById('preview')?.contentDocument ?? document.createDocumentFragment();" });
  await send('Emulation.setFocusEmulationEnabled', { enabled: true }); // headless pages are unfocused by default, so focus events would not fire
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  return {
    send, ev, waitFor, errors,
    go: async (url, ms = 1100) => { await send('Page.navigate', { url }); await sleep(ms); },
    screenshot: async (path, opts = {}) => (await import('node:fs')).writeFileSync(path, Buffer.from((await send('Page.captureScreenshot', { format: 'png', ...opts })).data, 'base64')),
    close: () => { try { ws.close(); } catch { /* already closed */ } chrome.kill(); },
  };
}

/** Questions are named by the admin (`tag`, `how_is_your_energy`), so apps are compared by position: ids become q1, q2, and so on. */
export function canonicalIds(config, matrix) {
  const map = Object.fromEntries((config.questions ?? []).map((q, i) => [q.id, `q${i + 1}`]));
  const swap = (v) => (typeof v === 'string' ? v.replace(/\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g, (m, id) => (map[id] ? `{{${map[id]}}}` : m)) : v);
  const out = structuredClone(config);
  out.questions = (out.questions ?? []).map((q) => ({ ...q, id: map[q.id] }));
  if (out.data_source?.params) out.data_source.params = Object.fromEntries(Object.entries(out.data_source.params).map(([k, v]) => [k, swap(v)]));
  return out;
}

/** A selector that starts with "#preview " looks inside the preview window; any other looks at the page. */
export const docOf = (sel) => (String(sel).startsWith('#preview ') ? 'PV()' : 'document');
export const selOf = (sel) => String(sel).replace(/#preview /g, '');
