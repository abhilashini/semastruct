// @ts-check
// The Results section: which part of each result fills each slot of the card.
// Each slot is a pick from the provider's own result fields, with a real sample value beside each.
import { h } from '../../core/dom.js';
import { fieldChoices, matchChoice, sampleOf, slotChoices } from '../fields.js';
import { setIn } from '../model.js';
import { textField } from './field.js';
const SLOTS = [
  ['title', 'Title'],
  ['subtitle', 'Subtitle'],
  ['image', 'Image'],
  ['link', 'Link'],
  ['body', 'Body'],
];
const CUSTOM = '__custom';
/** The choices follow the provider, so rebuild when it changes. */
export const signature = (/** @type {any} */ config) => `${config.data_source?.type}:${config.data_source?.provider ?? ''}`;
/** @param {ReturnType<typeof import('../state.js').createState>} state @param {{info?: Record<string, any>}} [ctx] */
export function renderResults(state, ctx = {}) {
  const { config } = state.get();
  const fields = config.results?.fields ?? {};
  const kit = config.data_source?.type === 'api' ? ctx.info?.[config.data_source.provider] : undefined;
  const items = kit?.sample?.items ?? [];
  const choices = fieldChoices(config, ctx.info);
  /** @param {string} key @param {string} value */
  const set = (key, value) => state.update((s) => ({ ...s, config: setIn(s.config, ['results', 'fields', key], value) }), 'text');
  const rows = SLOTS.map(([key, label]) => {
    const own = slotChoices(key, choices);
    const value = String(fields[key] ?? '');
    const picked = value === '' ? '' : matchChoice(value, own) ? value : CUSTOM;
    const custom = textField({ label: `${label} (your own path or template)`, value: picked === CUSTOM ? value : '', hint: 'A path into each result, or a template with {{path}} parts.', onInput: (v) => set(key, v) });
    custom.hidden = picked !== CUSTOM;
    const options = [
      h('option', { value: '' }, 'Nothing (hide this)'),
      ...own.map((c) => {
        const sample = sampleOf(c.value, items);
        return h('option', { value: c.value, selected: c.value === picked }, sample ? `${c.label} · ${sample}` : c.label);
      }),
      h('option', { value: CUSTOM, selected: picked === CUSTOM }, 'Something else…'),
    ];
    const id = `slot-${key}`;
    const select = /** @type {HTMLSelectElement} */ (h('select', { id }, options));
    if (picked === '') select.value = '';
    select.addEventListener('change', () => {
      custom.hidden = select.value !== CUSTOM;
      if (select.value === CUSTOM) /** @type {HTMLElement | null} */ (custom.querySelector('input'))?.focus();
      else set(key, select.value);
    });
    return h('div', { class: 'stack' }, h('div', { class: 'field' }, h('label', { for: id }, label), select), custom);
  });
  return h('section', { class: 'panel' }, h('h2', {}, 'What each result shows'),
    h('p', { class: 'hint' }, `Pick the part of each result that fills each slot of the card${choices.length ? ', with a real example beside it' : ''}. "Nothing" hides the slot. The layout is chosen in the Look step.`),
    rows);
}
