// @ts-check
// The live call: the API request(s) an app would make, filled with example answers. DOM-free.
// It is the kit's own description of its calls (checked against the real requests by a test), so
// what the author sees is what the provider sends.
import { buildParams } from '../run.js';
import { isBound } from '../validate.js';
import { renderCall } from './call.js';
import { sampleAnswers } from './sample.js';

/**
 * @param {any} config
 * @param {{params: any[], oneOf?: string[][], calls?: any[], key?: {env: string, configured: boolean} | null} | undefined} kit one entry of /api/provider-info
 * @returns {{
 *   calls: import('./call.js').RenderedCall[],
 *   answers: Record<string, any>,
 *   unbound: string[],
 *   groupMissing: string[][] | null,
 *   keyState: 'none' | 'set' | 'missing',
 * } | null} null when this is not an API app, or the provider has no kit
 */
export function describeCalls(config, kit) {
  const ds = config?.data_source;
  if (ds?.type !== 'api' || !kit?.apiRequests?.length) return null;
  const params = ds.params && typeof ds.params === 'object' ? ds.params : {};
  const answers = sampleAnswers(config);
  const values = buildParams(params, answers);
  const defaults = Object.fromEntries((kit.inputs ?? []).filter((p) => p.default !== undefined).map((p) => [p.name, p.default]));
  const keyState = !kit.key ? 'none' : kit.key.configured ? 'set' : 'missing';
  const key = keyState === 'none' ? undefined : keyState === 'set' ? '‹key: set on the server›' : '‹key: NOT SET on the server›';
  return {
    calls: kit.apiRequests.map((c) => renderCall(c, values, { defaults, key })),
    answers,
    unbound: (kit.inputs ?? []).filter((p) => p.required && !isBound(params[p.name])).map((p) => p.name),
    groupMissing: kit.oneOf?.length && !kit.oneOf.some((g) => g.every((n) => isBound(params[n]))) ? kit.oneOf : null,
    keyState,
  };
}
