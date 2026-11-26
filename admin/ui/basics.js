// @ts-check
// The Basics section: id, title, description.
import { h } from '../../core/dom.js';
import { setIn } from '../model.js';
import { textField } from './field.js';

/** @param {ReturnType<typeof import('../state.js').createState>} state */
export function renderBasics(state) {
  const { config } = state.get();
  const edit = (/** @type {string} */ key) => (/** @type {string} */ value) =>
    state.update((s) => ({ ...s, config: setIn(s.config, [key], value) }), 'text');
  return h(
    'section',
    { class: 'panel' },
    h('h2', {}, 'Basics'),
    textField({ label: 'Title', value: config.title, onInput: edit('title') }),
    textField({ label: 'Id', value: config.id, hint: 'Lowercase letters, digits, and dashes. Used for the folder name and the saved app.', onInput: edit('id') }),
    textField({ label: 'Description', value: config.description ?? '', onInput: edit('description') }),
  );
}
