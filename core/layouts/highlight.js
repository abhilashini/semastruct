// @ts-check
import { h } from '../dom.js';
import { resolveFields } from '../fields.js';

/** One prominent result (or a few), with a copy button for the main text. */
export default {
  /** @param {any[]} items @param {Record<string, string>} fields */
  render(items, fields) {
    const blocks = items.map((item) => {
      const f = resolveFields(fields, item);
      const main = f.body || f.title;
      const copy = h('button', { type: 'button', class: 'secondary' }, 'Copy');
      copy.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(main);
          copy.textContent = 'Copied';
        } catch {
          copy.textContent = 'Copy failed';
        }
        setTimeout(() => (copy.textContent = 'Copy'), 1500);
      });
      return h(
        'article',
        { class: 'highlight' },
        f.body && f.title ? h('h3', {}, f.title) : null,
        f.subtitle ? h('p', { class: 'muted' }, f.subtitle) : null,
        h('p', { class: 'big' }, main),
        h('div', { class: 'actions' }, copy, f.link ? h('a', { href: f.link, target: '_blank', rel: 'noopener noreferrer' }, 'Open link') : null),
      );
    });
    return h('div', { class: 'highlights' }, blocks);
  },
};
