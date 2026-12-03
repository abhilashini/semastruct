// @ts-check
// The look as the author sees it: a few ready-made starting points, and the same choices one by one. DOM-free.
import { DEFAULT_ACCENT, DEFAULT_LOOK, SENTENCE_TYPES } from '../themes.js';
/** @typedef {{accent: string, structure: string, layout: string, size: string, voice: string, backdrop: string, cover: string, results: string}} Look */
/** The choices that live in `theme`. `results` is the results layout, kept in `results.layout`. */
export const THEME_CHOICES = ['accent', 'structure', 'layout', 'size', 'voice', 'backdrop', 'cover'];
/** Starting points set every choice at once. `results` is left alone for an app that writes its own replies. */
export const PRESETS = /** @type {{id: string, name: string, note: string, look: Look}[]} */ ([
  { id: 'quiet-notebook', name: 'Quiet notebook', note: 'Plain page, serif, one list.', look: { accent: 'mist', structure: 'index', layout: 'stack', size: 'medium', voice: 'serif', backdrop: 'plain', cover: 'orbit', results: 'list' } },
  { id: 'sticker-book', name: 'Sticker book', note: 'Round and friendly, one question at a time.', look: { accent: 'tangerine', structure: 'stepper', layout: 'cover-left', size: 'medium', voice: 'marker', backdrop: 'wash', cover: 'jumping', results: 'grid' } },
  { id: 'studio', name: 'Studio', note: 'Bold outlines and a zigzag edge.', look: { accent: 'blush', structure: 'sentence', layout: 'cover-right', size: 'medium', voice: 'studio', backdrop: 'zigzag', cover: 'running', results: 'highlight' } },
  { id: 'two-tone', name: 'Two tone', note: 'The form on colour, the results on white.', look: { accent: 'lagoon', structure: 'strip', layout: 'duotone', size: 'medium', voice: 'sans', backdrop: 'wash', cover: 'meditating', results: 'list' } },
  { id: 'open-air', name: 'Open air', note: 'A sentence with the results beside it.', look: { accent: 'mist', structure: 'sentence', layout: 'beside', size: 'medium', voice: 'sans', backdrop: 'dots', cover: 'rings', results: 'timeline' } },
  { id: 'ripple', name: 'Ripple', note: 'Wavy edges and a quote.', look: { accent: 'lagoon', structure: 'index', layout: 'cover-left', size: 'medium', voice: 'marker', backdrop: 'waves', cover: 'quote', results: 'list' } },
]);
const isMatrix = (/** @type {any} */ config) => config?.data_source?.type === 'local_matrix';
/** The look a config has now, with defaults filled in. @param {any} config @returns {Look} */
export function lookOf(config) {
  const theme = config?.theme ?? {};
  const out = /** @type {any} */ ({ accent: theme.accent ?? DEFAULT_ACCENT, results: config?.results?.layout ?? 'list' });
  for (const key of Object.keys(DEFAULT_LOOK)) out[key] = theme[key] ?? DEFAULT_LOOK[key];
  return out;
}
/** The starting point that matches the config exactly, if any. @param {any} config */
export function presetOf(config) {
  const now = /** @type {Record<string, string>} */ (lookOf(config));
  return PRESETS.find((p) => Object.entries(p.look).every(([k, v]) => (isMatrix(config) && k === 'results') || now[k] === v))?.id ?? null;
}
/** Set one choice. A choice equal to its default is left out, so a plain app keeps a small file. @param {any} config @param {string} key @param {string} value */
export function setLook(config, key, value) {
  if (key === 'results') return { ...config, results: { ...config.results, layout: value } };
  const theme = { ...(config.theme ?? {}) };
  if (value === undefined || value === (key === 'accent' ? DEFAULT_ACCENT : DEFAULT_LOOK[key])) delete theme[key];
  else theme[key] = value;
  const { theme: _old, ...rest } = config;
  return Object.keys(theme).length ? { ...rest, theme } : rest;
}
/** Apply a starting point: all its choices, leaving the light or dark mode alone. @param {any} config @param {string} id */
export function applyPreset(config, id) {
  const preset = PRESETS.find((p) => p.id === id);
  if (!preset) return config;
  return Object.entries(preset.look).reduce((c, [k, v]) => (isMatrix(config) && k === 'results' ? c : setLook(c, k, v)), config);
}
/** The fill of each accent, for the swatches in the admin (which has none of the apps' styles). A test keeps these equal to core/style.css. */
export const ACCENT_FILL = /** @type {Record<string, string>} */ ({ lagoon: '#0d7a85', tangerine: '#ff8a3d', blush: '#ffbfd0', mist: '#b9ccff', matcha: '#9ccb5c' });
/** The layouts where the cover picture is on the page. A drawing also shows in the results pane before there are results. */
export const COVER_LAYOUTS = ['cover-left', 'cover-right', 'duotone', 'beside'];
/** How many questions still need words for the sentence, out of how many can be in it. @param {any} config */
export function sentenceWords(config) {
  const inSentence = (config?.questions ?? []).filter((/** @type {any} */ q) => SENTENCE_TYPES.includes(q.type));
  return { asked: config?.theme?.structure === 'sentence', total: inSentence.length, missing: inSentence.filter((/** @type {any} */ q) => !String(q.phrase ?? '').trim()).length };
}
/** Set one part of the quote. Empty parts are left out, and with nothing left there is no quote at all. @param {any} config @param {'text' | 'by' | 'role'} part @param {string} value */
export function setQuote(config, part, value) {
  const quote = { ...(config.quote ?? {}), [part]: value };
  for (const k of Object.keys(quote)) if (!String(quote[k]).trim()) delete quote[k];
  const { quote: _old, ...rest } = config;
  return Object.keys(quote).length ? { ...rest, quote } : rest;
}
