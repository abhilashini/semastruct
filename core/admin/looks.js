// @ts-check
// The look as the author sees it: a few named presets, and the same choices one by one. DOM-free.
import { DEFAULT_LOOK, LOOKS } from '../themes.js';
/** @typedef {{style: string, fields: string, density: string, surface: string, flow: string, layout: string}} Look */
/** Presets set several choices at once. `layout` is the results layout. */
export const PRESETS = /** @type {{id: string, name: string, note: string, look: Look}[]} */ ([
  { id: 'plain', name: 'Plain', note: 'Clean and neutral', look: { style: 'plain', fields: 'pills', density: 'balanced', surface: 'card', flow: 'all', layout: 'grid' } },
  { id: 'guide', name: 'Field guide', note: 'Paper, serif, numbered', look: { style: 'fieldguide', fields: 'list', density: 'spacious', surface: 'flat', flow: 'all', layout: 'list' } },
  { id: 'concierge', name: 'Concierge', note: 'Glass, one question at a time', look: { style: 'midnight', fields: 'chat', density: 'balanced', surface: 'card', flow: 'one', layout: 'highlight' } },
  { id: 'tool', name: 'Quick tool', note: 'Terminal, dense, all at once', look: { style: 'terminal', fields: 'segmented', density: 'dense', surface: 'outlined', flow: 'all', layout: 'timeline' } },
  { id: 'pocket', name: 'Playful pocket', note: 'Sticker book, round, friendly', look: { style: 'pocket', fields: 'tiles', density: 'balanced', surface: 'raised', flow: 'one', layout: 'grid' } },
  { id: 'poster', name: 'Poster', note: 'Loud and flat', look: { style: 'poster', fields: 'tiles', density: 'balanced', surface: 'raised', flow: 'all', layout: 'list' } },
]);
/** The look a config has now, with defaults filled in. @param {any} config @returns {Look} */
export function lookOf(config) {
  const theme = config?.theme ?? {};
  const out = /** @type {any} */ ({ layout: config?.results?.layout ?? 'grid' });
  for (const key of Object.keys(LOOKS)) out[key] = theme[key] ?? DEFAULT_LOOK[key];
  return out;
}
/** The preset that matches the config exactly, if any. @param {any} config */
export function presetOf(config) {
  const now = lookOf(config);
  const matrix = config?.data_source?.type === 'local_matrix';
  return PRESETS.find((p) => Object.entries(p.look).every(([k, v]) => (matrix && k === 'layout') || now[k] === v))?.id ?? null;
}
/** Set one choice. A choice equal to its default is left out, so a plain app keeps a small file. @param {any} config @param {string} key @param {string} value */
export function setLook(config, key, value) {
  if (key === 'layout') return { ...config, results: { ...config.results, layout: value } };
  const theme = { ...(config.theme ?? {}) };
  if (value === undefined || value === DEFAULT_LOOK[key]) delete theme[key];
  else theme[key] = value;
  const { theme: _old, ...rest } = config;
  return Object.keys(theme).length ? { ...rest, theme } : rest;
}
/** Apply a preset: all its choices, leaving the accent and mode alone. @param {any} config @param {string} id */
export function applyPreset(config, id) {
  const preset = PRESETS.find((p) => p.id === id);
  if (!preset) return config;
  const matrix = config?.data_source?.type === 'local_matrix'; // a matrix app always shows its response, so a preset leaves the results layout
  return Object.entries(preset.look).reduce((c, [k, v]) => (matrix && k === 'layout' ? c : setLook(c, k, v)), config);
}
