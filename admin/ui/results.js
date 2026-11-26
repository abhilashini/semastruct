// @ts-check
// The Results section: which part of each result fills each slot of the card.
import { h } from '../../core/dom.js';
import { resultPlaceholders } from '../hints.js';
import { setIn } from '../model.js';
import { textField } from './field.js';

const FIELDS = [
  ['title', 'Title'],
  ['subtitle', 'Subtitle'],
  ['image', 'Image'],
  ['link', 'Link'],
  ['body', 'Body'],
];

/** The suggestions follow the provider, so rebuild when it changes. */
export const signature = (/** @type {any} */ config) => `${config.data_source?.type}:${config.data_source?.provider ?? ''}`;

/** @param {ReturnType<typeof import('../state.js').createState>} state @param {{info?: Record<string, any>}} [ctx] */
export function renderResults(state, ctx = {}) {
  const { config } = state.get();
  const fields = config.results?.fields ?? {};
  const kit = config.data_source?.type === 'api' ? ctx.info?.[config.data_source.provider] : undefined;
  const suggest = /** @type {Record<string, string>} */ (resultPlaceholders(kit));
  const inputs = FIELDS.map(([key, label]) =>
    textField({
      label, value: fields[key] ?? '', placeholder: suggest[key] || undefined,
      onInput: (v) => state.update((s) => ({ ...s, config: setIn(s.config, ['results', 'fields', key], v) }), 'text'),
    }),
  );
  return h('section', { class: 'panel' }, h('h2', {}, 'Result fields'),
    h('p', { class: 'hint' }, `A path into each result${suggest.title ? ` (for this provider, ${suggest.title})` : ''}, or a template with {{path}} parts. Leave a slot empty to hide it. The layout is chosen in the Look section.`),
    inputs);
}
