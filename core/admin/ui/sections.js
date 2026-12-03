// @ts-check
// Keeps each editor section in sync with the state without wiping the field you are typing in.
// A section is rebuilt only when its `signature` (the structure it draws) changes, or on 'load'.
import { h } from '../../dom.js';

/**
 * @typedef {{providers: Record<string, string[]>, goTo?: (step: string) => void}} Context
 * @typedef {{id: string, render: (state: any, ctx: Context) => Node, signature: (config: any) => string}} SectionDef
 */

/**
 * @param {HTMLElement} container
 * @param {ReturnType<typeof import('../state.js').createState>} state
 * @param {Context} ctx
 * @param {SectionDef[]} defs
 */
export function createSections(container, state, ctx, defs) {
  /** @type {Map<string, {slot: HTMLElement, sig: string}>} */
  const slots = new Map();
  for (const def of defs) {
    const slot = h('div', { class: 'section-slot', 'data-section': def.id });
    container.append(slot);
    slots.set(def.id, { slot, sig: '' });
  }

  /** @param {SectionDef} def */
  function build(def) {
    const entry = /** @type {{slot: HTMLElement, sig: string}} */ (slots.get(def.id));
    entry.sig = def.signature(state.get().config);
    // Remember which keyed control had focus (tiles, swatches) so a rebuild does not drop the keyboard.
    const active = document.activeElement;
    const key = active instanceof HTMLElement && entry.slot.contains(active) ? active.dataset.key : undefined;
    try {
      entry.slot.replaceChildren(def.render(state, ctx));
    } catch (err) {
      entry.slot.replaceChildren(h('section', { class: 'panel' }, h('p', { class: 'error-text', role: 'alert' }, `This section could not be drawn (${err instanceof Error ? err.message : 'unknown error'}). Fix the config in the JSON editor below.`)));
    }
    if (key) /** @type {HTMLElement | null} */ (entry.slot.querySelector(`[data-key="${CSS.escape(key)}"]`))?.focus();
  }

  state.subscribe((s, kind) => {
    for (const def of defs) {
      const entry = /** @type {{slot: HTMLElement, sig: string}} */ (slots.get(def.id));
      if (kind === 'load' || kind === 'replace' || def.signature(s.config) !== entry.sig) build(def);
    }
  });

  return { rebuildAll: () => defs.forEach(build) };
}
