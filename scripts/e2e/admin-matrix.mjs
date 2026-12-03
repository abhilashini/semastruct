// Checks the matrix builder (the Replies step): build a small response set from the form, see it in the preview
// with the reason for each response, and see typos and missing combinations called out. Writes nothing.
//   npm run e2e:matrix
import { fileURLToPath } from 'node:url';
import { checker, freePort, openBrowser, sleep, startServer, docOf, selOf } from './cdp.mjs';
import { repliesTable } from './replies-table.mjs';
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
  const q = (sel) => ev(`${docOf(sel)}.querySelector(${J(selOf(sel))})?.textContent ?? null`);
  const click = (sel, text) => ev(`(() => { const bs = [...${docOf(sel)}.querySelectorAll(${J(selOf(sel))})].filter(b => ${text === undefined ? 'true' : `b.textContent.replace(/^[✓+] ?/, '').trim() === ${J(text)} || b.getAttribute('aria-label') === ${J(text)} || b.textContent.trim() === ${J(text)}`}); if (!bs[0]) throw new Error(${J('nothing to click: ' + sel + ' ' + text)}); bs[0].click(); })()`);
  const set = (sel, value, event = 'input') => ev(`(() => { const c = ${docOf(sel)}.querySelector(${J(selOf(sel))}); if (!c) throw new Error(${J('no ' + sel)}); if (!c.getClientRects().length) throw new Error(${J(sel + ' cannot be seen, so a person could not use it')}); c.value = ${J(value)}; c.dispatchEvent(new Event(${J(event)}, { bubbles: true })); })()`);
  const label = (scope, text, nth = 0) => `(() => { const ls = [...document.querySelectorAll(${J(scope + ' label')})].filter(l => l.textContent.trim() === ${J(text)}); const l = ls[${nth}]; if (!l) throw new Error(${J('no label ' + text)}); return l.htmlFor ? document.getElementById(l.htmlFor) : l.querySelector('input'); })()`;
  const fill = (scope, text, value, nth = 0, event = 'input') => ev(`(() => { const c = ${label(scope, text, nth)}; c.value = ${J(value)}; c.dispatchEvent(new Event(${J(event)}, { bubbles: true })); })()`);
  const matrix = () => ev('JSON.parse(localStorage["semastruct.draft"]).matrix');
  const step = async (id) => { await click(`[data-step-id=${id}]`); await settle(); };
  await go(`http://localhost:${port}/core/admin/#edit`);
  await waitFor('PV().querySelector("form")');

  console.log('a matrix app');
  await fill('[data-section=idea]', 'Give it a name', 'Calm helper');
  await set('#source-select', '__matrix', 'change'); await settle();
  check('the Replies step appears, and the layout is the response layout', [await ev(`[...document.querySelectorAll('.rail .step')].map(b => b.dataset.stepId).join()`), (JSON.parse(await ev('localStorage["semastruct.draft"]')).config.results)], ['idea,questions,notes,look,publish', { layout: 'response', fields: {} }]);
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

  console.log('write the replies, in the table');
  await step('notes');
  const t = repliesTable({ ev, settle });
  check('before anything is written: one empty row, and nothing is covered', [await ev(`[...document.querySelectorAll('.reply-table tbody tr')].map(r => r.dataset.reply).join()`), (await q('[data-coverage]')).startsWith('6 answer combinations')], ['new', true]);
  await t.add({ kind: 'steps', text: 'Sit down.\nBreathe slowly.' });
  check('Done freezes the row and a new empty row appears under it', await ev(`[...document.querySelectorAll('.reply-table tbody tr')].map(r => r.dataset.reply + ':' + r.className).join()`), '0:frozen,new:draft');
  await t.add({ when: { mood: 'Anxious' }, kind: 'recommendation', title: 'Box breathing', text: 'Spend {{time}} minutes on it.' });
  await t.add({ when: { mood: 'Tired', time: '5' }, text: 'Quick one.' });
  await t.add({ when: { mood: 'Tired' }, kind: 'warning', text: 'Stop if dizzy.' });
  const m = await matrix();
  check('the table wrote the matrix file', m, { entries: [
    { match: {}, content: [{ type: 'steps', items: ['Sit down.', 'Breathe slowly.'] }] },
    { match: { mood: 'Anxious' }, content: [{ type: 'recommendation', title: 'Box breathing', description: 'Spend {{time}} minutes on it.' }] },
    { match: { mood: 'Tired', time: 5 }, content: [{ type: 'text', text: 'Quick one.' }] },
    { match: { mood: 'Tired' }, content: [{ type: 'warning', text: 'Stop if dizzy.' }] },
  ] });
  check('4 of 6 are covered, and the missing ones say which', [(await q('[data-coverage]')).includes('4 have a reply'), (await q('[data-coverage] .gap')).includes('Restless + Under 5 min')], [true, true]);
  console.log('Edit, Cancel and Remove');
  await t.click('[data-edit="1"]'); await settle();
  await t.fire('[data-title="1"]', 'Changed title', 'input');
  await t.click('[data-cancel="1"]'); await settle();
  check('Cancel closes the editor and keeps the old reply', [await ev(`document.querySelectorAll('tr.editor').length`), (await matrix()).entries[1].content[0].title], [0, 'Box breathing']);
  await t.click('[data-edit="1"]'); await settle();
  await t.fire('[data-title="1"]', 'Square breathing', 'input');
  await t.click('[data-done="1"]'); await settle();
  check('Edit then Done changes that reply only', (await matrix()).entries.map((e) => e.content[0].title ?? e.content[0].type), ['steps', 'Square breathing', 'text', 'warning']);
  await t.click('[data-remove="3"]'); await settle();
  check('Remove takes the reply out', (await matrix()).entries.length, 3);
  console.log('what a visitor sees: results follow the answers at once');
  await ev(`(() => { const r = PV().querySelectorAll('.choice input'); r[0].click(); r[3].click(); })()`);
  await waitFor(`PV().querySelector(".response")`);
  await settle();
  check('Anxious gets the steps and the tip, with no "Because you chose" line', [await ev(`[...PV().querySelectorAll('.response > *')].map(e => e.className)`), await q('#preview .block-reco p')], [['block-steps', 'block-reco'], 'Spend 5 minutes on it.']);
  await ev(`(() => { const r = PV().querySelectorAll('.choice input'); r[1].click(); })()`); await settle();
  check('changing an answer changes the results with no button pressed', await ev(`[...PV().querySelectorAll('.response > *')].map(e => e.className)`), ['block-steps', 'block-text']);
  await t.add({ when: { mood: 'Restless' }, text: 'Walk for a minute.' }); await settle();
  check('adding a reply keeps the answers chosen in the preview', await ev(`[...PV().querySelectorAll('.choice input')].filter(i => i.checked).length`), 2);
  console.log('mistakes are caught');
  await click('[data-tab=json]'); await settle();
  await ev(`(() => { const t = document.querySelector('#matrix-json'); t.value = t.value.replace('"Anxious"', '"Anxous"'); t.dispatchEvent(new Event('input', { bubbles: true })); })()`); await settle();
  check('a typo in an answer is named, and "Use this" is off', [(await q('[data-json-result]')).includes('"Anxous" is not one of the answers to "mood"'), await ev(`document.querySelector('#matrix-use').disabled`)], [true, true]);
  await ev(`(() => { const t = document.querySelector('#matrix-json'); t.value = '{ nope'; t.dispatchEvent(new Event('input', { bubbles: true })); })()`); await settle();
  check('bad JSON is said plainly', (await q('[data-json-result]')).includes('not valid JSON'), true);
  console.log('a reply the table cannot show');
  const pasted = { entries: [{ match: { mood: 'Anxious' }, content: [{ type: 'text', text: ['One way.', 'Another way.'] }] }] };
  await set('#matrix-json', JSON.stringify(pasted)); await settle();
  await click('#matrix-use'); await settle();
  check('Use this stores it as it was pasted', await matrix(), pasted);
  await click('[data-tab=replies]'); await settle();
  check('it is listed, says where to change it, and can be removed but not edited here', [(await q('[data-reply="0"] .fine')).includes('Paste JSON'), await ev(`!!document.querySelector('[data-edit="0"]')`), await ev(`!!document.querySelector('[data-remove="0"]')`)], [true, false, true]);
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
