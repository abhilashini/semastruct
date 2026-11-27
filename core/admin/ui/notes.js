// @ts-check
// The Your notes step (matrix apps only): the file name and the matrix itself, as JSON for now.
import { h } from '../../dom.js';
import { setIn } from '../model.js';
import { textField } from './field.js';
export const signature = (/** @type {any} */ config) => `${config.data_source?.type}`;
/** @param {ReturnType<typeof import('../state.js').createState>} state */
export function renderNotes(state) {
  const { config } = state.get();
  const ds = config.data_source ?? {};
  if (ds.type !== 'local_matrix') return h('span', {});
  const error = h('p', { class: 'error-text', role: 'alert', hidden: true });
  const file = textField({ label: 'Matrix file name', value: ds.file ?? 'matrix.json', hint: 'A plain .json name. Generated apps write the matrix to this file.', onInput: (v) => state.update((s) => ({ ...s, config: setIn(s.config, ['data_source', 'file'], v) }), 'text') });
  const box = textField({
    label: 'Matrix (JSON)', multiline: true, rows: 12, value: JSON.stringify(state.get().matrix ?? { parts: [] }, null, 2),
    hint: 'Parts are joined in order. A part\'s text is a string, or a map of strings chosen by the answer to "by".',
    onInput: (text) => {
      try {
        const parsed = JSON.parse(text);
        /** @type {any} */ (error).hidden = true;
        state.update((s) => ({ ...s, matrix: parsed }), 'text');
      } catch (err) {
        error.textContent = `Not applied: ${/** @type {Error} */ (err).message}`;
        /** @type {any} */ (error).hidden = false;
      }
    },
  });
  return h('section', { class: 'panel step-panel' }, h('h2', {}, 'What should you say back?'),
    h('p', { class: 'sub' }, 'Write what to say for the answers that matter. A builder for this is coming; for now it is the matrix file.'), file, box, error);
}
