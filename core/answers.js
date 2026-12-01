// @ts-check
// A visitor's answers as data: say them back in words, put them in a link, read them back from a link.
// DOM-free. A link is untrusted input, so reading one keeps only values the question could really have produced.
import { answerOf } from './questions/shared.js';
/** The longest link fragment we will read. */
export const MAX_LINK = 2000;
/** The text of a link fragment (no #) that holds these answers, and the seed that chose between wordings. @param {Record<string, any>} answers @param {string} [seed] */
export const encodeAnswers = (answers, seed) => `answers=${encodeURIComponent(JSON.stringify(answers))}${seed ? `&seed=${seed}` : ''}`;
/** The seed in a link, if it is a plain number. @param {string} fragment */
export const decodeSeed = (fragment) => /[#&]seed=(\d{1,12})(?:&|$)/.exec(`&${String(fragment ?? '').replace(/^#/, '')}`)?.[1];
/** @param {any} v */
const plain = (v) => typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v));
/**
 * The answers in a link fragment, kept only where they fit the question: a choice must be one of its options,
 * a slider must be inside its range, text is cut to its length. Unknown questions and bad values are dropped.
 * @param {string} fragment text after the #, with or without the "#"
 * @param {any[]} questions
 * @returns {Record<string, any>}
 */
export function decodeAnswers(fragment, questions) {
  const text = String(fragment ?? '').replace(/^#/, '');
  if (!text.startsWith('answers=') || text.length > MAX_LINK) return {};
  /** @type {any} */
  let raw;
  try {
    raw = JSON.parse(decodeURIComponent(text.slice('answers='.length).split('&')[0]));
  } catch {
    return {};
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  /** @type {Record<string, any>} */
  const out = {};
  for (const q of questions) {
    if (!Object.hasOwn(raw, q.id)) continue;
    const v = raw[q.id];
    const options = (q.options ?? []).map(answerOf);
    if (q.type === 'single' && plain(v) && options.includes(v)) out[q.id] = v;
    else if (q.type === 'multi' && Array.isArray(v)) out[q.id] = options.filter((/** @type {any} */ o) => v.includes(o));
    else if (q.type === 'slider' && typeof v === 'number' && v >= q.min && v <= q.max) out[q.id] = v;
    else if (q.type === 'text' && typeof v === 'string') out[q.id] = v.slice(0, q.maxLength ?? 200);
  }
  return out;
}
/**
 * What to show as "what you chose": one entry per answered question, in the visitor's words.
 * @param {any[]} questions @param {Record<string, any>} answers
 * @returns {{id: string, question: string, text: string}[]}
 */
export function describeAnswers(questions, answers) {
  /** @type {{id: string, question: string, text: string}[]} */
  const out = [];
  for (const q of questions) {
    const v = answers[q.id];
    const labelOf = (/** @type {any} */ value) => (q.options ?? []).find((/** @type {any} */ o) => answerOf(o) === value)?.label ?? String(value);
    const text = Array.isArray(v) ? v.map(labelOf).join(', ') : v === undefined || v === '' ? '' : q.options ? labelOf(v) : String(v);
    if (text) out.push({ id: q.id, question: q.label, text });
  }
  return out;
}
