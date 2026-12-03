// Checks the last three steps and the preview: click-to-assign results, ordering, the look presets, and the Share step.
// The search is faked, so no real API is called and nothing is written.
//   npm run e2e:results
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checker, freePort, openBrowser, sleep, startServer, docOf, selOf } from './cdp.mjs';
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const port = await freePort();
const server = startServer({ cwd: ROOT, port });
const { check, failures } = checker();
const sample = JSON.parse(readFileSync(`${ROOT}/api/_providers/samples/places.json`, 'utf8')).items;
const farthest = [...sample].sort((a, b) => b.distance_m - a.distance_m).slice(0, 2).map((i) => i.name);
let b;
let crashed = false;
try {
  b = await openBrowser({ width: 1500, height: 1000, steps: true });
  const { ev, go, waitFor, send } = b;
  const J = JSON.stringify;
  const settle = () => sleep(450);
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__proxy = []; const f = window.fetch; window.fetch = (u, ...r) => { if (String(u).startsWith('/api/proxy')) { window.__proxy.push(String(u)); return Promise.resolve(new Response(JSON.stringify({ items: [{ name: 'Live Result Cafe', distance_m: 42, osm: 'node/1', kind: 'amenity=cafe' }], meta: {} }), { status: 200 })); } return f(u, ...r); };` });
  const draft = () => ev('JSON.parse(localStorage["semastruct.draft"]).config');
  let c;
  const q = (sel) => ev(`${docOf(sel)}.querySelector(${J(selOf(sel))})?.textContent ?? null`);
  const click = (sel) => ev(`${docOf(sel)}.querySelector(${J(selOf(sel))}).click()`);
  const set = (sel, value, event = 'input') => ev(`(() => { const c = ${docOf(sel)}.querySelector(${J(selOf(sel))}); if (!c) throw new Error(${J('no ' + sel)}); if (!c.getClientRects().length) throw new Error(${J(sel + ' cannot be seen, so a person could not use it')}); c.value = ${J(value)}; c.dispatchEvent(new Event(${J(event)}, { bubbles: true })); })()`);
  const step = async (id) => { await click(`[data-step-id=${id}]`); await settle(); };
  await go(`http://localhost:${port}/core/admin/#edit`);
  await waitFor('PV().querySelector("form")');
  await set('#source-select', 'places', 'change'); await settle();
  await step('questions');
  for (const name of ['city', 'tag']) { await click(`[data-param=${name}] .seg button`); await settle(); }
  await step('idea');

  check('switching source gave the results the new source\'s own fields, not the old one\'s', (await draft()).results.fields, { title: 'name', subtitle: 'kind', link: 'https://www.openstreetmap.org/{{osm}}' });
  console.log('the preview is honest about being a sample');
  check('sample results show before anything is searched, labelled as a sample', [await ev(`!!PV().querySelector('.sample-note')`), (await q('#preview .sample-note')).includes('Sample data')], [true, true]);
  check('the button invites a real search', await q('#preview button.primary'), 'Run live');

  console.log('results: one real result, with its parts');
  await step('results');
  const first = sample[0];
  check('the preview shows the sample results in the chosen layout, with the first one among them', [await ev(`PV().querySelectorAll('.sample .row, .sample .card').length > 0`), (await q('#preview .sample')).includes(first.name)], [true, true]);
  check('the headline is always shown; the other parts have a switch', [await ev(`document.getElementById('show-title').disabled`), await ev(`document.getElementById('show-link').disabled`)], [true, false]);
  const part = (key, value) => set(`#part-${key}`, value, 'change');
  await part('subtitle', 'distance_m'); await settle();
  check('a part shows a value picked from the source, with a real example in the list', [(await draft()).results.fields.subtitle, await ev(`[...document.querySelectorAll('#part-subtitle option')].some(o => o.textContent.includes('${first.distance_m}'))`), (await q('#preview .sample')).includes(String(first.distance_m))], ['distance_m', true, true]);
  await click('#show-link'); await settle();
  check('switching a part off removes it from the result in the preview', [(await draft()).results.fields.link, await ev(`!!PV().querySelector('.sample a[href*="openstreetmap"]')`)], [undefined, false]);
  await click('#show-link'); await settle();
  check('switching it on again brings back what it showed', [(await draft()).results.fields.link, await ev(`!!PV().querySelector('.sample a[href*="openstreetmap"]')`)], ['https://www.openstreetmap.org/{{osm}}', true]);
  await part('subtitle', '__own'); await settle();
  check('choosing "Your own text…" shows a box to type in, already holding the value it showed', await ev(`(() => { const t = document.getElementById('own-subtitle'); const r = t.getBoundingClientRect(); return [r.width > 0 && r.height > 0, t.value, document.getElementById('part-subtitle').value, document.activeElement === t]; })()`), [true, '{{distance_m}}', '__own', true]);
  await set('#own-subtitle', '{{distance_m}} m away'); await settle();
  check('a part can say its own words, with a result value in them', [(await draft()).results.fields.subtitle, (await q('#preview .sample')).includes(`${first.distance_m} m away`)], ['{{distance_m}} m away', true]);
  await part('subtitle', 'distance_m'); await settle();
  check('going back to a listed value hides the box again', await ev(`(() => { const t = document.getElementById('own-subtitle'); const r = t.getBoundingClientRect(); return [r.width > 0, document.getElementById('part-subtitle').value]; })()`), [false, 'distance_m']);
  await part('subtitle', '__own'); await settle(); await set('#own-subtitle', '{{distance_m}} m away'); await settle();
  check('a part with no suitable value offers none (this source has no pictures)', [await ev(`document.querySelectorAll('#part-image option').length`), await ev(`document.getElementById('show-image').checked`)], [1, false]);

  console.log('order and amount');
  check('the order choice is plain words from the source\'s own fields', await ev(`[...document.querySelectorAll('[data-section=transform] select option')].map(o => o.textContent).filter(t => t.startsWith('Distance'))`), ['Distance in metres: lowest first', 'Distance in metres: highest first']);
  await set('[data-section=transform] select', 'distance_m|desc', 'change');
  await set('[data-section=transform] input[type=number]', '2');
  c = await draft();
  check('they set the sort and the limit in the config', [c.transform.sort, c.transform.limit], [{ path: 'distance_m', dir: 'desc', label: 'Distance in metres' }, 2]);
  await settle();
  check('the preview follows: two results, farthest first', await ev(`[...PV().querySelectorAll('.sample .row strong, .sample .card h3')].map(e => e.textContent)`), farthest);

  console.log('run live');
  await ev(`(() => { const i = PV().querySelector('input[type=text]'); i.value = 'Pune'; i.dispatchEvent(new Event('input', { bubbles: true })); PV().querySelector('.choice input').click(); })()`);
  await click('#preview button.primary');
  await waitFor('!PV().querySelector(".sample-note")');
  check('Run live replaces the sample with the (faked) search', [await ev(`PV().querySelectorAll('.sample').length`), await ev(`document.getElementById('preview').contentWindow.__proxy.length`)], [0, 1]);

  console.log('look: start from a style');
  await step('look');
  const adminBg = await ev(`getComputedStyle(document.documentElement).backgroundColor`);
  check('every choice is on the page as a picture and a word, with no drawer to open', await ev(`(() => { const o = [...document.querySelectorAll('[data-section=look] .opt-b')]; return [o.length, o.every((b) => b.querySelector('.th') && b.textContent.trim().length > 0), document.querySelectorAll('[data-section=look] details').length]; })()`), [39, true, 0]);
  check('the picture choices are dimmed until a layout shows them', [await ev(`document.querySelector('[data-section=look] [data-key="cover:rings"]').closest('.sect').classList.contains('off')`), await (async () => { await click('[data-key="layout:cover-left"]'); await settle(); return ev(`document.querySelector('[data-section=look] [data-key="cover:rings"]').closest('.sect').classList.contains('off')`); })()], [true, false]);
  await click('[data-key="voice:poster"]'); await settle();
  await click('[data-key="structure:strip"]'); await settle();
  await click('[data-key="size:small"]'); await settle();
  check('a choice made by clicking is in the file and in the preview', [(await draft()).theme.voice, await ev(`PV().documentElement.dataset.voice`), await ev(`PV().documentElement.dataset.structure`), (await draft()).theme.size, await ev(`PV().documentElement.dataset.size`)], ['poster', 'poster', 'strip', 'small', 'small']);
  await click('[data-key="preset:two-tone"]'); await settle();
  c = await draft();
  check('Two tone sets the way people answer, the layout, the background, the picture and the results', [c.theme.structure, c.theme.layout, c.theme.backdrop, c.theme.cover, c.results.layout], ['strip', 'duotone', 'wash', 'meditating', 'list']);
  check('the preview wears it, and the admin does not', [await ev(`PV().documentElement.dataset.layout`), await ev(`getComputedStyle(document.documentElement).backgroundColor`) === adminBg], ['duotone', true]);
  check('the chosen starting point is marked clearly', await ev(`[...document.querySelectorAll('.preset')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.querySelector('b').textContent)`), ['Two tone']);
  await click('[data-key="backdrop:dots"]'); await settle();
  check('fine-tuning one thing means no starting point is marked', await ev(`document.querySelectorAll('.preset[aria-pressed=true]').length`), 0);
  await click('[data-key="preset:quiet-notebook"]'); await settle();
  check('Quiet notebook leaves only what differs from the plain page in the file', [(await draft()).theme, (await draft()).results.layout], [{ accent: 'mist', voice: 'serif' }, 'list']);
  console.log('look: the sentence, and a quote');
  const asked = (await draft()).questions.filter((q) => ['single', 'slider', 'text'].includes(q.type)).length;
  await click('[data-key="structure:sentence"]'); await settle();
  check('choosing the sentence says how many questions still need words, and the step is flagged', [(await q('.sentence-note')).includes(`${asked} of ${asked}`), await ev(`document.querySelector('#rail [data-step-id="questions"] .badge')?.textContent`), await ev(`document.getElementById('validity').textContent`)], [true, String(asked), `${asked} things to fix`]);
  check('the preview already shows the sentence, with each question standing in for its missing words', await ev(`[PV().querySelectorAll('.sentence .blank').length, PV().querySelector('.sentence').textContent.includes(${JSON.stringify((await draft()).questions[0].label)})]`), [asked, true]);
  await click('.sentence-note .link'); await settle();
  check('the link goes to the Questions step, which asks for the words', [await ev(`document.querySelector('#rail [aria-current="step"]').dataset.stepId`), await ev(`[...document.querySelectorAll('#editor label')].filter((l) => l.textContent === 'Sentence lead-in').length`)], ['questions', asked]);
  await ev(`(() => { for (const l of [...document.querySelectorAll('#editor label')].filter((l) => l.textContent === 'Sentence lead-in')) { const i = document.getElementById(l.htmlFor); i.value = 'I want'; i.dispatchEvent(new Event('input', { bubbles: true })); } })()`); await settle();
  check('writing them clears the flags, and the preview reads as a sentence', [await ev(`document.getElementById('validity').textContent`), await ev(`PV().querySelectorAll('.sentence .blank').length`)], ['\u2713 All good', asked]);
  await step('look');
  check('and the notice is gone', await ev(`document.querySelector('.sentence-note') === null`), true);
  await click('[data-key="layout:cover-left"]'); await click('[data-key="cover:quote"]'); await settle();
  check('a quote cover asks for the quote', await ev(`document.querySelectorAll('[data-section=look] .quote-fields input, [data-section=look] .quote-fields textarea').length`), 3);
  await ev(`(() => { const t = document.querySelector('[data-section=look] .quote-fields textarea'); t.value = 'It just shows me one.'; t.dispatchEvent(new Event('input', { bubbles: true })); })()`); await settle();
  check('the quote is kept in the file, and shown in the preview', [(await draft()).quote, await ev(`PV().querySelector('.cover .quote p')?.textContent`)], [{ text: 'It just shows me one.' }, 'It just shows me one.']);
  await ev(`(() => { const t = document.querySelector('[data-section=look] .quote-fields textarea'); t.value = ''; t.dispatchEvent(new Event('input', { bubbles: true })); })()`); await settle();
  check('emptying it takes the quote out of the file', 'quote' in (await draft()), false);
  await click('[data-key="preset:quiet-notebook"]'); await settle();
  console.log('share');
  await step('publish');
  check('the last step says everything checks out and offers the actions', [await q('.checklist .sub'), await ev(`[...document.querySelectorAll('.checklist .actions button')].map(b => b.textContent)`)], ['Everything checks out.', ['Save', 'Export', 'Create the app folder']]);
  await click('.checklist .actions .primary'); await settle();
  check('Save from here saves', (await q('#status')).startsWith('Saved in this browser'), true);
  check('Share only shares: the JSON editor is not in it', await ev(`(() => { const j = document.getElementById('json-panel'); return j.hidden || j.getBoundingClientRect().height === 0; })()`), true);
  await step('results');
  check('the whole app as JSON is at the end of Results, marked as advanced and optional', [await q('#json-panel summary'), await ev(`getComputedStyle(document.getElementById('json-panel')).borderTopStyle`), await ev(`document.getElementById('json-panel').getBoundingClientRect().top >= document.querySelector('[data-section=transform]').getBoundingClientRect().bottom - 1`)], ['Advanced \u00b7 optionalView or edit the whole app as JSON', 'dashed', true]);
  await step('idea');
  await set('[data-section=idea] input', ''); await settle();
  await step('publish');
  check('a missing name shows up in the checklist, with a way to fix it', [(await q('.checklist .error-text')).includes('1 thing'), await q('.checklist-rows li.bad button')], [true, 'Go to Idea']);
} catch (err) {
  console.error('FAILED', err instanceof Error ? err.message : err);
  crashed = true;
} finally {
  b?.close();
  server.kill();
}
console.log(crashed || failures() ? `${failures()} FAILED${crashed ? ' (and the script stopped early)' : ''}` : 'ALL CHECKS PASSED', '| page errors:', b?.errors.length ? b.errors.join(' ') : 'none');
process.exitCode = crashed || failures() ? 1 : 0;
