// Checks the matrix builder (the Replies step): build a small response set from the form, see it in the preview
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
  check('the Replies step appears, and the layout is the response layout', [await ev(`[...document.querySelectorAll('.stepper .step')].map(b => b.dataset.stepId).join()`), (JSON.parse(await ev('localStorage["semastruct.draft"]')).config.results)], ['idea,questions,notes,look,publish', { layout: 'response', fields: {} }]);
  await step('questions');
  const card = (n) => `[data-section=questions] .qcard:nth-of-type(${n})`;
  // a question's id is made from the words it is created with; these short words give the ids the responses use
  for (const word of ['mood', 'time']) { await fill('[data-section=questions]', 'What do you want to ask?', word); await set('[data-section=questions] .add-row select', 'single', 'change'); await click('[data-section=questions] .add-row button', 'Add'); await settle(); }
  await click('[data-section=questions] [aria-label="Remove question 1"]'); await settle(); // the starter question
  await fill(card(1), 'Label', 'How are you feeling?');
  await fill(card(1), 'Option 1 label', 'Anxious'); await fill(card(1), 'Option 2 label', 'Tired');
  await click(`${card(1)} .options button`, 'Add option'); await fill(card(1), 'Option 3 label', 'Restless'); await fill(card(1), 'Maps to', 'wired', 2);
  await fill(card(2), 'Label', 'How long have you got?');
  await fill(card(2), 'Option 1 label', 'Under 5 min'); await fill(card(2), 'Maps to', '5', 0);
  await fill(card(2), 'Option 2 label', '15 min'); await fill(card(2), 'Maps to', '15', 1);
  for (const n of [1, 2]) await ev(`(() => { const c = ${label(card(n), 'Required')}; if (!c.checked) c.click(); })()`);
  await settle();

  console.log('write the replies');
  await step('notes');
  check('before anything is written, nothing is covered, and it says what is missing', (await q('[data-coverage]')).startsWith('6 answer combinations'), true);
  const row = (n) => `tr[data-reply="${n}"]`;
  const editor = (n) => `[data-editor="${n}"]`;
  const pickAnswer = async (n, qid, ...values) => { await click(`[data-cell="${n}.${qid}"] button`); await settle(); for (const v of values) { await click(`tr.picker .chip[data-value="${v}"]`); await settle(); } };
  const addBlock = async (type) => { await click(`[data-add-block="${type}"]`); await settle(); };
  const dropFirstBlock = async (n) => { await click(`${editor(n)} [data-block="${n}.0"] button.danger`); await settle(); };
  const type = (sel, text) => set(sel, text);
  // 1: always, a list of steps
  await click('#add-reply'); await settle();
  await addBlock('steps'); await dropFirstBlock(0);
  await fill(editor(0), 'Steps: One step per line', 'Sit down.\nBreathe slowly.');
  // 2: when mood is Anxious, a recommendation
  await click('#add-reply'); await settle();
  await pickAnswer(1, 'mood', 'Anxious');
  await addBlock('recommendation'); await dropFirstBlock(1);
  await fill(editor(1), 'Recommendation: Title', 'Box breathing'); await fill(editor(1), 'Recommendation: Description', 'Spend {{time}} minutes on it.');
  // 3: when mood is Anxious or Tired, and time is the first answer; text and a warning
  await click('#add-reply'); await settle();
  await pickAnswer(2, 'mood', 'Anxious', 'Tired');
  await pickAnswer(2, 'time', '5');
  await type('[data-way="2.0.0"]', 'Quick one.');
  await addBlock('warning');
  await type('[data-way="2.1.0"]', 'Stop if dizzy.');
  const m = await matrix();
  check('the builder wrote the matrix file', m, { entries: [
    { match: {}, content: [{ type: 'steps', items: ['Sit down.', 'Breathe slowly.'] }] },
    { match: { mood: 'Anxious' }, content: [{ type: 'recommendation', title: 'Box breathing', description: 'Spend {{time}} minutes on it.' }] },
    { match: { mood: ['Anxious', 'Tired'], time: 5 }, content: [{ type: 'text', text: 'Quick one.' }, { type: 'warning', text: 'Stop if dizzy.' }] },
  ] });
  check('3 of 6 are covered, and the missing ones say which', [(await q('[data-coverage]')).includes('3 have a reply'), (await q('[data-coverage] .gap')).includes('Tired + 15 min')], [true, true]);

  console.log('what a visitor sees');
  await settle();
  await ev(`(() => { const r = document.querySelectorAll('#preview .choice input'); r[0].click(); r[3].click(); document.querySelector('#preview form').requestSubmit(); })()`);
  await waitFor('document.querySelector("#preview .response")');
  check('the response shows each block, in order', await ev(`[...document.querySelectorAll('#preview .response > *')].map(e => e.className)`), ['block-steps', 'because', 'block-reco', 'because', 'block-text', 'block-warning']);
  check('a recommendation is filled with the answers, and each group says why', [await q('#preview .block-reco p'), await ev(`[...document.querySelectorAll('#preview .because')].map(e => e.textContent)`)], ['Spend 5 minutes on it.', ['Because you chose Anxious', 'Because you chose Anxious, Under 5 min']]);

  console.log('mistakes are caught');
  await click('[data-tab=json]'); await settle();
  await ev(`(() => { const t = document.querySelector('#matrix-json'); t.value = t.value.replace('"Anxious"', '"Anxous"'); t.dispatchEvent(new Event('input', { bubbles: true })); })()`); await settle();
  check('a typo in an answer is named, and "Use this" is off', [(await q('[data-json-result]')).includes('"Anxous" is not one of the answers to "mood"'), await ev(`document.querySelector('#matrix-use').disabled`)], [true, true]);
  await ev(`(() => { const t = document.querySelector('#matrix-json'); t.value = '{ nope'; t.dispatchEvent(new Event('input', { bubbles: true })); })()`); await settle();
  check('bad JSON is said plainly', (await q('[data-json-result]')).includes('not valid JSON'), true);
  await click('#matrix-restore'); await settle();
  check('starting again restores a matrix that fits', (await q('[data-json-result]')).startsWith('This fits.'), true);
  console.log('pasting a matrix with ways and a word swap');
  const pasted = { words: { verb: { by: ['mood', 'time'], table: { Anxious: { '5': ['Slow'] } }, fallback: ['Ease'] } }, entries: [{ match: { mood: 'Anxious' }, content: [{ type: 'text', text: ['{{verb}} down for {{time}} minutes.', 'Try to {{verb}} for {{time}} minutes.'] }] }] };
  await set('#matrix-json', JSON.stringify(pasted));
  await settle();
  await click('#matrix-use'); await settle();
  check('Use this stores it as it was pasted', await matrix(), pasted);
  await click('[data-tab=replies]'); await settle();
  check('the two ways are shown, each with how it reads', [await ev(`document.querySelectorAll('[data-way^="0.0."]').length`), (await q('[data-editor="0"] .reads')).startsWith('Reads: ')], [2, true]);
  await click('[data-tab=words]'); await settle();
  check('the word swap is listed by name', await ev(`document.querySelector('[data-word=verb] h3')?.textContent`), '{{verb}}');
  await click('[data-tab=combos]'); await settle();
  await click('#only-missing'); await settle();
  check('All combinations can show only the ones with no reply of their own', await ev(`document.querySelectorAll('tr[data-combo]').length`), 4);
  await ev(`document.querySelector('tr[data-combo]').click()`); await settle();
  check('clicking a combination goes back to the replies', await ev(`document.querySelector('[data-tab=replies]').classList.contains('on')`), true);
  await ev(`(() => { const t = document.querySelector('[data-tab=json]'); t.click(); const a = document.querySelector('#matrix-json'); a.value = a.value.replace('{{verb}} down', '{{nope}} down'); a.dispatchEvent(new Event('input', { bubbles: true })); })()`); await settle();
  check('a name that is not a question or word is named', (await q('[data-json-result]')).includes('nope'), true);
  await ev(`document.querySelector('#matrix-restore').click()`); await settle();
  await step('publish');
  check('and the Share step is not blocked once it fits', (await q('.checklist-rows li.bad')) === null || !(await q('.checklist-rows li.bad')).includes('Replies'), true);
} catch (err) {
  console.error('FAILED', err instanceof Error ? err.message : err);
  crashed = true;
} finally {
  b?.close();
  server.kill();
}
console.log(crashed || failures() ? `${failures()} FAILED${crashed ? ' (and the script stopped early)' : ''}` : 'ALL CHECKS PASSED', '| page errors:', b?.errors.length ? b.errors.join(' ') : 'none');
process.exitCode = crashed || failures() ? 1 : 0;
