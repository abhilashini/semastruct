// @ts-check
import { h } from '../dom.js';
import { get } from '../registry.js';
import '../blocks/index.js';
/** A matrix response: its content blocks one after another. What the visitor chose is shown above the results. */
export default {
  /** @param {any[]} items */
  render(items) {
    /** @type {any[]} */
    const out = [];
    for (const item of items) {
      const block = get('block', item.type);
      out.push(block ? block.render(item) : h('p', { class: 'block-text' }, item.text ?? ''));
    }
    return h('div', { class: 'response' }, out);
  },
};
