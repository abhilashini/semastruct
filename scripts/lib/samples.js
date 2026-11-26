// @ts-check
// Build each provider's sample response by running the real provider against the saved upstream samples.
// `npm run samples` writes them; a test fails if the committed files are out of date.
import { providers } from '../../api/_providers/index.js';
import { fixtureFetch } from './fixture-fetch.js';

const env = { YT_DATA_KW: 'sample-key', OW_DATA_KW: 'sample-key' };

/** What to ask each provider, and how much of the answer to keep. */
const PLAN = {
  youtube: { params: { q: 'gentle 20 minute workout', maxResults: '6' }, keep: 4 },
  openweather: { params: { q: 'Bangalore' }, keep: 8 },
  places: { params: { city: 'Bangalore', tag: 'leisure=park', radius_m: '3000' }, keep: 8 },
};

/** @returns {Promise<Record<string, {items: any[], meta: any}>>} */
export async function buildSamples() {
  /** @type {Record<string, {items: any[], meta: any}>} */
  const out = {};
  for (const [id, { params, keep }] of Object.entries(PLAN)) {
    const result = await providers[id].run(params, { env, fetch: fixtureFetch() });
    out[id] = { items: result.items.slice(0, keep), meta: result.meta };
  }
  return out;
}
