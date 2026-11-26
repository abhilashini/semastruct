// @ts-check
// Theme presets: named accents and modes only, never free colors or CSS.
// The look of each preset lives in core/style.css. An app's extend.js can register more.
import { register } from './registry.js';

export const ACCENTS = ['violet', 'teal', 'blue', 'green', 'orange', 'rose'];
export const MODES = ['auto', 'light', 'dark'];

for (const name of ACCENTS) register('accent', name, {});
for (const name of MODES) register('mode', name, {});

/**
 * Mark an element with its theme. CSS variables are scoped to these attributes.
 * @param {{dataset: Record<string, string | undefined>}} target
 * @param {{accent?: string, mode?: string}} [theme]
 */
export function applyTheme(target, theme = {}) {
  target.dataset.accent = theme.accent ?? 'violet';
  target.dataset.mode = theme.mode ?? 'auto';
}
