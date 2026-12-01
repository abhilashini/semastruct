// @ts-check
// Logic behind the Replies step that is not tied to a screen. DOM-free.
import { sayAnswers, wordValues } from '../matrix.js';
import { fillDeep } from '../template.js';
import { allCombinations } from './coverage.js';
import { sampleAnswers } from './sample.js';
import { matches } from '../matrix.js';

/** Questions a reply can depend on: those with a list of answers. @param {any[]} questions */
export const choiceQuestions = (questions) => questions.filter((q) => (q.type === 'single' || q.type === 'multi') && Array.isArray(q.options) && q.options.length);
/**
 * Answers to show an example with. Questions with a list use their first answer; a typed answer shows its question in
 * marks (‹What problem existed?›), so an example reads as a sentence with the gaps visible.
 * @param {any} config
 */
export function exampleBase(config) {
  const answers = sampleAnswers(config);
  for (const q of config.questions ?? []) if (!(Array.isArray(q.options) && q.options.length) && typeof q.min !== 'number' && q.default === undefined) answers[q.id] = `‹${q.label}›`;
  return answers;
}
/**
 * The answers an example uses for one reply: the base, unless the reply does not apply to them, in which case the first
 * combination it does apply to. `label` says which, or is null when the base fits.
 * @param {any} matrix @param {any[]} questions @param {number} i @param {Record<string, any>} base
 */
export function exampleFor(matrix, questions, i, base) {
  const entry = matrix.entries[i];
  if (matches(entry.match, base)) return { answers: base, label: null };
  const hit = allCombinations(questions).rows.find((r) => matches(entry.match, r.answers));
  return hit ? { answers: { ...base, ...hit.answers }, label: hit.label } : { answers: base, label: null };
}
/** One piece of text as a visitor would see it. @param {string} text @param {any} matrix @param {Record<string, any>} answers @param {string} seed */
export const fillText = (text, matrix, answers, seed) => fillDeep(String(text), { ...sayAnswers(answers), ...wordValues(matrix, answers, seed) });
/** A block's text as a list of ways to say it. @param {any} block */
export const waysOf = (block) => (Array.isArray(block.text) ? block.text : [String(block.text ?? '')]);
/** Store a list of ways: one is plain text, several are a list. @param {string[]} list */
export const keepWays = (list) => (list.length === 1 ? list[0] : list);
/** What a reply starts as when a block of this kind is added. @param {string} type @param {any} kind */
export function blankBlock(type, kind) {
  /** @type {any} */
  const out = { type };
  for (const f of kind.editor.fields) if (!f.optional) out[f.key] = f.kind === 'lines' ? [''] : '';
  return out;
}
/** One line saying what a reply shows, for the table. @param {any} entry */
export function summary(entry) {
  const first = entry.content?.[0] ?? {};
  const raw = Array.isArray(first.text) ? first.text[0] : first.text;
  const text = String(raw ?? first.title ?? (first.items ?? []).join(' ') ?? '').replace(/\s+/g, ' ');
  const ways = Array.isArray(first.text) && first.text.length > 1 ? `  (${first.text.length} ways)` : '';
  const more = entry.content?.length > 1 ? `  (+${entry.content.length - 1} more)` : '';
  return `${first.heading ? `${first.heading}: ` : ''}${text.slice(0, 54)}${text.length > 54 ? '…' : ''}${more}${ways}`;
}
