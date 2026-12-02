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

  const before = { top: await rect('.shell-top'), actions: await rect('#lib-actions'), library: await rect('#library'), preview: await rect('.preview-pane') };
  await ev('(() => { const e = document.getElementById("editor"); e.scrollTop = e.scrollHeight; })()');
  await sleep(200);
  const after = { top: await rect('.shell-top'), actions: await rect('#lib-actions'), library: await rect('#library'), preview: await rect('.preview-pane') };
  check('the editor scrolled', (await ev('document.getElementById("editor").scrollTop')) > 300, true);
  check('the top bar did not move', [after.top], [before.top]);
  check('the library (with New app and Import) and the preview did not move', [after.library, after.actions, after.preview], [before.library, before.actions, before.preview]);
  check('New app is still in view after scrolling', await ev(`(() => { const r = [...document.querySelectorAll('#lib-actions button')].find(b => b.textContent === 'New app').getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight; })()`), true);
  await ev(`[...document.querySelectorAll('#lib-actions button')].find(b => b.textContent === 'New app').click()`);
  check('New app still works while the editor is scrolled', (await ev('document.getElementById("status").textContent')).length > 0, true);

  await ev('(() => { const l = document.getElementById("library"); l.style.maxHeight = "120px"; l.scrollTop = 40; })()'); // squeeze it, to show it scrolls by itself
  check('the library has its own scroll', await ev('document.getElementById("library").scrollTop > 0 && document.getElementById("editor").scrollTop > 300'), true);
  await ev('document.getElementById("library").style.maxHeight = ""');

  console.log('folding the side panels (wide screen)');
  const editorWidth = async () => (await rect('#editor')).width;
  const where = (sel) => ev(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.top)]; })()`);
  check('each Hide button sits inside the panel it hides', await ev(`[document.querySelector('#library [data-fold=library]') !== null, document.querySelector('.preview-pane [data-fold=preview]') !== null]`), [true, true]);
  const contentWidth = () => ev(`Math.round(document.querySelector('#editor .step-panel').getBoundingClientRect().width)`);
  const w0 = await editorWidth(); const c0 = await contentWidth();
  await ev(`document.querySelector('[data-fold=library]').click()`); await sleep(150);
  const rail = await rect('[data-unfold=library]');
  check('hiding the library leaves a Library tab at the same edge, and the editor gains room', [(await rect('#library')).visible, rail.visible, rail.left < 40, (await editorWidth()) > w0 + 100], [false, true, true, true]);
  const c1 = await contentWidth();
  check('the form itself grows into the room the library left', c1 > c0 + 100, true);
  await ev(`document.querySelector('[data-fold=preview]').click()`); await sleep(150);
  const rail2 = await rect('[data-unfold=preview]');
  check('hiding the preview leaves a Preview tab at the right edge', [(await rect('.preview-pane')).visible, rail2.visible, rail2.right > 1400], [false, true, true]);
  check('with both folded, the form fills the editor (within its padding), not a narrow column', [(await contentWidth()) > c1 + 100, (await contentWidth()) >= (await editorWidth()) - 40], [true, true]);
  await ev('location.reload()'); await waitFor('document.querySelector("#editor input")');
  check('the choice is remembered after a reload', [(await rect('#library')).visible, (await rect('.preview-pane')).visible], [false, false]);
  await ev(`document.querySelector('[data-unfold=library]').click(); document.querySelector('[data-unfold=preview]').click()`); await sleep(150);
  check('clicking the tabs brings both back, and the tabs go', [...(await visible('#library', '.preview-pane')), ...(await visible('[data-unfold=library]', '[data-unfold=preview]'))], [true, true, false, false]);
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
  check('...and the app is loaded', await ev('document.querySelector("[data-section=idea] input").value'), 'Workout picker');
  check('no sideways scrolling', await ev('document.documentElement.scrollWidth <= window.innerWidth'), true);

  console.log('phone (400 x 800)');
  await resize(400, 800);
  check('no sideways scrolling', await ev('document.documentElement.scrollWidth <= window.innerWidth'), true);
  check('the top bar is just the title, Home and the status', await ev(`document.querySelectorAll('.shell-top .tabs button').length`), 3);
  check('the editor still scrolls on its own and the top bar stays', await ev(`(() => { const e = document.getElementById('editor'); e.scrollTop = 500; return e.scrollTop > 0 && document.querySelector('.shell-top').getBoundingClientRect().top === 0; })()`), true);
  const topH = (await rect('.shell-top')).bottom;
  check(`the top bar leaves most of a phone screen for the form (${topH}px of 800, with a long status message showing)`, topH < 200, true);

  console.log(failures() ? `\n${failures()} FAILED` : '\nALL CHECKS PASSED', '| page errors:', b.errors.length ? b.errors.join('\n') : 'none');
  process.exitCode = failures() ? 1 : 0;
} catch (e) { console.log('FAILED', e.message, '\n', b?.errors.join('\n') ?? ''); process.exitCode = 1; } finally { b?.close(); server.kill(); }
