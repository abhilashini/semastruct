// @ts-check
// answers -> params -> data (proxy or local file) -> transform -> items. No DOM, so it is testable.
import { buildMatrix } from './matrix.js';
import { applyTransform } from './transform.js';
import { fillDeep } from './template.js';

/**
 * Fill every param template from the answers and drop params that ended up empty.
 * @param {Record<string, any>} params
 * @param {Record<string, any>} answers
 */
export function buildParams(params, answers) {
  const filled = fillDeep(params, answers);
  return Object.fromEntries(Object.entries(filled).filter(([, v]) => v !== '' && v !== null && v !== undefined));
}

/**
 * @param {any} config a validated config
 * @param {Record<string, any>} answers
 * @param {{fetch?: typeof fetch, proxyUrl?: string, configUrl?: string, matrix?: any, seed?: string}} [opts] `matrix` is used instead of fetching the file
 * @returns {Promise<any[]>}
 */
export async function runApp(config, answers, { fetch: fetchFn = globalThis.fetch, proxyUrl = '/api/proxy', configUrl = '', matrix, seed = '' } = {}) {
  const source = config.data_source;
  let items;
  if (source.type === 'api') {
    const query = new URLSearchParams({ provider: source.provider, ...buildParams(source.params, answers) });
    const res = await fetchFn(`${proxyUrl}?${query}`);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || 'The search failed. Please try again.');
    items = body.items ?? [];
  } else if (matrix !== undefined) {
    items = buildMatrix(matrix, answers, config.questions, seed);
  } else {
    const res = await fetchFn(new URL(source.file, configUrl).href);
    if (!res.ok) throw new Error('Could not load the data file.');
    items = buildMatrix(await res.json(), answers, config.questions, seed);
  }
  return applyTransform(items, config.transform, answers);
}
