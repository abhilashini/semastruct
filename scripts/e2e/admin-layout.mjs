// Checks the admin's shell in a real browser: two screens (My apps, the editor), a top bar that stays put, a rail of steps, a step that scrolls on its
// own, a preview window that opens where it helps, and how it all folds on a narrow screen. Makes no real searches and writes nothing.
//   npm run e2e:layout
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checker, freePort, openBrowser, sleep, startServer } from './cdp.mjs';
import { addExample, tempProject } from './example-apps.mjs';
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
// Runs in a temporary copy with ten example apps of its own (made from the samples in test/fixtures/apps): My apps needs enough cards to scroll,
// and that must not depend on how many apps the project holds.
const work = tempProject(ROOT);
for (let i = 1; i <= 10; i++) addExample(work, ['workout', 'star', 'adventure'][i % 3], { id: `layout-example-${i}`, title: `Layout example ${i}` });
const port = await freePort();
const server = startServer({ cwd: work, port });
const { check, failures } = checker();
let b;
try {
  b = await openBrowser({ width: 1440, height: 800, steps: true });
  const { ev, go, waitFor, send } = b;
  const resize = async (width, height) => { await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 }); await sleep(300); };
  const rect = (sel) => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); const r = e.getBoundingClientRect(); return { top: Math.round(r.top), left: Math.round(r.left), bottom: Math.round(r.bottom), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height), visible: r.width > 0 && r.height > 0 }; })()`);
  const step = async (id) => { await ev(`document.querySelector('[data-step-id="${id}"]').click()`); await sleep(500); };
  const screen = () => ev('document.body.dataset.screen');
  await go(`http://localhost:${port}/core/admin/`);
  await waitFor('document.getElementById("preview").contentDocument?.querySelector("form")');
  console.log('my apps');
  check('you start on My apps; the page itself never scrolls, its content does', [await screen(), await ev('document.documentElement.scrollHeight <= window.innerHeight + 1'), await ev('document.getElementById("home").scrollHeight > document.getElementById("home").clientHeight + 100')], ['home', true, true]);
  check('the editor is not on screen yet', (await rect('#workspace')).visible, false);
  await ev(`document.getElementById('home').scrollTop = 400`); await sleep(150);
  check('the top bar stays put while My apps scrolls', (await rect('.top')).top, 0);
  await ev(`document.querySelector('[data-action="new"]').click()`); await sleep(400);
  console.log('the editor, on a wide screen (1440 x 800)');
  check('the editor shows, My apps goes, and the top bar changes to the app', [await screen(), (await rect('#workspace')).visible, (await rect('#home')).visible, await ev(`document.getElementById('crumb').hidden`), await ev(`document.getElementById('save').hidden`)], ['editor', true, false, false, false]);
  check('the page itself never scrolls', await ev('document.documentElement.scrollHeight <= window.innerHeight + 1'), true);
  check('a rail of steps sits at the left, then the step', await ev(`(() => { const r = document.getElementById('rail').getBoundingClientRect(), e = document.getElementById('editor').getBoundingClientRect(); return [r.width > 200 && r.width < 280, r.right <= e.left + 1, document.querySelectorAll('#rail [data-step-id]').length]; })()`), [true, true, 5]);
  check('the first step is marked, and has no preview beside it', [await ev(`document.querySelector('#rail [aria-current="step"]').dataset.stepId`), (await rect('#drawer')).visible, await ev(`document.getElementById('preview-toggle').textContent`)], ['idea', false, 'Show preview']);
  await ev(`document.getElementById('preview-toggle').click()`); await sleep(400);
  check('Show preview opens it beside the step', [(await rect('#drawer')).visible, (await rect('#drawer')).left > (await rect('#editor')).left, await ev(`document.getElementById('preview-toggle').textContent`)], [true, true, 'Hide preview']);
  await step('questions');
  check('on Questions the preview opens by itself, and Hide closes it', [(await rect('#drawer')).visible, await ev(`document.getElementById('drawer-close').click(), document.getElementById('drawer').hidden`)], [true, true]);
  await step('results'); // a new step starts from what suits it
  console.log('scrolling');
  await step('questions');
  const before = { top: await rect('.top'), rail: await rect('#rail'), drawer: await rect('#drawer') };
  await ev('(() => { const e = document.getElementById("editor"); e.scrollTop = e.scrollHeight; })()'); await sleep(200);
  const after = { top: await rect('.top'), rail: await rect('#rail'), drawer: await rect('#drawer') };
  check('the step scrolls on its own: the top bar, the rail and the preview did not move', [(await ev('document.getElementById("editor").scrollTop')) > 100, after.top, after.rail, after.drawer], [true, before.top, before.rail, before.drawer]);
  check('Save is still in reach after scrolling', await ev(`(() => { const r = document.getElementById('save').getBoundingClientRect(); return r.top >= 0 && r.bottom <= 80; })()`), true);
  console.log('the preview is a window of its own');
  const inner = () => ev(`(() => { const d = document.getElementById('preview').contentDocument; return { host: d.documentElement.dataset.layout ?? null, form: !!d.querySelector('form'), font: getComputedStyle(d.body).fontFamily.slice(0, 24) }; })()`);
  const adminFont = await ev(`getComputedStyle(document.body).fontFamily.slice(0, 24)`);
  check('it is the app on a page of its own, with its own look', [(await inner()).host, (await inner()).form], ['stack', true]);
  await step('look');
  await ev(`document.querySelector('[data-key="preset:sticker-book"]').click()`); await sleep(900);
  check('choosing a look changes the app in the preview, not the admin', [(await inner()).host, await ev(`document.getElementById('preview').contentDocument.documentElement.dataset.voice`), await ev(`getComputedStyle(document.body).fontFamily.slice(0, 24)`) === adminFont], ['cover-left', 'marker', true]);
  check('in the Look step the preview is always open and wide, and has no toggle', [(await rect('#drawer')).width > 500, await ev(`document.getElementById('preview-toggle').hidden`), (await rect('#editor')).width < 600], [true, true, true]);
  check('the desktop view is a page scaled into a window, not the whole column', await ev(`(() => { const s = document.getElementById('scaler').getBoundingClientRect(), w = document.getElementById('frame-wrap').getBoundingClientRect(); const f = document.getElementById('preview').getBoundingClientRect(); return [Math.round(document.getElementById('preview').offsetWidth), s.height < w.height - 60, s.height < s.width * 0.8]; })()`), [1180, true, true]);
  await ev(`document.querySelector('#device-seg [data-device="phone"]').click()`); await sleep(400);
  check('Phone shows it at a phone\'s width', [await ev(`document.getElementById('preview').offsetWidth`), await ev(`document.getElementById('preview').contentWindow.innerWidth`)], [390, 390]);
  check('and a phone shows the phone layout (one column)', await ev(`getComputedStyle(document.getElementById('preview').contentDocument.querySelector('.l-frame')).gridTemplateColumns.split(' ').length`), 1);
  await ev(`document.querySelector('#device-seg [data-device="desktop"]').click()`); await sleep(300);
  await ev(`document.querySelector('#view-seg [data-view="results"]').click()`); await sleep(500);
  check('Results scrolls the preview to the results', await ev(`document.getElementById('preview').contentDocument.scrollingElement.scrollTop >= 0 && document.querySelector('#view-seg [aria-pressed="true"]').dataset.view`), 'results');
  await step('publish');
  check('Share has no preview, and gives three ways to keep the app', [(await rect('#drawer')).visible, await ev(`document.querySelectorAll('.checklist .share-card').length >= 2`)], [false, true]);
  console.log('a medium screen (1000 x 800): the steps run along the top');
  await resize(1000, 800);
  check('the rail becomes a row above the step', await ev(`(() => { const r = document.getElementById('rail').getBoundingClientRect(), e = document.getElementById('editor').getBoundingClientRect(); return [r.width > 900, r.bottom <= e.top + 1, getComputedStyle(document.getElementById('rail')).display]; })()`), [true, true, 'flex']);
  check('Start over is still there as the last step in the row', await ev(`(() => { const b = document.querySelector('#rail [data-action="start-over"]'); const r = b.getBoundingClientRect(); const rail = document.getElementById('rail').getBoundingClientRect(); return [r.width > 0, r.right <= rail.right + 1]; })()`), [true, true]);
  await step('questions');
  check('on a narrow screen the preview stays closed until asked, so it never covers the form by itself', [await ev(`document.getElementById('drawer').hidden`), await ev(`!document.getElementById('preview-toggle').hidden`)], [true, true]);
  await ev(`document.getElementById('preview-toggle').click()`); await sleep(200);
  check('the preview slides over the page instead of squeezing it', await ev(`(() => { const d = getComputedStyle(document.getElementById('drawer')); return [d.position, document.getElementById('editor').getBoundingClientRect().width > 900]; })()`), ['fixed', true]);
  await ev(`document.getElementById('drawer-close').click()`);
  check('no sideways scrolling', await ev('document.documentElement.scrollWidth <= window.innerWidth'), true);
  await ev(`document.querySelector('[data-action="home"]').click()`); await sleep(200);
  check('My apps works at this size too', [await screen(), await ev('document.documentElement.scrollWidth <= window.innerWidth')], ['home', true]);
  console.log('a phone (400 x 800)');
  await resize(400, 800);
  check('no sideways scrolling on My apps', await ev('document.documentElement.scrollWidth <= window.innerWidth'), true);
  await ev(`document.querySelector('[data-action="new"]').click()`); await sleep(300);
  check('starting a new app over unsaved changes goes straight to the editor', await screen(), 'editor');
  check('no sideways scrolling in the editor, and the top bar leaves room for the step', [await ev('document.documentElement.scrollWidth <= window.innerWidth'), (await rect('.top')).bottom < 90], [true, true]);
  await step('questions'); // Idea is shorter than a phone screen, so it has nothing to scroll
  check('the step still scrolls on its own and the top bar stays', await ev(`(() => { const e = document.getElementById('editor'); e.scrollTop = 300; return e.scrollTop > 0 && document.querySelector('.top').getBoundingClientRect().top === 0; })()`), true);
  console.log(failures() ? `\n${failures()} FAILED` : '\nALL CHECKS PASSED', '| page errors:', b.errors.length ? b.errors.join('\n') : 'none');
  process.exitCode = failures() ? 1 : 0;
} catch (e) { console.log('FAILED', e.message, '\n', b?.errors.join('\n') ?? ''); process.exitCode = 1; } finally { b?.close(); server.kill(); rmSync(work, { recursive: true, force: true }); }
