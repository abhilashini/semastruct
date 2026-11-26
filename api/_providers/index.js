// @ts-check
// The provider registry. To add a provider:
//   1. Create api/_providers/<name>.js (host, allowed params, `keyEnv` for its key, or null).
//   2. Import it and list it below.
//   3. If it has a key: add the name to .env.example, set the value in .env.local and in Vercel's
//      environment variables. /api/health and the admin then report whether it is set.
import openweather from './openweather.js';
import places from './places.js';
import youtube from './youtube.js';

/** @typedef {{
 *   id: string, label: string, keyEnv: string | null, allowedParams: string[],
 *   help: Record<string, string>, quota: string,
 *   run: (params: Record<string, string>, ctx: {env: any, fetch: typeof fetch}) => Promise<{items: any[], meta: any}>,
 * }} Provider */

/** @type {Record<string, Provider>} */
export const providers = { youtube, openweather, places };

/** Provider id -> allowed param names. Safe to expose: no hosts, no keys. */
export function providerParams() {
  return Object.fromEntries(Object.entries(providers).map(([id, p]) => [id, p.allowedParams]));
}

/**
 * What the admin shows about each provider. The key's name and whether it is set, never its value.
 * @param {Record<string, string | undefined>} env
 */
export function providerInfo(env) {
  return Object.fromEntries(
    Object.entries(providers).map(([id, p]) => [
      id,
      { label: p.label, params: p.help, quota: p.quota, key: p.keyEnv ? { env: p.keyEnv, configured: Boolean(env[p.keyEnv]) } : null },
    ]),
  );
}

/** Key env var name -> is it set? Used by /api/health. @param {Record<string, string | undefined>} env */
export function keyStatus(env) {
  return Object.fromEntries(Object.values(providers).filter((p) => p.keyEnv).map((p) => [p.keyEnv, Boolean(env[/** @type {string} */ (p.keyEnv)])]));
}
