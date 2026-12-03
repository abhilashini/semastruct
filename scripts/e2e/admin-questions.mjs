// Checks the Questions step: for each setting of an API, ask the visitor / combine answers / decide yourself,
// the choices a visitor may pick, typed checks, and the "Replies" step that only a matrix has.
// Makes no real searches and writes nothing.
//   npm run e2e:questions
import { fileURLToPath } from 'node:url';
import { checker, freePort, openBrowser, sleep, startServer, docOf, selOf } from './cdp.mjs';
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const port = await freePort();
const server = startServer({ cwd: ROOT, port });
const { check, failures } = checker();
let b;
let crashed = false;
try {
  b = await openBrowser({ width: 1500, height: 1000, steps: true });
  const { ev, go, waitFor, send } = b;
  const J = JSON.stringify;
  const settle = () => sleep(350);
  const draft = () => ev('JSON.parse(localStorage["semastruct.draft"]).config');
  const q = (sel) => ev(`${docOf(sel)}.querySelector(${J(selOf(sel))})?.textContent ?? null`);
  const click = (sel, text) => ev(`(() => { const bs = [...${docOf(sel)}.querySelectorAll(${J(selOf(sel))})].filter(b => ${text === undefined ? 'true' : `b.textContent.replace(/^✓ /, '').trim() === ${J(text)} || b.getAttribute('aria-label') === ${J(text)}`}); if (!bs[0]) throw new Error(${J('nothing to click: ' + sel + ' ' + text)}); bs[0].click(); })()`);
  const set = (sel, value, event = 'input') => ev(`(() => { const c = ${docOf(sel)}.querySelector(${J(selOf(sel))}); if (!c) throw new Error(${J('no ' + sel)}); if (!c.getClientRects().length) throw new Error(${J(sel + ' cannot be seen, so a person could not use it')}); c.focus(); c.value = ${J(value)}; c.dispatchEvent(new Event(${J(event)}, { bubbles: true })); })()`);
  const step = async (id) => { await click(`[data-step-id=${id}]`); await settle(); };
  const row = (n) => `[data-section=settings] [data-param=${n}]`;
  const pressed = (n) => ev(`[...document.querySelectorAll(${J(row(n) + ' > .row-top .seg button')})].filter(b => b.classList.contains('on')).map(b => b.textContent)`);
  const flagShown = (n) => ev(`!document.querySelector(${J(row(n) + ' > .flag')}).hidden`);
  await go(`http://localhost:${port}/core/admin/#edit`);
  await waitFor('PV().querySelector("form")');

  console.log('the id follows the name');
  await set('[data-section=idea] input', 'Recipe  Suggestor, v2!');
  check('an app\'s id is made from its name, and is not asked for', [(await draft()).id, await ev(`[...document.querySelectorAll('[data-section=idea] label')].some(l => l.textContent === 'Id')`)], ['recipe-suggestor-v2', false]);
  console.log('a setting nobody has filled in yet');
  await set('#source-select', 'places', 'change'); await settle();
  await set('#source-select', 'youtube', 'change'); await settle(); // a fresh YouTube app: nothing filled in
  await step('idea'); await set('#source-select', 'openmeteo', 'change'); await settle(); await step('questions'); // its settings have long hints
  await send('Emulation.setDeviceMetricsOverride', { width: 1100, height: 800, deviceScaleFactor: 1, mobile: false }); await sleep(300); // the steps, the form and the preview side by side leave the form narrow
  check('in every setting card the name, the hint and the "who fills it in" buttons keep clear of the note under them', await ev(`(() => { const cards = [...document.querySelectorAll('[data-section=settings] .row-card')].filter((c) => c.getBoundingClientRect().height > 0); return [cards.length > 1, cards.map((c) => { const k = [...c.children].filter((e) => !e.hidden && e.getBoundingClientRect().height > 0); return k.every((e, n) => n === 0 || e.getBoundingClientRect().top >= k[n - 1].getBoundingClientRect().bottom - 0.5) && c.querySelector('.row-top').scrollHeight <= c.querySelector('.row-top').clientHeight + 1; }).every(Boolean)]; })()`), [true, true]);
  await send('Emulation.setDeviceMetricsOverride', { width: 1500, height: 1000, deviceScaleFactor: 1, mobile: false }); await sleep(300);
  console.log('visitors are asked in the order the settings are listed');
  await click(`${row('activity')} > .row-top .seg button`, 'Ask the visitor'); await settle();
  await click(`${row('city')} > .row-top .seg button`, 'Ask the visitor'); await settle();
  check('Activity was asked for first, yet City comes first in the questions, as in the list', (await draft()).questions.map((x) => x.id), ['city', 'activity']);
  console.log('an "i" after a label says what the field means');
  const lead = `[data-section=settings] [data-param=city] .label-row`;
  check('the sentence words field has a short label, on one line, with an info icon', await ev(`(() => { const r = [...document.querySelectorAll(${J(lead)})].find((e) => e.querySelector('label').textContent === 'Sentence lead-in'); if (!r) return null; const l = r.querySelector('label').getBoundingClientRect(); return [l.height < 30, !!r.querySelector('.info-btn'), getComputedStyle(r.querySelector('.tip')).display]; })()`), [true, true, 'none']);
  check('reaching the icon (by keyboard, or the pointer) shows an explanation with an example, and leaving hides it', await ev(`(() => { const r = [...document.querySelectorAll(${J(lead)})].find((e) => e.querySelector('label').textContent === 'Sentence lead-in'); const b = r.querySelector('.info-btn'); const t = r.querySelector('.tip'); b.focus(); const shown = getComputedStyle(t).display; b.blur(); return [b.getAttribute('aria-describedby') === t.id, t.textContent.includes('reads'), shown, getComputedStyle(t).display]; })()`), [true, true, 'block', 'none']);
  const leadRow = `(() => [...document.querySelectorAll(${J(lead)})].find((e) => e.querySelector('label').textContent === 'Sentence lead-in'))()`;
  check('the icon is plain upright type, not italic', await ev(`getComputedStyle(${leadRow}.querySelector('.info-btn')).fontStyle`), 'normal');
  check('with the box empty, the pop-up asks you to type words and shows the sentence here', await ev(`(() => { const t = ${leadRow}.querySelector('.tip-live'); return [t.classList.contains('empty'), t.textContent]; })()`), [true, 'Type the words that come before the answer, and the sentence shows here.']);
  await ev(`(() => { const i = document.getElementById(${leadRow}.querySelector('label').htmlFor); i.focus(); i.value = 'I am in'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`); await settle();
  check('once words are typed, the pop-up shows how the sentence reads with this question', await ev(`(() => { const t = ${leadRow}.querySelector('.tip-live'); return [t.classList.contains('empty'), t.textContent]; })()`), [false, 'As it reads now\u201cI am in [your answer]\u201d']);
  console.log('the timeline finds the time in the provider sample');
  await step('look');
  await click('[data-key="results:timeline"]'); await settle();
  check('choosing the timeline fills in "Time or date" from the sample: the ISO start time, not the words', [(await draft()).results.layout, (await draft()).results.fields.when], ['timeline', 'start']);
  await step('results');
  check('the Results step shows that part, switched on', await ev(`(() => { const p = document.querySelector('[data-section=results] [data-part=when]'); return [!!p, p?.classList.contains('on'), p?.querySelector('select')?.value]; })()`), [true, true, 'start']);
  console.log('the results say how they are ordered');
  await step('results');
  await ev(`(() => { const l = [...document.querySelectorAll('[data-section=transform] label')].find((e) => e.textContent === 'Which results first?'); const sel = document.getElementById(l.htmlFor); sel.value = [...sel.options].find((o) => o.textContent.startsWith('Score')  && o.textContent.includes('highest')).value; sel.dispatchEvent(new Event('change', { bubbles: true })); })()`); await settle();
  check('choosing an order writes it with the field\'s plain name', (await draft()).transform.sort, { path: 'score', dir: 'desc', label: 'Score (0 to 100)' });
  check('the preview says how the results are ordered, and, as they are not in date order, that the dates are not', await ev(`(() => { const n = PV().querySelector('.sort-note'); return n ? n.textContent : null; })()`), 'Sorted by Score (0 to 100), highest first. The dates are not in date order.');
  check('and the timeline in it has no line joining the moments', await ev(`(() => { const t = PV().querySelector('.timeline'); return [t.classList.contains('ranked'), PV().querySelectorAll('.timeline .cal').length]; })()`), [true, 3]);
  await step('look');
  await click('[data-key="results:list"]'); await settle();
  check('with another layout the part is not offered, and the value stays in the file', [await ev(`!!document.querySelector('[data-section=results] [data-part=when]')`), (await draft()).results.fields.when], [false, 'start']);
  await step('idea'); await set('#source-select', 'youtube', 'change'); await settle();
  await step('questions');
  check('the required setting says it needs someone to fill it, and no mode is chosen yet', [await pressed('q'), await flagShown('q')], [[], true]);

  console.log('ask the visitor');
  await click(`${row('q')} > .row-top .seg button`, 'Ask the visitor'); await settle();
  let c = await draft();
  check('a text question was made from the setting, and the setting points at it', [c.questions.map((x) => [x.id, x.type, x.required]), c.data_source.params.q], [[['q', 'text', true]], '{{q}}']);
  check('the question is edited right there, and the warning is gone', [await q(`${row('q')} .qhead strong`), await flagShown('q')], ['What visitors see', false]);

  console.log('I will decide');
  await click(`${row('q')} > .row-top .seg button`, "I'll decide"); await settle();
  c = await draft();
  check('the question went away with the choice', [c.questions.length, c.data_source.params.q], [0, undefined]);
  await set(`${row('q')} #param-q`, 'gentle yoga');
  c = await draft();
  check('a typed value is a fixed value for everyone', [c.data_source.params.q, await flagShown('q')], ['gentle yoga', false]);

  console.log('combine answers');
  await set('[data-section=questions] .add-row input', 'text');
  await set('[data-section=questions] .add-row select', 'text', 'change');
  await click('[data-section=questions] .add-row button', 'Add'); await settle();
  await click(`${row('q')} > .row-top .seg button`, 'Combine answers'); await settle();
  await click(`${row('q')} .chips .chip`, '{{text}}'); await settle();
  c = await draft();
  check('mixing keeps the text that was there, and clicking an answer puts it in', [c.questions.length, c.data_source.params.q], [1, '{{text}} gentle yoga']);
  check('the setting stays on "Combine answers", and the question stays in the list to edit', [await pressed('q'), await ev(`document.querySelectorAll('[data-section=questions] .qcard').length`)], [['Combine answers'], 1]);

  console.log('a setting with a list of allowed values');
  await step('idea'); await set('#source-select', 'places', 'change'); await settle();
  check('switching source cleared the old settings; a question mixed into text is the author\'s, so it stays', [(await draft()).data_source.params, (await draft()).questions.length], [{}, 1]);
  await step('questions');
  await click(`${row('tag')} > .row-top .seg button`, "I'll decide"); await settle();
  check('deciding a listed setting offers its values', await ev(`[...document.querySelectorAll(${J(row('tag') + ' select option')})].slice(0, 3).map(o => o.textContent)`), ['Choose…', 'Park · leisure=park', 'Garden · leisure=garden']);
  await set(`${row('tag')} select`, 'amenity=cafe', 'change');
  check('choosing one sets it for everyone', [(await draft()).data_source.params.tag, await flagShown('tag')], ['amenity=cafe', false]);
  await click(`${row('tag')} > .row-top .seg button`, 'Ask the visitor'); await settle();
  c = await draft();
  check('asking instead makes a choice question with the kit\'s values, as chips', [c.questions.at(-1).type, c.questions.at(-1).options.length, await ev(`document.querySelectorAll(${J(row('tag') + ' .allow .chip')}).length`)], ['single', 8, 12]);
  await click(`${row('tag')} .allow .chip`, 'Park'); await settle();
  check('a chip switches a value off', (await draft()).questions.at(-1).options.length, 7);
  await set('#add-setting', 'radius_m', 'change'); await settle();
  await click(`${row('radius_m')} > .row-top .seg button`, 'Ask the visitor'); await settle();
  c = await draft();
  check('a setting with a range becomes a slider with that range', c.questions.at(-1), { id: 'radius_m', type: 'slider', label: 'Search radius in metres', min: 200, max: 20000, step: 1, default: 2000 });
  await click(`${row('radius_m')} .seg button`, 'A few choices'); await settle();
  await set(`${row('radius_m')} .opt-row:nth-of-type(1) input[placeholder="same as label"]`, '99');
  check('a typed value is checked against the setting\'s range', await q(`${row('radius_m')} .opt-row:nth-of-type(1) .flag`), 'radius_m must be at least 200.');

  console.log('a matrix needs notes, an API does not');
  check('an API app has no "Replies" step', await ev(`!document.querySelector('[data-step-id=notes]')`), true);
  await step('idea'); await set('#source-select', '__matrix', 'change'); await settle();
  check('a matrix app does, and its settings are gone', [await ev(`!!document.querySelector('[data-step-id=notes]')`), await ev(`document.querySelectorAll('[data-section=settings] .row-card').length`)], [true, 0]);
  await step('notes');
  check('the Replies step offers to build one', await ev(`!!document.querySelector('[data-section=notes] [data-write=new]')`), true);
  console.log('the new-source note');
  await step('idea'); await set('#source-select', '__new', 'change');
  check('"Add a new data source" explains the way in, and changes nothing', [await ev(`!document.querySelector('[data-section=idea] .note').hidden`), (await draft()).data_source.type], [true, 'local_matrix']);
  console.log('pasting JSON stays where you are');
  await step('idea'); await set('#source-select', 'youtube', 'change'); await settle();
  await step('results');
  await ev(`(() => { const d = document.getElementById('json-panel'); d.open = true; const a = [...d.querySelectorAll('textarea')].find((t) => t.value.includes('"questions"')); const c = JSON.parse(a.value); c.title = 'Pasted title'; a.focus(); a.value = JSON.stringify(c, null, 2); a.dispatchEvent(new Event('input', { bubbles: true })); })()`); await settle();
  check('a valid paste into the JSON box keeps the Results step, and the form takes the new title', [await ev(`document.getElementById('workspace').dataset.step`), (await draft()).title, await ev(`document.getElementById('json-panel').open`)], ['results', 'Pasted title', true]);
  await step('idea');
  check('the Idea step shows the pasted title', await ev(`document.querySelector('[data-section=idea] input').value`), 'Pasted title');
} catch (err) {
  console.error('FAILED', err instanceof Error ? err.message : err);
  crashed = true;
} finally {
  b?.close();
  server.kill();
}
console.log(crashed || failures() ? `${failures()} FAILED${crashed ? ' (and the script stopped early)' : ''}` : 'ALL CHECKS PASSED', '| page errors:', b?.errors.length ? b.errors.join(' ') : 'none');
process.exitCode = crashed || failures() ? 1 : 0;
