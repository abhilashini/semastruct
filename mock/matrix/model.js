// @ts-check
// The logic behind the mock, kept apart from the screens. Everything here is plain functions over plain data, so each
// piece can move into the real code as it is:
//   allCombinations, coverageOf      -> core/admin/coverage.js (it only counts single-choice questions today)
//   pickWord, wordValues, respond    -> core/matrix.js (buildMatrix gains `words` and a `seed`)
//   tokensOf, unknownTokens          -> core/matrix.js validateMatrix (an unknown {{name}} becomes an error)
// It already uses the real matching and building code from core/.
import { matches, validateMatrix } from '../../core/matrix.js';
import { fillDeep } from '../../core/template.js';
import { describeAnswers } from '../../core/answers.js';
import { answerOf } from '../../core/questions/shared.js';

/** @typedef {{id: string, type: string, label: string, options?: {label: string, maps_to?: any}[]}} Question */
/** @typedef {{by: string[], table: Record<string, any>, fallback?: string[]}} WordTable */
/** @typedef {{entries: {match: Record<string, any>, content: any[]}[], words?: Record<string, WordTable>}} Matrix */

/** Questions with a fixed list of answers. */
export const choiceQuestions = (/** @type {Question[]} */ qs) => qs.filter((q) => q.type === 'single' || q.type === 'multi');
/** Every combination of the single and multi questions' answers (a multi counts one answer at a time). */
export function allCombinations(/** @type {Question[]} */ qs, cap = 500) {
  const cq = choiceQuestions(qs);
  const total = cq.reduce((n, q) => n * (q.options?.length ?? 1), 1);
  if (total > cap) return { total, rows: [] };
  /** @type {{answers: Record<string, any>, label: string}[]} */
  let rows = [{ answers: {}, label: '' }];
  for (const q of cq) rows = rows.flatMap((r) => (q.options ?? []).map((o) => ({ answers: { ...r.answers, [q.id]: q.type === 'multi' ? [answerOf(o)] : answerOf(o) }, label: r.label ? `${r.label} · ${o.label}` : o.label })));
  return { total, rows };
}
/** The responses that apply to some answers, by position. */
export const applying = (/** @type {Matrix} */ m, /** @type {Record<string, any>} */ answers) => m.entries.flatMap((e, i) => (matches(e.match, answers) ? [i] : []));
/** How many combinations have a response of their own (one that names at least one question). */
export function coverageOf(/** @type {Matrix} */ m, /** @type {Question[]} */ qs) {
  const { total, rows } = allCombinations(qs);
  if (!rows.length) return { total, covered: 0, missing: [] };
  const own = (/** @type {Record<string, any>} */ a) => applying(m, a).some((i) => Object.keys(m.entries[i].match).length > 0);
  const missing = rows.filter((r) => !own(r.answers)).map((r) => r.label);
  return { total, covered: total - missing.length, missing };
}

