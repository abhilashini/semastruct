// @ts-check
// Which answer combinations have a response of their own? DOM-free.
import { matches } from '../matrix.js';
/** Questions with a list of answers make a countable set of combinations (a multi-choice counts one answer at a time). @param {any} q */
export const countable = (q) => (q?.type === 'single' || q?.type === 'multi') && Array.isArray(q.options) && q.options.length > 0;
/** The answer a question gives for one of its options, as the app would hold it. @param {any} q @param {any} o */
const answerFor = (q, o) => (q.type === 'multi' ? [o.maps_to ?? o.label] : o.maps_to ?? o.label);
/** Every combination of answers to the countable questions, with a readable label. `rows` is empty when there are too many. @param {any[]} questions @param {number} [cap] */
export function allCombinations(questions, cap = 500) {
  const qs = questions.filter(countable);
  const total = qs.reduce((n, q) => n * q.options.length, 1);
  if (!qs.length || total > cap) return { total: qs.length ? total : 0, rows: /** @type {{answers: Record<string, any>, label: string}[]} */ ([]) };
  /** @type {{answers: Record<string, any>, label: string}[]} */
  let rows = [{ answers: {}, label: '' }];
  for (const q of qs) rows = rows.flatMap((r) => q.options.map((/** @type {any} */ o) => ({ answers: { ...r.answers, [q.id]: answerFor(q, o) }, label: r.label ? `${r.label} + ${o.label}` : o.label })));
  return { total, rows };
}
/** The entries that apply to some answers, by position. @param {any} matrix @param {Record<string, any>} answers */
export const applying = (matrix, answers) => (matrix?.entries ?? []).flatMap((/** @type {any} */ e, /** @type {number} */ i) => (matches(e?.match, answers) ? [i] : []));
/**
 * Every combination of answers to the single-choice questions, and whether an entry written for exactly such answers
 * (not "always") covers it. Entries that need a slider or text answer are left out of the count.
 * @param {any} matrix @param {any[]} questions @param {number} [cap] the most combinations worth counting
 * @returns {{applicable: false, reason: string} | {applicable: true, total: number, covered: number, missing: string[]}}
 */
export function coverage(matrix, questions, cap = 500) {
  if (!Array.isArray(matrix?.entries)) return { applicable: false, reason: 'This file uses the older format.' };
  const qs = questions.filter(countable);
  if (!qs.length) return { applicable: false, reason: 'Add a question with a list of answers to see which answer combinations have a reply.' };
  const { total, rows } = allCombinations(questions, cap);
  if (total > cap) return { applicable: false, reason: `There are ${total} answer combinations, too many to list.` };
  const ids = new Set(qs.map((q) => q.id));
  const specific = matrix.entries.filter((/** @type {any} */ e) => e && typeof e.match === 'object' && e.match && !Array.isArray(e.match) && Object.keys(e.match).length > 0 && Object.keys(e.match).every((k) => ids.has(k)));
  const missing = rows.filter((c) => !specific.some((/** @type {any} */ e) => matches(e.match, c.answers))).map((c) => c.label);
  return { applicable: true, total, covered: total - missing.length, missing };
}
