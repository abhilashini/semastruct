// @ts-check
// Declarative filter -> sort -> limit over a list of items.
import './operators.js';
import { get as lookup } from './registry.js';
import { fillDeep, get } from './template.js';

/**
 * @typedef {{path: string, op: string, value: any}} FilterRule
 * @typedef {{filter?: FilterRule[], sort?: {path: string, dir?: 'asc'|'desc'}, limit?: number}} Transform
 */

/** @param {any} a @param {any} b */
function compare(a, b) {
  if (a === undefined || a === null) return b === undefined || b === null ? 0 : 1;
  if (b === undefined || b === null) return -1;
  const na = Number(a);
  const nb = Number(b);
  if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
  return String(a).localeCompare(String(b));
}

/**
 * @param {any[]} items
 * @param {Transform | undefined} transform
 * @param {Record<string, any>} [answers] values for {{placeholders}} in rule values
 * @returns {any[]}
 */
export function applyTransform(items, transform, answers = {}) {
  if (!transform) return items;
  let out = items;

  for (const rule of transform.filter ?? []) {
    const op = lookup('operator', rule.op);
    if (!op) throw new Error(`Unknown operator "${rule.op}"`);
    const value = fillDeep(rule.value, answers);
    out = out.filter((item) => op(get(item, rule.path), value));
  }

  if (transform.sort) {
    const { path, dir = 'asc' } = transform.sort;
    const sign = dir === 'desc' ? -1 : 1;
    out = [...out].sort((x, y) => sign * compare(get(x, path), get(y, path)));
  }

  if (typeof transform.limit === 'number') out = out.slice(0, transform.limit);
  return out;
}
