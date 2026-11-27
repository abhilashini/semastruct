// @ts-check
// The Results step, first half: what each result shows. Click a spot on the card, then click a real value from the first result.
import { h } from '../../dom.js';
import { fieldChoices, matchChoice, sampleOf, slotChoices } from '../fields.js';
import { setIn } from '../model.js';
import { textField } from './field.js';
/** The spots on a result, in the order a person reads them. [config key, name shown] */
const SLOTS = [['title', 'Headline'], ['subtitle', 'Small print'], ['link', 'Link'], ['image', 'Picture'], ['body', 'Details']];
/** The choices follow the source, so rebuild when it changes. */
export const signature = (/** @type {any} */ config) => `${config.data_source?.type}:${config.data_source?.provider ?? ''}`;
/** @param {ReturnType<typeof import('../state.js').createState>} state @param {{info?: Record<string, any>}} [ctx] */
export function renderResults(state, ctx = {}) {
  const { config } = state.get();
  const kit = config.data_source?.type === 'api' ? ctx.info?.[config.data_source.provider] : undefined;
  const items = kit?.sample?.items ?? [];
  const choices = fieldChoices(config, ctx.info);
  /** @type {string | null} the spot waiting for a value */
  let armed = null;
  const box = h('div', { class: 'stack' });
  const section = h('section', { class: 'panel step-panel' }, h('h2', {}, 'What do people get back?'), h('p', { class: 'sub', id: 'results-sub' }), box);
  const fields = () => state.get().config.results?.fields ?? {};
  /** @param {string} key @param {string} value */
  const set = (key, value) => state.update((s) => ({ ...s, config: setIn(s.config, ['results', 'fields', key], value) }), 'text');
  /** What a spot holds, in words: the value's name and a real example, or the text typed. @param {string} value */
  const describe = (value) => {
    const c = matchChoice(value, choices);
    if (!c) return h('code', {}, value);
    const eg = sampleOf(c.value, items);
    return h('span', {}, c.label, eg ? h('span', { class: 'fine' }, ` · ${eg}`) : null);
  };
  function draw() {
    const now = fields();
    const sub = /** @type {HTMLElement} */ (section.querySelector('#results-sub'));
    sub.textContent = armed
      ? `Now click the value that should go in "${SLOTS.find(([k]) => k === armed)?.[1]}".`
      : choices.length ? 'Click a spot on the card, then click a real value from the first result.' : 'There are no example values for this source. Write what each spot should show.';
    const spots = SLOTS.map(([key, name]) => {
      const value = String(now[key] ?? '');
      const own = textField({ label: `${name} (your own path or template)`, value, hint: 'A path into each result, or a template with {{path}} parts.', onInput: (v) => set(key, v) });
      return h('div', { class: 'slot-wrap' },
        h('div', { class: `slotbox${value ? ' on' : ''}${armed === key ? ' armed' : ''}`, role: 'button', tabindex: '0', 'aria-pressed': String(armed === key), 'aria-label': `${name}. ${value ? 'Filled' : 'Empty'}. Click to choose its value`, 'data-slot': key,
          onclick: () => { armed = armed === key ? null : key; draw(); },
          onkeydown: (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); armed = armed === key ? null : key; draw(); } } },
          h('div', {}, h('b', {}, name), h('div', {}, value ? describe(value) : h('span', { class: 'fine' }, 'Nothing. Click, then pick a value below.'))),
          value ? h('button', { type: 'button', class: 'mini', 'aria-label': `Clear ${name}`, onclick: (/** @type {Event} */ e) => { e.stopPropagation(); set(key, ''); draw(); } }, 'clear') : null),
        h('details', { class: 'more' }, h('summary', {}, 'Write your own'), own));
    });
    const values = choices.map((c) => {
      const fits = !armed || slotChoices(armed, [c]).length > 0;
      const eg = sampleOf(c.value, items);
      return h('button', { type: 'button', class: 'val', disabled: !fits, 'data-value': c.value, title: fits ? '' : 'That kind of value does not fit this spot',
        onclick: () => { if (!armed) { armed = SLOTS.map(([k]) => k).find((k) => !fields()[k] && slotChoices(k, [c]).length) ?? null; if (!armed) return; } set(armed, c.value); armed = null; draw(); } },
        h('small', {}, c.label), eg || '—');
    });
    box.replaceChildren(h('div', { class: 'cardmock' }, spots),
      choices.length ? h('div', {}, h('p', { class: 'hint' }, `What ${kit?.label ?? 'the source'} gave back for its first result:`), h('div', { class: 'vals' }, values)) : null);
  }
  draw();
  return section;
}
