// @ts-check
// What a result slot or a refine rule can point at: the provider's own result fields, with a real
// value from its sample beside each. DOM-free.
import { fill, get, tokens } from '../template.js';
import { suggestWhen } from '../when.js';

/** @typedef {{label: string, kind: string, value: string}} FieldChoice */

/**
 * The fields an author can pick from. For an API app: the provider's result fields. For a matrix: its text.
 * @param {any} config
 * @param {Record<string, any> | undefined} info provider kits
 * @returns {FieldChoice[]}
 */
export function fieldChoices(config, info) {
  const source = config?.data_source;
  if (source?.type === 'local_matrix') return [{ label: 'Text built by the matrix', kind: 'text', value: 'text' }];
  const fields = source?.type === 'api' ? info?.[source.provider]?.displayFields : undefined;
  return (Array.isArray(fields) ? fields : []).map((/** @type {any} */ f) => ({ label: f.label, kind: f.kind, value: f.path ?? f.template ?? '' }));
}

/** Which kinds of field suit each result slot. */
const SLOT_KINDS = /** @type {Record<string, string[]>} */ ({ title: ['text', 'number'], subtitle: ['text', 'number'], body: ['text', 'number'], image: ['image'], link: ['link'], when: ['text', 'number'] });

/** The choices that make sense for one slot. @param {string} slot @param {FieldChoice[]} choices */
export const slotChoices = (slot, choices) => choices.filter((c) => (SLOT_KINDS[slot] ?? ['text', 'number']).includes(c.kind));

/** The choices a refine rule can test or sort on: plain paths to a text or number. @param {FieldChoice[]} choices */
export const refineChoices = (choices) => choices.filter((c) => !c.value.includes('{{') && ['text', 'number'].includes(c.kind));

/** The choice whose value is exactly `value`. @param {string} value @param {FieldChoice[]} choices */
export const matchChoice = (value, choices) => choices.find((c) => c.value === value);

/** One resolved value of a path or template in an item, or undefined when any part of it is missing. @param {string} value @param {any} item */
const resolve = (value, item) => {
  if (value.includes('{{') && tokens(value).some((path) => get(item, path) === undefined || get(item, path) === null)) return undefined;
  const v = value.includes('{{') ? fill(value, item) : get(item, value);
  if (v === undefined || v === null || v === '') return undefined;
  return Array.isArray(v) ? v.join(', ') : String(v);
};

/** A short real value to show beside a field: the first item that has one. @param {string} value @param {any[]} items @param {number} [max] */
export function sampleOf(value, items, max = 36) {
  for (const item of items ?? []) {
    const v = resolve(value, item);
    if (v !== undefined) return v.length > max ? `${v.slice(0, max - 1)}…` : v;
  }
  return '';
}

/** The different values a path takes in the sample, to suggest as test values. @param {string} path @param {any[]} items @param {number} [max] */
export function distinctSample(path, items, max = 8) {
  const seen = new Set();
  for (const item of items ?? []) {
    const v = resolve(path, item);
    if (v !== undefined) seen.add(v);
    if (seen.size >= max) break;
  }
  return [...seen];
}

const OP_LABELS = /** @type {Record<string, string>} */ ({ '<': 'is less than', '>': 'is more than', '==': 'is exactly', in: 'is one of' });
/** An operator in plain words; one the admin does not know is shown as it is. @param {string} op */
export const opLabel = (op) => OP_LABELS[op] ?? op;

/** What ascending and descending mean for a kind of field. @param {string | undefined} kind */
export function directionLabels(kind) {
  return kind === 'text' ? { asc: 'A to Z', desc: 'Z to A' } : { asc: 'lowest first', desc: 'highest first' };
}
/** The result value that holds the time, found in the provider's sample (such as a start time in ISO form), or ''. @param {any} config @param {Record<string, any> | undefined} info */
export function suggestedWhen(config, info) {
  const items = config?.data_source?.type === 'api' ? info?.[config.data_source.provider]?.sample?.items : undefined;
  return suggestWhen(fieldChoices(config, info), items ?? [], get);
}
