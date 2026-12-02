// Walks the "Memory tricks" demo exactly as a person would: real question wording, replies built in the table. No JSON pasted.
//   npm run e2e:memory
import { fileURLToPath } from 'node:url';
import { checker, freePort, openBrowser, sleep, startServer } from './cdp.mjs';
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
  const q = (sel) => ev(`document.querySelector(${J(sel)})?.textContent ?? null`);
  const click = (sel, text) => ev(`(() => { const bs = [...document.querySelectorAll(${J(sel)})].filter(b => ${text === undefined ? 'true' : `b.textContent.replace(/^[✓+] ?/, '').trim() === ${J(text)} || b.getAttribute('aria-label') === ${J(text)}`}); if (!bs[0]) throw new Error(${J('nothing to click: ' + sel + ' ' + text)}); bs[0].click(); })()`);
  const set = (sel, value, event = 'input') => ev(`(() => { const c = document.querySelector(${J(sel)}); if (!c) throw new Error(${J('no ' + sel)}); c.value = ${J(value)}; c.dispatchEvent(new Event(${J(event)}, { bubbles: true })); })()`);
  const control = (scope, text, nth = 0) => `(() => { const ls = [...document.querySelectorAll(${J(scope + ' label')})].filter(l => l.textContent.trim() === ${J(text)}); const l = ls[${nth}]; if (!l) throw new Error(${J('no label ' + text + ' in ' + scope)}); return l.htmlFor ? document.getElementById(l.htmlFor) : l.querySelector('input'); })()`;
  const fill = (scope, text, value, nth = 0) => ev(`(() => { const c = ${control(scope, text, nth)}; c.value = ${J(value)}; c.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const step = async (id) => { await click(`[data-step-id=${id}]`); await settle(); };
  const draft = () => ev('JSON.parse(localStorage["semastruct.draft"])');
  await go(`http://localhost:${port}/core/admin/`);
  await waitFor('document.querySelector("#preview form")');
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
  const editor = (n) => `[data-editor="${n}"]`;
  const pick = async (n, qid, v) => { await click(`[data-cell="${n}.${qid}"] button`); await settle(); await click(`tr.picker .chip[data-value="${v}"]`); await settle(); };
  // reply 1: for everyone, three steps
  await click('#add-reply'); await settle();
  await click('[data-add-block="steps"]'); await settle(); await click(`${editor(0)} [data-block="0.0"] button.danger`); await settle();
  await fill(editor(0), 'Steps: One step per line', 'Chunk it into groups of 3 to 5.\nGive each group a cue you can see, hear or tell.\nSay it back after 10 minutes, then tomorrow.');
  // replies 2 to 5: one method for each kind of thing
  for (const [i, kind] of WHATS.entries()) {
    const n = i + 1;
    await click('#add-reply'); await settle();
    await pick(n, WID, kind);
    await click('[data-add-block="recommendation"]'); await settle(); await click(`${editor(n)} [data-block="${n}.0"] button.danger`); await settle();
    await fill(editor(n), 'Recommendation: Title', RECS[i][0]); await fill(editor(n), 'Recommendation: Description', RECS[i][1]);
  }
  check('so far, the four kinds are covered by their own reply, and the styles are not', (await q('[data-coverage]')).includes('12 answer combinations'), true);
  // reply 6: for pictures, two ways to say it, with the answer put in by clicking its button
  await click('#add-reply'); await settle();
  await pick(5, SID, 'pictures');
  await set('[data-way="5.0.0"]', 'Make the picture big and strange. '); await ev(`document.querySelector('[data-way="5.0.0"]').focus()`);
  await click(`[data-token="${WID}"]`); await settle();
  await click('[data-add-way="5.0"]'); await settle();
  await set('[data-way="5.0.1"]', 'The stranger the picture, the better it sticks.');
  check('the reads line shows the answer filled in', (await q(`${editor(5)} .reads`)).startsWith('Reads: Make the picture big and strange. a list'), true);
  const m = (await draft()).matrix;
  check('reply 6 holds two ways, the first with the answer placed in it', m.entries[5], { match: { [SID]: 'pictures' }, content: [{ type: 'text', text: [`Make the picture big and strange. {{${WID}}}`, 'The stranger the picture, the better it sticks.'] }] });
  console.log('4. what a visitor sees');
  await settle(); await waitFor('document.querySelectorAll("#preview .choice input").length === 7');
  await ev(`(() => { const r = document.querySelectorAll('#preview .choice input'); r[2].click(); r[4].click(); document.querySelector('#preview form').requestSubmit(); })()`);
  await waitFor('document.querySelector("#preview .response")');
  check('"a new word" and "pictures" get the steps, the keyword method and the picture tip', [await q('#preview .block-reco h3'), (await q('#preview .response')).includes('Chunk it'), (await q('#preview .response')).includes('picture')], ['Keyword method', true, true]);
} catch (err) {
  console.error('FAILED', err instanceof Error ? err.message : err);
  crashed = true;
} finally {
  b?.close();
  server.kill();
}
console.log(crashed || failures() ? `${failures()} FAILED${crashed ? ' (and the script stopped early)' : ''}` : 'ALL CHECKS PASSED', '| page errors:', b?.errors.length ? b.errors.join(' ') : 'none');
process.exitCode = crashed || failures() ? 1 : 0;
