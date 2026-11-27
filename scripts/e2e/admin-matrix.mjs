// Checks the matrix builder (the Responses step): build a small response set from the form, see it in the preview
// with the reason for each response, and see typos and missing combinations called out. Writes nothing.
//   npm run e2e:matrix
import { fileURLToPath } from 'node:url';
import { checker, freePort, openBrowser, sleep, startServer } from './cdp.mjs';
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const port = await freePort();
const server = startServer({ cwd: ROOT, port });
const { check, failures } = checker();
let b;
let crashed = false;
try {
  b = await openBrowser({ width: 1500, height: 1100, steps: true });
  const { ev, go, waitFor } = b;
  const J = JSON.stringify;
  const settle = () => sleep(400);
  const q = (sel) => ev(`document.querySelector(${J(sel)})?.textContent ?? null`);
  const click = (sel, text) => ev(`(() => { const bs = [...document.querySelectorAll(${J(sel)})].filter(b => ${text === undefined ? 'true' : `b.textContent.replace(/^[✓+] ?/, '').trim() === ${J(text)} || b.getAttribute('aria-label') === ${J(text)} || b.textContent.trim() === ${J(text)}`}); if (!bs[0]) throw new Error(${J('nothing to click: ' + sel + ' ' + text)}); bs[0].click(); })()`);
  const set = (sel, value, event = 'input') => ev(`(() => { const c = document.querySelector(${J(sel)}); if (!c) throw new Error(${J('no ' + sel)}); c.value = ${J(value)}; c.dispatchEvent(new Event(${J(event)}, { bubbles: true })); })()`);
  const label = (scope, text, nth = 0) => `(() => { const ls = [...document.querySelectorAll(${J(scope + ' label')})].filter(l => l.textContent.trim() === ${J(text)}); const l = ls[${nth}]; if (!l) throw new Error(${J('no label ' + text)}); return l.htmlFor ? document.getElementById(l.htmlFor) : l.querySelector('input'); })()`;
  const fill = (scope, text, value, nth = 0, event = 'input') => ev(`(() => { const c = ${label(scope, text, nth)}; c.value = ${J(value)}; c.dispatchEvent(new Event(${J(event)}, { bubbles: true })); })()`);
  const matrix = () => ev('JSON.parse(localStorage["semastruct.draft"]).matrix');
  const step = async (id) => { await click(`[data-step-id=${id}]`); await settle(); };
  await go(`http://localhost:${port}/core/admin/`);
  await waitFor('document.querySelector("#preview form")');

  console.log('a matrix app');
  await fill('[data-section=idea]', 'Give it a name', 'Calm helper');
  await set('#source-select', '__matrix', 'change'); await settle();
  check('the Responses step appears, and the layout is the response layout', [await ev(`[...document.querySelectorAll('.stepper .step')].map(b => b.dataset.stepId).join()`), (JSON.parse(await ev('localStorage["semastruct.draft"]')).config.results)], ['idea,questions,notes,results,look,publish', { layout: 'response', fields: {} }]);
  await step('questions');
  const card = (n) => `[data-section=questions] .qcard:nth-of-type(${n})`;
  const rename = (n, id) => ev(`(() => { const c = ${label(card(n), 'Id')}; c.value = ${J(id)}; c.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  for (let n = 0; n < 2; n++) { await set('[data-section=questions] .add-row select', 'single', 'change'); await click('[data-section=questions] .add-row button', 'Add'); await settle(); }
  await click('[data-section=questions] [aria-label="Remove question 1"]'); await settle(); // the starter question
  await fill(card(1), 'Label', 'How are you feeling?'); await rename(1, 'mood');
  await fill(card(1), 'Option 1 label', 'Anxious'); await fill(card(1), 'Option 2 label', 'Tired');
  await click(`${card(1)} .options button`, 'Add option'); await fill(card(1), 'Option 3 label', 'Restless'); await fill(card(1), 'Maps to', 'wired', 2);
  await fill(card(2), 'Label', 'How long have you got?'); await rename(2, 'time');
  await fill(card(2), 'Option 1 label', 'Under 5 min'); await fill(card(2), 'Maps to', '5', 0);
  await fill(card(2), 'Option 2 label', '15 min'); await fill(card(2), 'Maps to', '15', 1);
  for (const n of [1, 2]) await ev(`(() => { const c = ${label(card(n), 'Required')}; if (!c.checked) c.click(); })()`);
  await settle();

  console.log('write the responses');
  await step('notes');
  check('before anything is written, nothing is covered, and it says what is missing', (await q('[data-coverage]')).startsWith('Coverage: 0 of 6'), true);
  const entry = (n) => `[data-entry="${n}"]`;
  // 1: always, a list of steps
  await click('[data-section=notes] > section > div:nth-of-type(2) button, [data-section=notes] button.secondary', '+ Add a response'); await settle();
  await ev(`(() => { const s = document.querySelector('${entry(0)} select[aria-label^="Content 1"]'); s.value = 'steps'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`); await settle();
  await fill(entry(0), 'Steps: One step per line', 'Sit down.\nBreathe slowly.');
  // 2: when mood is Anxious, a recommendation
  await click('[data-section=notes] button.secondary', '+ Add a response'); await settle();
  await click(`${entry(1)} .when button`, '+ Only when…'); await settle();
  await ev(`(() => { const s = document.querySelector('${entry(1)} select[aria-label^="Content 1"]'); s.value = 'recommendation'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`); await settle();
  await fill(entry(1), 'Recommendation: Title', 'Box breathing'); await fill(entry(1), 'Recommendation: Description', 'Spend {{time}} minutes on it.');
  // 3: when mood is Anxious or Tired, and time is the first answer; text and a warning
  await click('[data-section=notes] button.secondary', '+ Add a response'); await settle();
  await click(`${entry(2)} .when button`, '+ Only when…'); await settle();
  await click(`${entry(2)} .cond .chip`, 'Tired'); await settle();
  await click(`${entry(2)} .when button`, '+ and another condition'); await settle();
  await fill(entry(2), 'Text: Text', 'Quick one.');
  await click(`${entry(2)} .then .chips button`, 'Warning'); await settle();
  await fill(entry(2), 'Warning: Text', 'Stop if dizzy.');
  const m = await matrix();
  check('the builder wrote the matrix file', m, { entries: [
    { match: {}, content: [{ type: 'steps', items: ['Sit down.', 'Breathe slowly.'] }] },
    { match: { mood: 'Anxious' }, content: [{ type: 'recommendation', title: 'Box breathing', description: 'Spend {{time}} minutes on it.' }] },
    { match: { mood: ['Anxious', 'Tired'], time: 5 }, content: [{ type: 'text', text: 'Quick one.' }, { type: 'warning', text: 'Stop if dizzy.' }] },
  ] });
  check('3 of 6 are covered, and the missing ones start with the first uncovered combination', [(await q('[data-coverage]')).includes('3 of 6'), (await q('[data-coverage] .gap')).includes('Tired + 15 min')], [true, true]);

  console.log('what a visitor sees');
  await settle();
  await ev(`(() => { const r = document.querySelectorAll('#preview .choice input'); r[0].click(); r[3].click(); document.querySelector('#preview form').requestSubmit(); })()`);
  await waitFor('document.querySelector("#preview .response")');
  check('the response shows each block, in order', await ev(`[...document.querySelectorAll('#preview .response > *')].map(e => e.className)`), ['block-steps', 'because', 'block-reco', 'because', 'block-text', 'block-warning']);
  check('a recommendation is filled with the answers, and each group says why', [await q('#preview .block-reco p'), await ev(`[...document.querySelectorAll('#preview .because')].map(e => e.textContent)`)], ['Spend 5 minutes on it.', ['Because you chose Anxious', 'Because you chose Anxious, Under 5 min']]);

  console.log('mistakes are caught');
  await ev(`(() => { [...document.querySelectorAll('[data-section=notes] .seg button')].find(b => b.textContent === 'Paste JSON').click(); })()`); await settle();
  await ev(`(() => { const t = document.querySelector('[data-section=notes] textarea'); t.value = t.value.replace('"Anxious"', '"Anxous"'); t.dispatchEvent(new Event('input', { bubbles: true })); })()`); await settle();
  check('a typo in an answer is named', (await q('[data-section=notes] .issues')).includes('"Anxous" is not one of the answers to "mood"'), true);
  await step('publish');
  check('and it blocks the Share step until fixed', (await q('.checklist-rows li.bad')).includes('Responses'), true);
} catch (err) {
  console.error('FAILED', err instanceof Error ? err.message : err);
  crashed = true;
} finally {
  b?.close();
  server.kill();
}
console.log(crashed || failures() ? `${failures()} FAILED${crashed ? ' (and the script stopped early)' : ''}` : 'ALL CHECKS PASSED', '| page errors:', b?.errors.length ? b.errors.join(' ') : 'none');
process.exitCode = crashed || failures() ? 1 : 0;
