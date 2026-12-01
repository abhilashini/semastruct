// @ts-check
// The Replies tab: one row per reply, one column per question, and a cell says which answers it applies to.
// A reply can apply to many combinations at once, so a few rows can cover them all.
import { h } from '../../dom.js';
import { get, names } from '../../registry.js';
import { answerOf } from '../../questions/shared.js';
import { coverage } from '../coverage.js';
import { blankBlock, choiceQuestions, exampleFor, fillText, keepWays, summary, waysOf } from '../replies.js';
/** @typedef {ReturnType<typeof import('../state.js').createState>} State */
/** Names used in text that are neither a question nor a word. @param {any} entry @param {any} matrix @param {any[]} questions */
function unknownNames(entry, matrix, questions) {
  const known = new Set([...questions.map((q) => q.id), ...Object.keys(matrix.words ?? {})]);
  const found = new Set();
  const look = (/** @type {any} */ v) => {
    if (typeof v === 'string') { for (const m of v.matchAll(/\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g)) if (!known.has(m[1])) found.add(m[1]); }
    else if (Array.isArray(v)) v.forEach(look);
  };
  for (const b of entry.content ?? []) for (const [k, v] of Object.entries(b)) if (k !== 'type') (Array.isArray(v) ? v : [v]).forEach(look);
  return [...found];
}
/**
 * @param {State} state
 * @param {{example: () => {answers: Record<string, any>, seed: string}, reroll: () => void, base: () => Record<string, any>}} shared what the tabs share: the example answers and wording
 */
