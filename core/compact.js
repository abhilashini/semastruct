// @ts-check
// The dropdown structure: a single-choice question is one line with a dropdown, instead of a row for every choice. It is a view over the
// real control. The choices (radio buttons) stay in the page, hidden, and still hold the answer, so reading, writing, required checks,
// share links and live results work as they do without it. Other question types look as they do in the plain page.
import { h } from './dom.js';
import { answerOf } from './questions/shared.js';
/** @param {{q: any, ui: any}[]} controls the question controls, in order */
export function applyCompact(controls) {
  for (const { q, ui } of controls) {
    const choices = /** @type {HTMLElement | null} */ (q.type === 'single' ? ui.el.querySelector('.choices') : null);
    if (!choices) continue;
    choices.hidden = true;
    const none = h('option', { value: '', disabled: true }, 'Choose one\u2026');
    const select = /** @type {HTMLSelectElement} */ (h('select', { class: 'compact-select' }, none, q.options.map((/** @type {any} */ o, /** @type {number} */ i) => h('option', { value: String(i) }, o.label))));
    const refresh = () => {
      const at = q.options.findIndex((/** @type {any} */ o) => answerOf(o) === ui.read());
      select.value = at < 0 ? '' : String(at);
    };
    select.addEventListener('change', () => { if (select.value !== '') ui.write(answerOf(q.options[Number(select.value)])); });
    choices.after(h('div', { class: 'select-wrap' }, select));
    ui.el.addEventListener('change', refresh); // anything that changes the real choice shows in the dropdown too
    const write = ui.write?.bind(ui);
    if (write) ui.write = (/** @type {any} */ v) => { write(v); refresh(); };
    ui.focus = () => select.focus();
    refresh();
  }
}
