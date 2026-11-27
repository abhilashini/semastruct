// @ts-check
import { h } from '../dom.js';
import { resolveFields } from '../fields.js';
/** A vertical line of moments: good for anything with an order, such as nearest first. */
export default {
  /** @param {any[]} items @param {Record<string, string>} fields */
  render(items, fields) {
    const moments = items.map((item) => {
      const f = resolveFields(fields, item);
      const title = f.link ? h('a', { href: f.link, target: '_blank', rel: 'noopener noreferrer' }, f.title) : f.title;
      return h('li', { class: 'moment' }, h('h3', {}, title), f.subtitle ? h('p', { class: 'muted' }, f.subtitle) : null, f.body ? h('p', {}, f.body) : null);
    });
    return h('ol', { class: 'timeline' }, moments);
  },
};
