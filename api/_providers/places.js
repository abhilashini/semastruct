// @ts-check
// Nearby places from OpenStreetMap: Nominatim (city -> coordinates), then Overpass
// (with a Nominatim search as fallback).
// Neither needs a key. Both ask for a real User-Agent and low request rates.
import { createCache } from '../_lib/guard.js';
import { USER_AGENT, ProviderError, getJson, intParam } from '../_lib/provider.js';

const TAG = /^[a-z_]{1,30}=[a-z_]{1,30}$/;
const OVERPASS = 'https://overpass-api.de/api/interpreter';
const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
const geocodes = createCache({ ttlMs: 24 * 60 * 60 * 1000, max: 500 });

/** Distance in metres between two coordinates (haversine). */
function distance(lat1, lon1, lat2, lon2) {
  const rad = (d) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return Math.round(2 * 6371000 * Math.asin(Math.sqrt(a)));
}

export default {
  id: 'places',
  label: 'Places (OpenStreetMap)',
  keyEnv: null,
  allowedParams: ['city', 'tag', 'radius_m'],
  help: { city: 'The city or town to search around.', tag: 'An OpenStreetMap tag as key=value, such as amenity=cafe.', radius_m: 'Search radius in metres, 200 to 20000 (default 2000).' },
  quota: 'Uses free OpenStreetMap servers and needs no key. Please keep test searches light.',
  /** @param {Record<string, string>} params @param {{env: any, fetch: typeof fetch}} ctx */
  async run(params, { fetch }) {
    const city = (params.city ?? '').trim();
    if (city.length < 2 || city.length > 100) throw new ProviderError(400, 'Enter a city name');
    // The tag goes into an Overpass query, so only a strict key=value shape is accepted.
    if (!TAG.test(params.tag ?? '')) throw new ProviderError(400, 'tag must look like key=value');
    const [key, value] = /** @type {string} */ (params.tag).split('=');
    const radius = intParam(params.radius_m, { min: 200, max: 20000, fallback: 2000 });

    const cacheKey = city.toLowerCase();
    let place = geocodes.get(cacheKey);
    if (!place) {
      const url = `https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q: city, format: 'jsonv2', limit: '1' })}`;
      const found = await getJson(fetch, 'Nominatim', url, { headers: { 'user-agent': USER_AGENT } });
      if (!found.length) throw new ProviderError(404, `Could not find "${city}"`);
      place = { lat: Number(found[0].lat), lon: Number(found[0].lon), name: found[0].display_name };
      geocodes.set(cacheKey, place);
    }

    // Overpass gives exact radius results but its public server is often at capacity.
    // If it fails, fall back to a Nominatim search inside a bounding box. Each try is
    // short because Vercel's free tier limits a function to about 10 seconds.
    const ql = `[out:json][timeout:20];nwr["${key}"="${value}"]["name"](around:${radius},${place.lat},${place.lon});out center 40;`;
    /** @type {{name?: string, osm: string, lat: number, lon: number}[]} */
    let found = [];
    let ok = false;
    try {
      const body = await getJson(fetch, 'Overpass', OVERPASS, {
        method: 'POST',
        headers: { 'user-agent': USER_AGENT, 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ data: ql }),
      }, 5000);
      found = (body.elements ?? []).map((/** @type {any} */ el) => ({
        name: el.tags?.name,
        osm: `${el.type}/${el.id}`,
        lat: el.lat ?? el.center?.lat,
        lon: el.lon ?? el.center?.lon,
      }));
      ok = true;
    } catch (err) {
      if (!(err instanceof ProviderError)) throw err;
    }
    if (!ok) {
      const dLat = radius / 111320;
      const dLon = radius / (111320 * Math.cos((place.lat * Math.PI) / 180));
      const url = `${NOMINATIM}?${new URLSearchParams({
        q: value, format: 'jsonv2', limit: '40', bounded: '1',
        viewbox: [place.lon - dLon, place.lat + dLat, place.lon + dLon, place.lat - dLat].join(','),
      })}`;
      try {
        const rows = await getJson(fetch, 'Nominatim', url, { headers: { 'user-agent': USER_AGENT } }, 5000);
        found = rows
          .filter((/** @type {any} */ r) => r.category === key && r.type === value)
          .map((/** @type {any} */ r) => ({ name: r.name, osm: `${r.osm_type}/${r.osm_id}`, lat: Number(r.lat), lon: Number(r.lon) }));
      } catch (err) {
        if (!(err instanceof ProviderError)) throw err;
        throw new ProviderError(503, 'The places service is busy. Try again in a minute.');
      }
    }

    const items = found
      .filter((f) => f.name && Number.isFinite(f.lat) && Number.isFinite(f.lon))
      .map((f) => ({ ...f, kind: params.tag, distance_m: distance(place.lat, place.lon, f.lat, f.lon) }))
      .filter((f) => f.distance_m <= radius);
    return { items, meta: { place: place.name, lat: place.lat, lon: place.lon } };
  },
};
