// @ts-check
// The export/import file: { semastruct: 1, config, matrix? }. Every path in or out is validated.
import { validateMatrix } from '../matrix.js';
import { validateConfig } from '../validate.js';

export const MAX_BYTES = 200 * 1024;
export const VERSION = 1;

/** @typedef {{path: string, message: string}} Issue */

/**
 * All problems with an app: the config's, plus matrix presence and shape.
 * @param {any} config
 * @param {any} matrix undefined unless the app uses local_matrix
 * @param {{providers?: Record<string, string[]>}} [opts]
 * @returns {Issue[]}
 */
export function checkApp(config, matrix, { providers = {} } = {}) {
  const issues = validateConfig(config, { providers });
  if (config?.data_source?.type === 'local_matrix') {
    if (matrix === undefined) issues.push({ path: '$.matrix', message: 'local_matrix apps need matrix data' });
    else for (const message of validateMatrix(matrix, config.questions)) issues.push({ path: '$.matrix', message });
  } else if (matrix !== undefined) {
    issues.push({ path: '$.matrix', message: 'matrix is only used with local_matrix' });
  }
  return issues;
}

/** @param {string} text */
const byteLength = (text) => new TextEncoder().encode(text).length;

/**
 * @param {any} config
 * @param {any} [matrix]
 * @param {{providers?: Record<string, string[]>}} [opts]
 * @returns {{ok: true, text: string} | {ok: false, issues: Issue[]}}
 */
export function makeBundle(config, matrix, opts) {
  const issues = checkApp(config, matrix, opts);
  if (issues.length) return { ok: false, issues };
  const text = JSON.stringify({ semastruct: VERSION, config, ...(matrix === undefined ? {} : { matrix }) }, null, 2);
  if (byteLength(text) > MAX_BYTES) return { ok: false, issues: [{ path: '$', message: 'The app is larger than 200 KB' }] };
  return { ok: true, text };
}

/**
 * @param {string} text file contents (untrusted)
 * @param {{providers?: Record<string, string[]>}} [opts]
 * @returns {{ok: true, config: any, matrix: any} | {ok: false, issues: Issue[]}}
 */
export function parseBundle(text, opts) {
  if (typeof text !== 'string' || byteLength(text) > MAX_BYTES) return { ok: false, issues: [{ path: '$', message: 'The file is larger than 200 KB' }] };
  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    return { ok: false, issues: [{ path: '$', message: `Not valid JSON: ${/** @type {Error} */ (err).message}` }] };
  }
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return { ok: false, issues: [{ path: '$', message: 'The file must contain an object' }] };
  if (data.semastruct !== VERSION) return { ok: false, issues: [{ path: '$.semastruct', message: `Unsupported bundle version (expected ${VERSION})` }] };
  const extra = Object.keys(data).filter((k) => !['semastruct', 'config', 'matrix'].includes(k));
  if (extra.length) return { ok: false, issues: extra.map((k) => ({ path: `$.${k}`, message: `Unknown key "${k}"` })) };
  const issues = checkApp(data.config, data.matrix, opts);
  return issues.length ? { ok: false, issues } : { ok: true, config: data.config, matrix: data.matrix };
}
