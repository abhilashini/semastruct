// @ts-check
import { h } from '../dom.js';
import { resolveFields } from '../fields.js';
import { icon } from '../icons.js';
import { hasClock, whenParts } from '../when.js';
export { whenParts };
/** The marker on the line. A date and time becomes a little calendar page; anything else is a dot. @param {string} text @param {boolean} first */
function marker(text, first) {
  const p = text ? whenParts(text) : null;
  if (!p) return h('span', { class: `dot${first ? ' first' : ''}` });
  return h('time', { class: `cal${first ? ' first' : ''}`, datetime: text.trim() }, h('span', { class: 'cal-m' }, p.month), h('span', { class: 'cal-d' }, p.day));
}
/** The small line above a title: the weekday and time with a clock, or words about when with a clock or a calendar. @param {string} text */
function meta(text) {
  if (!text) return null;
  const p = whenParts(text);
  if (p) {
    return h('p', { class: 'when' }, h('span', {}, p.weekday), p.time ? h('span', { class: 'when-time' }, icon('clock'), p.time) : null);
  }
  return h('p', { class: 'when' }, h('span', { class: 'when-time' }, icon(hasClock(text) ? 'clock' : 'calendar'), text));
}
/** A line of moments, in the order they arrive. With a time or date for each, each moment sits on a little calendar page; without, it is a line of dots. */
export default {
  /** @param {any[]} items @param {Record<string, string>} fields @param {{ranked?: boolean}} [context] ranked: the results are ordered by something other than the time, so nothing says one comes after another */
  render(items, fields, context = {}) {
    const resolved = items.map((item) => resolveFields(fields, item));
    const dated = resolved.some((f) => f.when && whenParts(f.when));
    const moments = resolved.map((f, n) => {
      const title = f.link ? h('a', { href: f.link, target: '_blank', rel: 'noopener noreferrer' }, f.title) : f.title;
      return h('li', { class: 'moment' }, h('div', { class: 'track', 'aria-hidden': 'true' }, marker(dated ? f.when : '', n === 0 && !context.ranked)),
        h('div', { class: 'moment-body' }, meta(f.when), h('h3', {}, title), f.subtitle ? h('p', { class: 'muted' }, f.subtitle) : null, f.body ? h('p', {}, f.body) : null));
    });
    return h('ul', { class: `timeline${dated ? ' dated' : ''}${context.ranked ? ' ranked' : ''}` }, moments);
  },
};
