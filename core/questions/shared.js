// @ts-check
import { h } from '../dom.js';

/** The value an option contributes to the query: `maps_to` when set, else its label. */
export const answerOf = (/** @type {{label: string, maps_to?: string|number}} */ o) => o.maps_to ?? o.label;

/** Validate a choice question's options. `bad` reports a message for this question. */
export function checkOptions(/** @type {any} */ q, /** @type {(m: string) => void} */ bad) {
  if (!Array.isArray(q.options) || q.options.length === 0) return bad('options must be a non-empty list');
  q.options.forEach((/** @type {any} */ o, /** @type {number} */ i) => {
    if (!o || typeof o.label !== 'string' || !o.label.trim()) bad(`options[${i}].label is required`);
    else if (o.maps_to !== undefined && !['string', 'number'].includes(typeof o.maps_to)) {
      bad(`options[${i}].maps_to must be a string or number`);
    }
    if (o && o.say !== undefined && (typeof o.say !== 'string' || o.say.length > 40)) bad(`options[${i}].say must be text, at most 40 characters`);
  });
}

/**
 * Wrap a question's controls with its caption and an error line.
 * @param {any} q
 * @param {{group?: boolean, forId?: string}} opts group=true uses fieldset/legend (radio and checkbox sets)
 * @param {...any} controls
 */
export function shell(q, { group = false, forId } = {}, ...controls) {
  const mark = q.required ? h('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null;
  const error = h('p', { class: 'error', role: 'alert', hidden: true });
  const words = h('span', { class: 'hl' }, q.label);
  const caption = group ? h('legend', {}, words, mark) : h('label', { for: forId }, words, mark);
  const el = h(group ? 'fieldset' : 'div', { class: 'field' }, caption, ...controls, error);
  return {
    el,
    /** @param {string} [message] */
    setError(message) {
      error.textContent = message ?? '';
      /** @type {any} */ (error).hidden = !message;
    },
    focus() {
      /** @type {HTMLElement | null} */ (el.querySelector('input'))?.focus();
    },
  };
}
