// @ts-check
// The Results section: which part of each result fills each slot of the card.
import { h } from '../../core/dom.js';
import { setIn } from '../model.js';
import { textField } from './field.js';

const FIELDS = [
  ['title', 'Title', 'snippet.title'],
  ['subtitle', 'Subtitle', 'snippet.channelTitle'],
  ['image', 'Image', 'snippet.thumbnails.medium.url'],
  ['link', 'Link', 'https://www.youtube.com/watch?v={{id.videoId}}'],
  ['body', 'Body', 'text'],
];

/** Static: the five inputs never change shape. */
export const signature = () => '';

/** @param {ReturnType<typeof import('../state.js').createState>} state */
export function renderResults(state) {
  const fields = state.get().config.results?.fields ?? {};
  const inputs = FIELDS.map(([key, label, example]) =>
    textField({
      label, value: fields[key] ?? '', placeholder: example,
      onInput: (v) => state.update((s) => ({ ...s, config: setIn(s.config, ['results', 'fields', key], v) }), 'text'),
    }),
  );
  return h('section', { class: 'panel' }, h('h2', {}, 'Result fields'),
    h('p', { class: 'hint' }, 'A path into each result (snippet.title), or a template with {{path}} parts. Leave a slot empty to hide it. The layout is chosen in the Look section.'),
    inputs);
}