/** A small stable hash (FNV-1a), so the same seed and words always pick the same position. @param {string} text */
export function fnv(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
/** The first answer of a question, whether it was one answer or several. @param {any} v */
const first = (v) => (Array.isArray(v) ? v[0] : v);
/**
 * One word from a table of words, chosen by the answers and a seed. The same seed and answers always give the same word,
 * so a link can remember it, and a new seed gives a new pick. No table cell gives the fallback, or nothing.
 * @param {WordTable} table @param {string} name @param {Record<string, any>} answers @param {string} seed
 */
export function pickWord(table, name, answers, seed) {
  let cell = table.table;
  for (const id of table.by) cell = cell?.[String(first(answers[id]))];
  const list = Array.isArray(cell) && cell.length ? cell : table.fallback ?? [];
  return list.length ? list[fnv(`${seed}|${name}`) % list.length] : '';
}
/** Every word of the matrix, picked. @param {Matrix} m @param {Record<string, any>} answers @param {string} seed */
export const wordValues = (m, answers, seed) => Object.fromEntries(Object.entries(m.words ?? {}).map(([name, t]) => [name, pickWord(t, name, answers, seed)]));
/**
 * What the visitor sees: every matching response's blocks, with answers and picked words filled in. Matching uses the real
 * answers; filling uses a friendlier copy (several answers read "Speed and Scale"). In the real code, buildMatrix would take
 * these as two arguments, `answers` and `context`, instead of this function repeating its loop.
 */
export function respond(/** @type {Matrix} */ m, /** @type {Question[]} */ qs, /** @type {Record<string, any>} */ answers, /** @type {string} */ seed) {
  const said = Object.fromEntries(Object.entries(answers).map(([k, v]) => [k, Array.isArray(v) ? v.join(' and ') : v]));
  const context = { ...said, ...wordValues(m, answers, seed) };
  /** @type {any[]} */
  const items = [];
  m.entries.forEach((entry, entryIndex) => {
    if (!matches(entry.match, answers)) return;
    const because = describeAnswers(qs.filter((q) => Object.hasOwn(entry.match, q.id)), answers).map((a) => a.text);
    entry.content.forEach((block, blockIndex) => {
      // A reply may be written several ways. One is chosen by the seed, the same way each time for the same seed.
      const chosen = Array.isArray(block.text) ? { ...block, text: block.text.length ? pickOne(block.text, `${entryIndex}.${blockIndex}`, seed) : '' } : block;
      items.push({ ...fillDeep(chosen, context), entry: entryIndex, because });
    });
  });
  return items;
}
/** One of several, chosen by the seed. @param {string[]} list @param {string} key @param {string} seed */
export const pickOne = (list, key, seed) => list[fnv(`${seed}|${key}`) % list.length];
/** Fill one piece of text the way a visitor would see it. @param {string} text @param {Matrix} m @param {Record<string, any>} answers @param {string} seed */
export const fillText = (text, m, answers, seed) => {
  const said = Object.fromEntries(Object.entries(answers).map(([k, v]) => [k, Array.isArray(v) ? v.join(' and ') : v]));
  return fillDeep(String(text), { ...said, ...wordValues(m, answers, seed) });
};
/**
 * Answers to show an example with: the visitor's own, unless this response does not apply to them, in which case the
 * first combination it does apply to is used. `label` says which, or is null when the visitor's own answers fit.
 * @param {Matrix} m @param {Question[]} qs @param {number} i @param {Record<string, any>} current
 */
export function exampleAnswers(m, qs, i, current) {
  if (matches(m.entries[i].match, current)) return { answers: current, label: null };
  const hit = allCombinations(qs).rows.find((r) => matches(m.entries[i].match, r.answers));
  return hit ? { answers: { ...current, ...hit.answers }, label: hit.label } : { answers: current, label: null };
}
/**
 * Check pasted JSON against what the app accepts, in plain words. Returns the problems and a one-line summary.
 * In the real code this is validateMatrix: a block's text may be a list, and a word table is checked as below.
 * @param {any} value @param {Question[]} qs
 */
export function checkMatrix(value, qs) {
  /** @type {string[]} */
  const problems = [];
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { problems: ['This is not a matrix. It should be an object that starts with {"entries": [...]}.'], summary: '' };
  if (!Array.isArray(value.entries)) return { problems: [Array.isArray(value.parts) ? 'This is the older "parts" format. It still works in an app, but this editor builds the newer "entries" format.' : 'There is no "entries" list.'], summary: '' };
  const flat = { entries: value.entries.map((/** @type {any} */ e) => ({ ...e, content: Array.isArray(e?.content) ? e.content.map((/** @type {any} */ b) => (Array.isArray(b?.text) ? { ...b, text: b.text.length && b.text.every((/** @type {any} */ x) => typeof x === 'string' && x.trim()) ? b.text[0] : '' } : b)) : e?.content })) };
  problems.push(...validateMatrix(flat, qs));
  const ids = new Set(choiceQuestions(qs).map((q) => q.id));
  for (const [name, w] of Object.entries(value.words ?? {})) {
    const at = `word "${name}"`;
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) problems.push(`${at}: use letters, digits and underscores`);
    if (!Array.isArray(w?.by) || w.by.length < 1 || w.by.length > 2 || !w.by.every((/** @type {string} */ id) => ids.has(id))) problems.push(`${at}: "by" must name one or two questions that have a list of answers`);
    if (!w?.table || typeof w.table !== 'object') problems.push(`${at}: it needs a "table"`);
    else for (const [r, row] of Object.entries(w.table)) for (const [c, cell] of Object.entries(/** @type {any} */ (row))) if (!Array.isArray(cell) || !cell.every((x) => typeof x === 'string')) problems.push(`${at}: "${r}" and "${c}" must be a list of words`);
  }
  for (const t of unknownTokens(value, qs)) problems.push(`{{${t}}} is not one of the questions or words, so it would show as nothing`);
  return { problems, summary: `${value.entries.length} replies, ${Object.keys(value.words ?? {}).length} word tables, ${coverageOf(value, qs).covered} of ${coverageOf(value, qs).total} combinations covered` };
}

/** The {{names}} a piece of text uses. @param {string} text */
export const tokensOf = (text) => [...String(text).matchAll(/\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g)].map((x) => x[1]);
/** Names used in a matrix's text that are neither an answer nor a word: they would print as nothing. */
export function unknownTokens(/** @type {Matrix} */ m, /** @type {Question[]} */ qs) {
  const known = new Set([...qs.map((q) => q.id), ...Object.keys(m.words ?? {})]);
  const out = new Set();
  for (const e of m.entries) for (const b of e.content) for (const v of Object.values(b)) for (const t of Array.isArray(v) ? v.flatMap(tokensOf) : typeof v === 'string' ? tokensOf(v) : []) if (!known.has(t)) out.add(t);
  return [...out];
}
