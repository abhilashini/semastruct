// @ts-check
// local_matrix. Two file shapes, both lookups only: no conditions beyond matching, no code.
//   parts:   pick one text per part by an answer, fill it, join the parts in order (the first format).
//   entries: each entry says when it applies (match) and what it contributes (content blocks). Every matching entry
//            contributes, in file order. A block's text may be a list of ways to say it, and one is chosen each time.
//            `words` are tables of words that depend on one or two answers, and a response uses one as {{name}}. A match is: "k": "v" exactly, "k": ["a", "b"] any of, {"min", "max"} a range,
//            several keys all at once, and {} always.
import { describeAnswers } from './answers.js';
import { get, names } from './registry.js';
import { fill, fillDeep } from './template.js';
import './blocks/index.js';
/**
 * @typedef {{id: string, by?: string, text: string | Record<string, string>}} MatrixPart
 */
/** A matrix file may not be bigger than this many entries or blocks, so a bad file cannot make a page slow. */
export const MAX_ENTRIES = 500;
export const MAX_BLOCKS = 20;
const isObj = (/** @type {any} */ v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isValue = (/** @type {any} */ v) => typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v));
/** True for { min?, max? } with at least one number. @param {any} v */
const isRange = (v) => isObj(v) && Object.keys(v).length > 0 && Object.keys(v).every((k) => k === 'min' || k === 'max') && Object.values(v).every((n) => typeof n === 'number' && Number.isFinite(n)) && !(v.min !== undefined && v.max !== undefined && v.min > v.max);
/** Does one condition hold for an answer? A multi-choice answer holds when any of its picks does. @param {any} cond @param {any} answer */
function holds(cond, answer) {
  const picks = Array.isArray(answer) ? answer : [answer];
  if (isValue(cond)) return picks.some((a) => String(a) === String(cond));
  if (Array.isArray(cond)) return cond.some((c) => isValue(c) && picks.some((a) => String(a) === String(c)));
  if (isRange(cond)) return picks.some((a) => a !== '' && a !== null && Number.isFinite(Number(a)) && (cond.min === undefined || Number(a) >= cond.min) && (cond.max === undefined || Number(a) <= cond.max));
  return false;
}
/** Does an entry's match hold for these answers? `{}` always does. @param {any} match @param {Record<string, any>} answers */
export function matches(match, answers) {
  if (!isObj(match)) return false;
  return Object.entries(match).every(([key, cond]) => holds(cond, answers[key]));
}
/** The answers a question can produce: option values, or null for a free answer. @param {any} q */
const valuesOf = (q) => (Array.isArray(q?.options) ? q.options.map((/** @type {any} */ o) => o.maps_to ?? o.label) : null);
/**
 * Problems in the entries format.
 * @param {any[]} entries @param {any[] | undefined} questions @param {any} words
 * @returns {string[]}
 */
