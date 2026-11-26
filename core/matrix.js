// @ts-check
// local_matrix: pick one text per part by an answer, fill it, and join the parts in order.
// Lookups only. No conditions, no code.
import { fill } from './template.js';

/**
 * @typedef {{id: string, by?: string, text: string | Record<string, string>}} MatrixPart
 */

/**
 * Check a matrix file's shape.
 * @param {any} matrix
 * @returns {string[]} problems, empty when valid
 */
export function validateMatrix(matrix) {
  if (matrix === null || typeof matrix !== 'object' || Array.isArray(matrix)) return ['matrix must be an object'];
  if (!Array.isArray(matrix.parts)) return ['matrix needs a "parts" list'];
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
 * @param {{parts: MatrixPart[]}} matrix
 * @param {Record<string, any>} answers
 * @returns {{text: string, parts: {id: string, text: string}[]}[]} one item, or none when no part applies
 */
export function buildMatrix(matrix, answers) {
  if (!matrix || !Array.isArray(matrix.parts)) throw new Error('The data file needs a "parts" list.');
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
