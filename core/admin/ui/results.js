// @ts-check
// The Results step, first half: what each result shows. Each part of a result can be switched on or off and pointed at a value
// from the source. The preview beside it shows the result as it will look.
import { h } from '../../dom.js';
import { fieldChoices, matchChoice, sampleOf, slotChoices, suggestedWhen } from '../fields.js';
import { setIn } from '../model.js';
import { textField } from './field.js';
/** The parts of a result, in the order a person reads them. [config key, name shown] */
const SLOTS = [['title', 'Headline'], ['subtitle', 'Small print'], ['image', 'Picture'], ['link', 'Link'], ['body', 'Details'], ['when', 'Time or date']];
const OWN = '__own';
/** The choices follow the source, so rebuild when it changes. */
export const signature = (/** @type {any} */ config) => `${config.data_source?.type}:${config.data_source?.provider ?? ''}:${config.results?.layout === 'timeline'}`;
/** @param {ReturnType<typeof import('../state.js').createState>} state @param {{info?: Record<string, any>}} [ctx] */
export function renderResults(state, ctx = {}) {
  const { config } = state.get();
  const kit = config.data_source?.type === 'api' ? ctx.info?.[config.data_source.provider] : undefined;
  const items = kit?.sample?.items ?? [];
  const choices = fieldChoices(config, ctx.info);
  /** The value a part had when it was switched off, so switching it on again brings it back. @type {Record<string, string>} */
  const remembered = {};
  /** The parts the author has set to "Your own text…". Needed because their text can equal a listed value, and the box must still show. @type {Set<string>} */
  const ownText = new Set();
  const rows = h('div', { class: 'stack' });
  const section = h('section', { class: 'panel step-panel' }, h('h2', {}, 'What does each result show?'),
    h('p', { class: 'sub' }, 'Switch the parts of a result on or off, and choose what each one shows. The preview shows how it looks.'), rows);
  const fields = () => state.get().config.results?.fields ?? {};
  /** @param {string} key @param {string} value */
  const set = (key, value) => state.update((s) => ({ ...s, config: setIn(s.config, ['results', 'fields', key], value) }), 'text');
  function draw() {
    const now = fields();
    const timeline = state.get().config.results?.layout === 'timeline'; // the time or date only has a place in a timeline
    rows.replaceChildren(...SLOTS.filter(([key]) => key !== 'when' || timeline).map(([key, name]) => {
      const value = String(now[key] ?? '');
      const on = value !== '';
      const own = on && (ownText.has(key) || !matchChoice(value, choices.filter((c) => slotChoices(key, [c]).length)));
      const options = slotChoices(key, choices);
      const toggle = /** @type {HTMLInputElement} */ (h('input', { type: 'checkbox', id: `show-${key}`, checked: on, disabled: key === 'title', 'aria-label': `Show ${name}` }));
      toggle.addEventListener('change', () => {
        if (toggle.checked) set(key, remembered[key] || (key === 'when' ? suggestedWhen(state.get().config, ctx.info) : '') || options[0]?.value || '');
        else { remembered[key] = String(fields()[key] ?? ''); ownText.delete(key); set(key, ''); }
        draw();
      });
      const select = /** @type {HTMLSelectElement} */ (h('select', { id: `part-${key}`, disabled: !on, 'aria-label': `What ${name} shows` },
        on ? [
          ...options.map((c) => {
            const eg = sampleOf(c.value, items);
            return h('option', { value: c.value, selected: c.value === value }, eg ? `${c.label} · ${eg}` : c.label);
          }),
          h('option', { value: OWN, selected: own }, 'Your own text…'),
        ] : h('option', { value: '' }, 'Not shown')));
      if (on && !own) select.value = value;
      select.addEventListener('change', () => {
        if (select.value === OWN) {
          // Start from what the part shows now, written as a {{value}} the author can add words around.
          const now = String(fields()[key] ?? '').trim();
          ownText.add(key);
          set(key, now === '' ? ' ' : now.includes('{{') ? now : `{{${now}}}`);
          draw(); /** @type {HTMLElement | null} */ (rows.querySelector(`#own-${key}`))?.focus(); }
        else { ownText.delete(key); set(key, select.value); draw(); }
      });
      const text = textField({ label: `${name} text`, value: own ? value.trim() : '', hint: 'Plain words, with {{value}} where a result value should go, like "{{distance_m}} m away".', onInput: (v) => { set(key, v); } });
      text.hidden = !own;
      text.querySelector('input')?.setAttribute('id', `own-${key}`);
      text.querySelector('label')?.setAttribute('for', `own-${key}`);
      return h('div', { class: `part${on ? ' on' : ''}`, 'data-part': key, 'data-path': `$.results.fields.${key}` },
        h('label', { class: 'part-switch', for: `show-${key}` }, toggle, h('span', {}, name)),
        h('div', { class: 'field' }, select), text);
    }));
  }
  draw();
  return section;
}
