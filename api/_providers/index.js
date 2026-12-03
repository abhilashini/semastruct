// @ts-check
// The provider registry. To add a provider:
//   1. Create api/_providers/<name>.js (host, allowed params, `keyEnv` for its key, or null).
//   2. Import it and list it below.
//   3. If it has a key: add the name to .env.example, set the value in .env.local and in Vercel's
//      environment variables. /api/health and the admin then report whether it is set.
import openweather from './openweather.js';
import places from './places.js';
import youtube from './youtube.js';
import mealdb from './mealdb.js';
import inaturalist from './inaturalist.js';
import openmeteo from './openmeteo.js';

/** @typedef {{
 *   id: string, label: string, keyEnv: string | null, allowedInputs: string[],
 *   inputs: any[], oneOf?: string[][], apiRequests: any[], displayFields: any[], sample: {items: any[], meta?: any},
 *   help: Record<string, string>, quota: string,
 *   run: (params: Record<string, string>, ctx: {env: any, fetch: typeof fetch}) => Promise<{items: any[], meta: any}>,
 * }} Provider */

/** @type {Record<string, Provider>} */
export const providers = { youtube, openweather, places, mealdb, inaturalist, openmeteo };

/** Provider id -> allowed param names. */
export function providerParams() {
  return Object.fromEntries(Object.entries(providers).map(([id, p]) => [id, p.allowedInputs]));
}

/**
 * What the validator needs from each provider: the params it accepts, the ones it requires, and any
 * either-or groups (at least one whole group must be given). Served at /api/providers.
 */
export function providerSchema() {
  return Object.fromEntries(
    Object.entries(providers).map(([id, p]) => [
      id,
      { params: p.allowedInputs, required: p.inputs.filter((x) => x.required).map((x) => x.name), oneOf: p.oneOf ?? [], attribution: p.attribution },
    ]),
  );
}

/**
 * The kit: what the admin shows about each provider. Its params, the calls it makes (public endpoints, key
 * left as a placeholder), result fields, a sample response, and whether its key is set. Never the key's value.
 * @param {Record<string, string | undefined>} env
 */
export function providerInfo(env) {
  return Object.fromEntries(
    Object.entries(providers).map(([id, p]) => [
      id,
      {
        label: p.label,
        quota: p.quota,
        key: p.keyEnv ? { env: p.keyEnv, configured: Boolean(env[p.keyEnv]) } : null,
        help: p.help,
        inputs: p.inputs,
        oneOf: p.oneOf ?? [],
        apiRequests: p.apiRequests,
        displayFields: p.displayFields,
        sample: p.sample,
      },
    ]),
  );
}

/** Key env var name -> is it set? Used by /api/health. @param {Record<string, string | undefined>} env */
export function keyStatus(env) {
  return Object.fromEntries(Object.values(providers).filter((p) => p.keyEnv).map((p) => [p.keyEnv, Boolean(env[/** @type {string} */ (p.keyEnv)])]));
}
