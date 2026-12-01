// @ts-check
// The other two tabs: every combination of answers (what a visitor with those answers would get), and the tables of words.
import { h } from '../../core/dom.js';
import { allCombinations, applying, choiceQuestions } from './model.js';

/** @param {ReturnType<typeof import('./store.js').createStore>} store */
export function combinationsView(store) {
  const root = h('div', { class: 'stack' });
  let onlyMissing = false;
  function draw() {
    const { questions, matrix } = store.get();
    const cq = choiceQuestions(questions);
    const { total, rows } = allCombinations(questions);
    const shown = rows.map((r) => {
      const hits = applying(matrix, r.answers);
      return { ...r, hits, own: hits.some((i) => Object.keys(matrix.entries[i].match).length > 0) };
    }).filter((r) => !onlyMissing || !r.own);
    root.replaceChildren(
      h('p', { class: 'sub' }, `Every combination of answers a visitor can give to the choice questions: ${cq.map((q) => `${q.options?.length ?? 0} ${q.label.toLowerCase()}`).join(' × ')} = ${total}. Click a row to try it on the right.`),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: onlyMissing, onchange: (/** @type {any} */ e) => { onlyMissing = e.target.checked; draw(); } }), h('span', {}, 'Only combinations with no reply of their own')),
      h('table', { class: 'grid-table' },
        h('thead', {}, h('tr', {}, ...cq.map((q) => h('th', {}, q.label)), h('th', {}, 'Replies that apply'))),
        h('tbody', {}, shown.map((r) => h('tr', { class: 'clickable', tabindex: '0', onclick: () => store.set({ ...store.get(), answers: { ...store.get().answers, ...r.answers } }, 'text') },
          ...cq.map((q) => h('td', {}, [].concat(r.answers[q.id]).join(', '))),
          h('td', { class: r.own ? '' : 'gap' }, r.hits.length ? r.hits.map((i) => `#${i + 1}`).join(' ') : 'none', r.own ? '' : '  (nothing specific)')))),
      ),
      shown.length === 0 ? h('p', { class: 'hint' }, 'Every combination has a response of its own.') : null);
  }
  store.subscribe((_s, kind) => { if (kind === 'structure') draw(); });
  draw();
  return root;
}

/** @param {ReturnType<typeof import('./store.js').createStore>} store */
export function wordsView(store) {
  const root = h('div', { class: 'stack' });
  /** @param {(m: any) => void} fn @param {boolean} [redraw] */
  const edit = (fn, redraw = true) => {
    const s = store.get();
    const matrix = structuredClone(s.matrix);
    fn(matrix);
    store.set({ ...s, matrix }, redraw ? 'structure' : 'text');
  };
  const optionsOf = (/** @type {any} */ q) => (q?.options ?? []).map((/** @type {any} */ o) => o.label);
  function draw() {
    const { questions, matrix } = store.get();
    const cq = choiceQuestions(questions);
    const cards = Object.entries(matrix.words ?? {}).map(([name, w]) => {
      const [rowQ, colQ] = w.by.map((/** @type {string} */ id) => questions.find((q) => q.id === id));
      const pick = (/** @type {number} */ at, /** @type {string} */ label) => {
        const select = /** @type {HTMLSelectElement} */ (h('select', { 'aria-label': label }, cq.map((q) => h('option', { value: q.id, selected: q.id === w.by[at] }, q.label))));
        select.addEventListener('change', () => edit((m) => { m.words[name].by[at] = select.value; m.words[name].table = {}; }));
        return h('label', { class: 'inline' }, label, select);
      };
      const cellFor = (/** @type {string} */ r, /** @type {string} */ c) => {
        const area = /** @type {HTMLTextAreaElement} */ (h('textarea', { rows: 3, 'aria-label': `${name} for ${r} and ${c}` }, (w.table?.[r]?.[c] ?? []).join(', ')));
        area.addEventListener('input', () => edit((m) => { (m.words[name].table[r] ??= {})[c] = area.value.split(',').map((x) => x.trim()).filter(Boolean); }, false));
        return h('td', {}, area);
      };
      return h('section', { class: 'panel step-panel', 'data-word': name },
        h('h3', {}, `{{${name}}}`),
        h('p', { class: 'sub' }, `Put {{${name}}} in any reply. Each cell lists words, separated by commas. One is chosen each time a visitor asks, and the link remembers which, so it reads the same when opened again.`),
        h('div', { class: 'opt-row' }, pick(0, 'Rows depend on '), pick(1, 'Columns depend on ')),
        h('table', { class: 'grid-table words' },
          h('thead', {}, h('tr', {}, h('th', {}, `${rowQ?.label ?? ''} ↓   ${colQ?.label ?? ''} →`), ...optionsOf(colQ).map((c) => h('th', {}, c)))),
          h('tbody', {}, optionsOf(rowQ).map((r) => h('tr', {}, h('th', {}, r), ...optionsOf(colQ).map((c) => cellFor(r, c)))))),
        h('div', { class: 'field' }, h('label', {}, 'When a combination has no words, use'),
          h('input', { type: 'text', value: (w.fallback ?? []).join(', '), oninput: (/** @type {any} */ e) => edit((m) => { m.words[name].fallback = e.target.value.split(',').map((x) => x.trim()).filter(Boolean); }, false) })),
        h('p', { class: 'hint' }, 'A question that lets visitors pick several answers uses the first one picked.'));
    });
    root.replaceChildren(h('p', { class: 'sub' }, 'Swap in different words depending on the answers, for example a verb that suits the role, so one reply reads differently for each person without a reply for every combination.'),
      ...cards,
      h('button', { type: 'button', class: 'secondary', onclick: () => edit((m) => { (m.words ??= {})[`word${Object.keys(m.words).length + 1}`] = { by: [cq[0].id, cq[1].id], table: {}, fallback: [] }; }) }, '+ Add a word swap'));
  }
  store.subscribe((_s, kind) => { if (kind === 'structure') draw(); });
  draw();
  return root;
}
