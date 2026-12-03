// @ts-check
import { h } from '../dom.js';
import { shell } from './shared.js';

export default {
  editor: {
    name: 'Slider',
    options: false,
    fields: [
      { key: 'min', label: 'Min', kind: 'number' },
      { key: 'max', label: 'Max', kind: 'number' },
      { key: 'step', label: 'Step', kind: 'number', info: 'How far one move goes. Example: a step of 5 gives 5, 10, 15 and so on.' },
      { key: 'default', label: 'Default', kind: 'number' },
      { key: 'phrase', label: 'Sentence lead-in', kind: 'text', info: 'Used when people answer as a sentence. These words come right before the number, so "for at least" before 2 reads "for at least 2 hours".' },
      { key: 'unit', label: 'Unit', kind: 'text', info: 'Shown after the number in a sentence. Example: "hours" makes "2 hours".' },
    ],
    blank: () => ({ type: 'slider', label: 'New slider', min: 0, max: 10, step: 1, default: 5 }),
  },
  /** @param {any} q @param {(m: string) => void} bad */
  validate(q, bad) {
    if (!Number.isFinite(q.min) || !Number.isFinite(q.max) || q.min >= q.max) return bad('min and max must be numbers with min < max');
    if (q.step !== undefined && !(q.step > 0)) bad('step must be greater than 0');
    if (q.default !== undefined && !(q.default >= q.min && q.default <= q.max)) bad('default must be between min and max');
    if (q.unit !== undefined && (typeof q.unit !== 'string' || q.unit.length > 20)) bad('unit must be text, at most 20 characters');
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
    return { ...ui, read: () => Number(input.value), write: (/** @type {any} */ v) => { input.value = String(v); out.textContent = input.value; }, focus: () => input.focus() };
  },
};
