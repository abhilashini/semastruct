// @ts-check
// The JSON tab: paste a whole matrix, see at once whether it fits, and apply it. Nothing is applied until it fits.
import { h } from '../../core/dom.js';
import { checkMatrix } from './model.js';

/** @param {ReturnType<typeof import('./store.js').createStore>} store */
export function jsonView(store) {
  const area = /** @type {HTMLTextAreaElement} */ (h('textarea', { id: 'matrix-json', rows: 18, spellcheck: false, 'aria-label': 'Matrix JSON' }));
  const result = h('div', { class: 'stack', 'data-json-result': '' });
  const apply = /** @type {HTMLButtonElement} */ (h('button', { type: 'button', class: 'primary', disabled: true }, 'Use this'));
  let parsed = /** @type {any} */ (null);
  const current = () => JSON.stringify(store.get().matrix, null, 2);
  function check() {
    parsed = null;
    /** @type {any} */
    let value;
    try {
      value = JSON.parse(area.value);
    } catch (err) {
      apply.disabled = true;
      return result.replaceChildren(h('p', { class: 'flag' }, `This is not valid JSON: ${/** @type {Error} */ (err).message}`));
    }
    const { problems, summary } = checkMatrix(value, store.get().questions);
    apply.disabled = problems.length > 0;
    parsed = problems.length ? null : value;
    result.replaceChildren(problems.length
      ? h('ul', { class: 'issues', role: 'alert' }, problems.slice(0, 8).map((p) => h('li', {}, p)), problems.length > 8 ? h('li', {}, `and ${problems.length - 8} more`) : null)
      : h('div', { class: 'note' }, h('b', {}, 'This fits. '), summary));
  }
  area.value = current();
  area.addEventListener('input', check);
  apply.addEventListener('click', () => { if (parsed) store.set({ ...store.get(), matrix: structuredClone(parsed) }, 'structure'); });
  store.subscribe((_s, kind) => { if (kind === 'structure' && document.activeElement !== area) { area.value = current(); check(); } });
  check();
  return h('div', { class: 'stack' },
    h('p', { class: 'sub' }, 'Paste a whole matrix here. It is checked as you type: whether it is valid JSON, whether it fits this editor, and whether the questions and answers it names exist. Nothing changes until you press "Use this".'),
    area, result, h('div', { class: 'actions' }, apply, h('button', { type: 'button', class: 'secondary', onclick: () => { area.value = current(); check(); } }, 'Start again from the current one')));
}
