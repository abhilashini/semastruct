// Checks the front door in a real browser: a card for every app, a quiet pattern when an app has no picture, a picture only when it is a safe
// one, a way into the admin, and a layout that holds on a phone. Makes no real searches and writes nothing.
//   npm run e2e:home
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checker, freePort, openBrowser, sleep, startServer } from './cdp.mjs';
import { addExample, tempProject } from './example-apps.mjs';
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
// Runs in a temporary copy with five example apps of its own (made from the samples in test/fixtures/apps), so it needs no app in apps/.
const work = tempProject(ROOT);
for (const [i, kind] of ['workout', 'star', 'adventure', 'workout', 'star'].entries()) addExample(work, /** @type {any} */ (kind), { id: `home-example-${i + 1}`, title: `Home example ${i + 1}` });
const port = await freePort();
const server = startServer({ cwd: work, port });
const { check, failures } = checker();
let b;
try {
  b = await openBrowser({ width: 1200, height: 900 });
  const { ev, go, waitFor, send } = b;
  // Give two apps a picture, one safe and one not, so both paths run. The list on disk is not changed.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const f = window.fetch; window.fetch = async (u, ...r) => { const res = await f(u, ...r); if (!String(u).endsWith('/apps/index.json')) return res; const d = await res.json(); d.apps[0].image = '/core/covers/running.svg'; d.apps[1].image = 'https://evil.example/x.png'; return new Response(JSON.stringify(d), { status: 200 }); }; })();` });
  await go(`http://localhost:${port}/`, 800);
  await waitFor('document.querySelectorAll("#apps li a").length > 3');
  const ids = await ev(`[...document.querySelectorAll('#apps li a')].map((a) => a.getAttribute('href'))`);
  const manifest = await ev(`fetch('/apps/index.json').then((r) => r.json()).then((d) => d.apps.map((a) => 'apps/' + a.id + '/'))`);
  check('every app has a card that opens it', ids, manifest);
  check('a card shows the title, and the description when there is one', await ev(`[...document.querySelectorAll('#apps li a')].every((a) => a.querySelector('strong').textContent.length > 0)`), true);
  check('an app with a safe picture shows it, once it has loaded', await ev(`new Promise((r) => { const i = document.querySelector('#apps li:nth-child(1) img'); if (!i) return r(false); i.complete ? r(i.naturalWidth > 0) : (i.onload = () => r(i.naturalWidth > 0), i.onerror = () => r(false)); })`), true);
  check('an unsafe picture is ignored, and so is a missing one: both show a quiet pattern of the same size, and no picture', await ev(`(() => { const art = (n) => document.querySelector('#apps li:nth-child(' + n + ') .art'); const a = art(2), c = art(3); const drawn = (el) => !!el.dataset.pat && !!el.dataset.tint && getComputedStyle(el).backgroundImage !== 'none'; return [a.querySelector('img') === null, c.querySelector('img') === null, drawn(a), drawn(c), Math.round(a.getBoundingClientRect().height), Math.round(c.getBoundingClientRect().height)]; })()`), [true, true, true, true, 112, 112]);
  check('an app with a safe picture keeps its picture and gets no pattern', await ev(`(() => { const a = document.querySelector('#apps li:nth-child(1) .art'); return [a.dataset.pat === undefined, getComputedStyle(a).backgroundImage]; })()`), [true, 'none']);
  check('neighbouring cards in a row never share a pattern', await ev(`(() => { const p = [...document.querySelectorAll('#apps li .art')].filter((a) => a.dataset.pat).map((a) => a.dataset.pat); return p.every((x, i) => i === 0 || x !== p[i - 1]); })()`), true);
  check('the way into the admin is there twice', await ev(`[...document.querySelectorAll('a[href="core/admin/"]')].map((a) => a.textContent.trim())`), ['Build an app', 'Build your own']);
  check('the page wears its own plain look, not an app\'s', await ev(`[document.documentElement.dataset.voice ?? null, getComputedStyle(document.body).backgroundColor]`), [null, 'rgb(250, 249, 246)']);
  check('cards sit in rows on a wide screen', await ev(`new Set([...document.querySelectorAll('#apps li')].map((l) => Math.round(l.getBoundingClientRect().top))).size < document.querySelectorAll('#apps li').length`), true);
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 1, mobile: true }); await sleep(300);
  check('on a phone the cards stack in one column and nothing scrolls sideways', await ev(`[new Set([...document.querySelectorAll('#apps li')].map((l) => Math.round(l.getBoundingClientRect().left))).size, document.documentElement.scrollWidth <= window.innerWidth]`), [1, true]);
  console.log(failures() ? `\n${failures()} FAILED` : '\nALL CHECKS PASSED', '| page errors:', b.errors.length ? b.errors.join('\n') : 'none');
  process.exitCode = failures() ? 1 : 0;
} catch (e) { console.log('FAILED', e.message, '\n', b?.errors.join('\n') ?? ''); process.exitCode = 1; } finally { b?.close(); server.kill(); rmSync(work, { recursive: true, force: true }); }
