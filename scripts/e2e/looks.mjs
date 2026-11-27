// Checks the look system on a real app (apps/adventure): every voice looks different, every way of answering
// looks different, density and surface change the layout, and "one question at a time" works.
// Makes no real searches and writes nothing.
//   npm run e2e:looks              checks only
//   npm run e2e:looks -- --shots /tmp/looks   also saves a screenshot per voice and per fields style
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checker, freePort, openBrowser, sleep, startServer } from './cdp.mjs';
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });
const port = await freePort();
const server = startServer({ cwd: ROOT, port });
const { check, failures } = checker();
let b;
let crashed = false;
try {
  b = await openBrowser({ width: 900, height: 1000 });
  const { ev, go, waitFor, send } = b;
  // The page reads its theme from the URL hash, so one app can be shown in every look.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const f = window.fetch; window.fetch = async (u, ...r) => { const res = await f(u, ...r); if (!String(u).endsWith('config.json') || !location.hash) return res; const c = await res.json(); c.theme = JSON.parse(decodeURIComponent(location.hash.slice(1))); if (c.theme.layout) { c.results.layout = c.theme.layout; delete c.theme.layout; } return new Response(JSON.stringify(c), { status: 200 }); }; })();` });
  const open = async (theme, name) => {
    await go(`http://localhost:${port}/apps/adventure/#${encodeURIComponent(JSON.stringify(theme))}`, 300);
    await send('Page.reload'); await sleep(700);
    await waitFor('document.querySelector("form")');
    if (shots && name) await b.screenshot(`${shots}/${name}.png`);
  };
  /** What a look does to the page, as plain numbers and words, so two looks can be compared. */
  const fingerprint = () => ev(`(() => { const cs = (e, p) => getComputedStyle(e)[p]; const root = document.documentElement; const form = document.querySelector('.form'); const choice = document.querySelector('.choice span'); const choices = document.querySelector('.choices'); const legend = document.querySelector('.field > legend, .field > label'); const h1 = document.querySelector('h1');
    return JSON.stringify([cs(root, 'backgroundImage') !== 'none' ? 'gradient' : cs(root, 'backgroundColor'), cs(root, 'fontFamily').slice(0, 24), cs(form, 'borderTopStyle') + cs(form, 'borderTopWidth'), cs(form, 'borderTopLeftRadius'), cs(choice, 'borderTopLeftRadius'), cs(choice, 'backgroundColor'), cs(choices, 'display'), cs(choice, 'display'), getComputedStyle(choice, '::before').content, getComputedStyle(legend, '::before').content, getComputedStyle(h1, '::before').content, cs(form, 'boxShadow'), cs(form, 'rowGap')]); })()`);
  const base = { accent: 'orange' };
  console.log('voices');
  const prints = {};
  for (const voice of ['plain', 'poster', 'fieldguide', 'midnight', 'terminal', 'pocket']) {
    await open({ ...base, voice, mode: 'light' }, `voice-${voice}`);
    prints[voice] = await fingerprint();
  }
  const voices = Object.keys(prints);
  const same = [];
  for (let i = 0; i < voices.length; i++) for (let j = i + 1; j < voices.length; j++) if (prints[voices[i]] === prints[voices[j]]) same.push(`${voices[i]}=${voices[j]}`);
  check('no two voices look the same', same, []);
  const differing = (a, c) => JSON.parse(prints[a]).filter((v, i) => v !== JSON.parse(prints[c])[i]).length;
  check('each voice differs from the plain one in at least 5 ways', voices.slice(1).map((v) => differing('plain', v) >= 5), [true, true, true, true, true]);
  check('the terminal is dark, the field guide is paper', await (async () => { await open({ ...base, voice: 'terminal' }); const t = await ev('getComputedStyle(document.documentElement).backgroundColor'); await open({ ...base, voice: 'fieldguide' }); const f = await ev('getComputedStyle(document.documentElement).backgroundColor'); return [t, f]; })(), ['rgb(4, 8, 10)', 'rgb(239, 229, 203)']);
  console.log('ways of answering');
  const fp = {};
  for (const fields of ['pills', 'tiles', 'list', 'chat', 'segmented']) { await open({ ...base, fields, mode: 'light' }, `fields-${fields}`); fp[fields] = await ev(`(() => { const c = document.querySelector('.choice span'); const s = getComputedStyle(c); const ch = getComputedStyle(document.querySelector('.choices')); const l = getComputedStyle(document.querySelector('.field > legend')); return JSON.stringify([ch.display, s.display, s.borderTopLeftRadius, s.borderTopWidth, getComputedStyle(c, '::before').content, l.display === 'inline-block' ? 'bubble' : 'plain', ch.justifyContent]); })()`); }
  check('five ways of answering, all different', new Set(Object.values(fp)).size, 5);
  console.log('density, surface, results layout');
  await open({ ...base, density: 'spacious' }); const gapS = await ev(`parseFloat(getComputedStyle(document.querySelector('.form')).rowGap)`);
  await open({ ...base, density: 'dense' }); const gapD = await ev(`parseFloat(getComputedStyle(document.querySelector('.form')).rowGap)`);
  check('spacious has more room than dense', gapS > gapD, true);
  await open({ ...base, surface: 'flat' }); const flat = await ev(`getComputedStyle(document.querySelector('.form')).borderTopColor`);
  await open({ ...base, surface: 'outlined' }); const outlined = await ev(`getComputedStyle(document.querySelector('.form')).borderTopWidth`);
  check('flat has no visible edge, outlined has a thick one', [flat, outlined], ['rgba(0, 0, 0, 0)', '2px']);
  console.log('one question at a time');
  await open({ ...base, flow: 'one' }, 'flow-one');
  const visible = () => ev(`[...document.querySelectorAll('.form .field')].filter(f => !f.hidden).map(f => (f.querySelector('legend, label')?.textContent ?? '').replace(/\\s*\\*$/, ''))`);
  const shown = (sel) => ev(`!!document.querySelector(${JSON.stringify(sel)}) && !document.querySelector(${JSON.stringify(sel)}).hidden`);
  check('only the first question shows, with Next and no submit', [await visible(), await shown('.flow-actions .primary'), await ev(`[...document.querySelectorAll('.flow-actions button')].filter(b => !b.hidden).map(b => b.textContent)`)], [['Which city are you in?'], true, ['Next']]);
  await ev(`document.querySelector('.flow-actions .primary').click()`);
  check('Next without an answer stays and says why', [await visible(), await ev(`document.querySelector('.field:not([hidden]) .error').textContent`)], [['Which city are you in?'], 'Please answer this question.']);
  await ev(`(() => { const i = document.querySelector('input[type=text]'); i.value = 'Bengaluru'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await ev(`document.querySelector('input[type=text]').form.requestSubmit()`); // Enter in the box
  check('Enter in the box moves on', await visible(), ['What kind of outing?']);
  await ev(`document.querySelector('.flow-actions .secondary').click()`);
  check('Back returns, keeping the answer', [await visible(), await ev(`document.querySelector('input[type=text]').value`)], [['Which city are you in?'], 'Bengaluru']);
  await ev(`document.querySelector('.flow-actions .primary').click()`);
  await ev(`document.querySelector('.choice input').click(); document.querySelector('.flow-actions .primary').click()`);
  await ev(`document.querySelector('.field:not([hidden]) .choice input').click()`);
  check('on the last question the submit button replaces Next', [await visible(), await ev(`[...document.querySelectorAll('.flow-actions button')].filter(b => !b.hidden).map(b => b.textContent)`)], [['How much time do you have?'], ['Back', 'Show results']]);
  console.log('the timeline layout');
  await open({ ...base, voice: 'plain', layout: 'timeline' });
  check('the timeline is registered and the app still starts', await ev(`!!document.querySelector('form')`), true);
} catch (err) {
  console.error('FAILED', err instanceof Error ? err.message : err);
  crashed = true;
} finally {
  b?.close();
  server.kill();
}
console.log(crashed || failures() ? `${failures()} FAILED${crashed ? ' (and the script stopped early)' : ''}` : 'ALL CHECKS PASSED', '| page errors:', b?.errors.length ? b.errors.join(' ') : 'none');
process.exitCode = crashed || failures() ? 1 : 0;
