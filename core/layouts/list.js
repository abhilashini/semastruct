// @ts-check
import { h } from '../dom.js';
import { resolveFields } from '../fields.js';
/** Compact rows: title, subtitle, optional body. With a picture, it is a thumbnail on the left and the words on the right. */
export default {
  /** @param {any[]} items @param {Record<string, string>} fields */
  render(items, fields) {
    const rows = items.map((item) => {
      const f = resolveFields(fields, item);
      const title = f.link ? h('a', { href: f.link, target: '_blank', rel: 'noopener noreferrer' }, f.title) : f.title;
      const words = [h('strong', {}, title), f.subtitle ? h('span', { class: 'muted' }, f.subtitle) : null, f.body ? h('p', {}, f.body) : null];
      if (!f.image) return h('li', { class: 'row' }, ...words);
      const pic = h('img', { src: f.image, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
      return h('li', { class: 'row has-pic' }, h('span', { class: 'thumb' }, f.link ? h('a', { href: f.link, target: '_blank', rel: 'noopener noreferrer', tabindex: '-1', 'aria-hidden': 'true' }, pic) : pic), h('div', { class: 'row-text' }, ...words));
    });
    return h('ul', { class: 'list' }, rows);
  },
};
