// @ts-check
import { h } from '../dom.js';
import { answerOf, checkOptions, shell } from './shared.js';

export default {
  editor: {
    name: 'Single choice',
    options: true,
    fields: [{ key: 'default', label: 'Default option', kind: 'text', info: 'The choice that is already picked when the page opens. Type it exactly as the option is written.' }, { key: 'phrase', label: 'Sentence lead-in', kind: 'text', info: 'Used when people answer as a sentence. These words come right before the choice, so "and I want to" before "run" reads "and I want to run".' }],
    blank: () => ({ type: 'single', label: 'New question', options: [{ label: 'Option 1' }, { label: 'Option 2' }] }),
  },
  /** @param {any} q @param {(m: string) => void} bad */
  validate(q, bad) {
    checkOptions(q, bad);
    if (q.default !== undefined && !(q.options ?? []).some((/** @type {any} */ o) => o?.label === q.default)) {
      bad('default must match an option label');
    }
  },
  /** @param {any} q */
  render(q) {
    const name = `q-${q.id}`;
    const choices = q.options.map((/** @type {any} */ o, /** @type {number} */ i) =>
      h('label', { class: 'choice' }, h('input', { type: 'radio', name, value: i, checked: o.label === q.default }), h('span', {}, o.label)),
    );
    const ui = shell(q, { group: true }, h('div', { class: 'choices' }, choices));
    return {
      ...ui,
      read() {
        const picked = /** @type {HTMLInputElement | null} */ (ui.el.querySelector('input:checked'));
        return picked ? answerOf(q.options[Number(picked.value)]) : '';
      },
      write(/** @type {any} */ v) {
        const at = q.options.findIndex((/** @type {any} */ o) => answerOf(o) === v);
        for (const input of ui.el.querySelectorAll('input')) /** @type {HTMLInputElement} */ (input).checked = Number(/** @type {HTMLInputElement} */ (input).value) === at;
      },
    };
  },
};
