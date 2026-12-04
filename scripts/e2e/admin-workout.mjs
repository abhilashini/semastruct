// End-to-end check of the whole admin flow: rebuild the workout app using only the admin's form,
// preview it, save it, run it, export it, generate it, and diff it against the workout sample.
//
//   npm run e2e:admin                          temp copy of the repo, no real searches
//   npm run e2e:admin -- --search              also do two real YouTube searches (200 quota units)
//   npm run e2e:admin -- --into-repo --search  write apps/workout-picker-admin-ui-version/ into THIS repo and list it
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonical, checker, freePort, openBrowser, sleep, startServer } from './cdp.mjs';
import { addExample, sampleConfig } from './example-apps.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const INTO_REPO = process.argv.includes('--into-repo');
const SEARCH = process.argv.includes('--search');
const APP = { id: 'workout-picker-admin-ui-version', title: 'Workout picker (Admin UI version)' }; // the id is made from the name
// What the form must build is the workout sample in test/fixtures/apps. The generator writes that sample once, in a scratch folder, so the
// app.js and index.html the admin generates can be compared with what the generator itself writes. No app in apps/ is needed.
const repoWorkout = sampleConfig('workout');
const reference = mkdtempSync(join(tmpdir(), 'semastruct-ref-'));
addExample(reference, 'workout', { id: repoWorkout.id, title: repoWorkout.title });

const work = INTO_REPO ? ROOT : mkdtempSync(join(tmpdir(), 'semastruct-e2e-'));
if (!INTO_REPO) {
  execFileSync('rsync', ['-a', '--exclude', '.git', '--exclude', 'node_modules', '--exclude', '.env*', `${ROOT}/`, `${work}/`]);
  // The repo may already hold the app this script creates (from an earlier --into-repo run). Start clean, so
  // Generate is a first-time Generate.
  rmSync(join(work, 'apps', APP.id), { recursive: true, force: true });
  const file = join(work, 'apps/index.json');
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  writeFileSync(file, JSON.stringify({ apps: manifest.apps.filter((a) => a.id !== APP.id) }, null, 2));
}
if (INTO_REPO && existsSync(join(work, 'apps', APP.id))) {
  console.log(`apps/${APP.id}/ already exists in this repo. Delete it (and its apps/index.json entry) to re-run with --into-repo.`);
  process.exit(1);
}

