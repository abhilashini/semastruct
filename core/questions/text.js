// @ts-check
import { h } from '../dom.js';
import { shell } from './shared.js';

export default {
  editor: {
    name: 'Short text',
    options: false,
    fields: [
      { key: 'placeholder', label: 'Placeholder', kind: 'text', info: 'Grey example text shown while the box is empty. Example: "e.g. Lisbon".' },
      { key: 'maxLength', label: 'Max length', kind: 'number', info: 'The most characters a visitor can type. Example: 60 allows about one line.' },
      { key: 'default', label: 'Default', kind: 'text' },
      { key: 'phrase', label: 'Sentence lead-in', kind: 'text', info: 'Used when people answer as a sentence. These words come right before the answer, so "I am in" before a city reads "I am in Lisbon".' },
    ],
    blank: () => ({ type: 'text', label: 'New question' }),
  },
  /** @param {any} q @param {(m: string) => void} bad */
  validate(q, bad) {
    if (q.maxLength !== undefined && !(Number.isInteger(q.maxLength) && q.maxLength > 0)) bad('maxLength must be a positive integer');
    if (q.default !== undefined && typeof q.default !== 'string') bad('default must be a string');
  },
  /** @param {any} q */
  render(q) {
    const id = `q-${q.id}`;
    const input = /** @type {HTMLInputElement} */ (
      h('input', { type: 'text', id, maxlength: q.maxLength ?? 200, placeholder: q.placeholder, value: q.default, autocomplete: 'off' })
    );
    const ui = shell(q, { forId: id }, input);
    return { ...ui, read: () => input.value.trim(), write: (/** @type {any} */ v) => { input.value = String(v); }, focus: () => input.focus() };
  },
};
