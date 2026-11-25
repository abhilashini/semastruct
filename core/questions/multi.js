// @ts-check
import { h } from '../dom.js';
import { answerOf, checkOptions, shell } from './shared.js';

export default {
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
    };
  },
};
