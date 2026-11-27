// @ts-check
import { h } from '../dom.js';
import { answerOf, checkOptions, shell } from './shared.js';

export default {
  editor: {
    name: 'Multiple choice',
    options: true,
    fields: [],
    blank: () => ({ type: 'multi', label: 'New question', options: [{ label: 'Option 1' }, { label: 'Option 2' }] }),
  },
  /** @param {any} q @param {(m: string) => void} bad */
  validate(q, bad) {
    checkOptions(q, bad);
    if (q.default !== undefined && !Array.isArray(q.default)) bad('default must be a list of option labels');
  },
  /** @param {any} q */
  render(q) {
    const name = `q-${q.id}`;
    const chosen = new Set(Array.isArray(q.default) ? q.default : []);
    const choices = q.options.map((/** @type {any} */ o, /** @type {number} */ i) =>
      h('label', { class: 'choice' }, h('input', { type: 'checkbox', name, value: i, checked: chosen.has(o.label) }), h('span', {}, o.label)),
    );
    const ui = shell(q, { group: true }, h('div', { class: 'choices' }, choices));
    return {
      ...ui,
      read() {
        return [...ui.el.querySelectorAll('input:checked')].map((i) => answerOf(q.options[Number(/** @type {HTMLInputElement} */ (i).value)]));
      },
      write(/** @type {any} */ v) {
        const want = Array.isArray(v) ? v : [];
        for (const input of ui.el.querySelectorAll('input')) {
          const box = /** @type {HTMLInputElement} */ (input);
          box.checked = want.includes(answerOf(q.options[Number(box.value)]));
        }
      },
    };
  },
};
