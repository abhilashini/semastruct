// @ts-check
// Nearby places from OpenStreetMap: Nominatim (city -> coordinates), then Overpass
// (with a Nominatim search as fallback).
// Neither needs a key. Both ask for a real User-Agent and low request rates.
import { createCache } from '../_lib/guard.js';
import { USER_AGENT, ProviderError, getJson, intParam } from '../_lib/provider.js';
import { defineProvider } from '../_lib/kit.js';
import sample from './samples/places.json' with { type: 'json' };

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

export default defineProvider({
  id: 'places',
  label: 'Places (OpenStreetMap)',
  keyEnv: null,
  quota: 'Uses free OpenStreetMap servers and needs no key. Please keep test searches light.',
  attribution: { text: 'Map data © OpenStreetMap contributors', url: 'https://www.openstreetmap.org/copyright' },
  inputs: [
    { name: 'city', label: 'City', type: 'text', required: true, help: 'The city or town to search around.' },
    {
      name: 'tag', label: 'Kind of place', type: 'enum', required: true, allowCustom: true, pattern: '^[a-z_]{1,30}=[a-z_]{1,30}$',
      help: 'What to look for, as an OpenStreetMap tag (key=value), such as amenity=pub.',
      values: [
        { value: 'leisure=park', label: 'Park' }, { value: 'leisure=garden', label: 'Garden' },
        { value: 'amenity=cafe', label: 'Cafe' }, { value: 'amenity=restaurant', label: 'Restaurant' },
        { value: 'amenity=ice_cream', label: 'Ice cream' }, { value: 'amenity=library', label: 'Library' },
        { value: 'amenity=place_of_worship', label: 'Place of worship' }, { value: 'tourism=museum', label: 'Museum' },
        { value: 'tourism=gallery', label: 'Art gallery' }, { value: 'tourism=viewpoint', label: 'Viewpoint' },
        { value: 'tourism=attraction', label: 'Attraction' }, { value: 'historic=monument', label: 'Monument' },
      ],
    },
    { name: 'radius_m', label: 'Search radius in metres', type: 'number', required: false, min: 200, max: 20000, default: 2000, help: 'Search radius in metres, 200 to 20000 (default 2000).' },
  ],
  apiRequests: [
    { label: '1. Find the city', method: 'GET', url: 'https://nominatim.openstreetmap.org/search', query: { q: '{{city}}', format: 'jsonv2', limit: '1' } },
    {
      label: '2. Find places nearby', method: 'POST', url: 'https://overpass-api.de/api/interpreter',
      form: { data: '[out:json][timeout:20];nwr["{{tag|key}}"="{{tag|value}}"]["name"](around:{{radius_m}},{{prev.lat}},{{prev.lon}});out center 40;' },
      note: 'If this server is busy, a Nominatim search in a box around the city is used instead.',
    },
  ],
  displayFields: [
    { label: 'Name', kind: 'text', path: 'name' },
    { label: 'Distance in metres', kind: 'number', path: 'distance_m' },
    { label: 'Type (the tag searched)', kind: 'text', path: 'kind' },
    { label: 'Map link', kind: 'link', template: 'https://www.openstreetmap.org/{{osm}}' },
    { label: 'Latitude', kind: 'number', path: 'lat' },
    { label: 'Longitude', kind: 'number', path: 'lon' },
  ],
  sample,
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
});
