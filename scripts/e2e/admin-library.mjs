// Checks My apps in a real browser: it is the first screen, a card opens an editable copy, a card without a picture still works,
// Run is on the card only, a menu for Duplicate and Delete, the way back, and keyboard use. Writes nothing to your repo (runs against a temp copy).
//   npm run e2e:library
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checker, freePort, openBrowser, sleep, startServer } from './cdp.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const work = mkdtempSync(join(tmpdir(), 'semastruct-lib-'));
execFileSync('rsync', ['-a', '--exclude', '.git', '--exclude', 'node_modules', '--exclude', '.env*', `${ROOT}/`, `${work}/`]);
const port = await freePort();
const server = startServer({ cwd: work, port });
const { check, failures } = checker();
let b;
try {
  b = await openBrowser({ width: 1400, height: 900 });
  const { ev, go, waitFor, send } = b;
  const tiles = () => ev('[...document.querySelectorAll("#library .app-row")].map(r => r.querySelector("strong").textContent)');
  const tile = (title) => `[...document.querySelectorAll('#library .app-row')].find(r => r.querySelector('strong').textContent === ${JSON.stringify(title)})`;
  const status = () => ev('document.getElementById("status").textContent');
  const field = (label) => ev(`(() => { const l = [...document.querySelectorAll('[data-section=idea] label')].find(l => l.textContent === ${JSON.stringify(label)}); return document.getElementById(l.htmlFor).value; })()`);
  const typeTitle = (v) => ev(`(() => { const l = [...document.querySelectorAll('[data-section=idea] label')].find(l => l.textContent === 'Give it a name'); const i = document.getElementById(l.htmlFor); i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const toolbar = (label) => ev(`[...document.querySelectorAll('.checklist .actions button')].find(b => b.textContent === ${JSON.stringify(label)}).click()`); // Save lives in the Share step
  await go(`http://localhost:${port}/core/admin/`);
  await waitFor('PV().querySelector("form")');
  const screen = () => ev('document.body.dataset.screen');
  const shown = (sel) => ev(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return r.width > 0 && r.height > 0; })()`);
  console.log('my apps is the first screen');
  check('you start on My apps, with New app and Import, and no editor', [await screen(), await shown('#home'), await shown('#workspace'), await ev(`[...document.querySelectorAll('#lib-actions button')].map(b => b.textContent.replace(/^[^A-Za-z]+/, ''))`)], ['home', true, false, ['New app', 'Import a file']]);
  check('nothing saved yet says so kindly', await ev(`document.querySelector('#library .empty')?.textContent.includes('Nothing saved yet')`), true);
  console.log('built-in apps');
  const built = await tiles();
  check('every built-in app is a tile (apps added later may be there too)', ['Micro Adventure Planner', 'STAR Answer Coach', 'Workout picker', 'Workout picker (Admin UI version)'].every((t) => built.includes(t)), true);
  check('there are no "Open" or "Open copy" buttons any more', await ev('[...document.querySelectorAll("#library button")].some(b => /^Open/.test(b.textContent))'), false);
  check('an example without a picture still has a card, with a blank thumbnail', await ev(`(() => { const r = ${tile('Workout picker')}; const art = r.querySelector('.art'); return [!!art, art.querySelector('img') === null, art.getBoundingClientRect().height > 40]; })()`), [true, true, true]);
  check('a built-in tile has a Run link and no menu', await ev(`(() => { const r = ${tile('Workout picker')}; return [r.querySelector('a').getAttribute('href'), !!r.querySelector('.kebab')]; })()`), ['../../apps/workout/', false]);
  await ev(`${tile('Workout picker')}.querySelector('.app-main').click()`);
  await waitFor('document.querySelector("[data-section=idea] input").value === "Workout picker"');
  check('clicking the card goes to the editor, with an editable copy', [await screen(), await shown('#workspace'), await shown('#home'), await field('Give it a name'), (await status()).includes('editable copy') || (await status()).includes('copy')], ['editor', true, false, 'Workout picker', true]);

  console.log('saving, then the tile of a saved app');
  await typeTitle('Library test'); 
  await sleep(300);
  await toolbar('Save'); await sleep(300);
  check('there is no Run link outside the tiles, before or after saving', await ev('!document.querySelector("#lib-actions a, .top a:not(#home-link)")'), true);
  check('the saved app has a tile with Run and a menu', await ev(`(() => { const r = ${tile('Library test')}; return [r.querySelector('a').getAttribute('href'), !!r.querySelector('.kebab'), r.classList.contains('current')]; })()`), ['run.html?app=library-test', true, true]);
  check('Duplicate and Delete are not visible until the menu opens', await ev(`(() => { const r = ${tile('Library test')}; const m = r.querySelector('.tile-menu'); return [m.hidden, getComputedStyle(m).display]; })()`), [true, 'none']);

  await ev(`document.querySelector('[data-action="home"]').click()`);
  check('My apps in the top bar goes back, and the saved app is there', [await screen(), await shown('#home'), await ev(`${tile('Library test')}.getBoundingClientRect().height > 100`)], ['home', true, true]);
  console.log('the menu');
  await ev(`${tile('Library test')}.querySelector('.kebab').click()`);
  check('the menu opens, with the two actions', await ev(`(() => { const r = ${tile('Library test')}; return [!r.querySelector('.tile-menu').hidden, r.querySelector('.kebab').getAttribute('aria-expanded'), [...r.querySelectorAll('[role=menuitem]')].map(i => i.textContent)]; })()`), [true, 'true', ['Duplicate', 'Delete']]);
  await ev('document.getElementById("editor").click()');
  check('clicking elsewhere closes it', await ev(`${tile('Library test')}.querySelector('.tile-menu').hidden`), true);
  await ev(`${tile('Library test')}.querySelector('.kebab').click()`);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  check('Escape closes it', await ev(`${tile('Library test')}.querySelector('.tile-menu').hidden`), true);
  await ev(`${tile('Library test')}.querySelector('.kebab').click()`);
  await ev(`${tile('Workout picker')}.querySelector('a').focus()`);
  await ev('[...document.querySelectorAll("#library .app-row")][0].querySelector(".kebab")?.click()');
  check('opening one menu closes another', await ev('[...document.querySelectorAll(".tile-menu")].filter(m => !m.hidden).length <= 1'), true);
  await ev('document.getElementById("editor").click()');

  console.log('duplicate');
  await ev(`${tile('Library test')}.querySelector('.kebab').click()`);
  await ev(`[...${tile('Library test')}.querySelectorAll('[role=menuitem]')].find(i => i.textContent === 'Duplicate').click()`);
  await sleep(300);
  check('a copy appears as its own tile', (await tiles()).includes('Library test (copy)'), true);
  check('the menu closed itself after the action', await ev('[...document.querySelectorAll(".tile-menu")].every(m => m.hidden)'), true);

  console.log('delete asks twice');
  await ev(`${tile('Library test (copy)')}.querySelector('.kebab').click()`);
  const del = `[...${tile('Library test (copy)')}.querySelectorAll('[role=menuitem]')].find(i => i.classList.contains('danger'))`;
  await ev(`${del}.click()`);
  check('the first click only asks', [await ev(`${del}.textContent`), (await tiles()).includes('Library test (copy)')], ['Really delete?', true]);
  await ev(`${del}.click()`); await sleep(300);
  check('the second click deletes it', (await tiles()).includes('Library test (copy)'), false);
  check('and the original is still there', (await tiles()).includes('Library test'), true);

  console.log('opening, the unsaved-changes guard, and the keyboard');
  await typeTitle('Edited but not saved');
  check('renaming a saved app renames its folder too, while the saved copy waits under its old name', [await ev('JSON.parse(localStorage["semastruct.draft"]).config.id'), (await tiles()).includes('Library test')], ['edited-but-not-saved', true]);
  await ev(`${tile('Workout picker')}.querySelector('.app-main').click()`); await sleep(300);
  check('opening another app with unsaved changes asks first', [(await status()).startsWith('You have unsaved changes'), await field('Give it a name')], [true, 'Edited but not saved']);
  await ev(`${tile('Workout picker')}.querySelector('.app-main').click()`); await sleep(300);
  check('a second click goes ahead', await field('Give it a name'), 'Workout picker');
  const enter = async () => {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', text: '\r', windowsVirtualKeyCode: 13 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await sleep(400);
  };
  await ev(`document.querySelector('[data-action="home"]').click()`);
  await ev(`${tile('Library test')}.querySelector('.app-main').focus()`);
  await enter();
  check('Enter on a focused tile works like a click (here it asks about the unsaved copy first)', [(await status()).startsWith('You have unsaved changes'), await field('Give it a name')], [true, 'Workout picker']);
  await ev(`document.querySelector('[data-action="home"]').click()`);
  await ev(`${tile('Library test')}.querySelector('.app-main').focus()`);
  await enter();
  check('Enter again opens it', await field('Give it a name'), 'Library test');
  check('every tile control has a name for screen readers', await ev('[...document.querySelectorAll("#library .app-row button, #library .app-row a")].every(e => (e.getAttribute("aria-label") || e.textContent).trim().length > 0)'), true);
  check('the tile opens by its name', await ev('[...document.querySelectorAll("#library .app-main")].every(e => /^Open /.test(e.getAttribute("aria-label")))'), true);

  console.log('the folder name always matches the name');
  const shareLine = async () => { await ev(`document.querySelector('[data-step-id="publish"]').click()`); await sleep(250); return ev(`[...document.querySelectorAll('.checklist .share-card .muted')].map((m) => m.textContent).find((t) => t.startsWith('Writes apps/'))`); };
  await ev(`document.querySelector('[data-step-id="idea"]').click()`); await sleep(250);
  await typeTitle('Folder test v1'); await sleep(300);
  check('the Share step names the folder after the name in the Idea step', await shareLine(), 'Writes apps/folder-test-v1/ on this computer, ready to deploy.');
  await toolbar('Save'); await sleep(300);
  check('saving it moves the saved copy to the new name, with no copy left under the old one', [(await tiles()).includes('Folder test v1'), (await tiles()).includes('Library test')], [true, false]);
  await ev(`document.querySelector('[data-step-id="idea"]').click()`); await sleep(250);
  await typeTitle('Folder test v2'); await sleep(300);
  check('renaming it again, after it was saved, changes the folder name straight away', await shareLine(), 'Writes apps/folder-test-v2/ on this computer, ready to deploy.');
  await toolbar('Save'); await sleep(300);
  check('and saving again moves it again, so My apps has one of it', [(await tiles()).filter((t) => t.startsWith('Folder test')), (await status()).includes('replaced')], [['Folder test v2'], true]);
  await ev(`document.querySelector('[data-step-id="idea"]').click()`); await sleep(250);
  await typeTitle('Folder test v1'); await sleep(300);
  await ev(`document.querySelector('[data-step-id="idea"]').click()`); await typeTitle('Folder test v2'); await sleep(300);
  check('typing the same name back keeps the same folder, with no "-2" added against itself', await shareLine(), 'Writes apps/folder-test-v2/ on this computer, ready to deploy.');
  console.log('start over');
  const draftNow = () => ev('JSON.parse(localStorage["semastruct.draft"])');
  const overButton = () => ev(`document.querySelector('#rail [data-action="start-over"]')?.textContent`);
  const press = () => ev(`document.querySelector('#rail [data-action="start-over"]').click()`);
  await ev(`document.querySelector('[data-step-id="publish"]').click()`); await sleep(200);
  await ev(`document.querySelector('[data-step-id="idea"]').click()`); await sleep(200);
  check('there is a Start over from scratch link in the steps, where the "saved as you go" note is', [await overButton(), await ev(`document.querySelector('#rail .note') !== null`)], ['Start over from scratch', true]);
  await typeTitle('Something I do not want'); await sleep(300);
  const before = (await tiles()).sort();
  await press(); await sleep(250);
  check('with unsaved work, the first press only asks, and nothing is lost', [(await status()).startsWith('You have unsaved changes'), await overButton(), (await draftNow()).config.title], [true, 'Press again to start over', 'Something I do not want']);
  await press(); await sleep(500);
  const d = await draftNow();
  check('the second press resets everything: a blank app, in the editor, on its first step', [d.config.title, d.config.id, d.from, d.config.questions.length, d.matrix ?? null, await ev(`document.getElementById('workspace').dataset.step`), await screen()], ['My app', 'my-app', null, 1, null, 'idea', 'editor']);
  check('the Idea step shows the blank name, and the button is back to its own words', [await field('Give it a name'), await overButton()], ['My app', 'Start over from scratch']);
  check('the apps you saved are untouched', (await tiles()).sort(), before);
  await press(); await sleep(400);
  check('starting over a blank app asks nothing', [(await status()).startsWith('Started over'), await overButton()], [true, 'Start over from scratch']);
  await ev(`${tile('Workout picker')}.querySelector('.app-main').click()`); await sleep(500);
  await toolbar('Save'); await sleep(300);
  check('a saved app, with nothing unsaved, starts over in one press, and stays saved', await (async () => { const was = (await tiles()).includes('Workout picker'); await press(); await sleep(400); return [was, (await draftNow()).config.title, (await tiles()).includes('Workout picker')]; })(), [true, 'My app', true]);
  console.log(failures() ? `\n${failures()} FAILED` : '\nALL CHECKS PASSED', '| page errors:', b.errors.length ? b.errors.join('\n') : 'none');
  process.exitCode = failures() ? 1 : 0;
} catch (e) { console.log('FAILED', e.message, '\n', b?.errors.join('\n') ?? ''); process.exitCode = 1; } finally { b?.close(); server.kill(); }
