// @ts-check
// Small labelled inputs shared by the builder sections.
import { h } from '../../core/dom.js';

let counter = 0;

/**
 * @param {{label: string, value?: any, hint?: string, onInput: (value: string) => void, multiline?: boolean, type?: string, placeholder?: string, rows?: number}} o
 */
export function textField({ label, value = '', hint, onInput, multiline = false, type = 'text', placeholder, rows = 3 }) {
  const id = `f${++counter}`;
  const control = multiline
    ? h('textarea', { id, rows, placeholder }, String(value))
    : h('input', { id, type, value: String(value), placeholder, autocomplete: 'off' });
  control.addEventListener('input', () => onInput(/** @type {HTMLInputElement} */ (control).value));
  return h('div', { class: 'field' }, h('label', { for: id }, label), control, hint ? h('p', { class: 'hint' }, hint) : null);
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

/** @param {{label: string, checked?: boolean, onChange: (checked: boolean) => void}} o */
export function checkField({ label, checked = false, onChange }) {
  const input = h('input', { type: 'checkbox', checked });
  input.addEventListener('change', () => onChange(/** @type {HTMLInputElement} */ (input).checked));
  return h('label', { class: 'check' }, input, h('span', {}, label));
}
