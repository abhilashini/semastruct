// @ts-check
// Reading a date or a time out of a result value. Shared by the timeline and by the admin, which looks at a provider's sample
// to suggest which result value is the time. DOM-free.
/** An ISO date, with or without a time: 2026-12-04, 2026-12-04T13:00. */
const ISO = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/;
/** A clock time inside words: "Fri 4 Dec 13:00–15:00". */
const CLOCK = /\b\d{1,2}:\d{2}\b/;
/**
 * Split an ISO date or date-time into the pieces a timeline shows. Anything else is null.
 * @param {string} text
 */
export function whenParts(text) {
  const m = ISO.exec(String(text).trim());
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
/** Does this text hold a clock time, as in "Fri 4 Dec 13:00-15:00"? @param {string} text */
export const hasClock = (text) => CLOCK.test(String(text));
/**
 * Which of a provider's result values is the time? The one whose sample values are all ISO dates, with times preferred.
 * @param {{value: string, kind: string}[]} choices the plain result values, as the admin lists them @param {any[]} items the provider's sample items
 * @param {(item: any, path: string) => any} read how to read a path from an item
 * @returns {string} the path, or ''
 */
export function suggestWhen(choices, items, read) {
  if (!items?.length) return '';
  let best = '';
  let bestScore = 0;
  for (const c of choices) {
    if (c.kind !== 'text' || c.value.includes('{{')) continue;
    const parts = items.map((item) => whenParts(String(read(item, c.value) ?? '')));
    if (parts.some((p) => !p)) continue;
    const score = parts.every((p) => p?.time) ? 2 : 1;
    if (score > bestScore) { best = c.value; bestScore = score; }
  }
  return best;
}
