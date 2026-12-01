// @ts-check
// The Word swaps tab: tables of words, picked by the answers, that a reply can use as {{name}}.
import { h } from '../../dom.js';
import { choiceQuestions } from '../replies.js';
/** @param {ReturnType<typeof import('../state.js').createState>} state */
export function wordsView(state) {
  const root = h('div', { class: 'stack' });
  /** @param {(m: any) => void} fn @param {boolean} [redraw] */
  const edit = (fn, redraw = true) => {
    const matrix = structuredClone(state.get().matrix ?? { entries: [] });
    fn(matrix);
    state.update((s) => ({ ...s, matrix }), redraw ? 'structure' : 'text');
  };
  const list = (/** @type {string} */ v) => v.split(',').map((x) => x.trim()).filter(Boolean);
  const optionsOf = (/** @type {any} */ q) => (q?.options ?? []).map((/** @type {any} */ o) => o.label);
  function draw() {
    const { config, matrix } = state.get();
    const questions = /** @type {any[]} */ (config.questions ?? []);
    const cq = choiceQuestions(questions);
    const cards = Object.entries(matrix.words ?? {}).map(([name, w]) => {
      const [rowQ, colQ] = (w.by ?? []).map((/** @type {string} */ id) => questions.find((q) => q.id === id));
      const pick = (/** @type {number} */ at, /** @type {string} */ label) => {
        const select = /** @type {HTMLSelectElement} */ (h('select', { 'aria-label': `${name}: ${label}` }, cq.map((q) => h('option', { value: q.id, selected: q.id === w.by[at] }, q.label))));
        select.addEventListener('change', () => edit((m) => { m.words[name].by[at] = select.value; m.words[name].table = {}; }));
        return h('label', { class: 'inline' }, label, select);
      };
      const cellFor = (/** @type {string} */ r, /** @type {string} */ c) => {
        const area = /** @type {HTMLTextAreaElement} */ (h('textarea', { rows: 3, 'aria-label': `${name} for ${r} and ${c}` }, (w.table?.[r]?.[c] ?? []).join(', ')));
        area.addEventListener('input', () => edit((m) => { ((m.words[name].table ??= {})[r] ??= {})[c] = list(area.value); }, false));
        return h('td', {}, area);
      };
      return h('section', { class: 'panel step-panel', 'data-word': name },
        h('div', { class: 'qhead' }, h('h3', {}, `{{${name}}}`), h('button', { type: 'button', class: 'mini danger', 'aria-label': `Remove the word swap ${name}`, onclick: () => edit((m) => { delete m.words[name]; if (!Object.keys(m.words).length) delete m.words; }) }, 'Remove')),
        h('p', { class: 'sub' }, `Put {{${name}}} in any reply. Each cell lists words, separated by commas. One is chosen each time a visitor asks, and the link remembers which.`),
        h('div', { class: 'opt-row' }, pick(0, 'Rows depend on '), colQ || w.by?.length > 1 ? pick(1, 'Columns depend on ') : null),
        h('table', { class: 'grid-table words' },
          h('thead', {}, h('tr', {}, h('th', {}, `${rowQ?.label ?? ''} ↓   ${colQ?.label ?? ''} →`), ...optionsOf(colQ).map((c) => h('th', {}, c)))),
          h('tbody', {}, optionsOf(rowQ).map((r) => h('tr', {}, h('th', {}, r), ...optionsOf(colQ).map((c) => cellFor(r, c)))))),
        h('div', { class: 'field' }, h('label', {}, `When a combination has no words, use`),
          h('input', { type: 'text', value: (w.fallback ?? []).join(', '), 'aria-label': `${name}: words to use when a cell is empty`, oninput: (/** @type {any} */ e) => edit((m) => { m.words[name].fallback = list(e.target.value); }, false) })),
        h('p', { class: 'hint' }, 'A question that lets visitors pick several answers uses the first one picked.'));
    });
    root.replaceChildren(
      h('p', { class: 'sub' }, 'Swap in different words depending on the answers, for example a verb that suits the role. One reply then reads differently for each person.'),
      ...cards,
      cq.length >= 2
        ? h('button', { type: 'button', class: 'secondary', id: 'add-word', onclick: () => edit((m) => { (m.words ??= {})[`word${Object.keys(m.words).length + 1}`] = { by: [cq[0].id, cq[1].id], table: {}, fallback: [] }; }) }, '+ Add a word swap')
        : h('p', { class: 'hint' }, 'A word swap needs two questions that have a list of answers.'));
  }
  const stop = state.subscribe((_s, kind) => { if (kind === 'structure') draw(); });
  draw();
  return { el: root, stop, redraw: draw };
}
