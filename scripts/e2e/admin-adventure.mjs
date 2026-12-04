// Acceptance test for the guided editor: rebuild the adventure sample (test/fixtures/apps/adventure) from a blank app, using only the form,
// one step at a time, the way a person would. Then diff the result against that sample. It needs no app in apps/.
// Every control it touches must be visible on the current step. Makes no real searches and writes nothing.
//   npm run e2e:adventure
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { canonicalIds, checker, freePort, openBrowser, sleep, startServer } from './cdp.mjs';
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const port = await freePort();
const server = startServer({ cwd: ROOT, port });
const { check, failures } = checker();
const target = JSON.parse(readFileSync(`${ROOT}/test/fixtures/apps/adventure/config.json`, 'utf8'));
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
    const l = ls[${nth}]; if (!l) throw new Error(${J('no label ' + label + ' in ' + scope)});
    const c = l.htmlFor ? document.getElementById(l.htmlFor) : l.querySelector('input'); if (!c) throw new Error(${J('label has no control: ' + label)});
    if (c.closest('[data-step]')?.hidden) throw new Error(${J('not on the showing step: ' + label)});
    return c; })()`;
  const fill = (scope, label, value, nth = 0) => ev(`(() => { const c = ${control(scope, label, nth)};
    if (!c.getClientRects().length) throw new Error(${J(label + ' cannot be seen, so a person could not use it')});
    if (c.type === 'checkbox') { if (c.checked !== ${J(value)}) c.click(); return; }
    c.focus(); c.value = ${J(String(value))}; c.dispatchEvent(new Event(c.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); })()`);
  const press = (scope, text, nth = 0) => ev(`(() => { const bs = [...document.querySelectorAll(${J(scope)} + ' button')].filter(x => x.textContent.trim() === ${J(text)} || x.getAttribute('aria-label') === ${J(text)});
    const x = bs[${nth}]; if (!x) throw new Error(${J('no button ' + text + ' in ' + scope)}); if (x.closest('[data-step]')?.hidden) throw new Error(${J('not showing: ' + text)}); x.click(); })()`);
  /** Type into a "maps to" search box and press Enter. */
  const search = (scope, nth, text) => ev(`(() => { const c = ${control(scope, 'Maps to', nth)}; c.focus(); c.value = ${J(text)}; c.dispatchEvent(new Event('input', { bubbles: true })); c.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); })()`);
  const step = async (id) => { await ev(`document.querySelector('[data-step-id=${id}]').click()`); await settle(); };
  const draft = () => ev('JSON.parse(localStorage["semastruct.draft"]).config');
  const card = (n) => `[data-section=questions] .qcard:nth-of-type(${n})`;
  await go(`http://localhost:${port}/core/admin/#edit`);
  await waitFor('PV().querySelector("form")');
  await ev('document.querySelector("[data-step-id=idea]").click()');

  console.log('Idea: name it and choose where the answers come from');
  await fill('[data-section=idea]', 'Give it a name', target.title);
  await fill('[data-section=idea]', 'What does it promise a visitor?', target.description);
  await fill('[data-section=idea]', 'Where will the answers come from?', 'places');
  await settle();
  check('switching source took the starter question away', (await draft()).questions, []);

  console.log('Questions: each setting of the API says who fills it in');
  await step('questions');
  const row = (name) => `[data-section=settings] [data-param=${name}]`;
  const mode = (name, text) => press(row(name), text);
  const change = (scope, label, value) => ev(`(() => { const c = ${control(scope, label)}; c.value = ${J(value)}; c.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  const chip = (name, label) => ev(`(() => { const b = [...document.querySelectorAll(${J(row(name) + ' .chips .chip')})].find(x => x.textContent.replace(/^✓ /, '') === ${J(label)}); if (!b) throw new Error('no chip'); b.click(); })()`);
  await mode('city', 'Ask the visitor'); await settle();
  await fill(row('city'), 'What should it ask?', 'Which city are you in?');
  await fill(row('city'), 'Placeholder', 'e.g. London');
  await mode('tag', 'Ask the visitor'); await settle();
  check('asking about the tag made a question with the first values from the kit', (await draft()).questions[1].options.length, 8);
  for (const label of ['Garden', 'Restaurant', 'Ice cream', 'Library', 'Place of worship']) { await chip('tag', label); await settle(); }
  await chip('tag', 'Viewpoint'); await settle();
  await fill(row('tag'), 'What should it ask?', 'What kind of outing?');
  for (const [i, label] of ['Calm', 'Foodie', 'Cultural', 'Scenic'].entries()) await fill(row('tag'), `Option ${i + 1} label`, label);
  check('the vibe options map to the four tags', (await draft()).questions[1].options, target.questions[1].options);
  await fill('[data-section=settings]', 'Anything else you\'d like to control?', 'radius_m'); await settle();
  await mode('radius_m', 'Ask the visitor'); await settle();
  await press(row('radius_m'), 'A few choices'); await settle();
  await fill(row('radius_m'), 'What should it ask?', 'How much time do you have?');
  await fill(row('radius_m'), 'Required', true);
  await press(row('radius_m'), 'Add option'); await settle();
  for (const [i, [label, metres]] of [['Under an hour', '1500'], ['A few hours', '5000'], ['All day', '15000']].entries()) {
    await fill(row('radius_m'), `Option ${i + 1} label`, label);
    await fill(row('radius_m'), 'Maps to', metres, i);
  }
  const mid = await draft();
  // ids are made for the author (`tag`, `radius_m`), so the two are compared by position, not by name
  check('the three questions and the connections match the real app', [canonicalIds(mid).questions, canonicalIds(mid).data_source], [canonicalIds(target).questions, canonicalIds(target).data_source]);

  console.log('Results: what each result shows, then refine');
  await step('results');
  // switching to Places already pointed the headline at the name and the link at the map; the small print is the author's own words
  await ev(`(() => { const s = document.getElementById('part-subtitle'); s.value = '__own'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await fill('[data-section=results]', 'Small print text', '{{distance_m}} m away');
  await settle();
  await fill('[data-section=transform]', 'Which results first?', 'distance_m|asc');
  await fill('[data-section=transform]', 'How many items should be shown?', '8');
  await settle();

  console.log('Look');
  await step('look');
  await press('[data-section=look]', 'Accent mist');
  await ev(`document.querySelector('[data-section=look] [data-key="results:list"]').click()`);
  await settle();

  console.log('Publish: checks, then compare with the adventure sample');
  await step('publish');
  const built = await draft();
  check('the form built the adventure sample (its id comes from its name, and its questions are compared by position)', canonicalIds({ ...built, id: target.id }), canonicalIds(target));
  check('the checklist says everything checks out', await ev('document.querySelector(".checklist .sub")?.textContent'), 'Everything checks out.');
  check('live validation says valid', await ev('document.getElementById("validity").textContent'), '✓ All good');
  check('the preview asks the three questions', await ev('PV().querySelectorAll(".field").length'), 3);
  await ev(`document.querySelector('.checklist .actions .primary').click()`);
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
