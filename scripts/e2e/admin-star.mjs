// Builds the STAR answer coach (a matrix app) from a blank app using only the admin, then generates it.
//   npm run e2e:star                      in a temp copy of the repo; checks the result against the content below
//   npm run e2e:star -- --into-repo       writes apps/star-answer-coach/ into THIS repo (apps/star is the committed copy)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checker, freePort, openBrowser, sleep, startServer } from './cdp.mjs';
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const INTO_REPO = process.argv.includes('--into-repo');
const ID = 'star-answer-coach'; // made from the name
// ---- what the app is: the questions, and what to say for which answers
const text = (t) => ({ type: 'text', text: t });
const QUESTIONS = [
  { id: 'competency', label: 'What is the interviewer testing?', options: ['Leadership', 'Conflict', 'Failure', 'Teamwork', 'Pressure'] },
  { id: 'level', label: 'How senior are you?', options: ['Junior', 'Mid-level', 'Senior'] },
  { id: 'length', label: 'How long do you have?', options: [['1 minute', '60'], ['2 minutes', '120']] },
];
const RESPONSES = [
  { when: {}, blocks: [{ type: 'steps', items: ['Situation: set the scene in one or two sentences.', 'Task: say what you were responsible for.', 'Action: describe what you did, step by step.', 'Result: finish with a number or a clear outcome.'] }] },
  { when: { competency: 'Leadership' }, blocks: [{ type: 'recommendation', title: 'Show how you moved other people', description: 'Pick a moment when nobody was in charge and you were. Say who you brought along and how you got them moving.' }] },
  { when: { competency: 'Conflict' }, blocks: [{ type: 'recommendation', title: 'Show how you understood the other side', description: 'Describe what they wanted before you describe what you did. End with the working relationship still intact.' }, { type: 'warning', text: 'Do not blame the other person. Interviewers listen for how you speak about people who are not in the room.' }] },
  { when: { competency: 'Failure' }, blocks: [{ type: 'recommendation', title: 'Own it, then show what changed', description: 'Name your part in what went wrong in one sentence, and spend most of the answer on what you do differently now.' }] },
  { when: { competency: 'Teamwork' }, blocks: [{ type: 'recommendation', title: 'Make your part clear inside the group', description: 'Say "I" for what you did and "we" for what the group achieved. Both matter, and mixing them up is the common mistake.' }] },
  { when: { competency: 'Pressure' }, blocks: [{ type: 'recommendation', title: 'Show how you decided what to drop', description: 'Under pressure, interviewers want to hear what you cut or delayed, and why. Doing everything is not an answer.' }] },
  { when: { level: 'Junior' }, blocks: [text('A small, real example is better than a large vague one. Owning one clear piece of work counts.')] },
  { when: { level: 'Mid-level' }, blocks: [text('Show you handled it without being told what to do, and who you kept informed.')] },
  { when: { level: 'Senior' }, blocks: [text('Show the trade-off you weighed, who disagreed, and how you brought them along. Scale and consequence matter.')] },
  { when: { length: '60' }, blocks: [{ type: 'warning', text: 'One minute is about 150 words. Give Situation and Task one sentence each, and spend the rest on Action and Result.' }] },
  { when: { length: '120' }, blocks: [text('Two minutes is about 300 words. Spend roughly half of it on Action.')] },
];
const EXPECTED = {
  config: {
    id: ID, title: 'STAR Answer Coach', description: 'Pick the kind of question and how senior you are, and get a structure for a STAR answer.',
    questions: QUESTIONS.map((q) => ({ id: q.id, type: 'single', label: q.label, required: true, options: q.options.map((o) => (typeof o === 'string' ? { label: o } : { label: o[0], maps_to: Number(o[1]) })) })),
    data_source: { type: 'local_matrix', file: 'matrix.json' },
    results: { layout: 'response', fields: {} },
    theme: { accent: 'teal', style: 'fieldguide', fields: 'list', density: 'spacious', surface: 'flat' },
  },
  matrix: { entries: RESPONSES.map((r) => ({ match: Object.fromEntries(Object.entries(r.when).map(([k, v]) => [k, /^\d+$/.test(v) ? Number(v) : v])), content: r.blocks })) },
};
// ---- the temp copy
const work = INTO_REPO ? ROOT : mkdtempSync(join(tmpdir(), 'semastruct-star-'));
if (!INTO_REPO) {
  execFileSync('rsync', ['-a', '--exclude', '.git', '--exclude', 'node_modules', '--exclude', '.env*', `${ROOT}/`, `${work}/`]);
  rmSync(join(work, 'apps', ID), { recursive: true, force: true });
  const file = join(work, 'apps/index.json');
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  writeFileSync(file, JSON.stringify({ apps: manifest.apps.filter((a) => a.id !== ID) }, null, 2));
}
if (INTO_REPO && existsSync(join(work, 'apps', ID))) {
  console.log(`apps/${ID}/ already exists in this repo. Delete it (and its apps/index.json entry) to re-run with --into-repo.`);
  process.exit(1);
}
const port = await freePort();
const server = startServer({ cwd: work, port });
const { check, failures } = checker();
let b;
let crashed = false;
try {
  b = await openBrowser({ width: 1500, height: 1200, steps: true });
  const { ev, go, waitFor } = b;
  const J = JSON.stringify;
  const settle = () => sleep(300);
  const q = (sel) => ev(`document.querySelector(${J(sel)})?.textContent ?? null`);
  const click = (sel, text) => ev(`(() => { const bs = [...document.querySelectorAll(${J(sel)})].filter(b => ${text === undefined ? 'true' : `b.textContent.replace(/^[✓+] ?/, '').trim() === ${J(text)} || b.textContent.trim() === ${J(text)} || b.getAttribute('aria-label') === ${J(text)}`}); if (!bs[0]) throw new Error(${J('nothing to click: ' + sel + ' ' + text)}); bs[0].click(); })()`);
  const set = (sel, value, event = 'input') => ev(`(() => { const c = document.querySelector(${J(sel)}); if (!c) throw new Error(${J('no ' + sel)}); c.value = ${J(value)}; c.dispatchEvent(new Event(${J(event)}, { bubbles: true })); })()`);
  const control = (scope, text, nth = 0) => `(() => { const ls = [...document.querySelectorAll(${J(scope + ' label')})].filter(l => l.textContent.trim() === ${J(text)}); const l = ls[${nth}]; if (!l) throw new Error(${J('no label ' + text + ' in ' + scope)}); return l.htmlFor ? document.getElementById(l.htmlFor) : l.querySelector('input'); })()`;
  const fill = (scope, text, value, nth = 0, event = 'input') => ev(`(() => { const c = ${control(scope, text, nth)}; c.value = ${J(value)}; c.dispatchEvent(new Event(${J(event)}, { bubbles: true })); })()`);
  const step = async (id) => { await click(`[data-step-id=${id}]`); await settle(); };
  const draftAll = () => ev('JSON.parse(localStorage["semastruct.draft"])');
  await go(`http://localhost:${port}/core/admin/`);
  await waitFor('document.querySelector("#preview form")');

  console.log('1. the idea');
  await fill('[data-section=idea]', 'Give it a name', EXPECTED.config.title);
  await fill('[data-section=idea]', 'What does it promise a visitor?', EXPECTED.config.description);
  await set('#source-select', '__matrix', 'change'); await settle();

  console.log('2. the questions');
  await step('questions');
  const card = (n) => `[data-section=questions] .qcard:nth-of-type(${n})`;
  // a question's id is made from the words it is created with; these short words give the ids the responses use
  for (const qn of QUESTIONS) { await fill('[data-section=questions]', 'What do you want to ask?', qn.id); await set('[data-section=questions] .add-row select', 'single', 'change'); await click('[data-section=questions] .add-row button', 'Add'); await settle(); }
  await click('[data-section=questions] [aria-label="Remove question 1"]'); await settle(); // the starter question
  for (const [n, qn] of QUESTIONS.entries()) {
    const c = card(n + 1);
    await fill(c, 'Label', qn.label);
    await ev(`(() => { const x = ${control(c, 'Required')}; if (!x.checked) x.click(); })()`);
    for (let k = 2; k < qn.options.length; k++) { await click(`${c} .options button`, 'Add option'); await settle(); }
    for (const [k, o] of qn.options.entries()) {
      await fill(c, `Option ${k + 1} label`, typeof o === 'string' ? o : o[0]);
      if (typeof o !== 'string') await fill(c, 'Maps to', o[1], k);
    }
  }
  await settle();
  check('the questions are as written', (await draftAll()).config.questions, EXPECTED.config.questions);

  console.log('3. the responses');
  await step('notes');
  for (const [n, r] of RESPONSES.entries()) {
    const e = `[data-entry="${n}"]`;
    await click('[data-section=notes] button.secondary', '+ Add a response'); await settle();
    let first = true;
    for (const [key, value] of Object.entries(r.when)) {
      await click(`${e} .when button`, first ? '+ Only when…' : '+ and another condition'); await settle();
      first = false;
      if ((await ev(`document.querySelector('${e} .cond:last-of-type select, ${e} .cond select')?.value`)) !== key) { /* only one condition is used per response here */ }
      await ev(`(() => { const s = [...document.querySelectorAll('${e} .cond select')].pop(); if (s.value !== ${J(key)}) { s.value = ${J(key)}; s.dispatchEvent(new Event('change', { bubbles: true })); } })()`); await settle();
      const qn = QUESTIONS.find((x) => x.id === key);
      const wanted = qn.options.find((o) => (typeof o === 'string' ? o : o[0]) === (typeof value === 'string' && !/^\d+$/.test(value) ? value : qn.options.find((o2) => typeof o2 !== 'string' && o2[1] === value)?.[0]) || (typeof o !== 'string' && o[1] === value));
      const chipLabel = typeof wanted === 'string' ? wanted : wanted[0];
      const on = await ev(`[...document.querySelectorAll('${e} .cond[data-key="${key}"] .chip')].filter(c => c.classList.contains('on')).map(c => c.textContent.replace(/^✓ /, ''))`);
      if (!on.includes(chipLabel)) { await click(`${e} .cond[data-key="${key}"] .chip`, chipLabel); await settle(); for (const other of on) { await click(`${e} .cond[data-key="${key}"] .chip`, other); await settle(); } }
    }
    for (const [j, blk] of r.blocks.entries()) {
      if (j > 0) { await click(`${e} .then .chips button`, { text: 'Text', warning: 'Warning', steps: 'Steps', recommendation: 'Recommendation' }[blk.type]); await settle(); }
      else if (blk.type !== 'text') { await ev(`(() => { const s = document.querySelector('${e} select[aria-label^="Content 1"]'); s.value = ${J(blk.type)}; s.dispatchEvent(new Event('change', { bubbles: true })); })()`); await settle(); }
      const at = `${e} [data-block="${n}.${j}"]`;
      if (blk.type === 'text' || blk.type === 'warning') await fill(at, `${blk.type === 'text' ? 'Text' : 'Warning'}: Text`, blk.text);
      if (blk.type === 'recommendation') { await fill(at, 'Recommendation: Title', blk.title); await fill(at, 'Recommendation: Description', blk.description); }
      if (blk.type === 'steps') await fill(at, 'Steps: One step per line', blk.items.join('\n'));
    }
  }
  await settle();
  check('the responses are as written', (await draftAll()).matrix, EXPECTED.matrix);
  check('every combination of answers has a response of its own', (await q('[data-coverage]')).includes('30 of 30'), true);

  console.log('4. the look');
  await step('look');
  await click('[data-key="preset:guide"]'); await settle();
  await click('[data-key="accent:teal"]'); await settle();
  const built = (await draftAll()).config;
  check('the app is as written', built, EXPECTED.config);

  console.log('5. what a visitor sees');
  await ev(`(() => { const r = document.querySelectorAll('#preview .choice input'); r[1].click(); r[7].click(); r[9].click(); document.querySelector('#preview form').requestSubmit(); })()`);
  await waitFor('document.querySelector("#preview .response")');
  check('a conflict answer gets the steps, its advice, the warning, the level and the length', await ev(`[...document.querySelectorAll('#preview .response > *')].filter(e => !e.classList.contains('because')).map(e => e.className)`), ['block-steps', 'block-reco', 'block-warning', 'block-text', 'block-text']);
  check('and says what each came from', await ev(`[...document.querySelectorAll('#preview .because')].map(e => e.textContent)`), ['Because you chose Conflict', 'Because you chose Senior', 'Because you chose 2 minutes']);

  console.log(INTO_REPO ? '6. create apps/star in THIS repo' : '6. create apps/star (temp copy)');
  await click('.checklist .actions button', 'Create the app folder'); await sleep(1000);
  check('the folder was created', ((await q('#status')) ?? '').startsWith(`Created apps/${ID}/ (4 files).`), true);
  const dir = join(work, 'apps', ID);
  check('with the four files', readdirSync(dir).sort(), ['app.js', 'config.json', 'index.html', 'matrix.json']);
  check('config.json is what the admin built', JSON.parse(readFileSync(join(dir, 'config.json'), 'utf8')), EXPECTED.config);
  check('matrix.json is what the admin built', JSON.parse(readFileSync(join(dir, 'matrix.json'), 'utf8')), EXPECTED.matrix);
  const { spawnSync } = await import('node:child_process');
  check('npm run validate passes on the result', spawnSync('node', ['scripts/validate-config.js'], { cwd: work, encoding: 'utf8' }).status, 0);
  console.log('7. open the generated app');
  await go(`http://localhost:${port}/apps/${ID}/`); await waitFor('document.querySelector("form")');
  check('it asks three questions in the chosen style, with no search to run', [await ev(`document.querySelectorAll('.form .field').length`), await ev(`document.documentElement.dataset.style`)], [3, 'fieldguide']);
  await ev(`(() => { const r = document.querySelectorAll('.choice input'); r[0].click(); r[5].click(); r[8].click(); document.querySelector('form').requestSubmit(); })()`);
  await waitFor('document.querySelector(".response")');
  check('it answers from the matrix file', await q('.block-reco h3'), 'Show how you moved other people');
  if (INTO_REPO && !failures()) console.log(`\nCreated apps/${ID}/ and listed it in apps/index.json.`);
} catch (err) {
  console.error('FAILED', err instanceof Error ? err.message : err);
  crashed = true;
} finally {
  b?.close();
  server.kill();
  if (!INTO_REPO) rmSync(work, { recursive: true, force: true });
}
console.log(crashed || failures() ? `${failures()} FAILED${crashed ? ' (and the script stopped early)' : ''}` : 'ALL CHECKS PASSED', '| page errors:', b?.errors.length ? b.errors.join(' ') : 'none');
process.exitCode = crashed || failures() ? 1 : 0;
