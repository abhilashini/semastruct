// @ts-check
// The Responses tab: one row per response, one column per question, and a cell says which answers it applies to.
// A response can apply to many combinations at once, so a few rows cover them all.
import { h } from '../../core/dom.js';
import { get, names } from '../../core/registry.js';
import { answerOf } from '../../core/questions/shared.js';
import { choiceQuestions, coverageOf, exampleAnswers, fillText, unknownTokens } from './model.js';

/** @param {ReturnType<typeof import('./store.js').createStore>} store */
export function responsesView(store) {
  const root = h('div', { class: 'stack' });
  /** @type {{entry: number, qid: string} | null} the cell being edited */
  let cell = null;
  /** @type {number | null} the response whose content is open */
  let open = 0;
  /** @type {HTMLTextAreaElement | null} where a token chip inserts */
  let lastText = null;
  /** Change the matrix. Structure changes redraw this view; typing does not. @param {(m: any) => void} fn @param {boolean} [redraw] */
  const edit = (fn, redraw = true) => {
    const s = store.get();
    const matrix = structuredClone(s.matrix);
    fn(matrix);
    store.set({ ...s, matrix }, redraw ? 'structure' : 'text');
  };
  const summary = (/** @type {any} */ e) => {
    const first = e.content[0] ?? {};
    const raw = Array.isArray(first.text) ? first.text[0] : first.text;
    const text = String(raw ?? first.title ?? (first.items ?? []).join(' ') ?? '').replace(/\s+/g, ' ');
    return `${first.heading ? `${first.heading}: ` : ''}${text.slice(0, 54)}${text.length > 54 ? '…' : ''}${e.content.length > 1 ? `  (+${e.content.length - 1} more)` : ''}${Array.isArray(first.text) && first.text.length > 1 ? `  (${first.text.length} ways)` : ''}`;
  };
  function draw() {
    const { questions, matrix } = store.get();
    const cq = choiceQuestions(questions);
    const rows = matrix.entries.flatMap((/** @type {any} */ e, /** @type {number} */ i) => {
      const cells = cq.map((q) => {
        const cond = e.match[q.id];
        const list = cond === undefined ? [] : Array.isArray(cond) ? cond : [cond];
        const editing = cell?.entry === i && cell.qid === q.id;
        return h('td', { class: `cell${editing ? ' editing' : ''}`, 'data-cell': `${i}.${q.id}` },
          h('button', { type: 'button', class: `cellbtn${list.length ? '' : ' any'}`, 'aria-label': `${q.label} for response ${i + 1}`, onclick: () => { cell = editing ? null : { entry: i, qid: q.id }; draw(); } },
            list.length ? list.join(', ') : 'any'));
      });
      const main = h('tr', { class: open === i ? 'open' : '' },
        h('td', { class: 'num' }, String(i + 1)), ...cells,
        h('td', {}, h('button', { type: 'button', class: 'cellbtn', onclick: () => { open = open === i ? null : i; draw(); } }, summary(e))),
        h('td', { class: 'acts' },
          h('button', { type: 'button', class: 'mini', disabled: i === 0, 'aria-label': `Move response ${i + 1} up`, onclick: () => { cell = null; edit((m) => { const [x] = m.entries.splice(i, 1); m.entries.splice(i - 1, 0, x); }); } }, 'Up'),
          h('button', { type: 'button', class: 'mini', disabled: i === matrix.entries.length - 1, 'aria-label': `Move response ${i + 1} down`, onclick: () => { cell = null; edit((m) => { const [x] = m.entries.splice(i, 1); m.entries.splice(i + 1, 0, x); }); } }, 'Down'),
          h('button', { type: 'button', class: 'mini danger', 'aria-label': `Remove response ${i + 1}`, onclick: () => { cell = null; open = null; edit((m) => m.entries.splice(i, 1)); } }, 'Remove')));
      if (cell?.entry !== i) return [main];
      const q = questions.find((x) => x.id === cell?.qid);
      const chosen = new Set((Array.isArray(e.match[cell.qid]) ? e.match[cell.qid] : e.match[cell.qid] === undefined ? [] : [e.match[cell.qid]]).map(String));
      const toggle = (/** @type {string} */ v) => edit((m) => {
        const now = (Array.isArray(m.entries[i].match[q.id]) ? m.entries[i].match[q.id] : m.entries[i].match[q.id] === undefined ? [] : [m.entries[i].match[q.id]]).map(String);
        const next = now.includes(v) ? now.filter((x) => x !== v) : [...now, v];
        if (next.length === 0) delete m.entries[i].match[q.id];
        else m.entries[i].match[q.id] = next.length === 1 ? next[0] : q.options.map(answerOf).map(String).filter((a) => next.includes(a));
      });
      const picker = h('tr', { class: 'picker' }, h('td', { colspan: String(cq.length + 3) },
        h('span', { class: 'fine' }, `${q.label}: this response applies when the answer is `),
        h('button', { type: 'button', class: `chip${chosen.size === 0 ? ' on' : ''}`, onclick: () => edit((m) => delete m.entries[i].match[q.id]) }, 'any'),
        ...(q.options ?? []).map((o) => h('button', { type: 'button', class: `chip${chosen.has(String(answerOf(o))) ? ' on' : ''}`, 'aria-pressed': String(chosen.has(String(answerOf(o)))), onclick: () => toggle(String(answerOf(o))) }, o.label))));
      return [main, picker];
    });
    const cov = coverageOf(matrix, questions);
    const table = h('table', { class: 'grid-table' },
      h('thead', {}, h('tr', {}, h('th', {}, '#'), ...cq.map((q) => h('th', {}, q.label)), h('th', {}, 'Then show'), h('th', {}, ''))),
      h('tbody', {}, rows));
    root.replaceChildren(
      h('p', { class: 'sub' }, 'Each row says: when a visitor gives these answers, show this reply. "any" means whatever they chose. If several rows fit, they get all of them, in this order.'),
      h('div', { class: 'note', 'data-coverage': '' }, h('b', {}, `${cov.total} answer combinations. `), `${cov.covered} have a reply of their own${cov.missing.length ? `. Missing: ${cov.missing.slice(0, 3).join('; ')}${cov.missing.length > 3 ? `; and ${cov.missing.length - 3} more` : ''}` : '.'}`),
      table,
      h('button', { type: 'button', class: 'secondary', onclick: () => { open = matrix.entries.length; edit((m) => m.entries.push({ match: {}, content: [{ type: 'text', heading: '', text: '' }] })); } }, '+ Add a reply'),
      open !== null && matrix.entries[open] ? editor(open) : null);
  }
  /** The content of one response: its blocks, and the answers and words that can go in them. @param {number} i */
  function editor(i) {
    const { questions, matrix, answers, seed } = store.get();
    const e = matrix.entries[i];
    const tokens = [...questions.filter((q) => q.type !== undefined).map((q) => ({ id: q.id, name: q.label })), ...Object.keys(matrix.words ?? {}).map((w) => ({ id: w, name: `Word: ${w}` }))];
    const bad = unknownTokens({ entries: [e], words: matrix.words }, questions);
    const sample = exampleAnswers(matrix, questions, i, answers);
    /** The text of one block as a list of ways to say it. @param {any} b */
    const ways = (b) => (Array.isArray(b.text) ? b.text : [String(b.text ?? '')]);
    /** Store a list of ways: one way is plain text, several are a list. @param {string[]} list */
    const keep = (list) => (list.length === 1 ? list[0] : list);
    const blocks = e.content.map((/** @type {any} */ b, /** @type {number} */ j) => {
      const kind = get('block', b.type);
      const field = (/** @type {any} */ f) => {
        const area = /** @type {HTMLTextAreaElement | HTMLInputElement} */ (f.kind === 'text' ? h('input', { type: 'text', value: String(b[f.key] ?? '') }) : h('textarea', { rows: f.kind === 'lines' ? 4 : 3 }, f.kind === 'lines' ? (b[f.key] ?? []).join('\n') : String(b[f.key] ?? '')));
        area.addEventListener('focus', () => { lastText = /** @type {any} */ (area); });
        area.addEventListener('input', () => edit((m) => { m.entries[i].content[j][f.key] = f.kind === 'lines' ? area.value.split('\n').filter((/** @type {string} */ x) => x.trim()) : area.value; }, false));
        return h('div', { class: 'field' }, h('label', {}, `${kind.editor.name}: ${f.label}`), area);
      };
      /** The text of a text block: one or more ways to say it, each with how it reads for the example. */
      const textWays = () => {
        const list = ways(b);
        return h('div', { class: 'ways' }, list.map((t, k) => {
          const area = /** @type {HTMLTextAreaElement} */ (h('textarea', { rows: 3, 'aria-label': `Way ${k + 1} of saying it` }, t));
          const reads = h('p', { class: 'reads' });
          const show = () => { reads.textContent = `Reads: ${fillText(area.value, store.get().matrix, sample.answers, store.get().seed)}`; };
          show();
          area.addEventListener('focus', () => { lastText = area; });
          area.addEventListener('input', () => { edit((m) => { const cur = ways(m.entries[i].content[j]); cur[k] = area.value; m.entries[i].content[j].text = keep(cur); }, false); show(); });
          return h('div', { class: 'way' }, list.length > 1 ? h('div', { class: 'qhead' }, h('strong', {}, `Way ${k + 1}`), h('button', { type: 'button', class: 'mini danger', onclick: () => edit((m) => { const cur = ways(m.entries[i].content[j]); cur.splice(k, 1); m.entries[i].content[j].text = keep(cur); }) }, 'Remove')) : null, area, reads);
        }),
        h('button', { type: 'button', class: 'mini', onclick: () => edit((m) => { m.entries[i].content[j].text = [...ways(m.entries[i].content[j]), '']; }) }, '+ Add another way to say this'),
        list.length > 1 ? h('p', { class: 'fine' }, 'One of these is chosen each time a visitor asks.') : null);
      };
      const heading = b.type === 'text' ? h('div', { class: 'field' }, h('label', {}, 'Heading (optional)'), h('input', { type: 'text', value: String(b.heading ?? ''), oninput: (/** @type {any} */ ev) => edit((m) => { m.entries[i].content[j].heading = ev.target.value; }, false) })) : null;
      return h('div', { class: 'block' },
        h('div', { class: 'qhead' }, h('strong', {}, kind?.editor.name ?? b.type),
          h('button', { type: 'button', class: 'mini danger', disabled: e.content.length <= 1, onclick: () => edit((m) => m.entries[i].content.splice(j, 1)) }, 'Remove')),
        heading, b.type === 'text' ? textWays() : (kind?.editor.fields ?? []).map(field));
    });
    return h('section', { class: 'panel step-panel' }, h('h3', {}, `Reply ${i + 1}`),
      h('p', { class: 'fine' }, sample.label ? `The examples use ${sample.label}, because this reply applies to those answers. Each example shows how the text reads once the answers and words are filled in.` : 'The examples below use the answers on the right.'),
      h('div', { class: 'fine' }, 'Put an answer or a word into the text, where the cursor is:'),
      h('div', { class: 'chips' }, tokens.map((t) => h('button', { type: 'button', class: 'chip', title: `{{${t.id}}}`, onclick: () => {
        if (!lastText) return;
        const at = lastText.selectionStart ?? lastText.value.length;
        lastText.value = `${lastText.value.slice(0, at)}{{${t.id}}}${lastText.value.slice(lastText.selectionEnd ?? at)}`;
        lastText.dispatchEvent(new Event('input', { bubbles: true }));
        lastText.focus();
      } }, t.name))),
      bad.length ? h('p', { class: 'flag' }, `${bad.map((t) => `{{${t}}}`).join(', ')} ${bad.length === 1 ? 'is' : 'are'} not a question or a word, so it would show as nothing.`) : null,
      ...blocks,
      h('div', { class: 'chips' }, names('block').map((t) => h('button', { type: 'button', class: 'mini', onclick: () => edit((m) => m.entries[i].content.push(t === 'text' ? { type: 'text', heading: '', text: '' } : { type: t, ...Object.fromEntries(get('block', t).editor.fields.map((/** @type {any} */ f) => [f.key, f.kind === 'lines' ? [''] : ''])) })) }, `+ ${get('block', t).editor.name}`))));
  }
  store.subscribe((_s, kind) => { if (kind === 'structure') draw(); else { /* typing: the coverage line is the only thing that can change */ } });
  draw();
  return root;
}
