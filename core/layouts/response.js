// @ts-check
import { h } from '../dom.js';
import { get } from '../registry.js';
import '../blocks/index.js';
/** A matrix response: its content blocks one after another, each group saying which answers it came from. */
export default {
  /** @param {any[]} items */
  render(items) {
    /** @type {any[]} */
    const out = [];
    let lastEntry = -1;
    for (const item of items) {
      const block = get('block', item.type);
      if (item.entry !== lastEntry && Array.isArray(item.because) && item.because.length) {
        out.push(h('p', { class: 'because' }, `Because you chose ${item.because.join(', ')}`));
      }
      lastEntry = item.entry;
      out.push(block ? block.render(item) : h('p', { class: 'block-text' }, item.text ?? ''));
    }
    return h('div', { class: 'response' }, out);
  },
};
