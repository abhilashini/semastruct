// Checks what a visitor sees after answering: their answers said back ("What you chose"), a way to change one,
// and a link that carries the answers. The search is faked, so no real API is called and nothing is written.
//   npm run e2e:share
import { fileURLToPath } from 'node:url';
import { rmSync } from 'node:fs';
import { checker, freePort, openBrowser, sleep, startServer } from './cdp.mjs';
import { addExample, tempProject } from './example-apps.mjs';
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
// Runs in a temporary copy, with an example app of its own (made from a sample in test/fixtures/apps) for the app with no sort.
const work = tempProject(ROOT);
addExample(work, 'workout', { id: 'share-example', title: 'Share example' });
addExample(work, 'adventure', { id: 'share-adventure', title: 'Share adventure' });
const port = await freePort();
const server = startServer({ cwd: work, port });
const { check, failures } = checker();
let b;
let crashed = false;
try {
  b = await openBrowser({ width: 900, height: 1000 });
  const { ev, go, waitFor, send } = b;
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__calls = []; const f = window.fetch; window.fetch = (u, ...r) => { if (String(u).startsWith('/api/proxy')) { window.__calls.push(String(u)); return Promise.resolve(new Response(JSON.stringify({ items: [{ name: 'Cubbon Park', distance_m: 743, osm: 'way/1' }], meta: {} }), { status: 200 })); } return f(u, ...r); };` });
  const base = `http://localhost:${port}/apps/share-adventure/`;
  const settle = () => sleep(500);
  const chips = () => ev(`[...document.querySelectorAll('.chosen .pick')].map(b => b.textContent)`);
  await go(base); await waitFor('document.querySelector("form")');
  console.log('answer, search');
  check('nothing is said back before a search', await ev(`document.querySelectorAll('.chosen').length`), 0);
  await ev(`(() => { const i = document.querySelector('input[type=text]'); i.value = 'Bengaluru'; i.dispatchEvent(new Event('input', { bubbles: true })); const radios = document.querySelectorAll('.choice input'); radios[0].click(); radios[4].click(); document.querySelector('form').requestSubmit(); })()`);
  await settle();
  check('the answers are said back in the visitor\'s words', await chips(), ['Bengaluru', 'Calm', 'Under an hour']);
  check('the search was made from those answers', await ev(`(() => { const p = new URLSearchParams(window.__calls.at(-1).split('?')[1]); return [p.get('provider'), p.get('city'), p.get('tag'), p.get('radius_m')]; })()`), ['places', 'Bengaluru', 'leisure=park', '1500']);
  check('the address now carries the answers', await ev(`location.hash.startsWith('#answers=') && decodeURIComponent(location.hash).includes('leisure=park')`), true);
  console.log('change one answer');
  await ev(`document.querySelectorAll('.chosen .pick')[1].click()`);
  check('clicking an answer takes you to its question', await ev(`document.activeElement.closest('.field')?.querySelector('legend, label')?.textContent.startsWith('What kind of outing?')`), true);
  console.log('open a link');
  const link = await ev(`location.href`);
  const callsBefore = await ev(`window.__calls.length`);
  await go('about:blank', 100);
  await go(link, 900); await waitFor('document.querySelector(".chosen")');
  check('the link restores the answers and searches by itself', [await chips(), await ev(`document.querySelector('input[type=text]').value`), await ev(`document.querySelectorAll('.row, .card, .moment, .highlight').length`) > 0], [['Bengaluru', 'Calm', 'Under an hour'], 'Bengaluru', true]);
  console.log('a link cannot make the app do anything odd');
  const hostile = encodeURIComponent(JSON.stringify({ city: '<img src=x onerror=alert(1)>', vibe: 'amenity=bar', time: 99999, ghost: 1 }));
  await go(`${base}#answers=${hostile}`, 300);
  await send('Page.reload'); await sleep(900);
  check('a value that is not an option is ignored; the page does not run what it is given', [await ev(`document.querySelectorAll('.choice input:checked').length`), await ev(`document.querySelectorAll('img[src="x"]').length`)], [0, 0]);
  check('text from a link is shown as text, only in the box', await ev(`document.querySelector('input[type=text]').value`), '<img src=x onerror=alert(1)>');
  console.log('copy the link');
  await go('about:blank', 100);
  await go(link, 900); await waitFor('document.querySelector(".chosen")');
  await ev(`document.querySelector('.chosen .link').click()`); await sleep(400);
  const state = await ev(`document.querySelector('.chosen .link')?.textContent ?? ('input:' + document.querySelector('.chosen input')?.value)`);
  check('Copy gives the link, or shows it to copy by hand', state === 'Link copied' || state === `input:${link}`, true);
  console.log('the admin preview does not touch the address');
  await go(`http://localhost:${port}/core/admin/#edit`, 900); await waitFor('PV().querySelector("form")');
  check('no answers in the admin address', await ev(`location.hash.includes('answers=')`), false);
  console.log('another set of answers');
  await go(`${base}#answers=${encodeURIComponent(JSON.stringify({ city: 'Pune', vibe: 'amenity=cafe', time: 5000 }))}`, 300);
  await send('Page.reload'); await sleep(900);
  check('another link gives its own answers', await chips(), ['Pune', 'Foodie', 'A few hours']);
  console.log('an app with no sort');
  await go(`http://localhost:${port}/apps/share-example/#answers=${encodeURIComponent(JSON.stringify({ energy: 'gentle', goal: 'relaxing', minutes: 20, equipment: 'no equipment' }))}`, 300);
  await send('Page.reload'); await sleep(900);
  check('its results show, with no stray "null" above them', [await ev(`document.querySelectorAll('.results article').length`), await ev(`document.querySelector('.results').textContent.includes('null')`)], [1, false]);
  check('and a line under them says where the data comes from, as a link', await ev(`(() => { const a = document.querySelector('.results .source-note a'); return [a?.textContent, a?.href, a?.rel]; })()`), ['Videos from YouTube', 'https://www.youtube.com/', 'noopener noreferrer']);
} catch (err) {
  console.error('FAILED', err instanceof Error ? err.message : err);
  crashed = true;
} finally {
  b?.close();
  server.kill();
  rmSync(work, { recursive: true, force: true });
}
console.log(crashed || failures() ? `${failures()} FAILED${crashed ? ' (and the script stopped early)' : ''}` : 'ALL CHECKS PASSED', '| page errors:', b?.errors.length ? b.errors.join(' ') : 'none');
process.exitCode = crashed || failures() ? 1 : 0;
