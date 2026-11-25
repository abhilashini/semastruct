// @ts-check
import { h } from '../dom.js';
import { shell } from './shared.js';

export default {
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
    return { ...ui, read: () => input.value.trim(), focus: () => input.focus() };
  },
};
