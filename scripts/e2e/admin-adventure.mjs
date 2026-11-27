// Acceptance test for the guided editor: rebuild apps/adventure from a blank app, using only the form,
// one step at a time, the way a person would. Then diff the result against the real apps/adventure.
// Every control it touches must be visible on the current step. Makes no real searches and writes nothing.
//   npm run e2e:adventure
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checker, freePort, openBrowser, sleep, startServer } from './cdp.mjs';
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const port = await freePort();
const server = startServer({ cwd: ROOT, port });
const { check, failures } = checker();
const target = JSON.parse(readFileSync(`${ROOT}/apps/adventure/config.json`, 'utf8'));
let b;
let crashed = false;
try {
  b = await openBrowser({ width: 1440, height: 1000, steps: true });
  const { ev, go, waitFor } = b;
  const settle = () => sleep(350);
  const J = JSON.stringify;
  // ---- helpers that act like a person: the control must be on screen (its step shown) and is found by its label
  const control = (scope, label, nth = 0) => `(() => {
    const ls = [...document.querySelectorAll(${J(scope)} + ' label')].filter(l => l.textContent.trim() === ${J(label)});
    const l = ls[${nth}]; if (!l) throw new Error('no label "${label}" (#${nth}) in ${scope}');
    const c = l.htmlFor ? document.getElementById(l.htmlFor) : l.querySelector('input'); if (!c) throw new Error('label "${label}" has no control');
    if (c.closest('[data-step]')?.hidden) throw new Error('"${label}" is on a step that is not showing');
    return c; })()`;
  const fill = (scope, label, value, nth = 0) => ev(`(() => { const c = ${control(scope, label, nth)};
    if (c.type === 'checkbox') { if (c.checked !== ${J(value)}) c.click(); return; }
    c.focus(); c.value = ${J(String(value))}; c.dispatchEvent(new Event(c.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); })()`);
  const press = (scope, text, nth = 0) => ev(`(() => { const bs = [...document.querySelectorAll(${J(scope)} + ' button')].filter(x => x.textContent.trim() === ${J(text)} || x.getAttribute('aria-label') === ${J(text)});
    const x = bs[${nth}]; if (!x) throw new Error('no button "${text}" in ${scope}'); if (x.closest('[data-step]')?.hidden) throw new Error('"${text}" is not showing'); x.click(); })()`);
  /** Type into a "maps to" search box and press Enter. */
  const search = (scope, nth, text) => ev(`(() => { const c = ${control(scope, 'Maps to', nth)}; c.focus(); c.value = ${J(text)}; c.dispatchEvent(new Event('input', { bubbles: true })); c.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); })()`);
  const step = async (id) => { await ev(`document.querySelector('[data-step-id=${id}]').click()`); await settle(); };
  const draft = () => ev('JSON.parse(localStorage["semastruct.draft"]).config');
  const card = (n) => `[data-section=questions] .qcard:nth-of-type(${n})`;
  await go(`http://localhost:${port}/core/admin/`);
  await waitFor('document.querySelector("#preview form")');
  await ev('document.querySelector("[data-step-id=source]").click()');

  console.log('Source: name the app and choose the provider');
  await fill('[data-section=basics]', 'Title', target.title);
  await fill('[data-section=basics]', 'Id', target.id);
  await fill('[data-section=basics]', 'Description', target.description);
  await fill('[data-section=source]', 'Provider', 'places');
  await settle();

  console.log('Connect: questions made from the provider\'s own params');
  await step('connect');
  await press('[data-section=questions]', 'Remove question 1'); // the starter question
  await ev('document.querySelector("#param-city ~ .param-fill button").click()'); await settle();
  await fill(card(1), 'Label', 'Which city are you in?');
  await fill(card(1), 'Placeholder', 'e.g. London');
  await ev('document.querySelector("#param-tag ~ .param-fill button").click()'); await settle();
  await fill(card(2), 'Id', 'vibe'); // renaming moves the {{tag}} placeholder with it
  await fill(card(2), 'Label', 'What kind of outing?');
  for (let n = 8; n >= 5; n--) await press(card(2), `Remove option ${n} of question 2`);
  await settle();
  for (const [i, label] of ['Calm', 'Foodie', 'Cultural', 'Scenic'].entries()) await fill(card(2), `Option ${i + 1} label`, label);
  await search(card(2), 2, 'tourism=museum'); // cafe is taken until option 2 moves off it, so the order matters
  await search(card(2), 3, 'tourism=viewpoint');
  await search(card(2), 1, 'amenity=cafe');
  await settle();
  check('the vibe options map to the four tags', (await draft()).questions[1].options, target.questions[1].options);
  await fill('[data-section=questions]', 'Add a question', 'single');
  await press('[data-section=questions]', 'Add'); await settle();
  await fill(card(3), 'Id', 'time');
  await fill(card(3), 'Label', 'How much time do you have?');
  await fill(card(3), 'Required', true);
  await press(card(3), 'Add option');
  await fill('[data-section=connect]', 'radius_m', '{{time}}'); await settle();
  for (const [i, [label, metres]] of [['Under an hour', '1500'], ['A few hours', '5000'], ['All day', '15000']].entries()) {
    await fill(card(3), `Option ${i + 1} label`, label);
    await fill(card(3), 'Maps to', metres, i);
  }
  await settle();
  const mid = await draft();
  check('the three questions and the connections match the real app', [mid.questions, mid.data_source], [target.questions, target.data_source]);

  console.log('Results: what each result shows, then refine');
  await step('results');
  await fill('[data-section=results]', 'Title', 'name');
  await fill('[data-section=results]', 'Subtitle', '__custom');
  await fill('[data-section=results]', 'Subtitle (your own path or template)', '{{distance_m}} m away');
  await fill('[data-section=results]', 'Image', '');
  await fill('[data-section=results]', 'Link', 'https://www.openstreetmap.org/{{osm}}');
  await press('[data-section=transform]', 'Put results in order');
  await settle();
  await fill('[data-section=transform]', 'Order by', 'distance_m');
  await fill('[data-section=transform]', 'Show only the first', '8');
  await settle();

  console.log('Look');
  await step('look');
  await press('[data-section=look]', 'Accent green');
  await ev(`document.querySelector('[data-section=look] [data-key="layout:list"]').click()`);
  await settle();

  console.log('Publish: checks, then compare with apps/adventure');
  await step('publish');
  const built = await draft();
  check('the form built exactly apps/adventure', built, target);
  check('the checklist says everything checks out', await ev('document.querySelector(".checklist .hint")?.textContent'), 'Everything checks out. Use Save, Export or Generate in the top bar.');
  check('live validation says valid', await ev('document.getElementById("validity").textContent'), '✔ Valid');
  check('the preview asks the three questions', await ev('document.querySelectorAll("#preview .field").length'), 3);
  await ev(`[...document.querySelectorAll('#toolbar button')].find(b => b.textContent === 'Save').click()`);
  await settle();
  check('Save accepts it', await ev('document.getElementById("status").textContent'), 'Saved in this browser. Use Run on its tile in the library to try it as a standalone app.');
} catch (err) {
  console.error('FAILED', err instanceof Error ? err.message : err);
  crashed = true;
} finally {
  b?.close();
  server.kill();
}
console.log(crashed || failures() ? `${failures()} FAILED${crashed ? ' (and the script stopped early)' : ''}` : 'ALL CHECKS PASSED', '| page errors:', b?.errors.length ? b.errors.join(' ') : 'none');
process.exitCode = crashed || failures() ? 1 : 0;
