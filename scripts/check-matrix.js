// @ts-check
// Check an app file ({ semastruct: 1, config, matrix }) the way the admin's "Import a file" does, then try every
// combination of answers the way a visitor would. Plain sentences out, exit code 1 when anything is wrong.
// Usage: node scripts/check-matrix.js <file.app.json>
//        node scripts/check-matrix.js --id "What happened?" "Has it left your machine?"   (the id the admin makes, in order)
import { readFileSync } from 'node:fs';
import { parseBundle } from '../core/admin/bundle.js';
import { applying, countable } from '../core/admin/coverage.js';
import { questionIdFrom } from '../core/admin/model.js';
import '../core/builtins.js';
import { buildMatrix, wordValues } from '../core/matrix.js';
import { isMain } from './lib/is-main.js';
/** The most combinations tried. Past this, a fixed sample is tried and "can never apply" is not judged. */
export const LIMIT = 4000;
const EXAMPLES = 3;
/** @param {any} q the values a visitor could give for one question, `undefined` meaning "left empty" @param {any} matrix */
function valuesOf(q, matrix) {
  /** @type {any[]} */
  let values;
  if (countable(q)) values = q.options.map((/** @type {any} */ o) => (q.type === 'multi' ? [o.maps_to ?? o.label] : o.maps_to ?? o.label));
  else if (typeof q.min === 'number' && typeof q.max === 'number') {
    // a slider: its ends, its default, and both edges of every range an entry names
    const edges = new Set([q.min, q.max, q.default ?? q.min]);
    for (const e of matrix.entries ?? []) {
      const c = e?.match?.[q.id];
      if (c && typeof c === 'object' && !Array.isArray(c)) for (const n of [c.min, c.max]) if (typeof n === 'number') edges.add(n);
    }
    values = [...edges].filter((n) => n >= q.min && n <= q.max).sort((a, b) => a - b);
  } else values = [`<${q.id}>`]; // a typed answer
  return q.required === true || q.type === 'slider' ? values : [...values, undefined];
}
/** A small seeded generator, so the same file always gets the same sample. @param {number} seed */
const random = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** @param {any[]} dims @param {number} at */
function pick(dims, at) {
  /** @type {any[]} */
  const out = [];
  for (let i = dims.length - 1; i >= 0; i--) { out[i] = dims[i].length ? dims[i][at % dims[i].length] : undefined; at = Math.floor(at / (dims[i].length || 1)); }
  return out;
}
/** Say a combination in words. @param {any[]} questions @param {Record<string, any>} answers */
const say = (questions, answers) => questions.filter((q) => answers[q.id] !== undefined && (countable(q) || typeof q.min === 'number')).map((q) => `${Array.isArray(answers[q.id]) ? answers[q.id][0] : answers[q.id]}`).join(' + ') || 'any answers';
/**
 * @param {string} text the file's contents
 * @returns {{problems: string[], combinations: number, sampled: boolean}}
 */
export function checkBundle(text) {
  /** @type {string[]} */
  const problems = [];
  const parsed = parseBundle(text, { providers: {} });
  if (!parsed.ok) return { problems: parsed.issues.map((i) => `${i.path}: ${i.message}`), combinations: 0, sampled: false };
  const { config, matrix } = parsed;
  if (config.data_source?.type !== 'local_matrix' || !Array.isArray(matrix?.entries)) return { problems: ['This checker is for apps that use a matrix with an "entries" list.'], combinations: 0, sampled: false };
  /** @type {any[]} */
  const seen = [];
  for (const q of config.questions) {
    const made = questionIdFrom({ questions: seen }, q.label ?? '');
    if (q.id !== made) problems.push(`The question "${q.label}" has the id "${q.id}", but the admin makes "${made}" from that wording.`);
    seen.push(q);
  }
  const questions = config.questions;
  const dims = questions.map((/** @type {any} */ q) => valuesOf(q, matrix));
  const total = dims.reduce((n, d) => n * d.length, 1);
  const sampled = total > LIMIT;
  const next = random(2026);
  const tries = sampled ? LIMIT : total;
  const applied = new Set();
  /** @type {Map<string, {count: number, examples: string[]}>} */
  const found = new Map();
  /** @param {string} message @param {string} example */
  const note = (message, example) => { const f = found.get(message) ?? { count: 0, examples: [] }; f.count++; if (f.examples.length < EXAMPLES) f.examples.push(example); found.set(message, f); };
  for (let n = 0; n < tries; n++) {
    const values = pick(dims, sampled ? Math.floor(next() * total) : n);
    /** @type {Record<string, any>} */
    const answers = {};
    questions.forEach((/** @type {any} */ q, /** @type {number} */ i) => { if (values[i] !== undefined) answers[q.id] = values[i]; });
    const label = say(questions, answers);
    for (const i of applying(matrix, answers)) applied.add(i);
    const items = buildMatrix(matrix, answers, questions, 'check');
    if (!items.length) { note('Some answers get no reply at all', label); continue; }
    if (!applying(matrix, answers).some((/** @type {number} */ i) => Object.keys(matrix.entries[i].match).length > 0)) note('Some answers get only the replies that every visitor sees', label);
    for (const item of items) {
      const { entry: _e, because: _b, ...shown } = item;
      const body = JSON.stringify(shown);
      if (body.includes('{{') || body.includes('undefined') || body.includes('null')) note('A reply has a gap in it ({{...}}, "undefined" or "null")', label);
    }
    for (const [name, word] of Object.entries(wordValues(matrix, answers, 'check'))) if (word === '') note(`The word "${name}" is empty for some answers, so a reply would read wrongly`, label);
  }
  for (const [message, f] of found) problems.push(`${message} (${f.count} combination${f.count === 1 ? '' : 's'}, for example: ${f.examples.join('; ')}).`);
  if (!sampled) matrix.entries.forEach((/** @type {any} */ _e, /** @type {number} */ i) => { if (!applied.has(i)) problems.push(`Reply ${i + 1} can never apply: no combination of answers matches it.`); });
  return { problems, combinations: tries, sampled };
}
if (isMain(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args[0] === '--id') {
    /** @type {any[]} */
    const seen = [];
    for (const wording of args.slice(1)) { const id = questionIdFrom({ questions: seen }, wording); seen.push({ id }); console.log(`${wording}  ->  ${id}`); }
    process.exit(args.length > 1 ? 0 : 1);
  }
  if (args.length !== 1) { console.error('Usage: node scripts/check-matrix.js <file.app.json>   or   --id "Wording?" ...'); process.exit(2); }
  const { problems, combinations, sampled } = checkBundle(readFileSync(args[0], 'utf8'));
  console.log(problems.length ? `${problems.length} problem${problems.length === 1 ? '' : 's'}:` : 'No problems.');
  for (const p of problems) console.log(`- ${p}`);
  console.log(`Tried ${combinations} answer combinations${sampled ? ` (a fixed sample of a larger set, so "can never apply" was not checked)` : ' (all of them)'}.`);
  process.exitCode = problems.length ? 1 : 0;
}
