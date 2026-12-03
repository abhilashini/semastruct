// @ts-check
// A line that tells a visitor how the results are ordered, when they are ordered by something. DOM-free.
import { get } from './template.js';
/** A path in plain words: "distance_m" becomes "distance m", "strMeal" becomes "str meal". @param {string} path */
const plain = (path) => path.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_.]+/g, ' ').trim().toLowerCase();
/** How an order reads for a kind of value. @param {any} sample @param {'asc' | 'desc'} dir */
function words(sample, dir) {
  if (typeof sample === 'number') return dir === 'desc' ? 'highest first' : 'lowest first';
  if (typeof sample === 'string' && /^\d{4}-\d{2}-\d{2}/.test(sample)) return dir === 'desc' ? 'latest first' : 'earliest first';
  return dir === 'desc' ? 'Z to A' : 'A to Z';
}
/**
 * What to tell the visitor about the order, or null when the results come as the source gave them.
 * @param {any} config @param {any[]} items
 * @returns {{text: string, byTime: boolean} | null} `byTime`: the order is the order of the time or date shown, so a timeline still tells the truth
 */
export function sortNote(config, items) {
  const sort = config?.transform?.sort;
  if (!sort || typeof sort.path !== 'string' || !items?.length) return null;
  const dir = sort.dir === 'desc' ? 'desc' : 'asc';
  const sample = items.map((item) => get(item, sort.path)).find((v) => v !== undefined && v !== null && v !== '');
  const label = typeof sort.label === 'string' && sort.label.trim() ? sort.label.trim() : plain(sort.path);
  const byTime = sort.path === config?.results?.fields?.when;
  return { text: `Sorted by ${label}, ${words(sample, dir)}.`, byTime };
}
