// @ts-check
// The provider registry. To add a provider: add a file here and list it below.
import openweather from './openweather.js';
import places from './places.js';
import youtube from './youtube.js';

/** @type {Record<string, {id: string, allowedParams: string[], run: (params: Record<string, string>, ctx: {env: any, fetch: typeof fetch}) => Promise<{items: any[], meta: any}>}>} */
export const providers = { youtube, openweather, places };

/** Provider id -> allowed param names. Safe to expose: no hosts, no keys. */
export function providerParams() {
  return Object.fromEntries(Object.entries(providers).map(([id, p]) => [id, p.allowedParams]));
}
