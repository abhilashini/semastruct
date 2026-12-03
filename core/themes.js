// @ts-check
// Theme presets: names only, never free colors or CSS. The look of each name lives in core/style.css
// and core/looks.css. An app's extend.js can register more names.
import { register } from './registry.js';
export const ACCENTS = ['lagoon', 'tangerine', 'blush', 'mist', 'matcha'];
export const MODES = ['auto', 'light', 'dark'];
/** The look is a few small choices. Each is a name. */
export const LOOKS = /** @type {Record<string, string[]>} */ ({
  structure: ['index', 'sentence', 'stepper', 'strip', 'compact'], // how the questions are asked (compact: a dropdown on one line)
  layout: ['stack', 'beside', 'cover-left', 'cover-right', 'duotone'], // where the questions, the picture and the results sit
  size: ['small', 'medium', 'large'], // how much room the questions and answers take: large is airy, small keeps a side-by-side page tidy
  voice: ['sans', 'serif', 'poster', 'studio', 'marker'], // type, corners, and how boxes and headings are marked
  backdrop: ['plain', 'wash', 'dots', 'zigzag', 'waves'], // what sits behind the page
  cover: ['orbit', 'rings', 'quote', 'stripes', 'running', 'meditating', 'jumping'], // the picture beside the questions, or before results arrive
});
/** What a config that says nothing gets. */
export const DEFAULT_LOOK = /** @type {Record<string, string>} */ ({ structure: 'index', layout: 'stack', size: 'medium', voice: 'sans', backdrop: 'plain', cover: 'orbit' });
export const DEFAULT_ACCENT = 'lagoon';
/** The covers that are drawings (files in core/covers/), as opposed to patterns drawn in CSS. */
export const DOODLES = ['running', 'meditating', 'jumping'];
/** The question types a sentence can hold inline. Others (multiple choice) stay as a normal field under the sentence. */
export const SENTENCE_TYPES = ['single', 'slider', 'text'];
/** The registry kind a look choice is kept under. The page layout is `page`, so it is never mixed up with the results layouts (`layout`: list, grid, ...). @param {string} key */
export const lookKind = (key) => (key === 'layout' ? 'page' : key);
/** The keys a config's `theme` may hold. */
export const THEME_KEYS = ['accent', 'mode', ...Object.keys(LOOKS)];
for (const name of ACCENTS) register('accent', name, {});
for (const name of MODES) register('mode', name, {});
for (const [key, list] of Object.entries(LOOKS)) for (const name of list) register(lookKind(key), name, {});
/**
 * Mark an element with its theme. CSS variables are scoped to these attributes.
 * @param {{dataset: Record<string, string | undefined>}} target
 * @param {Record<string, string | undefined>} [theme]
 */
export function applyTheme(target, theme = {}) {
  target.dataset.accent = theme.accent ?? DEFAULT_ACCENT;
  target.dataset.mode = theme.mode ?? 'auto';
  for (const kind of Object.keys(LOOKS)) target.dataset[kind] = theme[kind] ?? DEFAULT_LOOK[kind];
}
