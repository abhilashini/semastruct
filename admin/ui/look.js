// @ts-check
// The Look section: layout tiles, accent swatches, and a mode switch. Choices come from the registries.
import { h } from '../../core/dom.js';
import { names } from '../../core/registry.js';
import { setIn } from '../model.js';

const LAYOUT_INFO = /** @type {Record<string, [string, string, number]>} */ ({
  grid: ['Grid', 'Image cards', 4],
  list: ['List', 'Compact rows', 3],
  highlight: ['Highlight', 'One big answer', 1],
});

/** Rebuilt when a choice changes (so the pressed states stay right). Focus is restored by data-key. */
export const signature = (/** @type {any} */ config) => `${config.results?.layout}|${config.theme?.accent ?? ''}|${config.theme?.mode ?? ''}`;

/** @param {ReturnType<typeof import('../state.js').createState>} state */
export function renderLook(state) {
  const { config } = state.get();
  const layout = config.results?.layout;
  const accent = config.theme?.accent ?? 'violet';
  const mode = config.theme?.mode ?? 'auto';
  const set = (/** @type {string[]} */ path, /** @type {string} */ value) => state.update((s) => ({ ...s, config: setIn(s.config, path, value) }), 'structure');
  const cap = (/** @type {string} */ s) => s.charAt(0).toUpperCase() + s.slice(1);

  const tiles = names('layout').map((name) => {
    const [title, note, parts] = LAYOUT_INFO[name] ?? [cap(name), 'Custom layout', 1];
    return h(
      'button',
      { type: 'button', class: 'tile', 'aria-pressed': String(name === layout), 'data-key': `layout:${name}`, onclick: () => set(['results', 'layout'], name) },
      h('span', { class: `icon icon-${name}`, 'aria-hidden': 'true' }, Array.from({ length: parts }, () => h('span'))),
      h('strong', {}, title),
      h('span', { class: 'muted' }, note),
    );
  });

  const swatches = names('accent').map((name) =>
    h('button', { type: 'button', class: 'swatch', 'data-accent': name, title: cap(name), 'aria-label': `Accent ${name}`, 'aria-pressed': String(name === accent), 'data-key': `accent:${name}`, onclick: () => set(['theme', 'accent'], name) }),
  );

  const modes = names('mode').map((name) =>
    h('button', { type: 'button', class: 'seg', 'aria-pressed': String(name === mode), 'data-key': `mode:${name}`, onclick: () => set(['theme', 'mode'], name) }, cap(name)),
  );

  return h(
    'section',
    { class: 'panel' },
    h('h2', {}, 'Look'),
    h('div', { class: 'field' }, h('span', { class: 'label' }, 'Layout'), h('div', { class: 'tiles', role: 'group', 'aria-label': 'Layout' }, tiles)),
    h('div', { class: 'field' }, h('span', { class: 'label' }, 'Accent color'), h('div', { class: 'swatches', role: 'group', 'aria-label': 'Accent color' }, swatches)),
    h('div', { class: 'field' }, h('span', { class: 'label' }, 'Mode'), h('div', { class: 'segmented', role: 'group', 'aria-label': 'Mode' }, modes), h('p', { class: 'hint' }, 'Auto follows the visitor\'s system setting.')),
  );
}
