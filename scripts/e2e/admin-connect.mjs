// Checks the Connect view: "create a question from a param", the searchable "maps to" dropdown, and typed checks.
// Makes no real searches and writes nothing.
//   npm run e2e:connect
import { fileURLToPath } from 'node:url';
import { checker, freePort, openBrowser, sleep, startServer } from './cdp.mjs';
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const port = await freePort();
const server = startServer({ cwd: ROOT, port });
const { check, failures } = checker();
let b;
try {
  b = await openBrowser({ width: 1440, height: 900 });
  const { ev, go, waitFor } = b;
  const q = (sel) => ev(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? null`);
  const config = () => ev(`JSON.parse([...document.querySelectorAll('#json-panel textarea')].find(a => document.querySelector('label[for=' + a.id + ']').textContent === 'Whole config (JSON)').value)`);
  const choose = (scope, label, value) => ev(`(() => { const l = [...document.querySelectorAll(${JSON.stringify(scope + ' label')})].find(l => l.textContent === ${JSON.stringify(label)}); const s = document.getElementById(l.htmlFor); s.value = ${JSON.stringify(value)}; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  const typeInto = (sel, text) => ev(`(() => { const i = document.querySelector(${JSON.stringify(sel)}); i.focus(); i.value = ${JSON.stringify(text)}; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const key = (sel, k) => ev(`document.querySelector(${JSON.stringify(sel)}).dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(k)}, bubbles: true }))`);
  const options = () => ev(`[...document.querySelectorAll('.combo-list:not([hidden]) .combo-opt')].map(o => o.querySelector('span').textContent + (o.getAttribute('aria-disabled') === 'true' ? ' (used)' : ''))`);
  await go(`http://localhost:${port}/core/admin/`);
  await waitFor('document.querySelector("#preview form")');
  await choose('[data-section=source]', 'Provider', 'places');
  await sleep(300);
  console.log('create a question from a param');
  check('before: the tag param says it is not connected, and offers to create a question', [await q('#param-tag ~ .param-fill .fill-text'), await q('#param-tag ~ .param-fill button')], ['Not connected yet.', 'Create a question for this']);
  await ev('document.querySelector("#param-tag ~ .param-fill button").click()');
  await sleep(300);
  let c = await config();
  check('a single-choice question "tag" was added, with options from the kit, each mapped', [c.questions.at(-1).id, c.questions.at(-1).type, c.questions.at(-1).options.length > 3, c.questions.at(-1).options[0].maps_to], ['tag', 'single', true, 'leisure=park']);
  check('the param now reads {{tag}}, and says so', [c.data_source.params.tag, await q('#param-tag ~ .param-fill .fill-text'), await ev('document.querySelector("#param-tag ~ .param-fill button").hidden')], ['{{tag}}', 'Filled by the answer to "tag".', true]);
  console.log('searchable "maps to"');
  const row = (n) => `[data-section=questions] .qcard:last-of-type .opt-row:nth-of-type(${n}) .combo input`;
  check('the options use the searchable box', await ev(`document.querySelectorAll('[data-section=questions] .qcard:last-of-type .combo input[role=combobox]').length`), c.questions.at(-1).options.length);
  await typeInto(row(2), 'monu');
  check('typing filters the long list, best match first', (await options())[0], 'Monument');
  await key(row(2), 'ArrowDown'); await key(row(2), 'Enter');
  c = await config();
  check('arrow down and Enter choose it', c.questions.at(-1).options[1].maps_to, 'historic=monument');
  await typeInto(row(3), 'monu');
  check('a value already used by another option is shown but disabled', await options(), ['Monument (used)']);
  await key(row(3), 'ArrowDown'); await key(row(3), 'Enter');
  check('Enter cannot choose it', (await config()).questions.at(-1).options[2].maps_to !== 'historic=monument', true);
  await typeInto(row(3), 'Bad value!'); await key(row(3), 'Enter');
  check('custom text must match the pattern, and says so', [await q('[data-section=questions] .qcard:last-of-type .opt-row:nth-of-type(3) .combo .flag'), (await config()).questions.at(-1).options[2].maps_to !== 'Bad value!'], ['Not a valid tag. It must look like leisure=park.', true]);
  await typeInto(row(3), 'shop=bakery'); await key(row(3), 'Enter');
  check('custom text that fits the pattern is accepted', (await config()).questions.at(-1).options[2].maps_to, 'shop=bakery');
  check('Escape puts back the chosen value', await ev(`(() => { const i = document.querySelector(${JSON.stringify(row(3))}); i.focus(); i.value = 'zz'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return i.value; })()`), 'shop=bakery');
  console.log('a number param checks typed values');
  await choose('[data-section=source]', 'Provider', 'youtube');
  await sleep(300);
  await choose('[data-section=questions]', 'Add a question', 'single');
  await ev(`[...document.querySelectorAll('[data-section=questions] button')].find(b => b.textContent === 'Add').click()`);
  await sleep(200);
  c = await config();
  const id = c.questions.at(-1).id;
  await typeInto('#param-maxResults', `{{${id}}}`);
  await sleep(300);
  const nrow = `[data-section=questions] .qcard:last-of-type .opt-row:nth-of-type(1)`;
  check('a question that feeds a number param gets a plain input with the range as a hint', [await ev(`!document.querySelector(${JSON.stringify(nrow + ' .combo')})`), (await q(nrow + ' .field:nth-of-type(2) .hint')) ?? ''], [true, 'A number from 1 to 12 (default 6).']);
  await typeInto(nrow + ' input[placeholder="same as label"]', '13');
  check('13 is refused with the reason', await q(nrow + ' .flag'), 'maxResults must be at most 12.');
  await typeInto(nrow + ' input[placeholder="same as label"]', '8');
  check('8 is fine', await ev(`document.querySelector(${JSON.stringify(nrow + ' .flag')}).hidden`), true);
} catch (err) {
  console.error('FAILED', err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  b?.close();
  server.kill();
}
console.log(failures() ? `${failures()} FAILED` : 'ALL CHECKS PASSED', '| page errors:', b?.errors.length ? b.errors.join(' ') : 'none');
process.exitCode ||= failures() ? 1 : 0;
