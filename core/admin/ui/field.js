// @ts-check
// Small labelled inputs shared by the builder sections.
import { h } from '../../dom.js';

let counter = 0;

/**
 * A small "i" after a label. Hovering it, or focusing it with the keyboard, shows what the field means. @param {string} label @param {string} text
 */
export function infoIcon(label, text) {
  const id = `tip${++counter}`;
  return h('span', { class: 'info' }, h('button', { type: 'button', class: 'info-btn', 'aria-label': `About ${label}`, 'aria-describedby': id }, 'i'), h('span', { class: 'tip', role: 'tooltip', id }, text));
}
/**
 * @param {{label: string, value?: any, hint?: string, info?: string, onInput: (value: string) => void, multiline?: boolean, type?: string, placeholder?: string, rows?: number}} o
 */
export function textField({ label, value = '', hint, info, onInput, multiline = false, type = 'text', placeholder, rows = 3 }) {
  const id = `f${++counter}`;
  const control = multiline
    ? h('textarea', { id, rows, placeholder }, String(value))
    : h('input', { id, type, value: String(value), placeholder, autocomplete: 'off' });
  control.addEventListener('input', () => onInput(/** @type {HTMLInputElement} */ (control).value));
  const name = h('label', { for: id }, label);
  return h('div', { class: 'field' }, info ? h('div', { class: 'label-row' }, name, infoIcon(label, info)) : name, control, hint ? h('p', { class: 'hint' }, hint) : null);
}

/**
 * @param {{label: string, value?: string, options: {value: string, label: string}[], onChange: (value: string) => void, hint?: string}} o
 */
export function selectField({ label, value, options, onChange, hint }) {
  const id = `f${++counter}`;
  const select = h('select', { id }, options.map((o) => h('option', { value: o.value, selected: o.value === value }, o.label)));
  select.addEventListener('change', () => onChange(/** @type {HTMLSelectElement} */ (select).value));
  return h('div', { class: 'field' }, h('label', { for: id }, label), select, hint ? h('p', { class: 'hint' }, hint) : null);
}

/** Which drawers the author has opened, so a rebuild of the section does not close them. */
const opened = new Set();
/**
 * A drawer (details) that stays as the author left it. Only the author closes it.
 * @param {string} key a name that stays the same across rebuilds
 * @param {string} title
 * @param {...any} children
 */
export function drawer(key, title, ...children) {
  const el = /** @type {HTMLDetailsElement} */ (h('details', { class: 'more', open: opened.has(key) }, h('summary', {}, title), ...children));
  el.addEventListener('toggle', () => (el.open ? opened.add(key) : opened.delete(key)));
  return el;
}
/** @param {{label: string, checked?: boolean, onChange: (checked: boolean) => void}} o */
export function checkField({ label, checked = false, onChange }) {
  const input = h('input', { type: 'checkbox', checked });
  input.addEventListener('change', () => onChange(/** @type {HTMLInputElement} */ (input).checked));
  return h('label', { class: 'check' }, input, h('span', {}, label));
}