function validateEntries(entries, questions, words) {
  /** @type {string[]} */
  const problems = [];
  if (entries.length > MAX_ENTRIES) problems.push(`there are more than ${MAX_ENTRIES} entries`);
  entries.slice(0, MAX_ENTRIES).forEach((entry, i) => {
    const at = `entries[${i}]`;
    if (!isObj(entry)) return problems.push(`${at} must be an object`);
    for (const k of Object.keys(entry)) if (k !== 'match' && k !== 'content') problems.push(`${at}.${k} is not allowed`);
    if (!isObj(entry.match)) problems.push(`${at}.match must be an object (use {} for "always")`);
    else {
      for (const [key, cond] of Object.entries(entry.match)) {
        const where = `${at}.match.${key}`;
        const q = questions?.find((x) => x.id === key);
        if (questions && !q) { problems.push(`${where}: there is no question "${key}"`); continue; }
        if (!isValue(cond) && !(Array.isArray(cond) && cond.length > 0 && cond.every(isValue)) && !isRange(cond)) { problems.push(`${where} must be a value, a list of values, or {min, max}`); continue; }
        const options = valuesOf(q);
        if (options && !isRange(cond)) {
          for (const c of Array.isArray(cond) ? cond : [cond]) if (!options.some((o) => String(o) === String(c))) problems.push(`${where}: "${c}" is not one of the answers to "${key}"`);
        } else if (q && isRange(cond) && q.type !== 'slider') problems.push(`${where}: a range only fits a slider question`);
      }
    }
    if (!Array.isArray(entry.content) || entry.content.length === 0) return problems.push(`${at}.content needs at least one block`);
    if (entry.content.length > MAX_BLOCKS) problems.push(`${at}.content has more than ${MAX_BLOCKS} blocks`);
    entry.content.slice(0, MAX_BLOCKS).forEach((/** @type {any} */ block, /** @type {number} */ j) => {
      const here = `${at}.content[${j}]`;
      if (!isObj(block) || typeof block.type !== 'string') return problems.push(`${here}.type is required`);
      const kind = get('block', block.type);
      if (!kind) return problems.push(`${here}.type "${block.type}" is unknown (known: ${names('block').join(', ')})`);
      kind.validate(block, (/** @type {string} */ m) => problems.push(`${here}: ${m}`));
      if (questions) for (const name of namesIn(block)) if (!questions.some((q) => q.id === name) && !Object.hasOwn(words ?? {}, name)) problems.push(`${here}: {{${name}}} is not one of the questions or words, so it would show as nothing`);
    });
  });
  return problems;
}
/** The {{names}} a block's text uses. @param {any} value @returns {string[]} */
function namesIn(value) {
  if (typeof value === 'string') return [...value.matchAll(/\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g)].map((m) => m[1]);
  if (Array.isArray(value)) return value.flatMap(namesIn);
  return isObj(value) ? Object.entries(value).flatMap(([k, v]) => (k === 'type' ? [] : namesIn(v))) : [];
}
/** Problems in the tables of words. @param {any} words @param {any[] | undefined} questions @returns {string[]} */
function validateWords(words, questions) {
  if (words === undefined) return [];
  if (!isObj(words)) return ['words must be an object'];
  /** @type {string[]} */
  const problems = [];
  const lists = new Set((questions ?? []).filter((q) => Array.isArray(q.options) && q.options.length).map((q) => q.id));
  for (const [name, w] of Object.entries(words)) {
    const at = `words.${name}`;
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) problems.push(`${at}: use letters, digits and underscores`);
    if (questions?.some((q) => q.id === name)) problems.push(`${at}: a question already has this name`);
    if (!isObj(w)) { problems.push(`${at} must be an object`); continue; }
    if (!Array.isArray(w.by) || w.by.length < 1 || w.by.length > 2 || (questions && !w.by.every((/** @type {string} */ id) => lists.has(id)))) problems.push(`${at}.by must name one or two questions that have a list of answers`);
    if (!isObj(w.table)) problems.push(`${at}.table is required`);
    else for (const [row, cols] of Object.entries(w.table)) {
      const cells = Array.isArray(cols) ? { '': cols } : isObj(cols) ? cols : null;
      if (!cells) { problems.push(`${at}.table.${row} must be a list of words, or a table of lists`); continue; }
      for (const [col, cell] of Object.entries(cells)) if (!Array.isArray(cell) || !cell.every((x) => typeof x === 'string')) problems.push(`${at}.table.${row}${col ? `.${col}` : ''} must be a list of words`);
    }
    if (w.fallback !== undefined && !(Array.isArray(w.fallback) && w.fallback.every((/** @type {any} */ x) => typeof x === 'string'))) problems.push(`${at}.fallback must be a list of words`);
  }
  return problems;
}
/**
 * Check a matrix file's shape. With the app's questions, the questions and answers a match names are checked too,
 * so a typo cannot quietly never match.
 * @param {any} matrix
 * @param {any[]} [questions]
 * @returns {string[]} problems, empty when valid
 */
export function validateMatrix(matrix, questions) {
  if (matrix === null || typeof matrix !== 'object' || Array.isArray(matrix)) return ['matrix must be an object'];
  if (Array.isArray(matrix.entries)) return [...validateWords(matrix.words, questions), ...validateEntries(matrix.entries, questions, matrix.words)];
  if (!Array.isArray(matrix.parts)) return ['matrix needs an "entries" list (or the older "parts" list)'];
  // (the older format has no words and no ways)
  const problems = [];
  matrix.parts.forEach((/** @type {any} */ part, /** @type {number} */ i) => {
    const at = `parts[${i}]`;
    if (!part || typeof part.id !== 'string' || !part.id) return problems.push(`${at}.id is required`);
    if (typeof part.text === 'string') return;
    if (!part.text || typeof part.text !== 'object' || Array.isArray(part.text)) return problems.push(`${at}.text must be a string or a map of strings`);
    if (typeof part.by !== 'string' || !part.by) problems.push(`${at}.by is required when text is a map`);
    for (const [key, value] of Object.entries(part.text)) if (typeof value !== 'string') problems.push(`${at}.text.${key} must be a string`);
  });
  return problems;
}

