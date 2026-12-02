// @ts-check
// The look as the author sees it: a few ready-made starting points, and the same choices one by one. DOM-free.
import { DEFAULT_ACCENT, DEFAULT_LOOK } from '../themes.js';
/** @typedef {{accent: string, structure: string, layout: string, voice: string, backdrop: string, cover: string, results: string}} Look */
/** The choices that live in `theme`. `results` is the results layout, kept in `results.layout`. */
export const THEME_CHOICES = ['accent', 'structure', 'layout', 'voice', 'backdrop', 'cover'];
/** Starting points set every choice at once. `results` is left alone for an app that writes its own replies. */
export const PRESETS = /** @type {{id: string, name: string, note: string, look: Look}[]} */ ([
  { id: 'quiet-notebook', name: 'Quiet notebook', note: 'Plain page, serif, one list.', look: { accent: 'mist', structure: 'index', layout: 'stack', voice: 'serif', backdrop: 'plain', cover: 'orbit', results: 'list' } },
  { id: 'sticker-book', name: 'Sticker book', note: 'Round and friendly, one question at a time.', look: { accent: 'tangerine', structure: 'stepper', layout: 'cover-left', voice: 'marker', backdrop: 'wash', cover: 'jumping', results: 'grid' } },
  { id: 'studio', name: 'Studio', note: 'Bold outlines and a zigzag edge.', look: { accent: 'blush', structure: 'sentence', layout: 'cover-right', voice: 'studio', backdrop: 'zigzag', cover: 'running', results: 'highlight' } },
  { id: 'two-tone', name: 'Two tone', note: 'The form on colour, the results on white.', look: { accent: 'lagoon', structure: 'strip', layout: 'duotone', voice: 'sans', backdrop: 'wash', cover: 'meditating', results: 'list' } },
  { id: 'open-air', name: 'Open air', note: 'A sentence with the results beside it.', look: { accent: 'mist', structure: 'sentence', layout: 'beside', voice: 'sans', backdrop: 'dots', cover: 'rings', results: 'timeline' } },
  { id: 'ripple', name: 'Ripple', note: 'Wavy edges and a quote.', look: { accent: 'lagoon', structure: 'index', layout: 'cover-left', voice: 'marker', backdrop: 'waves', cover: 'quote', results: 'list' } },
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
