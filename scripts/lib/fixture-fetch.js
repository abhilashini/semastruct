// @ts-check
// A fetch that answers from the saved upstream samples in test/fixtures/ and records every request.
// Used to build provider samples and to test what a provider actually sends. Never touches the network.
import { readFileSync } from 'node:fs';

const fixture = (/** @type {string} */ name) => readFileSync(new URL(`../../test/fixtures/${name}.json`, import.meta.url), 'utf8');

/**
 * @param {Record<string, (href: string) => Response>} [overrides] keyed by a piece of the URL
 * @returns {typeof fetch & {calls: {href: string, method: string, body?: string, headers: any}[]}}
 */
export function fixtureFetch(overrides = {}) {
  /** @type {{href: string, method: string, body?: string, headers: any}[]} */
  const calls = [];
  const fn = /** @type {any} */ (async (/** @type {any} */ url, /** @type {any} */ init = {}) => {
    const href = String(url);
    calls.push({ href, method: init.method ?? 'GET', body: init.body === undefined ? undefined : String(init.body), headers: init.headers });
    const route = Object.keys(overrides).find((part) => href.includes(part));
    if (route) return overrides[route](href);
    const name = href.includes('googleapis.com/youtube') ? 'youtube-search'
      : href.includes('openweathermap.org') ? 'openweather-forecast'
      : href.includes('nominatim') && href.includes('bounded=1') ? 'nominatim-places'
      : href.includes('nominatim') ? 'nominatim-search'
      : href.includes('overpass') ? 'overpass-places'
      : null;
    if (!name) return new Response('not found', { status: 404 });
    return new Response(fixture(name), { status: 200 });
  });
  fn.calls = calls;
  return fn;
}
