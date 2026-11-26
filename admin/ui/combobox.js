// @ts-check
// A searchable dropdown for a long list of values: type to filter, arrow keys and Enter to choose.
// Values already used elsewhere are shown but cannot be chosen. A list that allows custom values also takes typed text.
import { h } from '../../core/dom.js';
import { rank } from '../search.js';
let counter = 0;
/**
 * @param {{label: string, value: string, choices: {value: string, label: string}[], disabled?: () => Set<string>, allowCustom?: boolean,
 *   check?: (v: string) => string, placeholder?: string, onCommit: (v: string) => void}} o
 */
export function createCombobox({ label, value, choices, disabled = () => new Set(), allowCustom = false, check = () => '', placeholder, onCommit }) {
  const id = `cb${++counter}`;
  let committed = value;
  let active = -1;
  /** @type {{value: string, label: string}[]} */
  let shown = [];
  const input = /** @type {HTMLInputElement} */ (h('input', {
    id, type: 'text', role: 'combobox', autocomplete: 'off', value, placeholder, 'aria-expanded': 'false', 'aria-controls': `${id}-list`, 'aria-autocomplete': 'list',
  }));
  const list = h('ul', { id: `${id}-list`, class: 'combo-list', role: 'listbox', 'aria-label': `${label} choices`, hidden: true });
  const flag = h('p', { class: 'flag', role: 'status', hidden: true });
  const open = () => (list.hidden ? ((list.hidden = false), input.setAttribute('aria-expanded', 'true')) : undefined);
  const close = () => {
    list.hidden = true;
    active = -1;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  };
  const usable = (/** @type {{value: string}} */ c) => !disabled().has(c.value);
  function draw() {
    // Show everything when the box holds the chosen value (opening it), and filter once the author types something else.
    shown = rank(input.value === committed ? '' : input.value, choices);
    list.replaceChildren(...(shown.length
      ? shown.map((c, i) => h('li', {
          id: `${id}-o${i}`, role: 'option', class: `combo-opt${i === active ? ' active' : ''}${usable(c) ? '' : ' used'}`,
          'aria-selected': String(c.value === committed), 'aria-disabled': String(!usable(c)),
          onmousedown: (/** @type {Event} */ e) => { e.preventDefault(); if (usable(c)) choose(c.value); },
        }, h('span', {}, c.label), h('code', {}, c.value), usable(c) ? null : h('em', {}, 'used by another option')))
      : [h('li', { class: 'combo-empty', role: 'presentation' }, allowCustom ? 'No match. Press Enter to use what you typed.' : 'No match.')]));
    if (active >= 0) input.setAttribute('aria-activedescendant', `${id}-o${active}`);
  }
  /** @param {string} v */
  function choose(v) {
    committed = v;
    input.value = v;
    flag.hidden = true;
    close();
    onCommit(v);
  }
  /** @param {1 | -1} step */
  function move(step) {
    if (!shown.some(usable)) return;
    let i = active;
    do i = (i + step + shown.length) % shown.length; while (!usable(shown[i]));
    active = i;
    draw();
    list.children[i]?.scrollIntoView?.({ block: 'nearest' });
  }
  /** Say what is wrong with typed text, once it is not simply a filter. */
  function judge(force = true) {
    const text = input.value.trim();
    const searching = !force && rank(text, choices).length > 0; // still looking something up, not yet wrong
    const problem = allowCustom && text && !searching && !choices.some((c) => c.value === text) ? check(text) : '';
    flag.textContent = problem;
    flag.hidden = !problem;
    return problem;
  }
  input.addEventListener('focus', () => { open(); draw(); });
  input.addEventListener('input', () => { open(); active = -1; draw(); judge(false); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); open(); if (active < 0 && !list.children.length) draw(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); open(); move(-1); }
    else if (e.key === 'Escape') { input.value = committed; flag.hidden = true; close(); }
    else if (e.key === 'Enter' && !list.hidden) {
      e.preventDefault();
      const text = input.value.trim();
      if (active >= 0 && shown[active] && usable(shown[active])) choose(shown[active].value);
      else if (allowCustom && text && !judge() && !disabled().has(text)) choose(text);
    }
  });
  input.addEventListener('blur', () => {
    const text = input.value.trim();
    if (allowCustom && text && text !== committed && !judge() && !disabled().has(text)) return choose(text);
    input.value = committed;
    flag.hidden = true;
    close();
  });
  const root = h('div', { class: 'field combo' }, h('label', { for: id }, label), input, list, flag);
  return { el: root, input };
}
