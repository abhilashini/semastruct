// @ts-check
// The All combinations tab: every combination of answers and the replies that apply to it. Click a row to use those
// answers in the examples.
import { h } from '../../dom.js';
import { allCombinations, applying } from '../coverage.js';
import { choiceQuestions } from '../replies.js';
/**
 * @param {ReturnType<typeof import('../state.js').createState>} state
 * @param {{pick: (answers: Record<string, any>) => void}} shared
 */
export function combinationsView(state, shared) {
  const root = h('div', { class: 'stack' });
  let onlyMissing = false;
  function draw() {
    const { config, matrix } = state.get();
    const questions = /** @type {any[]} */ (config.questions ?? []);
    const cq = choiceQuestions(questions);
    const { total, rows } = allCombinations(questions);
    const shown = rows.map((r) => {
      const hits = applying(matrix, r.answers);
      return { ...r, hits, own: hits.some((i) => Object.keys(matrix.entries[i].match).length > 0) };
    }).filter((r) => !onlyMissing || !r.own);
    root.replaceChildren(
      h('p', { class: 'sub' }, cq.length ? `Every combination of answers to the choice questions: ${cq.map((q) => `${q.options.length} ${q.label.toLowerCase()}`).join(' × ')} = ${total}. Click a row to use it in the examples.` : 'Add a question with a list of answers to see its combinations.'),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'only-missing', checked: onlyMissing, onchange: (/** @type {any} */ e) => { onlyMissing = e.target.checked; draw(); } }), h('span', {}, 'Only combinations with no reply of their own')),
      rows.length === 0 && total > 0 ? h('p', { class: 'hint' }, `There are ${total} combinations, too many to list.`) : null,
      h('table', { class: 'grid-table' },
        h('thead', {}, h('tr', {}, ...cq.map((q) => h('th', {}, q.label)), h('th', {}, 'Replies that apply'))),
        h('tbody', {}, shown.map((r) => h('tr', { class: 'clickable', tabindex: '0', 'data-combo': r.label, onclick: () => shared.pick(r.answers), onkeydown: (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Enter') shared.pick(r.answers); } },
          ...cq.map((q) => h('td', {}, [].concat(r.answers[q.id]).join(', '))),
          h('td', { class: r.own ? '' : 'gap' }, r.hits.length ? r.hits.map((i) => `#${i + 1}`).join(' ') : 'none', r.own ? '' : '  (nothing specific)'))))),
      rows.length && shown.length === 0 ? h('p', { class: 'hint' }, 'Every combination has a reply of its own.') : null);
  }
  const stop = state.subscribe((_s, kind) => { if (kind === 'structure') draw(); });
  draw();
  return { el: root, stop, redraw: draw };
}
