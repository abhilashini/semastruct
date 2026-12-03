// @ts-check
// The Look step: start from a ready-made look, then change anything. Every choice is shown as a small picture. The preview beside it
// (a window of its own) shows the real app as you go. Nothing here changes how the admin itself looks.
import { h } from '../../dom.js';
import { names } from '../../registry.js';
import { LOOKS, lookKind } from '../../themes.js';
import { suggestedWhen } from '../fields.js';
import { ACCENT_FILL, COVER_LAYOUTS, PRESETS, applyPreset, lookOf, presetOf, sentenceWords, setLook, setQuote } from '../looks.js';
import { setIn } from '../model.js';
import { textField } from './field.js';
import { thumb } from './thumbs.js';
const cap = (/** @type {string} */ s) => s.charAt(0).toUpperCase() + s.slice(1);
/** Plain words for the choices. A name not listed here is shown with a capital letter. */
const WORDS = /** @type {Record<string, string>} */ ({
  small: 'Small', medium: 'Medium', large: 'Large',
  index: 'List', sentence: 'Sentence', stepper: 'One at a time', strip: 'Strip', compact: 'Dropdown',
  stack: 'One column', beside: 'Results beside', 'cover-left': 'Picture left', 'cover-right': 'Picture right', duotone: 'Two tone',
  meditating: 'Calm', highlight: 'One big', grid: 'Cards', list: 'List', response: 'Written',
});
const GROUPS = /** @type {{key: string, title: string, sub: string}[]} */ ([
  { key: 'structure', title: 'How people answer', sub: 'A list, a sentence with blanks, one question at a time, a strip of cells, or a dropdown on one line.' },
  { key: 'layout', title: 'Page layout', sub: 'Where the questions, the picture and the results sit.' },
  { key: 'size', title: 'Size', sub: 'How much room the questions and answers take. Small keeps a side-by-side page tidy.' },
  { key: 'voice', title: 'Type', sub: 'The voice of the words, and the shape of the boxes.' },
  { key: 'accent', title: 'Colour', sub: 'One colour carries the whole page.' },
  { key: 'backdrop', title: 'Background', sub: 'What sits behind the page.' },
  { key: 'cover', title: 'Picture', sub: 'Shown next to the questions.' },
  { key: 'results', title: 'How results look', sub: 'A list, cards, one big result, or a timeline.' },
]);
/** Rebuilt when a choice changes, so the pressed states stay right. Focus is restored by data-key. */
export const signature = (/** @type {any} */ config) => `${JSON.stringify(config.theme ?? {})}|${config.results?.layout}|${config.data_source?.type}|${sentenceWords(config).missing}`;
/** @param {ReturnType<typeof import('../state.js').createState>} state @param {{goTo?: (step: string) => void, info?: Record<string, any>}} [ctx] */
export function renderLook(state, ctx = {}) {
  const { config } = state.get();
  const now = /** @type {Record<string, string>} */ (lookOf(config));
  const preset = presetOf(config);
  const matrix = config.data_source?.type === 'local_matrix';
  const mode = config.theme?.mode ?? 'auto';
  const update = (/** @type {(c: any) => any} */ fn, kind = 'structure') => state.update((s) => ({ ...s, config: fn(s.config) }), /** @type {any} */ (kind));
  const section = (/** @type {string} */ title, /** @type {string} */ sub, /** @type {any[]} */ body, /** @type {string} */ cls = '') => h('div', { class: `sect ${cls}`.trim() }, h('h3', {}, title), h('p', { class: 'sub' }, sub), ...body);
  /** One group of choices, each a picture and a word. */
  const group = (/** @type {{key: string, title: string, sub: string}} */ g) => {
    const list = g.key === 'results' ? names('layout').filter((n) => n !== 'response') : LOOKS[g.key] ?? names(lookKind(g.key));
    const off = g.key === 'cover' && !COVER_LAYOUTS.includes(now.layout);
    const wide = g.key === 'cover' || g.key === 'results';
    const sub = off ? 'Shown by the picture, two-tone and results-beside layouts.' : g.sub;
    return section(g.title, sub, [h('div', { class: `grid${wide ? ' wide' : ''}`, role: 'group', 'aria-label': g.title },
      list.map((name) => h('button', { type: 'button', class: 'opt-b', 'aria-pressed': String(now[g.key] === name), 'data-key': `${g.key}:${name}`, onclick: () => update((c) => withTime(setLook(c, g.key, name), g.key, name)) },
        thumb(g.key, name), WORDS[name] ?? cap(name))))], off ? 'off' : '');
  };
  /** Choosing the timeline fills in "Time or date" from the provider's sample, when the sample has one and nothing is set. */
  const withTime = (/** @type {any} */ c, /** @type {string} */ key, /** @type {string} */ name) => {
    if (key !== 'results' || name !== 'timeline' || c.results?.fields?.when) return c;
    const found = suggestedWhen(c, ctx.info);
    return found ? setIn(c, ['results', 'fields', 'when'], found) : c;
  };
  const swatches = names('accent').map((name) => h('button', { type: 'button', class: 'opt-b', 'aria-pressed': String(now.accent === name), 'aria-label': `Accent ${name}`, 'data-key': `accent:${name}`, onclick: () => update((c) => setLook(c, 'accent', name)) },
    thumb('accent', name), cap(name)));
  const accentGroup = section('Colour', 'One colour carries the whole page.', [h('div', { class: 'grid', role: 'group', 'aria-label': 'Accent color' }, swatches)]);
  const words = sentenceWords(config);
  const notice = words.asked && words.missing
    ? h('div', { class: 'note sentence-note', role: 'status' }, h('b', {}, 'The sentence needs words. '), `${words.missing} of ${words.total} questions have none yet, such as "I am feeling" before the answer. `,
      ctx.goTo ? h('button', { type: 'button', class: 'link', onclick: () => ctx.goTo?.('questions') }, 'Write them in Questions') : null)
    : null;
  const starts = PRESETS.map((p) => h('button', { type: 'button', class: `preset${preset === p.id ? ' on' : ''}`, 'aria-pressed': String(preset === p.id), 'data-key': `preset:${p.id}`, onclick: () => update((c) => applyPreset(c, p.id)) },
    h('b', {}, p.name), h('span', {}, p.note), h('span', { class: 'dots', 'aria-hidden': 'true' }, [ACCENT_FILL[p.look.accent], '#1f1d1a', '#e9e5dc'].map((c) => h('i', { style: `background:${c}` })))));
  const quoteNeeded = now.cover === 'quote' && COVER_LAYOUTS.includes(now.layout);
  const quote = quoteNeeded ? h('div', { class: 'quote-fields' },
    textField({ label: 'The quote', path: '$.quote.text', value: config.quote?.text ?? '', hint: 'Shown beside the questions. Without it, the picture shows your description.', multiline: true, rows: 3, onInput: (v) => update((c) => setQuote(c, 'text', v), 'text') }),
    h('div', { class: 'two' }, textField({ label: 'Whose words', value: config.quote?.by ?? '', onInput: (v) => update((c) => setQuote(c, 'by', v), 'text') }), textField({ label: 'Their role', value: config.quote?.role ?? '', onInput: (v) => update((c) => setQuote(c, 'role', v), 'text') }))) : null;
  const modes = names('mode').map((name) => h('button', { type: 'button', 'aria-pressed': String(name === mode), 'data-key': `mode:${name}`, onclick: () => update((c) => setIn(c, ['theme', 'mode'], name)) }, cap(name)));
  return h('section', { class: 'panel step-panel look' },
    h('h2', {}, 'How should it look?'),
    h('p', { class: 'sub' }, 'Start from a ready-made look, then change anything. The preview updates as you go.'),
    notice,
    section('Starting points', preset ? `Using \u201c${PRESETS.find((p) => p.id === preset)?.name}\u201d.` : 'Custom. You changed something.', [h('div', { class: 'starts' }, starts)]),
    ...GROUPS.filter((g) => !(g.key === 'results' && matrix)).flatMap((g) => (g.key === 'accent' ? [accentGroup] : g.key === 'cover' ? [group(g), quote] : [group(g)])),
    section('Light or dark', "Auto follows the visitor's device.", [h('div', { class: 'seg', role: 'group', 'aria-label': 'Mode' }, modes)]),
  );
}
