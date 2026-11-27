// Checks the admin's shell in a real browser: the top bar stays put, each column scrolls on its own,
// and narrow screens switch to tabs. Makes no real searches and writes nothing.
//   npm run e2e:layout
import { fileURLToPath } from 'node:url';
import { checker, freePort, openBrowser, sleep, startServer } from './cdp.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const port = await freePort();
const server = startServer({ cwd: ROOT, port });
const { check, failures } = checker();
let b;
try {
  b = await openBrowser({ width: 1440, height: 800 });
  const { ev, go, waitFor, send } = b;
  const resize = async (width, height) => { await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 }); await sleep(250); };
  const rect = (sel) => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); const r = e.getBoundingClientRect(); return { top: Math.round(r.top), left: Math.round(r.left), bottom: Math.round(r.bottom), right: Math.round(r.right), width: Math.round(r.width), visible: getComputedStyle(e).display !== 'none' && r.width > 0 }; })()`);
  const visible = async (...sels) => Promise.all(sels.map(async (s) => (await rect(s)).visible));
  await go(`http://localhost:${port}/core/admin/`);
  await waitFor('document.querySelector("#preview form")');

  console.log('wide screen (1440 x 800)');
  check('the page itself never scrolls', await ev('document.documentElement.scrollHeight <= window.innerHeight + 1'), true);
  check('three columns sit side by side at the same height', await ev(`(() => { const t = ['#library', '#editor', '.preview-pane'].map(s => document.querySelector(s).getBoundingClientRect()); return t[0].right <= t[1].left + 1 && t[1].right <= t[2].left + 1 && new Set(t.map(r => Math.round(r.top))).size === 1; })()`), true);
  check('tabs are hidden', (await rect('.tabs')).visible, false);
  check('the editor is taller than the screen, so it really has to scroll', await ev('(() => { const e = document.getElementById("editor"); return e.scrollHeight > e.clientHeight + 200; })()'), true);

  const before = { top: await rect('.shell-top'), toolbar: await rect('#toolbar'), library: await rect('#library'), preview: await rect('.preview-pane') };
  await ev('(() => { const e = document.getElementById("editor"); e.scrollTop = e.scrollHeight; })()');
  await sleep(200);
  const after = { top: await rect('.shell-top'), toolbar: await rect('#toolbar'), library: await rect('#library'), preview: await rect('.preview-pane') };
  check('the editor scrolled', (await ev('document.getElementById("editor").scrollTop')) > 300, true);
  check('the top bar and toolbar did not move', [after.top, after.toolbar], [before.top, before.toolbar]);
  check('the library and the preview did not move', [after.library, after.preview], [before.library, before.preview]);
  check('Save is still in view after scrolling', await ev(`(() => { const r = [...document.querySelectorAll('#toolbar button')].find(b => b.textContent === 'Save').getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight; })()`), true);
  await ev(`[...document.querySelectorAll('#toolbar button')].find(b => b.textContent === 'New').click()`);
  check('a toolbar button still works while scrolled', (await ev('document.getElementById("status").textContent')).length > 0, true);

  await ev('(() => { const l = document.getElementById("library"); l.style.maxHeight = "120px"; l.scrollTop = 40; })()'); // squeeze it, to show it scrolls by itself
  check('the library has its own scroll', await ev('document.getElementById("library").scrollTop > 0 && document.getElementById("editor").scrollTop > 300'), true);
  await ev('document.getElementById("library").style.maxHeight = ""');

  console.log('medium screen (1000 x 800): tabs');
  await resize(1000, 800);
  check('tabs are shown, "Build" selected', await ev('[...document.querySelectorAll(".tabs button")].map(b => b.textContent + ":" + b.getAttribute("aria-pressed")).join(" ")'), 'Build:true Preview:false Library:false');
  check('only the editor shows', await visible('#editor', '.preview-pane', '#library'), [true, false, false]);
  check('the top bar is still there', (await rect('.shell-top')).top, 0);
  await ev('document.querySelector(\'.tabs [data-tab="preview"]\').click()');
  check('Preview tab shows only the preview, with its form', [...(await visible('#editor', '.preview-pane', '#library')), await ev('!!document.querySelector("#preview form") && document.querySelector("#preview").getBoundingClientRect().width > 100')], [false, true, false, true]);
  await ev('document.querySelector(\'.tabs [data-tab="library"]\').click()');
  check('Library tab shows only the library', await visible('#editor', '.preview-pane', '#library'), [false, false, true]);
  await ev(`[...document.querySelectorAll('#library .app-row')].find(r => r.querySelector('strong').textContent === 'Workout picker').querySelector('button').click()`);
  await sleep(500);
  check('opening an app from the library jumps to the editor', [await ev('document.body.dataset.tab'), ...(await visible('#editor', '#library'))], ['build', true, false]);
  check('...and the app is loaded', await ev('document.querySelector("[data-section=basics] input").value'), 'Workout picker');
  check('no sideways scrolling', await ev('document.documentElement.scrollWidth <= window.innerWidth'), true);

  console.log('phone (400 x 800)');
  await resize(400, 800);
  check('no sideways scrolling', await ev('document.documentElement.scrollWidth <= window.innerWidth'), true);
  check('the toolbar wraps but stays inside the top bar', await ev(`(() => { const t = document.getElementById('toolbar').getBoundingClientRect(), s = document.querySelector('.shell-top').getBoundingClientRect(); return t.bottom <= s.bottom + 1 && t.right <= window.innerWidth; })()`), true);
  check('every toolbar button is reachable on screen', await ev(`[...document.querySelectorAll('#toolbar button')].every(b => { const r = b.getBoundingClientRect(); return r.right <= window.innerWidth && r.left >= 0; })`), true);
  check('the editor still scrolls on its own and the top bar stays', await ev(`(() => { const e = document.getElementById('editor'); e.scrollTop = 500; return e.scrollTop > 0 && document.querySelector('.shell-top').getBoundingClientRect().top === 0; })()`), true);
  const topH = (await rect('.shell-top')).bottom;
  check(`the top bar leaves most of a phone screen for the form (${topH}px of 800, with a long status message showing)`, topH < 200, true);

  console.log(failures() ? `\n${failures()} FAILED` : '\nALL CHECKS PASSED', '| page errors:', b.errors.length ? b.errors.join('\n') : 'none');
  process.exitCode = failures() ? 1 : 0;
} catch (e) { console.log('FAILED', e.message, '\n', b?.errors.join('\n') ?? ''); process.exitCode = 1; } finally { b?.close(); server.kill(); }
