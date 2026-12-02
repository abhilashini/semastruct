// @ts-check
// The Look step: start from a style, fine-tune if you want, pick an accent. The app's own look shows in the preview;
// these controls keep the admin's look, whatever is chosen.
import { h } from '../../dom.js';
import { names } from '../../registry.js';
import { DEFAULT_ACCENT, LOOKS } from '../../themes.js';
import { PRESETS, applyPreset, lookOf, presetOf, setLook } from '../looks.js';
import { setIn } from '../model.js';
import { drawer } from './field.js';
const cap = (/** @type {string} */ s) => s.charAt(0).toUpperCase() + s.slice(1);
const NAMES = /** @type {Record<string, string>} */ ({ 'cover-left': 'Picture on the left', 'cover-right': 'Picture on the right', beside: 'Results beside', duotone: 'Two tone', stack: 'One column', highlight: 'One big result', index: 'List', stepper: 'One at a time' });
const GROUPS = /** @type {[string, string][]} */ ([
  ['structure', 'How people answer'], ['layout', 'Page layout'], ['voice', 'Type'], ['backdrop', 'Background'], ['cover', 'Picture'], ['results', 'How results look'],
]);
/** Rebuilt when a choice changes, so the pressed states stay right. Focus is restored by data-key. */
export const signature = (/** @type {any} */ config) => `${JSON.stringify(config.theme ?? {})}|${config.results?.layout}`;
/** @param {ReturnType<typeof import('../state.js').createState>} state */
export function renderLook(state) {
  const { config } = state.get();
  const now = /** @type {Record<string, string>} */ (lookOf(config));
  const preset = presetOf(config);
  const accent = config.theme?.accent ?? DEFAULT_ACCENT;
  const mode = config.theme?.mode ?? 'auto';
  const update = (/** @type {(c: any) => any} */ fn) => state.update((s) => ({ ...s, config: fn(s.config) }), 'structure');
  const presets = PRESETS.map((p) => h('button', { type: 'button', class: `preset${preset === p.id ? ' on' : ''}`, 'aria-pressed': String(preset === p.id), 'data-key': `preset:${p.id}`, onclick: () => update((c) => applyPreset(c, p.id)) },
    h('b', {}, p.name), h('span', {}, p.note)));
  const group = (/** @type {string} */ key, /** @type {string} */ question) => {
    const list = key === 'results' ? names('layout').filter((n) => n !== 'response') : LOOKS[key];
    return h('div', { class: 'dim' }, h('h3', {}, question), h('div', { class: 'opts', role: 'group', 'aria-label': question },
      list.map((name) => h('button', { type: 'button', 'aria-pressed': String(now[key] === name), 'data-key': `${key}:${name}`, onclick: () => update((c) => setLook(c, key, name)) }, NAMES[name] ?? cap(name)))));
  };
  const swatches = names('accent').map((name) =>
    h('button', { type: 'button', class: 'swatch', 'data-accent': name, title: cap(name), 'aria-label': `Accent ${name}`, 'aria-pressed': String(name === accent), 'data-key': `accent:${name}`, onclick: () => update((c) => setIn(c, ['theme', 'accent'], name)) }));
  const modes = names('mode').map((name) => h('button', { type: 'button', 'aria-pressed': String(name === mode), 'data-key': `mode:${name}`, onclick: () => update((c) => setIn(c, ['theme', 'mode'], name)) }, cap(name)));
  return h('section', { class: 'panel step-panel' },
    h('h2', {}, 'Choose a style'),
    h('p', { class: 'sub' }, 'Start from a ready-made style. Adjust the details only if you want to.'),
    h('div', { class: 'presets' }, presets),
    drawer('look-details', 'Adjust details', GROUPS.filter(([k]) => !(k === 'results' && config.data_source?.type === 'local_matrix')).map(([k, q]) => group(k, q))),
    h('div', { class: 'dim' }, h('h3', {}, 'Accent'), h('div', { class: 'swatches', role: 'group', 'aria-label': 'Accent color' }, swatches)),
    h('div', { class: 'dim' }, h('h3', {}, 'Light or dark mode'), h('div', { class: 'opts', role: 'group', 'aria-label': 'Mode' }, modes), h('p', { class: 'hint' }, "Auto follows the visitor's system setting.")),
    h('div', { class: 'note' }, h('b', {}, 'Whatever the style,'), ' visitors see what they chose as buttons they can change, and a link they can share.'));
}
