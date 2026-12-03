// @ts-check
// "Edit as JSON": the whole config, and the transform on its own. Valid JSON is applied as you type.
// Broken JSON shows its message and changes nothing. A box is only rewritten from the form while you
// are not typing in it, so the cursor never jumps.
import { h } from '../../dom.js';
import { applyConfigText, applyTransformText, toText } from '../json-edit.js';
import { textField } from './field.js';

/** @param {ReturnType<typeof import('../state.js').createState>} state */
export function createJsonPanel(state) {
  /** @param {string} label @param {string} hint */
  function box(label, hint) {
    const error = h('p', { class: 'error-text', role: 'alert', hidden: true });
    const field = textField({ label, multiline: true, rows: 10, hint, onInput: () => {} });
    const area = /** @type {HTMLTextAreaElement} */ (field.querySelector('textarea'));
    area.classList.add('code');
    area.spellcheck = false;
    return { field, area, error };
  }

  const config = box('Whole config (JSON)', 'The same app as the form shows, as plain JSON. Valid JSON is applied right away.');
  const transform = box('Refine results (JSON)', 'Just the refine rules (called transform in the config). Clear the box to remove it. Operators: < > == in.');

  /** @param {{area: HTMLTextAreaElement, error: HTMLElement}} b @param {string} message */
  const fail = (b, message) => {
    b.error.textContent = `Not applied: ${message}`;
    /** @type {any} */ (b.error).hidden = false;
  };
  /** @param {{error: HTMLElement}} b */
  const ok = (b) => {
    /** @type {any} */ (b.error).hidden = true;
  };

  config.area.addEventListener('input', () => {
    const result = applyConfigText(config.area.value);
    if (!result.ok) return fail(config, result.message);
    ok(config);
    state.update((s) => ({ ...s, config: result.config }), 'replace');
  });
  transform.area.addEventListener('input', () => {
    const result = applyTransformText(state.get().config, transform.area.value);
    if (!result.ok) return fail(transform, result.message);
    ok(transform);
    state.update((s) => ({ ...s, config: result.config }), 'replace');
  });

  // Reformat a box when you leave it, so it matches the canonical JSON again.
  config.area.addEventListener('blur', () => sync());
  transform.area.addEventListener('blur', () => sync());

  /** Rewrite a box from the form, unless you are typing in it or it holds text with an error to fix. */
  function sync(force = false) {
    const { config: c } = state.get();
    for (const [b, value] of /** @type {const} */ ([[config, c], [transform, c?.transform]])) {
      if (force) ok(b);
      if (force || (document.activeElement !== b.area && b.error.hidden)) b.area.value = toText(value);
    }
  }
  state.subscribe(() => sync());
  sync();

  const el = h('details', { class: 'panel json-panel', id: 'json-panel' },
    h('summary', {}, h('span', { class: 'adv-tag' }, 'Advanced \u00b7 optional'), h('b', {}, 'View or edit the whole app as JSON')),
    h('p', { class: 'adv-note' }, 'You do not need this. Everything here can be done in the steps. It is for people who are comfortable with JSON, and a change here replaces what the steps show.'),
    h('div', { class: 'stack' }, transform.field, transform.error, config.field, config.error));
  return { el, /** Call after a different app is opened: clears errors and redraws both boxes. */ reset: () => sync(true) };
}
