// @ts-check
// The Paste JSON tab: paste a whole matrix, see at once whether it fits, and apply it. Nothing changes until it fits.
import { h } from '../../dom.js';
import { validateMatrix } from '../../matrix.js';
import { coverage } from '../coverage.js';
/** @param {ReturnType<typeof import('../state.js').createState>} state */
export function jsonView(state) {
  const area = /** @type {HTMLTextAreaElement} */ (h('textarea', { id: 'matrix-json', rows: 18, spellcheck: 'false', 'aria-label': 'Matrix JSON' }));
  const result = h('div', { class: 'stack', 'data-json-result': '' });
  const apply = /** @type {HTMLButtonElement} */ (h('button', { type: 'button', class: 'primary', id: 'matrix-use', disabled: true }, 'Use this'));
  /** @type {any} */
  let parsed = null;
  const questions = () => /** @type {any[]} */ (state.get().config.questions ?? []);
  const current = () => JSON.stringify(state.get().matrix ?? { entries: [] }, null, 2);
  function check() {
    parsed = null;
    /** @type {any} */
    let value;
    try { value = JSON.parse(area.value); } catch (err) {
      apply.disabled = true;
      return result.replaceChildren(h('p', { class: 'flag', role: 'alert' }, `This is not valid JSON: ${/** @type {Error} */ (err).message}`));
    }
    const problems = value && !Array.isArray(value) && typeof value === 'object' && !Array.isArray(value.entries) && Array.isArray(value.parts)
      ? ['This is the older "parts" format. It still works in an app, but this editor builds the newer "entries" format.']
      : validateMatrix(value, questions());
    apply.disabled = problems.length > 0;
    if (!problems.length) parsed = value;
    const cov = problems.length ? null : coverage(value, questions());
    result.replaceChildren(problems.length
      ? h('ul', { class: 'issues', role: 'alert' }, problems.slice(0, 8).map((p) => h('li', {}, p)), problems.length > 8 ? h('li', {}, `and ${problems.length - 8} more`) : null)
      : h('div', { class: 'note' }, h('b', {}, 'This fits. '), `${value.entries.length} replies, ${Object.keys(value.words ?? {}).length} word swaps${cov?.applicable ? `, ${cov.covered} of ${cov.total} combinations have a reply of their own` : ''}.`));
  }
  area.value = current();
  area.addEventListener('input', check);
  apply.addEventListener('click', () => { if (parsed) state.update((s) => ({ ...s, matrix: structuredClone(parsed) }), 'structure'); });
  const stop = state.subscribe((_s, kind) => { if (kind === 'structure' && document.activeElement !== area) { area.value = current(); check(); } });
  check();
  const el = h('div', { class: 'stack' },
    h('p', { class: 'sub' }, 'Paste a whole matrix here. It is checked as you type: whether it is valid JSON, whether it fits, and whether the questions, answers and words it names exist. Nothing changes until you press "Use this".'),
    area, result, h('div', { class: 'actions' }, apply, h('button', { type: 'button', class: 'secondary', id: 'matrix-restore', onclick: () => { area.value = current(); check(); } }, 'Start again from the current one')));
  return { el, stop, redraw: () => { area.value = current(); check(); } };
}
