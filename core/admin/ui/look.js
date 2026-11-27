// @ts-check
// The Look step: start from a voice, fine-tune if you want, pick an accent. The app's own look shows in the preview;
// these controls keep the admin's look, whatever is chosen.
import { h } from '../../dom.js';
import { names } from '../../registry.js';
import { LOOKS } from '../../themes.js';
import { PRESETS, applyPreset, lookOf, presetOf, setLook } from '../looks.js';
import { setIn } from '../model.js';
const cap = (/** @type {string} */ s) => s.charAt(0).toUpperCase() + s.slice(1);
const NAMES = /** @type {Record<string, string>} */ ({ fieldguide: 'Field guide', segmented: 'Segmented', flow_one: 'One at a time', all: 'All at once', one: 'One at a time' });
const GROUPS = /** @type {[string, string][]} */ ([
  ['voice', 'How should it sound?'], ['fields', 'How do people answer?'], ['density', 'How much room?'], ['surface', 'What do the questions sit on?'], ['flow', 'How are they asked?'], ['layout', 'How do the results appear?'],
]);
/** Rebuilt when a choice changes, so the pressed states stay right. Focus is restored by data-key. */
export const signature = (/** @type {any} */ config) => `${JSON.stringify(config.theme ?? {})}|${config.results?.layout}`;
/** @param {ReturnType<typeof import('../state.js').createState>} state */
export function renderLook(state) {
  const { config } = state.get();
  const now = /** @type {Record<string, string>} */ (lookOf(config));
  const preset = presetOf(config);
  const accent = config.theme?.accent ?? 'violet';
  const mode = config.theme?.mode ?? 'auto';
  const update = (/** @type {(c: any) => any} */ fn) => state.update((s) => ({ ...s, config: fn(s.config) }), 'structure');
  const presets = PRESETS.map((p) => h('button', { type: 'button', class: `preset${preset === p.id ? ' on' : ''}`, 'aria-pressed': String(preset === p.id), 'data-key': `preset:${p.id}`, onclick: () => update((c) => applyPreset(c, p.id)) },
    h('b', {}, p.name), h('span', {}, p.note)));
  const group = (/** @type {string} */ key, /** @type {string} */ question) => {
    const list = key === 'layout' ? names('layout') : LOOKS[key];
    return h('div', { class: 'dim' }, h('h3', {}, question), h('div', { class: 'opts', role: 'group', 'aria-label': question },
      list.map((name) => h('button', { type: 'button', 'aria-pressed': String(now[key] === name), 'data-key': `${key}:${name}`, onclick: () => update((c) => setLook(c, key, name)) }, NAMES[name] ?? cap(name)))));
  };
  const swatches = names('accent').map((name) =>
    h('button', { type: 'button', class: 'swatch', 'data-accent': name, title: cap(name), 'aria-label': `Accent ${name}`, 'aria-pressed': String(name === accent), 'data-key': `accent:${name}`, onclick: () => update((c) => setIn(c, ['theme', 'accent'], name)) }));
  const modes = names('mode').map((name) => h('button', { type: 'button', 'aria-pressed': String(name === mode), 'data-key': `mode:${name}`, onclick: () => update((c) => setIn(c, ['theme', 'mode'], name)) }, cap(name)));
  return h('section', { class: 'panel step-panel' },
    h('h2', {}, "What's the voice of this app?"),
    h('p', { class: 'sub' }, 'Start from a feel. Fine-tune only if you want to.'),
    h('div', { class: 'presets' }, presets),
    h('details', { class: 'more' }, h('summary', {}, 'Fine-tune'), GROUPS.map(([k, q]) => group(k, q))),
    h('div', { class: 'dim' }, h('h3', {}, 'Accent'), h('div', { class: 'swatches', role: 'group', 'aria-label': 'Accent color' }, swatches)),
    h('div', { class: 'dim' }, h('h3', {}, 'Light or dark'), h('div', { class: 'opts', role: 'group', 'aria-label': 'Mode' }, modes), h('p', { class: 'hint' }, "Auto follows the visitor's system setting.")),
    h('div', { class: 'note' }, h('b', {}, 'Whatever the voice,'), ' visitors see what they chose as buttons they can change, and a link they can share.'));
}
