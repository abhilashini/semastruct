// @ts-check
// Small labelled inputs shared by the builder sections.
import { h } from '../../dom.js';

let counter = 0;

/** @typedef {{empty: string, show: (value: string) => string | null}} Live What the pop-up says about what is in the box: `show` turns the value into a line, `empty` asks for a value. */
/**
 * A small "i" after a label. Hovering it, or focusing it with the keyboard, shows what the field means.
 * With `live`, the pop-up also shows how the box's own value reads, or asks for one when the box is empty. Call `refresh(value)` when the value changes.
 * @param {string} label @param {string} text @param {Live} [live]
 */
export function infoIcon(label, text, live) {
  const id = `tip${++counter}`;
  const now = live ? h('span', { class: 'tip-live' }) : null;
  const el = h('span', { class: 'info' }, h('button', { type: 'button', class: 'info-btn', 'aria-label': `About ${label}`, 'aria-describedby': id }, 'i'), h('span', { class: 'tip', role: 'tooltip', id }, h('span', { class: 'tip-text' }, text), now));
  /** @param {string} value */
  const refresh = (value) => {
    if (!live || !now) return;
    const line = String(value ?? '').trim() === '' ? null : live.show(String(value));
    now.classList.toggle('empty', !line);
    now.replaceChildren(...(line ? [h('b', {}, 'As it reads now'), line] : [live.empty]));
  };
  return Object.assign(el, { refresh });
}
/**
 * @param {{label: string, value?: any, hint?: string, info?: string, live?: Live, path?: string, onInput: (value: string) => void, multiline?: boolean, type?: string, placeholder?: string, rows?: number}} o
 */
export function textField({ label, value = '', hint, info, live, path, onInput, multiline = false, type = 'text', placeholder, rows = 3 }) {
  const id = `f${++counter}`;
  const control = multiline
    ? h('textarea', { id, rows, placeholder }, String(value))
    : h('input', { id, type, value: String(value), placeholder, autocomplete: 'off' });
  const icon = info ? infoIcon(label, info, live) : null;
  const read = () => /** @type {HTMLInputElement} */ (control).value;
  control.addEventListener('input', () => { onInput(read()); icon?.refresh(read()); });
  icon?.refresh(read());
  for (const type of ['mouseenter', 'focusin']) icon?.addEventListener(type, () => icon.refresh(read())); // other boxes may have changed what this one reads like
  const name = h('label', { for: id }, label);
  return h('div', { class: 'field', 'data-path': path ?? null }, icon ? h('div', { class: 'label-row' }, name, icon) : name, control, hint ? h('p', { class: 'hint' }, hint) : null);
}

/**
 * @param {{label: string, value?: string, options: {value: string, label: string}[], onChange: (value: string) => void, hint?: string, path?: string}} o
 */
export function selectField({ label, value, options, onChange, hint, path }) {
  const id = `f${++counter}`;
  const select = h('select', { id }, options.map((o) => h('option', { value: o.value, selected: o.value === value }, o.label)));
  select.addEventListener('change', () => onChange(/** @type {HTMLSelectElement} */ (select).value));
  return h('div', { class: 'field', 'data-path': path ?? null }, h('label', { for: id }, label), select, hint ? h('p', { class: 'hint' }, hint) : null);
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