export function repliesView(state, shared) {
  const root = h('div', { class: 'stack' });
  /** @type {{entry: number, qid: string} | null} */
  let cell = null;
  /** @type {number | null} the reply whose content is open */
  let open = 0;
  /** @type {HTMLTextAreaElement | HTMLInputElement | null} where an answer or word chip inserts */
  let lastText = null;
  const questions = () => /** @type {any[]} */ (state.get().config.questions ?? []);
  /** Change the matrix. Structure changes redraw this view; typing does not. @param {(m: any) => void} fn @param {boolean} [redraw] */
  const edit = (fn, redraw = true) => {
    const matrix = structuredClone(state.get().matrix ?? { entries: [] });
    fn(matrix);
    state.update((s) => ({ ...s, matrix }), redraw ? 'structure' : 'text');
  };
  /** @param {any} v */
  const asList = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]).map(String);
  function draw() {
    const matrix = state.get().matrix;
    const qs = questions();
    const cq = choiceQuestions(qs);
    if (open !== null && !matrix.entries[open]) open = matrix.entries.length ? 0 : null; // a pasted matrix can have fewer replies
    if (cell && !matrix.entries[cell.entry]) cell = null;
    const rows = matrix.entries.flatMap((/** @type {any} */ e, /** @type {number} */ i) => {
      const cells = cq.map((q) => {
        const list = asList(e.match[q.id]);
        const editing = cell?.entry === i && cell.qid === q.id;
        return h('td', { class: `cell${editing ? ' editing' : ''}`, 'data-cell': `${i}.${q.id}` },
          h('button', { type: 'button', class: `cellbtn${list.length ? '' : ' any'}`, 'aria-label': `${q.label} for reply ${i + 1}`, onclick: () => { cell = editing ? null : { entry: i, qid: q.id }; draw(); } }, list.length ? list.join(', ') : 'any'));
      });
      const move = (/** @type {number} */ to) => { cell = null; edit((m) => { const [x] = m.entries.splice(i, 1); m.entries.splice(to, 0, x); }); };
      const main = h('tr', { class: open === i ? 'open' : '', 'data-reply': String(i) },
        h('td', { class: 'num' }, String(i + 1)), ...cells,
        h('td', {}, h('button', { type: 'button', class: 'cellbtn', 'data-open': String(i), onclick: () => { open = open === i ? null : i; draw(); } }, summary(e))),
        h('td', { class: 'acts' },
          h('button', { type: 'button', class: 'mini', disabled: i === 0, 'aria-label': `Move reply ${i + 1} up`, onclick: () => move(i - 1) }, 'Up'),
          h('button', { type: 'button', class: 'mini', disabled: i === matrix.entries.length - 1, 'aria-label': `Move reply ${i + 1} down`, onclick: () => move(i + 1) }, 'Down'),
          h('button', { type: 'button', class: 'mini danger', 'aria-label': `Remove reply ${i + 1}`, onclick: () => { cell = null; open = null; edit((m) => m.entries.splice(i, 1)); } }, 'Remove')));
      if (cell?.entry !== i) return [main];
      const q = qs.find((x) => x.id === cell?.qid);
      const chosen = new Set(asList(e.match[cell.qid]));
      const toggle = (/** @type {string} */ v) => edit((m) => {
        const now = asList(m.entries[i].match[q.id]);
        const next = now.includes(v) ? now.filter((x) => x !== v) : [...now, v];
        if (!next.length) delete m.entries[i].match[q.id];
        else { const values = q.options.map(answerOf).filter((/** @type {any} */ a) => next.includes(String(a))); m.entries[i].match[q.id] = values.length === 1 ? values[0] : values; }
      });
      return [main, h('tr', { class: 'picker' }, h('td', { colspan: String(cq.length + 3) },
        h('span', { class: 'fine' }, `${q.label}: this reply applies when the answer is `),
        h('button', { type: 'button', class: `chip${chosen.size === 0 ? ' on' : ''}`, 'data-value': '', onclick: () => edit((m) => delete m.entries[i].match[q.id]) }, 'any'),
        ...q.options.map((/** @type {any} */ o) => h('button', { type: 'button', class: `chip${chosen.has(String(answerOf(o))) ? ' on' : ''}`, 'data-value': String(answerOf(o)), 'aria-pressed': String(chosen.has(String(answerOf(o)))), onclick: () => toggle(String(answerOf(o))) }, o.label))))];
    });
    const cov = coverage(matrix, qs);
    root.replaceChildren(
      h('p', { class: 'sub' }, 'Each row says: when a visitor gives these answers, show this reply. "any" means whatever they chose. If several rows fit, they get all of them, in this order.'),
      cov.applicable
        ? h('div', { class: 'note', 'data-coverage': '' }, h('b', {}, `${cov.total} answer combinations. `), `${cov.covered} have a reply of their own.`, cov.missing.length ? h('span', { class: 'gap' }, ` Missing: ${cov.missing.slice(0, 3).join('; ')}${cov.missing.length > 3 ? `; and ${cov.missing.length - 3} more` : ''}.`) : null)
        : h('p', { class: 'hint', 'data-coverage': '' }, cov.reason),
      h('table', { class: 'grid-table' },
        h('thead', {}, h('tr', {}, h('th', {}, '#'), ...cq.map((q) => h('th', {}, q.label)), h('th', {}, 'Then show'), h('th', {}, ''))),
        h('tbody', {}, rows)),
      h('button', { type: 'button', class: 'secondary', id: 'add-reply', onclick: () => { cell = null; open = matrix.entries.length; edit((m) => m.entries.push({ match: {}, content: [{ type: 'text', text: '' }] })); } }, '+ Add a reply'),
      open !== null && matrix.entries[open] ? editor(open) : null);
  }
  /** The content of one reply: its blocks, and the answers and words that can go in them. @param {number} i */
  function editor(i) {
    const matrix = state.get().matrix;
    const qs = questions();
    const e = matrix.entries[i];
    const sample = exampleFor(matrix, qs, i, shared.base());
    const seed = shared.example().seed;
    const tokens = [...qs.filter((q) => q.type !== undefined).map((q) => ({ id: q.id, name: q.label })), ...Object.keys(matrix.words ?? {}).map((w) => ({ id: w, name: `Word: ${w}` }))];
    const bad = unknownNames(e, matrix, qs);
    const blocks = e.content.map((/** @type {any} */ b, /** @type {number} */ j) => {
      const kind = get('block', b.type);
      const fields = (kind?.editor.fields ?? []).map((/** @type {any} */ f) => {
        if (f.kind === 'ways') {
          const list = waysOf(b);
          return h('div', { class: 'ways' }, list.map((t, k) => {
            const area = /** @type {HTMLTextAreaElement} */ (h('textarea', { rows: 3, 'data-way': `${i}.${j}.${k}`, 'aria-label': `${kind.editor.name}: way ${k + 1} of saying it` }, t));
            const reads = h('p', { class: 'reads' });
            const show = () => { reads.textContent = `Reads: ${fillText(area.value, state.get().matrix, sample.answers, seed)}`; };
            show();
            area.addEventListener('focus', () => { lastText = area; });
            area.addEventListener('input', () => { edit((m) => { const cur = waysOf(m.entries[i].content[j]); cur[k] = area.value; m.entries[i].content[j].text = keepWays(cur); }, false); show(); });
            return h('div', { class: 'way' },
              list.length > 1 ? h('div', { class: 'qhead' }, h('strong', {}, `Way ${k + 1}`), h('button', { type: 'button', class: 'mini danger', onclick: () => edit((m) => { const cur = waysOf(m.entries[i].content[j]); cur.splice(k, 1); m.entries[i].content[j].text = keepWays(cur); }) }, 'Remove')) : null,
              area, reads);
          }),
          h('button', { type: 'button', class: 'mini', 'data-add-way': `${i}.${j}`, onclick: () => edit((m) => { m.entries[i].content[j].text = [...waysOf(m.entries[i].content[j]), '']; }) }, '+ Add another way to say this'),
          list.length > 1 ? h('p', { class: 'fine' }, 'One of these is chosen each time a visitor asks.') : null);
        }
        const area = /** @type {HTMLTextAreaElement | HTMLInputElement} */ (f.kind === 'text' ? h('input', { type: 'text', value: String(b[f.key] ?? '') }) : h('textarea', { rows: f.kind === 'lines' ? 4 : 3 }, f.kind === 'lines' ? (b[f.key] ?? []).join('\n') : String(b[f.key] ?? '')));
        area.addEventListener('focus', () => { lastText = area; });
        area.addEventListener('input', () => edit((m) => { m.entries[i].content[j][f.key] = f.kind === 'lines' ? area.value.split('\n').filter((/** @type {string} */ x) => x.trim()) : area.value; }, false));
        const id = `f-${i}-${j}-${f.key}`;
        area.id = id;
        return h('div', { class: 'field' }, h('label', { for: id }, f.kind === 'text' && f.optional ? f.label : `${kind.editor.name}: ${f.label}`), area);
      });
      return h('div', { class: 'block', 'data-block': `${i}.${j}` },
        h('div', { class: 'qhead' }, h('strong', {}, kind?.editor.name ?? b.type),
          h('button', { type: 'button', class: 'mini danger', 'aria-label': `Remove content ${j + 1} of reply ${i + 1}`, disabled: e.content.length <= 1, onclick: () => edit((m) => m.entries[i].content.splice(j, 1)) }, 'Remove')),
        ...fields);
    });
    return h('section', { class: 'panel step-panel', 'data-editor': String(i) }, h('h3', {}, `Reply ${i + 1}`),
      h('p', { class: 'fine' }, sample.label ? `The examples use ${sample.label}, because this reply applies to those answers. Each example shows how the text reads once the answers and words are filled in.` : 'Each example shows how the text reads once the answers and words are filled in.'),
      h('button', { type: 'button', class: 'mini', onclick: () => { shared.reroll(); draw(); } }, 'Try another wording'),
      h('div', { class: 'fine' }, 'Put an answer or a word into the text, where the cursor is:'),
      h('div', { class: 'chips' }, tokens.map((t) => h('button', { type: 'button', class: 'chip', title: `{{${t.id}}}`, 'data-token': t.id, onclick: () => {
        if (!lastText) return;
        const at = lastText.selectionStart ?? lastText.value.length;
        lastText.value = `${lastText.value.slice(0, at)}{{${t.id}}}${lastText.value.slice(lastText.selectionEnd ?? at)}`;
        lastText.dispatchEvent(new Event('input', { bubbles: true }));
        lastText.focus();
      } }, t.name))),
      bad.length ? h('p', { class: 'flag' }, `${bad.map((t) => `{{${t}}}`).join(', ')} ${bad.length === 1 ? 'is' : 'are'} not a question or a word, so it would show as nothing.`) : null,
      ...blocks,
      h('div', { class: 'chips' }, names('block').map((t) => h('button', { type: 'button', class: 'mini', 'data-add-block': t, onclick: () => edit((m) => m.entries[i].content.push(blankBlock(t, get('block', t)))) }, `+ ${get('block', t).editor.name}`))));
  }
  const stop = state.subscribe((_s, kind) => { if (kind === 'structure') draw(); });
  draw();
  return { el: root, stop, redraw: draw };
}
