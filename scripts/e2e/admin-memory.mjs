// Walks the "Memory tricks" demo exactly as a person would: real question wording, replies built in the table. No JSON pasted.
//   npm run e2e:memory
import { fileURLToPath } from 'node:url';
import { checker, freePort, openBrowser, sleep, startServer, docOf, selOf } from './cdp.mjs';
import { repliesTable } from './replies-table.mjs';
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const port = await freePort();
const server = startServer({ cwd: ROOT, port });
const { check, failures } = checker();
const WHAT = 'What do you need to remember?', STYLE = 'How do you learn best?';
const WID = 'what_do_you_need_to_remember', SID = 'how_do_you_learn_best';
const WHATS = ['a list', 'steps in order', 'a new word', 'a name or face'], STYLES = ['pictures', 'sounds and rhythm', 'stories'];
const RECS = [['Memory palace', 'Walk through a place you know. Leave one item in each spot.'], ['Acronym', 'Make a word from the first letter of each step.'], ['Keyword method', 'Find a word you know that sounds like the new one, and picture them together.'], ['Name, feature, link', 'Pick one feature of the face and link the name to it.']];
let b;
let crashed = false;
try {
  b = await openBrowser({ width: 1500, height: 1200, steps: true });
  const { ev, go, waitFor } = b;
  const J = JSON.stringify;
  const settle = () => sleep(300);
  const q = (sel) => ev(`${docOf(sel)}.querySelector(${J(selOf(sel))})?.textContent ?? null`);
  const click = (sel, text) => ev(`(() => { const bs = [...${docOf(sel)}.querySelectorAll(${J(selOf(sel))})].filter(b => ${text === undefined ? 'true' : `b.textContent.replace(/^[✓+] ?/, '').trim() === ${J(text)} || b.getAttribute('aria-label') === ${J(text)}`}); if (!bs[0]) throw new Error(${J('nothing to click: ' + sel + ' ' + text)}); bs[0].click(); })()`);
  const set = (sel, value, event = 'input') => ev(`(() => { const c = ${docOf(sel)}.querySelector(${J(selOf(sel))}); if (!c) throw new Error(${J('no ' + sel)}); if (!c.getClientRects().length) throw new Error(${J(sel + ' cannot be seen, so a person could not use it')}); c.value = ${J(value)}; c.dispatchEvent(new Event(${J(event)}, { bubbles: true })); })()`);
  const control = (scope, text, nth = 0) => `(() => { const ls = [...document.querySelectorAll(${J(scope + ' label')})].filter(l => l.textContent.trim() === ${J(text)}); const l = ls[${nth}]; if (!l) throw new Error(${J('no label ' + text + ' in ' + scope)}); return l.htmlFor ? document.getElementById(l.htmlFor) : l.querySelector('input'); })()`;
  const fill = (scope, text, value, nth = 0) => ev(`(() => { const c = ${control(scope, text, nth)}; c.value = ${J(value)}; c.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const step = async (id) => { await click(`[data-step-id=${id}]`); await settle(); };
  const draft = () => ev('JSON.parse(localStorage["semastruct.draft"])');
  await go(`http://localhost:${port}/core/admin/#edit`);
  await waitFor('PV().querySelector("form")');
  console.log('1. the idea');
  await fill('[data-section=idea]', 'Give it a name', 'Memory tricks');
  await set('#source-select', '__matrix', 'change'); await settle();
  console.log('2. the questions, with their real wording');
  await step('questions');
  const card = (n) => `[data-section=questions] .qcard:nth-of-type(${n})`;
  for (const w of [WHAT, STYLE]) { await fill('[data-section=questions]', 'What do you want to ask?', w); await set('[data-section=questions] .add-row select', 'single', 'change'); await click('[data-section=questions] .add-row button', 'Add'); await settle(); }
  await click('[data-section=questions] [aria-label="Remove question 1"]'); await settle();
  for (const [n, opts] of [[1, WHATS], [2, STYLES]]) {
    const c = card(n);
    await ev(`(() => { const x = ${control(c, 'Required')}; if (!x.checked) x.click(); })()`);
    for (let k = 2; k < opts.length; k++) { await click(`${c} .options button`, 'Add option'); await settle(); }
    for (const [k, o] of opts.entries()) await fill(c, `Option ${k + 1} label`, o);
  }
  await settle();
  check('the questions got readable ids from their wording', (await draft()).config.questions.map((x) => [x.id, x.label]), [[WID, WHAT], [SID, STYLE]]);
  console.log('3. the replies, in the table');
  await step('notes');
  const table = repliesTable({ ev, settle });
  // row 1: for everyone, three steps
  await table.add({ kind: 'steps', text: 'Chunk it into groups of 3 to 5.\nGive each group a cue you can see, hear or tell.\nSay it back after 10 minutes, then tomorrow.' });
  // rows 2 to 5: one method for each kind of thing
  for (const [i, kind] of WHATS.entries()) await table.add({ when: { [WID]: kind }, kind: 'recommendation', title: RECS[i][0], text: RECS[i][1] });
  // rows 6 to 8: a tip for each way of learning
  const TIPS = ['Make the picture big and strange. The stranger it is, the better it sticks.', 'Say it aloud with a beat. A tune you already know works as a hook.', 'Make yourself the hero. Each item is something that happens to you, in order.'];
  for (const [i, style] of STYLES.entries()) await table.add({ when: { [SID]: style }, text: TIPS[i] });
  const m = (await draft()).matrix;
  check('eight rows, each with its answers and one thing to show', m.entries.map((e) => [Object.values(e.match).join('+'), e.content[0].type]), [['', 'steps'], ['a list', 'recommendation'], ['steps in order', 'recommendation'], ['a new word', 'recommendation'], ['a name or face', 'recommendation'], ['pictures', 'text'], ['sounds and rhythm', 'text'], ['stories', 'text']]);
  check('every kind of thing and every way of learning has a reply, so all 12 combinations are covered', (await q('[data-coverage]')).includes('12 have a reply'), true);
  console.log('4. what a visitor sees');
  await ev(`(() => { const r = PV().querySelectorAll('.choice input'); r[2].click(); r[5].click(); })()`);
  await waitFor('PV().querySelector(".response")'); await settle();
  check('"a new word" and "sounds and rhythm" get the steps, the keyword method and the sound tip', [await q('#preview .block-reco h3'), (await q('#preview .response')).includes('Chunk it'), (await q('#preview .response')).includes('with a beat')], ['Keyword method', true, true]);
} catch (err) {
  console.error('FAILED', err instanceof Error ? err.message : err);
  crashed = true;
} finally {
  b?.close();
  server.kill();
}
console.log(crashed || failures() ? `${failures()} FAILED${crashed ? ' (and the script stopped early)' : ''}` : 'ALL CHECKS PASSED', '| page errors:', b?.errors.length ? b.errors.join(' ') : 'none');
process.exitCode = crashed || failures() ? 1 : 0;
