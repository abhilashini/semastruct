// @ts-check
// The Results step, first half: what each result shows. One real result is drawn with sample content, and each
// part of it can be switched on or off and pointed at a value from the source.
import { h } from '../../dom.js';
import { get } from '../../registry.js';
import { applyTheme } from '../../themes.js';
import { fieldChoices, matchChoice, sampleOf, slotChoices } from '../fields.js';
import { setIn } from '../model.js';
import { textField } from './field.js';
/** The parts of a result, in the order a person reads them. [config key, name shown] */
const SLOTS = [['title', 'Headline'], ['subtitle', 'Small print'], ['image', 'Picture'], ['link', 'Link'], ['body', 'Details']];
const OWN = '__own';
/** The choices follow the source, so rebuild when it changes. */
export const signature = (/** @type {any} */ config) => `${config.data_source?.type}:${config.data_source?.provider ?? ''}`;
/** Stops the previous render's live updates. @type {(() => void) | undefined} */
let stopLive;
/** @param {ReturnType<typeof import('../state.js').createState>} state @param {{info?: Record<string, any>}} [ctx] */
export function renderResults(state, ctx = {}) {
  stopLive?.();
  const { config } = state.get();
  const kit = config.data_source?.type === 'api' ? ctx.info?.[config.data_source.provider] : undefined;
  const items = kit?.sample?.items ?? [];
  const choices = fieldChoices(config, ctx.info);
  /** The value a part had when it was switched off, so switching it on again brings it back. @type {Record<string, string>} */
  const remembered = {};
  const preview = h('div', { class: 'result-sample', 'aria-label': 'One result, as it will look' });
  const rows = h('div', { class: 'stack' });
  const section = h('section', { class: 'panel step-panel' }, h('h2', {}, 'What does each result show?'),
    h('p', { class: 'sub' }, 'This is one result, as it will look. Switch its parts on or off, and choose what each one shows.'), preview, rows);
  const fields = () => state.get().config.results?.fields ?? {};
  /** @param {string} key @param {string} value */
  const set = (key, value) => state.update((s) => ({ ...s, config: setIn(s.config, ['results', 'fields', key], value) }), 'text');
  /** One real result, drawn by the app's own layout from the sample. */
  function drawPreview() {
    const { config: now } = state.get();
    const layout = get('layout', now.results?.layout);
    applyTheme(preview, now.theme); // the card wears the app's own look
    preview.replaceChildren(items.length && layout ? layout.render([items[0]], fields()) : h('p', { class: 'hint' }, 'There is no example result for this source.'));
  }
  function draw() {
    const now = fields();
    rows.replaceChildren(...SLOTS.map(([key, name]) => {
      const value = String(now[key] ?? '');
      const on = value !== '';
      const own = on && !matchChoice(value, choices.filter((c) => slotChoices(key, [c]).length));
      const options = slotChoices(key, choices);
      const toggle = /** @type {HTMLInputElement} */ (h('input', { type: 'checkbox', id: `show-${key}`, checked: on, disabled: key === 'title', 'aria-label': `Show ${name}` }));
      toggle.addEventListener('change', () => {
        if (toggle.checked) set(key, remembered[key] ?? options[0]?.value ?? '');
        else { remembered[key] = String(fields()[key] ?? ''); set(key, ''); }
        draw();
        drawPreview();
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
        if (select.value === OWN) { set(key, fields()[key] ? String(fields()[key]) : ' '); draw(); /** @type {HTMLElement | null} */ (rows.querySelector(`#own-${key}`))?.focus(); }
        else { set(key, select.value); draw(); }
        drawPreview();
      });
      const text = textField({ label: `${name} text`, value: own ? value.trim() : '', hint: 'Plain words, with {{value}} where a result value should go, like "{{distance_m}} m away".', onInput: (v) => { set(key, v); drawPreview(); } });
      text.hidden = !own;
      text.querySelector('input')?.setAttribute('id', `own-${key}`);
      text.querySelector('label')?.setAttribute('for', `own-${key}`);
      return h('div', { class: `part${on ? ' on' : ''}`, 'data-part': key },
        h('label', { class: 'part-switch', for: `show-${key}` }, toggle, h('span', {}, name)),
        h('div', { class: 'field' }, select), text);
    }));
  }
  draw();
  drawPreview();
  stopLive = state.subscribe(() => drawPreview());
  return section;
}
