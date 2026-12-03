// @ts-check
// Species seen near a city, in one month, from iNaturalist (observations/species_counts).
// Two requests: Nominatim turns the city into coordinates (cached 24 hours), then iNaturalist counts
// the species seen there, most sighted first. No key. Both ask for a real User-Agent and light use.
// The proxy already caches each answer for 5 minutes, so species counts have no cache of their own.
import { createCache } from '../_lib/guard.js';
import { USER_AGENT, ProviderError, getJson, intParam } from '../_lib/provider.js';
import { defineProvider } from '../_lib/kit.js';
import sample from './samples/inaturalist.json' with { type: 'json' };

/** The rules of this provider, confirmed by the author. Change a value here and the test that pins it must change too. */
export const RULES = Object.freeze({
  radiusKm: Object.freeze({ default: 10, min: 1, max: 50 }),
  batch: 40, // species asked for per search, so dropping some still leaves enough for the Results step
  locale: 'en', // language of common names, never asked of the visitor
  rank: 'species', // any result of another rank (genus, subspecies...) is dropped
  verifiable: 'true', // sightings that need an ID or are research grade
  cityLength: Object.freeze({ min: 2, max: 100 }),
  cityCacheMs: 24 * 60 * 60 * 1000,
});

/** What the visitor picks -> iNaturalist's iconic taxon. */
export const KINDS = Object.freeze([
  { value: 'Aves', label: 'Birds' },
  { value: 'Mammalia', label: 'Mammals' },
  { value: 'Reptilia', label: 'Reptiles' },
  { value: 'Amphibia', label: 'Amphibians' },
  { value: 'Insecta', label: 'Insects' },
  { value: 'Plantae', label: 'Plants' },
  { value: 'Fungi', label: 'Fungi' },
]);

/** January to December, sent as 1 to 12. */
export const MONTHS = Object.freeze(
  ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
    .map((label, i) => ({ value: String(i + 1), label })),
);

const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
const SPECIES_COUNTS = 'https://api.inaturalist.org/v1/observations/species_counts';
const cities = createCache({ ttlMs: RULES.cityCacheMs, max: 500 });

/**
 * One species_counts answer -> the items this provider returns. Keeps species only, drops those with no usable
 * photo, and falls back to the scientific name when there is no common name. Order is kept (most sighted first).
 * @param {any} results the `results` list of the answer
 */
export function toItems(results) {
  if (!Array.isArray(results)) return [];
  /** @type {{common_name: string, scientific_name: string, sightings: number, photo: string, photo_credit: string, taxon_id: number}[]} */
  const items = [];
  for (const row of results) {
    const taxon = row?.taxon;
    if (!taxon || taxon.rank !== RULES.rank || typeof taxon.name !== 'string' || !taxon.name) continue;
    const photo = taxon.default_photo?.medium_url ?? taxon.default_photo?.url;
    if (typeof photo !== 'string' || !photo.startsWith('https://')) continue;
    const common = typeof taxon.preferred_common_name === 'string' ? taxon.preferred_common_name.trim() : '';
    items.push({
      common_name: common || taxon.name,
      scientific_name: taxon.name,
      sightings: Number(row.count),
      photo,
      photo_credit: String(taxon.default_photo.attribution ?? taxon.default_photo.attribution_name ?? ''),
      taxon_id: Number(taxon.id),
    });
  }
  return items;
}

export default defineProvider({
  id: 'inaturalist',
  label: 'iNaturalist (nature sightings)',
  keyEnv: null,
  quota: 'Free, no key. iNaturalist throttles at 100 requests a minute and asks for 60 a minute or less and under 10,000 a day, and may block heavy use without notice; searches are cached for about 5 minutes, and photos should show their credit.',
  attribution: { text: 'Sightings and photos from iNaturalist', url: 'https://www.inaturalist.org/' },
  inputs: [
    { name: 'city', label: 'City', type: 'text', required: true, help: 'The city or town to look around.' },
    { name: 'kind', label: 'Kind of life', type: 'enum', required: true, help: 'Which group of living things to look for.', values: [...KINDS] },
    { name: 'month', label: 'Month', type: 'enum', required: true, help: 'The month of the year the sightings were made.', values: [...MONTHS] },
    {
      name: 'radius_km', label: 'Search radius in km', type: 'number', required: false,
      min: RULES.radiusKm.min, max: RULES.radiusKm.max, default: RULES.radiusKm.default,
      help: `Search radius in kilometres, ${RULES.radiusKm.min} to ${RULES.radiusKm.max} (default ${RULES.radiusKm.default}).`,
    },
  ],
  apiRequests: [
    { label: '1. Find the city', method: 'GET', url: NOMINATIM, query: { q: '{{city}}', format: 'jsonv2', limit: '1' } },
    {
      label: '2. Count the species seen nearby', method: 'GET', url: SPECIES_COUNTS,
      query: {
        lat: '{{prev.lat}}', lng: '{{prev.lon}}', radius: '{{radius_km}}', month: '{{month}}', iconic_taxa: '{{kind}}',
        locale: RULES.locale, verifiable: RULES.verifiable, per_page: String(RULES.batch),
      },
      note: 'Most sighted first. Anything that is not a species, or has no photo, is dropped afterwards.',
    },
  ],
  displayFields: [
    { label: 'Common name', kind: 'text', path: 'common_name' },
    { label: 'Scientific name', kind: 'text', path: 'scientific_name' },
    { label: 'Sightings nearby', kind: 'number', path: 'sightings' },
    { label: 'Photo', kind: 'image', path: 'photo' },
    { label: 'Photo credit', kind: 'text', path: 'photo_credit' },
    { label: 'Species page', kind: 'link', template: 'https://www.inaturalist.org/taxa/{{taxon_id}}' },
  ],
  sample,
  /** @param {Record<string, string>} params @param {{env: any, fetch: typeof fetch}} ctx */
  async run(params, { fetch }) {
    const city = (params.city ?? '').trim();
    if (city.length < RULES.cityLength.min || city.length > RULES.cityLength.max) throw new ProviderError(400, 'Enter a city name');
    if (!KINDS.some((k) => k.value === params.kind)) throw new ProviderError(400, 'Choose a kind of life from the list');
    if (!MONTHS.some((m) => m.value === params.month)) throw new ProviderError(400, 'Choose a month from the list');
    const radius = intParam(params.radius_km, { ...RULES.radiusKm, fallback: RULES.radiusKm.default });

    const cacheKey = city.toLowerCase();
    let place = cities.get(cacheKey);
    if (!place) {
      const url = `${NOMINATIM}?${new URLSearchParams({ q: city, format: 'jsonv2', limit: '1' })}`;
      const found = await getJson(fetch, 'Nominatim', url, { headers: { 'user-agent': USER_AGENT } });
      const lat = Number(found?.[0]?.lat);
      const lon = Number(found?.[0]?.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new ProviderError(404, 'Could not find that city. Check the spelling.');
      place = { lat, lon };
      cities.set(cacheKey, place);
    }

    const url = `${SPECIES_COUNTS}?${new URLSearchParams({
      lat: String(place.lat), lng: String(place.lon), radius: String(radius), month: params.month, iconic_taxa: params.kind,
      locale: RULES.locale, verifiable: RULES.verifiable, per_page: String(RULES.batch),
    })}`;
    const body = await getJson(fetch, 'iNaturalist', url, { headers: { 'user-agent': USER_AGENT } });
    return { items: toItems(body?.results) };
  },
});
