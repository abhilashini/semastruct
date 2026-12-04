// @ts-check
// The sentence structure: the questions read as one paragraph with blanks ("I'm feeling [okay] and I want [strength]").
// It is a view over the real controls. Each question keeps its own hidden control, which still reads, writes and validates,
// so answers, required checks, share links and live results all work as they do without it.
import { h } from './dom.js';
import { answerOf } from './questions/shared.js';
import { SENTENCE_TYPES } from './themes.js';
/**
 * @param {{q: any, ui: any}[]} controls the question controls, in order
 * @param {{onChange: () => void}} opts called after a blank changes an answer
 * @returns {{el: HTMLElement, error: HTMLElement, rest: HTMLElement[]}} the paragraph, its shared error line, and the controls that stay outside it
 */
export function buildSentence(controls, { onChange }) {
  const paragraph = h('p', { class: 'sentence' });
  const error = h('p', { class: 'error sentence-error', role: 'alert', hidden: true });
  /** @type {HTMLElement[]} */
  const rest = [];
  /** @type {Set<any>} */
  const invalid = new Set();
  /** @type {(() => void) | null} */
  let closeOpen = null;
  const closeAll = () => { closeOpen?.(); closeOpen = null; };
  const outside = (/** @type {Event} */ e) => {
    if (!paragraph.isConnected) return document.removeEventListener('click', outside);
    if (!(e.target instanceof Node && paragraph.contains(e.target))) closeAll();
  };
  document.addEventListener('click', outside);

  controls.forEach(({ q, ui }, index) => {
    if (!SENTENCE_TYPES.includes(q.type)) { rest.push(ui.el); return; }
    ui.el.hidden = true;
    const words = (q.phrase ?? '').trim() || q.label;
    paragraph.append(`${index ? ' ' : ''}${words} `);
    const wrap = h('span', { class: 'blank' });
    /** @type {() => void} */
    let refresh = () => {};
    /** @type {HTMLElement} */
    let trigger;

    if (q.type === 'text') {
      const input = /** @type {HTMLInputElement} */ (h('input', { type: 'text', 'aria-label': q.label, placeholder: q.placeholder ?? '…', maxlength: q.maxLength ?? 200, autocomplete: 'off' }));
      trigger = input;
      const fit = () => { input.size = Math.max(5, (input.value || input.placeholder).length + 1); };
      // The answer is trimmed; do not echo that back while typing, or a space after a word is erased as it is typed.
      refresh = () => { const v = String(ui.read() ?? ''); if (v !== input.value.trim()) input.value = v; fit(); };
      input.addEventListener('input', () => { ui.write(input.value); fit(); onChange(); });
      wrap.append(input);
    } else {
      const button = /** @type {HTMLButtonElement} */ (h('button', { type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' }));
      trigger = button;
      let pop = /** @type {HTMLElement | null} */ (null);
      const close = () => { pop?.remove(); pop = null; button.setAttribute('aria-expanded', 'false'); };
      const open = () => {
        closeAll();
        pop = q.type === 'slider' ? sliderPop() : listPop();
        wrap.append(pop);
        button.setAttribute('aria-expanded', 'true');
        closeOpen = close;
        const first = /** @type {HTMLElement | null} */ (pop.querySelector('[aria-selected="true"], button, input'));
        first?.focus();
      };
      wrap.append(button);
      button.addEventListener('click', () => (pop ? close() : open()));
      wrap.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && pop) { close(); button.focus(); e.stopPropagation(); }
        if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && pop && q.type !== 'slider') {
          const items = [...pop.querySelectorAll('button')];
          const at = items.indexOf(/** @type {any} */ (document.activeElement));
          items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
          e.preventDefault();
        }
      });
      const sayOf = (/** @type {any} */ o) => o.say ?? String(o.label).toLowerCase();
      function listPop() {
        const now = ui.read();
        return h('div', { class: 'pop', role: 'dialog', 'aria-label': q.label },
          q.options.map((/** @type {any} */ o) => h('button', { type: 'button', role: 'option', 'aria-selected': String(answerOf(o) === now), onclick: () => { ui.write(answerOf(o)); refresh(); close(); button.focus(); onChange(); } }, sayOf(o))));
      }
      function sliderPop() {
        const out = h('output', {}, `${ui.read()}${q.unit ? ` ${q.unit}` : ''}`);
        const range = /** @type {HTMLInputElement} */ (h('input', { type: 'range', min: q.min, max: q.max, step: q.step ?? 1, value: ui.read(), 'aria-label': q.label }));
        range.addEventListener('input', () => { ui.write(Number(range.value)); refresh(); out.textContent = `${range.value}${q.unit ? ` ${q.unit}` : ''}`; });
        range.addEventListener('change', onChange);
        return h('div', { class: 'pop', role: 'dialog', 'aria-label': q.label }, h('div', { class: 'slide' }, out, range));
      }
      refresh = () => {
        const v = ui.read();
        const empty = v === '' || v === undefined || v === null;
        button.classList.toggle('empty', empty);
        button.textContent = empty ? '…' : q.type === 'slider' ? `${v}${q.unit ? ` ${q.unit}` : ''}` : sayOf(q.options.find((/** @type {any} */ o) => answerOf(o) === v) ?? { label: String(v) });
      };
    }
    // The real control still owns the answer. Keep the blank in step when it is written from outside (a share link, a default).
    const write = ui.write?.bind(ui);
    if (write) ui.write = (/** @type {any} */ v) => { write(v); refresh(); };
    ui.el.addEventListener('change', refresh); // anything that changes the real control (autofill, a script) shows in the blank too
    const setError = ui.setError.bind(ui);
    ui.setError = (/** @type {string} */ message) => {
      setError(message);
      trigger.classList.toggle('invalid', Boolean(message));
      if (message) invalid.add(trigger); else invalid.delete(trigger);
      error.textContent = invalid.size ? 'Please fill in the highlighted blanks.' : '';
      /** @type {any} */ (error).hidden = !invalid.size;
    };
    ui.focus = () => trigger.focus();
    wrap.dataset.q = q.id;
    paragraph.append(wrap);
    refresh();
  });
  paragraph.append('.');
  return { el: paragraph, error, rest };
}
