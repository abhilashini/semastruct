// Checks that a problem is shown where it is: nothing is marked before you have been there, a part is marked once you edit it or arrive at its
// step while the step has problems, the top chip and "Show me" take you to the part, and fixing it clears the mark.
// Makes no real searches and writes nothing.
//   npm run e2e:problems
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
  const { ev, go, waitFor } = b;
  const J = JSON.stringify;
  const settle = () => sleep(350);
  const draft = () => ev('JSON.parse(localStorage["semastruct.draft"]).config');
  const click = (sel, text) => ev(`(() => { const bs = [...document.querySelectorAll(${J(sel)})].filter((b) => ${text === undefined ? 'true' : `b.textContent.trim() === ${J(text)}`}); if (!bs[0]) throw new Error(${J('nothing to click: ' + sel)}); bs[0].click(); })()`);
  const set = (sel, value, event = 'input') => ev(`(() => { const c = document.querySelector(${J(sel)}); if (!c) throw new Error(${J('no ' + sel)}); if (!c.getClientRects().length) throw new Error(${J(sel + ' cannot be seen, so a person could not use it')}); c.focus(); c.value = ${J(value)}; c.dispatchEvent(new Event(${J(event)}, { bubbles: true })); })()`);
  const step = async (id) => { await click(`[data-step-id=${id}]`); await settle(); };
  const marked = () => ev(`[...document.querySelectorAll('#editor .has-problem')].filter((e) => e.getClientRects().length).map((e) => e.dataset.path)`);
  const markedAnywhere = () => ev(`[...document.querySelectorAll('#editor .has-problem')].map((e) => e.dataset.path)`); // even in steps that are not on show
  const said = () => ev(`[...document.querySelectorAll('#editor .problem')].filter((e) => e.getClientRects().length).map((e) => e.textContent)`);
  const panel = () => ev(`(() => { const p = document.querySelector('.step-problems'); return p.hidden ? null : [p.querySelector('b').textContent, [...p.querySelectorAll('li span')].map((s) => s.textContent)]; })()`);
  const chip = () => ev(`document.getElementById('validity').textContent`);
  const focused = () => ev(`(() => { const a = document.activeElement; return a ? (a.id || a.tagName) + '|' + (a.closest('[data-path]')?.dataset.path ?? '') : null; })()`);
  await go(`http://localhost:${port}/core/admin/#edit`);
  await waitFor('PV().querySelector("form")');
  await ev(`localStorage.setItem('semastruct.steps', 'steps')`);
  console.log('nothing is marked before you have been there');
  check('a new app is fine, so nothing is marked and nothing is listed', [await chip(), await marked(), await panel()], ['\u2713 All good', [], null]);
  await set('#source-select', 'places', 'change'); await settle();
  await set('#source-select', 'youtube', 'change'); await settle(); // a fresh YouTube app: its search words are not filled in
  check('a problem in a step you have not visited is counted, but nothing is marked anywhere yet', [await chip(), await markedAnywhere(), await panel()], ['2 things to fix', [], null]);
  console.log('a part is marked once you edit it');
  await set('[data-section=idea] input', ''); await settle();
  check('emptying the name marks it, says what to do, and lists it at the top of the step', [await marked(), await said(), await panel()], [['$.title'], ['Give your app a name.'], ['1 thing to fix in this step', ['Give your app a name.']]]);
  await set('[data-section=idea] input', 'Problem test'); await settle();
  check('typing a name clears the mark and the list', [await marked(), await said(), await panel()], [[], [], null]);
  console.log('the chip, and "Show me"');
  await step('results');
  check('a step with nothing wrong shows nothing', [await marked(), await panel()], [[], null]);
  await ev(`document.getElementById('validity').click()`); await settle();
  check('the chip goes to the first step with a problem and puts the cursor in its first part', [await ev(`document.getElementById('workspace').dataset.step`), await ev(`document.activeElement.closest('[data-path]')?.dataset.path`)], ['questions', '$.data_source.params.q']);
  check('that step shows the problems, in plain words, at the setting and at the questions', [await marked(), await said()], [['$.data_source.params.q', '$.questions'], ['Nothing asks the visitor anything yet. Choose "Ask the visitor" for a setting above, or add an extra question below.']]);
  check('the setting is outlined, and keeps its own line rather than a second one saying the same', await ev(`[...document.querySelectorAll('[data-param=q] .problem')].length + '|' + [...document.querySelectorAll('[data-param=q] .flag')].filter((f) => !f.hidden).length`), '0|1');
  console.log('Next shows a step\'s problems');
  await step('idea');
  await set('[data-section=idea] input', ''); await settle();
  await step('look'); await step('idea');
  check('leaving a step and coming back keeps what you edited marked', await marked(), ['$.title']);
  await set('[data-section=idea] input', 'Problem test'); await settle();
  await click('.step-footer .primary'); await settle();
  check('Next arrives at the Questions step with its problems already shown', [await marked(), await panel()], [['$.data_source.params.q', '$.questions'], ['2 things to fix in this step', ['Choose who fills in "Search text": ask the visitor, or decide it yourself.', 'Nothing asks the visitor anything yet. Choose "Ask the visitor" for a setting above, or add an extra question below.']]]);
  await step('results'); await step('questions'); await settle();
  await ev(`document.querySelector('.step-problems button').click()`); await settle();
  check('"Show me" puts the cursor inside that setting', await ev(`document.activeElement.closest('[data-path]')?.dataset.path`), '$.data_source.params.q');
  console.log('fixing it clears it');
  await click('[data-param=q] .row-top .seg button', 'Ask the visitor'); await settle();
  check('choosing who fills the setting clears the mark and the list', [await marked(), await panel()], [[], null]);
  console.log('a question that needs wording');
  await set('[data-param=q] [data-path$=".label"] input', ''); await settle();
  check('emptying the question\'s wording marks that box, in plain words', [await marked(), await said()], [['$.questions[0].label'], ['This question needs its wording.']]);
  await set('[data-param=q] [data-path$=".label"] input', 'What do you want?'); await settle();
  console.log('a number that must be above zero');
  await set('[data-param=q] [data-path$=".maxLength"] input', '-3'); await settle();
  check('a max length below one is marked on its own box, in plain words', [await marked(), await said()], [['$.questions[0].maxLength'], ['Max length must be a whole number above 0.']]);
  check('and the Share list says the same', (await ev(`(async () => { document.querySelector('[data-step-id=publish]').click(); await new Promise((r) => setTimeout(r, 300)); return document.querySelector('.checklist-rows').textContent; })()`)).includes('Max length must be a whole number above 0.'), true);
} catch (err) {
  console.error('FAILED', err instanceof Error ? err.message : err);
  crashed = true;
} finally {
  b?.close();
  server.kill();
}
console.log(crashed || failures() ? `${failures()} FAILED${crashed ? ' (and the script stopped early)' : ''}` : 'ALL CHECKS PASSED', '| page errors:', b?.errors.length ? b.errors.join(' ') : 'none');
process.exitCode = crashed || failures() ? 1 : 0;
