// @ts-check
import { h } from '../dom.js';
import { resolveFields } from '../fields.js';

/** Compact rows: title, subtitle, optional body. */
export default {
  /** @param {any[]} items @param {Record<string, string>} fields */
  render(items, fields) {
    const rows = items.map((item) => {
      const f = resolveFields(fields, item);
      const title = f.link ? h('a', { href: f.link, target: '_blank', rel: 'noopener noreferrer' }, f.title) : f.title;
      return h('li', { class: 'row' }, h('strong', {}, title), f.subtitle ? h('span', { class: 'muted' }, f.subtitle) : null, f.body ? h('p', {}, f.body) : null);
    });
    return h('ul', { class: 'list' }, rows);
  },
};