const port = await freePort();
const server = startServer({ cwd: work, port, envFile: SEARCH });
const base = `http://localhost:${port}`;
const { check, failures } = checker();
let b;
try {
  b = await openBrowser({ width: 1360, height: 1000 });
  const { ev, waitFor, go } = b;

  // ---- helpers that drive the UI the way a person would
  const setf = (scope, label, value, nth = 0) => ev(`(() => { const root = document.querySelector(${JSON.stringify(scope)}); const ls = [...root.querySelectorAll('label')].filter(l => l.textContent.trim() === ${JSON.stringify(label)}); const l = ls[${nth}]; if (!l) throw new Error('no field "${label}" #${nth} in ${scope}'); const el = l.htmlFor ? document.getElementById(l.htmlFor) : l.querySelector('input'); if (el.type === 'checkbox') { el.checked = ${JSON.stringify(value)}; el.dispatchEvent(new Event('change', { bubbles: true })); } else { el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); } })()`);
  const press = (scope, text, nth = 0) => ev(`(() => { const bs = [...document.querySelector(${JSON.stringify(scope)}).querySelectorAll('button')].filter(x => x.textContent.trim() === ${JSON.stringify(text)} || x.getAttribute('aria-label') === ${JSON.stringify(text)}); if (!bs[${nth}]) throw new Error('no button "${text}"'); bs[${nth}].click(); })()`);
  const toolbar = (label) => ev(`[...document.querySelectorAll('.checklist .actions button')].find(b => b.textContent === ${JSON.stringify(label)}).click()`); // the Share step's buttons
  const draft = () => ev('JSON.parse(localStorage["semastruct.draft"]).config');
  const status = () => ev('document.getElementById("status").textContent');
  const card = (n) => `[data-section=questions] .qcard:nth-of-type(${n})`;
  const settle = () => sleep(450); // live validation and the preview wait 250 ms after an edit

  console.log('1. build the app in the form');
  await go(`${base}/core/admin/#edit`);
  await waitFor('PV().querySelector("form")');
  await setf('[data-section=idea]', 'Give it a name', APP.title);
  await setf('[data-section=idea]', 'What does it promise a visitor?', 'Tell us how you feel and get workout videos that fit.');

  // a question's id is made from the words it is created with, so these short words give the ids the real app uses
  for (const [word, type] of [['energy', 'single'], ['goal', 'single'], ['minutes', 'slider'], ['equipment', 'single']]) {
    await setf('[data-section=questions]', 'What do you want to ask?', word);
    await setf('[data-section=questions]', 'How will they answer?', type);
    await press('[data-section=questions]', 'Add');
  }
  await press('[data-section=settings] [data-param=q]', 'Combine answers'); // answers are mixed into the search text
  await sleep(200);
  await press('[data-section=questions]', 'Remove question 1'); // the starter "topic" question
  await sleep(200);

  // energy
  await setf(card(1), 'Label', 'How is your energy?'); await setf(card(1), 'Required', true);
  await press(card(1), 'Add option');
  for (const [i, [label, maps]] of [['Drained', 'gentle'], ['Okay', 'moderate'], ['Fired up', 'intense']].entries()) {
    await setf(card(1), `Option ${i + 1} label`, label); await setf(card(1), 'Maps to', maps, i);
  }
  // goal
  await setf(card(2), 'Label', 'What do you want out of it?'); await setf(card(2), 'Required', true);
  await press(card(2), 'Add option'); await press(card(2), 'Add option');
  for (const [i, [label, maps]] of [['Relax', 'relaxing'], ['Strength', 'strength'], ['Cardio', 'cardio'], ['Flexibility', 'stretching']].entries()) {
    await setf(card(2), `Option ${i + 1} label`, label); await setf(card(2), 'Maps to', maps, i);
  }
  // minutes
  await setf(card(3), 'Label', 'Minutes available');
  await setf(card(3), 'Min', '5'); await setf(card(3), 'Max', '60'); await setf(card(3), 'Step', '5'); await setf(card(3), 'Default', '20');
  // equipment
  await setf(card(4), 'Label', 'Equipment'); await setf(card(4), 'Default option', 'None');
  for (const [i, [label, maps]] of [['None', 'no equipment'], ['Dumbbells', 'dumbbell']].entries()) {
    await setf(card(4), `Option ${i + 1} label`, label); await setf(card(4), 'Maps to', maps, i);
  }

  // the search text: click answers in order, then type the rest
  await ev(`(() => { const i = document.querySelector('#param-q'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); i.focus(); })()`);
  for (const q of ['energy', 'goal', 'equipment', 'minutes']) await press('[data-section=settings] [data-param=q]', `Insert answer ${q}`);
  await ev(`(() => { const i = document.querySelector('#param-q'); i.value += ' minute workout'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await ev(`(() => { const i = document.querySelector('#param-maxResults'); i.value = '9'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await settle();

  const built = await draft();
  check('the form produced exactly the workout app (only id and title differ)', { ...built, id: repoWorkout.id, title: repoWorkout.title }, repoWorkout);
  check('live validation says valid', await ev('document.getElementById("validity").textContent'), '✓ All good');

  console.log('2. preview');
  check('the preview shows the real app', await ev('[PV().querySelector("h1").textContent, PV().querySelectorAll(".field").length]'), [APP.title, 4]);
  check('quota note is shown before anything is searched', (await ev('document.getElementById("preview-note").textContent')).includes('100 of the 10,000'), true);
  check('before any search, the preview shows labelled sample results', await ev('[!!PV().querySelector(".sample-note"), PV().querySelectorAll(".card").length > 0, PV().querySelector("button.primary").textContent]'), [true, true, 'Run live']);
  if (SEARCH) {
    await ev(`(() => { const r = (n, i) => document.querySelectorAll('#preview input[name="' + n + '"]')[i].click(); r('q-energy', 0); r('q-goal', 3); PV().querySelector('form').requestSubmit(); })()`);
    await waitFor('!PV().querySelector(".sample-note")', 20000);
    await waitFor('PV().querySelectorAll(".card").length > 0 || PV().querySelector(".status.error")', 20000);
    check('a real search from the preview replaces the sample with live video cards', await ev('[!PV().querySelector(".sample-note"), PV().querySelectorAll(".card").length > 0]'), [true, true]);
  } else console.log('    (preview search skipped: pass --search to spend YouTube quota)');

  console.log('3. save, run');
  await toolbar('Save'); await sleep(300);
  check('saved in the browser', (await status()).startsWith('Saved in this browser'), true);
  check('library lists it', await ev('[...document.querySelectorAll("#library .app-row strong")].map(s => s.textContent).includes(' + JSON.stringify(APP.title) + ')'), true);
  check('there is no Run link outside the tiles', await ev('!document.querySelector("#lib-actions a, .shell-top a:not(.home-link)")'), true);
  const href = await ev('document.querySelector("#library .app-row.current a")?.getAttribute("href")');
  check('the app\'s tile has a Run link to the runner', href, `run.html?app=${APP.id}`);
  await go(`${base}/core/admin/${href}`); await ev(`document.body.dataset.screen === 'home' && document.querySelector('[data-action="new"]').click()`);
  await waitFor('document.querySelector("form")');
  check('the runner opens the saved app with its banner', await ev('[document.querySelector("h1").textContent, document.getElementById("banner").textContent.startsWith("Saved in this browser only")]'), [APP.title, true]);

  console.log('4. export');
  await go(`${base}/core/admin/#edit`); await waitFor('PV().querySelector("form")');
  await ev(`window.__bundle = null; const orig = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) { fetch(this.href).then(r => r.text()).then(t => { window.__bundle = { name: this.download, text: t }; }); return; } return orig.call(this); };`);
  await toolbar('Export');
  await waitFor('window.__bundle');
  const exported = await ev('window.__bundle');
  check('export file name', exported.name, `${APP.id}.app.json`);
  const parsed = JSON.parse(exported.text);
  check('export holds version 1 and the same app', [parsed.semastruct, canonical(parsed.config)], [1, canonical(built)]);
  const bundlePath = join(mkdtempSync(join(tmpdir(), 'semastruct-bundle-')), exported.name);
  writeFileSync(bundlePath, exported.text);

  console.log('5. the export file through the command line (into a scratch folder)');
  const scratch = mkdtempSync(join(tmpdir(), 'semastruct-scratch-'));
  const cli = spawnSync('node', [join(ROOT, 'scripts/create-app.js'), bundlePath, '--dir', scratch], { encoding: 'utf8' });
  check('create-app accepts it', cli.status, 0);
  check('...and writes the same config the admin built', JSON.parse(readFileSync(join(scratch, APP.id, 'config.json'), 'utf8')), built);

  console.log(INTO_REPO ? '6. Generate into THIS repo' : '6. Generate (temp copy)');
  await go(`${base}/core/admin/#edit`); await waitFor('PV().querySelector("form")');
  check('the draft is still there after a reload', await ev('document.querySelector("[data-section=idea] input").value'), APP.title);
  await toolbar('Create the app folder'); await sleep(900);
  check('Generate reports the folder', (await status()).startsWith(`Created apps/${APP.id}/ (3 files).`), true);
  const dir = join(work, 'apps', APP.id);
  check('files on disk', readdirSync(dir).sort(), ['app.js', 'config.json', 'index.html']);

  console.log('7. diff against the workout sample');
  const generated = JSON.parse(readFileSync(join(dir, 'config.json'), 'utf8'));
  check('config.json differs from the workout sample only in id and title', { ...generated, id: repoWorkout.id, title: repoWorkout.title }, repoWorkout);
  check('app.js is identical', readFileSync(join(dir, 'app.js'), 'utf8'), readFileSync(join(reference, 'apps/workout/app.js'), 'utf8'));
  const norm = (html, title) => html.replace(`<title>${title}</title>`, '<title>X</title>');
  check('index.html is identical apart from the <title>', norm(readFileSync(join(dir, 'index.html'), 'utf8'), APP.title), norm(readFileSync(join(reference, 'apps/workout/index.html'), 'utf8'), repoWorkout.title));
  const manifest = JSON.parse(readFileSync(join(work, 'apps/index.json'), 'utf8')).apps;
  const listed = manifest.map((a) => a.id);
  check('the manifest lists the new app once, next to the others', [listed.length > 1, listed.includes(APP.id), listed.filter((id) => id === APP.id).length], [true, true, 1]);
  check('npm run validate passes on the result', spawnSync('node', ['scripts/validate-config.js'], { cwd: work, encoding: 'utf8' }).status, 0);

  console.log('8. the generated app and the home page');
  await go(`${base}/apps/${APP.id}/`); await waitFor('document.querySelector("form")');
  check('the generated app renders its four questions', await ev('[document.querySelector("h1").textContent, document.querySelectorAll(".field").length]'), [APP.title, 4]);
  if (SEARCH) {
    await ev(`(() => { const r = (n, i) => document.querySelectorAll('input[name="' + n + '"]')[i].click(); r('q-energy', 2); r('q-goal', 2); document.querySelector('form').requestSubmit(); })()`);
    await waitFor('document.querySelectorAll(".card").length > 0 || document.querySelector(".results .status.error")', 20000);
    check('a real search from the generated app returns video cards', (await ev('document.querySelectorAll(".card").length')) > 0, true);
    console.log('    first results:', JSON.stringify(await ev('[...document.querySelectorAll(".card h3")].slice(0, 3).map(h => h.textContent)')));
    if (process.env.E2E_SHOT) await b.screenshot(process.env.E2E_SHOT);
  }
  await go(`${base}/`); await waitFor('document.querySelectorAll("#apps li").length > 1');
  const titles = await ev('[...document.querySelectorAll("#apps a strong")].map(s => s.textContent)');
  const paths = await ev('[...document.querySelectorAll("#apps a")].map(a => new URL(a.href).pathname)');
  check('the home page lists the new app, next to the others', [titles.includes(APP.title), titles.length > 1], [true, true]);
  check('...and its link opens its folder', paths.includes(`/apps/${APP.id}/`), true);

  console.log(failures() ? `\n${failures()} FAILED` : '\nALL CHECKS PASSED', '| page errors:', b.errors.length ? b.errors.join('\n') : 'none');
  if (INTO_REPO && !failures()) console.log(`\nCreated apps/${APP.id}/ and listed it in apps/index.json. Run npm run dev and open ${'http://localhost:3000/'}`);
  process.exitCode = failures() ? 1 : 0;
} catch (e) {
  console.log('FAILED', e.message, '\n', b?.errors.join('\n') ?? '');
  process.exitCode = 1;
} finally {
  b?.close();
  server.kill();
  rmSync(reference, { recursive: true, force: true });
}
