// @ts-check
import { h } from '../dom.js';
import { shell } from './shared.js';

export default {
  /** @param {any} q @param {(m: string) => void} bad */
  validate(q, bad) {
    if (!Number.isFinite(q.min) || !Number.isFinite(q.max) || q.min >= q.max) return bad('min and max must be numbers with min < max');
    if (q.step !== undefined && !(q.step > 0)) bad('step must be greater than 0');
    if (q.default !== undefined && !(q.default >= q.min && q.default <= q.max)) bad('default must be between min and max');
  },
  /** @param {any} q */
  render(q) {
    const id = `q-${q.id}`;
    const input = /** @type {HTMLInputElement} */ (
      h('input', { type: 'range', id, min: q.min, max: q.max, step: q.step ?? 1, value: q.default ?? q.min })
    );
    const out = h('output', { for: id, class: 'slider-value' }, input.value);
    input.addEventListener('input', () => (out.textContent = input.value));
    const ui = shell(q, { forId: id }, h('div', { class: 'slider' }, input, out));
    return { ...ui, read: () => Number(input.value), focus: () => input.focus() };
  },
};
