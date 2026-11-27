// @ts-check
// Which answer combinations have a response of their own? DOM-free.
import { matches } from '../matrix.js';
/** Only single-choice questions make a countable set of combinations. @param {any} q */
const countable = (q) => q?.type === 'single' && Array.isArray(q.options) && q.options.length > 0;
/**
 * Every combination of answers to the single-choice questions, and whether an entry written for exactly such answers
 * (not "always") covers it. Entries that need a slider or text answer are left out of the count.
 * @param {any} matrix @param {any[]} questions @param {number} [cap] the most combinations worth counting
 * @returns {{applicable: false, reason: string} | {applicable: true, total: number, covered: number, missing: string[]}}
 */
export function coverage(matrix, questions, cap = 500) {
  if (!Array.isArray(matrix?.entries)) return { applicable: false, reason: 'This file uses the older format.' };
  const qs = questions.filter(countable);
  if (!qs.length) return { applicable: false, reason: 'Add a single-choice question to see which answer combinations have a response.' };
  const total = qs.reduce((n, q) => n * q.options.length, 1);
  if (total > cap) return { applicable: false, reason: `There are ${total} answer combinations, too many to list.` };
  const ids = new Set(qs.map((q) => q.id));
  const specific = matrix.entries.filter((/** @type {any} */ e) => e && typeof e.match === 'object' && e.match && !Array.isArray(e.match) && Object.keys(e.match).length > 0 && Object.keys(e.match).every((k) => ids.has(k)));
  /** @type {{answers: Record<string, any>, label: string}[]} */
  let combos = [{ answers: {}, label: '' }];
  for (const q of qs) {
    combos = combos.flatMap((c) => q.options.map((/** @type {any} */ o) => ({ answers: { ...c.answers, [q.id]: o.maps_to ?? o.label }, label: c.label ? `${c.label} + ${o.label}` : o.label })));
  }
  const missing = combos.filter((c) => !specific.some((/** @type {any} */ e) => matches(e.match, c.answers))).map((c) => c.label);
  return { applicable: true, total, covered: total - missing.length, missing };
}