/**
 * What a response came from, in the visitor's words. @param {any} match @param {Record<string, any>} answers @param {any[] | undefined} questions
 * @returns {string[]}
 */
function becauseOf(match, answers, questions) {
  const keys = Object.keys(match).filter((k) => answers[k] !== undefined && answers[k] !== '');
  if (!keys.length) return [];
  if (!questions) return keys.map((k) => String(answers[k]));
  return describeAnswers(questions.filter((q) => keys.includes(q.id)), answers).map((a) => a.text);
}
/** A small stable hash (FNV-1a): the same text always gives the same number. @param {string} text */
export function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
/** One of a list, chosen by the seed: the same seed and key always give the same one. @template T @param {T[]} list @param {string} key @param {string} seed @returns {T} */
export const pickOne = (list, key, seed) => list[hash(`${seed}|${key}`) % list.length];
/** The first answer of a question, whether it was one or several. @param {any} v */
const firstOf = (v) => (Array.isArray(v) ? v[0] : v);
/**
 * One word from a table of words, chosen by the answers and the seed. A question that allows several answers uses the first.
 * A combination with no words gives the fallback, or nothing.
 * @param {any} word @param {string} name @param {Record<string, any>} answers @param {string} seed
 */
export function pickWord(word, name, answers, seed) {
  let cell = word.table;
  for (const id of word.by) cell = cell?.[String(firstOf(answers[id]))];
  const list = Array.isArray(cell) && cell.length ? cell : Array.isArray(word.fallback) ? word.fallback : [];
  return list.length ? pickOne(list, name, seed) : '';
}
/** Every word of a matrix, picked. @param {any} matrix @param {Record<string, any>} answers @param {string} seed */
export const wordValues = (matrix, answers, seed) => Object.fromEntries(Object.entries(matrix.words ?? {}).map(([name, w]) => [name, pickWord(w, name, answers, seed)]));
/** Answers as words a person would write: several read "A, B and C". @param {Record<string, any>} answers */
export function sayAnswers(answers) {
  const join = (/** @type {string[]} */ l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : String(l[0] ?? ''));
  return Object.fromEntries(Object.entries(answers).map(([k, v]) => [k, Array.isArray(v) ? join(v) : v]));
}
/**
 * Entries format: every matching entry contributes its blocks, in file order. Each block becomes one item, filled from the
 * answers and the picked words. A block whose text is a list says it one way, chosen by the seed.
 * @param {{entries: any[], words?: any}} matrix @param {Record<string, any>} answers @param {any[] | undefined} questions @param {string} seed
 */
function buildEntries(matrix, answers, questions, seed) {
  /** @type {any[]} */
  const items = [];
  const context = { ...sayAnswers(answers), ...wordValues(matrix, answers, seed) };
  matrix.entries.forEach((entry, entryIndex) => {
    if (!matches(entry.match, answers)) return;
    const because = becauseOf(entry.match, answers, questions);
    entry.content.forEach((/** @type {any} */ block, /** @type {number} */ blockIndex) => {
      const chosen = Array.isArray(block.text) ? { ...block, text: pickOne(block.text, `${entryIndex}.${blockIndex}`, seed) } : block;
      items.push({ ...fillDeep(chosen, context), entry: entryIndex, because });
    });
  });
  return items;
}
/**
 * @param {{parts?: MatrixPart[], entries?: any[]}} matrix
 * @param {Record<string, any>} answers
 * @param {any[]} [questions] the app's questions, to say in words what each response came from
 * @param {string} [seed] chooses between ways of saying things and between words, the same way each time
 * @returns {any[]} the items: one text item (parts), or one item per content block (entries)
 */
export function buildMatrix(matrix, answers, questions, seed = '') {
  if (matrix && Array.isArray(matrix.entries)) return buildEntries(/** @type {any} */ (matrix), answers, questions, seed);
  if (!matrix || !Array.isArray(matrix.parts)) throw new Error('The data file needs an "entries" list (or the older "parts" list).');
  const parts = [];
  for (const part of matrix.parts) {
    let template;
    if (typeof part.text === 'string') template = part.text;
    else if (part.text && typeof part.text === 'object') {
      const key = String(answers[/** @type {string} */ (part.by)] ?? '');
      template = Object.hasOwn(part.text, key) ? part.text[key] : part.text.default;
    }
    if (typeof template !== 'string') continue;
    const text = String(fill(template, answers)).trim();
    if (text) parts.push({ id: part.id, text });
  }
  return parts.length ? [{ text: parts.map((p) => p.text).join(' '), parts }] : [];
}
