// Builds the STAR answer coach (a matrix app) from a blank app using only the admin, then generates it.
//   npm run e2e:star                      in a temp copy of the repo; checks the result against the content below
//   npm run e2e:star -- --into-repo       writes apps/star-answer-coach/ into THIS repo (a sample of it lives in test/fixtures/apps/star)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checker, freePort, openBrowser, sleep, startServer, docOf, selOf } from './cdp.mjs';
import { repliesTable } from './replies-table.mjs';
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
// the table holds one thing to show per row, so a reply with two parts is two rows with the same answers
const ROWS = RESPONSES.flatMap((r) => r.blocks.map((block) => ({ when: r.when, block })));
const EXPECTED = {
  config: {
    id: ID, title: 'STAR Answer Coach', description: 'Pick the kind of question and how senior you are, and get a structure for a STAR answer.',
    questions: QUESTIONS.map((q) => ({ id: q.id, type: 'single', label: q.label, required: true, options: q.options.map((o) => (typeof o === 'string' ? { label: o } : { label: o[0], maps_to: Number(o[1]) })) })),
    data_source: { type: 'local_matrix', file: 'matrix.json' },
    results: { layout: 'response', fields: {} },
    theme: { accent: 'blush', voice: 'serif' },
  },
  matrix: { entries: ROWS.map((r) => ({ match: Object.fromEntries(Object.entries(r.when).map(([k, v]) => [k, /^\d+$/.test(v) ? Number(v) : v])), content: [r.block] })) },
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
  const q = (sel) => ev(`${docOf(sel)}.querySelector(${J(selOf(sel))})?.textContent ?? null`);
  const click = (sel, text) => ev(`(() => { const bs = [...${docOf(sel)}.querySelectorAll(${J(selOf(sel))})].filter(b => ${text === undefined ? 'true' : `b.textContent.replace(/^[✓+] ?/, '').trim() === ${J(text)} || b.textContent.trim() === ${J(text)} || b.getAttribute('aria-label') === ${J(text)}`}); if (!bs[0]) throw new Error(${J('nothing to click: ' + sel + ' ' + text)}); bs[0].click(); })()`);
  const set = (sel, value, event = 'input') => ev(`(() => { const c = ${docOf(sel)}.querySelector(${J(selOf(sel))}); if (!c) throw new Error(${J('no ' + sel)}); if (!c.getClientRects().length) throw new Error(${J(sel + ' cannot be seen, so a person could not use it')}); c.value = ${J(value)}; c.dispatchEvent(new Event(${J(event)}, { bubbles: true })); })()`);
  const control = (scope, text, nth = 0) => `(() => { const ls = [...document.querySelectorAll(${J(scope + ' label')})].filter(l => l.textContent.trim() === ${J(text)}); const l = ls[${nth}]; if (!l) throw new Error(${J('no label ' + text + ' in ' + scope)}); return l.htmlFor ? document.getElementById(l.htmlFor) : l.querySelector('input'); })()`;
  const fill = (scope, text, value, nth = 0, event = 'input') => ev(`(() => { const c = ${control(scope, text, nth)}; c.value = ${J(value)}; c.dispatchEvent(new Event(${J(event)}, { bubbles: true })); })()`);
  const step = async (id) => { await click(`[data-step-id=${id}]`); await settle(); };
  const draftAll = () => ev('JSON.parse(localStorage["semastruct.draft"])');
  await go(`http://localhost:${port}/core/admin/#edit`);
  await waitFor('PV().querySelector("form")');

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

  console.log('3. the replies, in the table');
  await step('notes');
  const table = repliesTable({ ev, settle });
  for (const { when, block } of ROWS) {
    const kind = { text: 'text', warning: 'warning', steps: 'steps', recommendation: 'recommendation' }[block.type];
    await table.add({ when, kind, title: block.title, text: block.type === 'steps' ? block.items.join('\n') : block.type === 'recommendation' ? block.description : block.text });
  }
  await settle();
  check('the replies are as written', (await draftAll()).matrix, EXPECTED.matrix);
  check('every combination of answers has a reply of its own', (await q('[data-coverage]')).includes('30 have a reply'), true);

  console.log('4. the look');
  await step('look');
  await click('[data-key="preset:quiet-notebook"]'); await settle();
  await click('[data-key="accent:blush"]'); await settle();
  const built = (await draftAll()).config;
  check('the app is as written', built, EXPECTED.config);

  console.log('5. what a visitor sees');
  await ev(`(() => { const r = PV().querySelectorAll('.choice input'); r[1].click(); r[7].click(); r[9].click(); PV().querySelector('form').requestSubmit(); })()`);
  await waitFor('PV().querySelector(".response")');
  check('a conflict answer gets the steps, its advice, the warning, the level and the length', await ev(`[...PV().querySelectorAll('.response > *')].filter(e => !e.classList.contains('because')).map(e => e.className)`), ['block-steps', 'block-reco', 'block-warning', 'block-text', 'block-text']);
  check('and no longer repeats what was chosen next to each part', await ev(`PV().querySelectorAll('.because').length`), 0);

  console.log(INTO_REPO ? `6. create apps/${ID} in THIS repo` : `6. create apps/${ID} (temp copy)`);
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
  check('it asks three questions in the chosen style, with no search to run', [await ev(`document.querySelectorAll('.form .field').length`), await ev(`document.documentElement.dataset.voice`)], [3, 'serif']);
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
