// @ts-check
import { h } from '../dom.js';
import { resolveFields } from '../fields.js';

/** Image cards in a responsive grid. */
export default {
  /** @param {any[]} items @param {Record<string, string>} fields */
  render(items, fields) {
    const cards = items.map((item) => {
      const f = resolveFields(fields, item);
      const link = (/** @type {any} */ children) =>
        f.link ? h('a', { href: f.link, target: '_blank', rel: 'noopener noreferrer' }, children) : children;
      return h(
        'article',
        { class: 'card' },
        f.image ? link(h('img', { src: f.image, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' })) : null,
        h('div', { class: 'card-body' }, h('h3', {}, link(f.title)), f.subtitle ? h('p', { class: 'muted' }, f.subtitle) : null, f.body ? h('p', {}, f.body) : null),
      );
    });
    return h('div', { class: 'grid' }, cards);
  },
};
