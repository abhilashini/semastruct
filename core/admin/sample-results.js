// @ts-check
// What the preview shows before anyone searches: the provider's saved sample (or, for a matrix, the
// matrix run with default answers), with the app's own transform applied. Never calls an API. DOM-free.
import { buildMatrix } from '../matrix.js';
import { applyTransform } from '../transform.js';
import { sampleAnswers } from './sample.js';

/**
 * @param {any} config
 * @param {any} matrix the app's matrix, when it uses one
 * @param {Record<string, {sample?: {items?: any[]}}>} info provider kits, from /api/provider-info
 * @returns {{items: any[], note: string} | null} null when there is nothing to show
 */
export function sampleResults(config, matrix, info) {
  const source = config?.data_source;
  const answers = sampleAnswers(config ?? {});
  try {
    if (source?.type === 'local_matrix') {
      if (matrix === undefined) return null;
      const items = applyTransform(buildMatrix(matrix, answers, config.questions), config.transform, answers);
      return { items, note: 'Example result using the default answers.' };
    }
    const sample = source?.type === 'api' ? info?.[source.provider]?.sample?.items : undefined;
    if (!Array.isArray(sample) || sample.length === 0) return null;
    const items = applyTransform(sample, config.transform, answers);
    const filtered = sample.length - items.length;
    const note = items.length === 0
      ? 'Sample data, not a live search. Your filter removes every item in the sample, so nothing shows here. A live search may still find results.'
      : `Sample data, not a live search.${config.transform ? ` Your refine settings were applied (${items.length} of ${sample.length} sample items${filtered > 0 ? '' : ' kept'}).` : ''} Press "Run live" to search for real.`;
    return { items, note };
  } catch {
    return null; // a bad operator or matrix: the problems list explains it, the preview just has no sample
  }
}
