// @ts-check
import { h } from '../dom.js';
import { resolveFields } from '../fields.js';
/** An ISO date, with or without a time: 2026-12-04, 2026-12-04T13:00. */
const ISO = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/;
/** Split a date or date-time into the pieces the left column shows. Anything else is null, and is shown as the words it is. @param {string} text */
export function whenParts(text) {
  const m = ISO.exec(text.trim());
  if (!m) return null;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (date.getMonth() !== Number(m[2]) - 1) return null; // 31 February and the like
  return {
    day: String(Number(m[3])),
    month: date.toLocaleDateString(undefined, { month: 'short' }),
    weekday: date.toLocaleDateString(undefined, { weekday: 'short' }),
    time: m[4] ? `${m[4]}:${m[5]}` : '',
  };
}
/** The left column of one moment. */
function whenCell(/** @type {string} */ text) {
  if (!text) return h('div', { class: 'when' });
  const p = whenParts(text);
  if (!p) return h('div', { class: 'when' }, h('span', { class: 'when-text' }, text));
  return h('div', { class: 'when' }, h('time', { datetime: text.trim() },
    h('span', { class: 'when-day' }, p.day), h('span', { class: 'when-mon' }, `${p.month} \u00b7 ${p.weekday}`), p.time ? h('span', { class: 'when-time' }, p.time) : null));
}
/** A line of moments, in the order they arrive. With a time or date for each, it sits in a column on the left; without, the line and its dots stand alone. */
export default {
  /** @param {any[]} items @param {Record<string, string>} fields */
  render(items, fields) {
    const resolved = items.map((item) => resolveFields(fields, item));
    const dated = resolved.some((f) => f.when);
    const moments = resolved.map((f) => {
      const title = f.link ? h('a', { href: f.link, target: '_blank', rel: 'noopener noreferrer' }, f.title) : f.title;
      return h('li', { class: 'moment' }, dated ? whenCell(f.when) : null, h('div', { class: 'track', 'aria-hidden': 'true' }),
        h('div', { class: 'moment-body' }, h('h3', {}, title), f.subtitle ? h('p', { class: 'muted' }, f.subtitle) : null, f.body ? h('p', {}, f.body) : null));
    });
    return h('ul', { class: `timeline${dated ? ' dated' : ''}` }, moments);
  },
};
