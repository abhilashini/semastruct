// @ts-check
import { ProviderError, getJson, needKey } from '../_lib/provider.js';
import { defineProvider } from '../_lib/kit.js';
import sample from './samples/openweather.json' with { type: 'json' };

/** Format a forecast timestamp in the city's own timezone, e.g. "Wed 26 Nov, 11:00 pm". */
function localTime(dt, offsetSeconds) {
  return new Date((dt + offsetSeconds) * 1000).toLocaleString('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

const KEY_ENV = 'OW_DATA_KW';

export default defineProvider({
  id: 'openweather',
  label: 'OpenWeather 5-day forecast',
  keyEnv: KEY_ENV,
  quota: 'Each search counts against your OpenWeather free plan (60 calls per minute).',
  attribution: { text: 'Weather data from OpenWeather', url: 'https://openweathermap.org/' },
  // Either a city, or a latitude with a longitude.
  oneOf: [['q'], ['lat', 'lon']],
  inputs: [
    { name: 'q', label: 'City name', type: 'text', required: false, help: 'A city name, such as Bangalore.' },
    { name: 'lat', label: 'Latitude', type: 'number', required: false, min: -90, max: 90, help: 'Latitude. Used when no city is given.' },
    { name: 'lon', label: 'Longitude', type: 'number', required: false, min: -180, max: 180, help: 'Longitude. Used with lat.' },
    {
      name: 'units', label: 'Units', type: 'enum', required: false, default: 'metric', help: 'metric (default) or imperial.',
      values: [{ value: 'metric', label: 'Metric (°C, m/s)' }, { value: 'imperial', label: 'Imperial (°F, mph)' }],
    },
  ],
  apiRequests: [
    {
      label: 'Get the 5-day forecast', method: 'GET', url: 'https://api.openweathermap.org/data/2.5/forecast',
      query: { q: '{{q}}', lat: '{{lat}}', lon: '{{lon}}', units: '{{units}}', appid: '{{key}}' },
      note: 'A forecast slot every 3 hours. Send a city, or both lat and lon.',
    },
  ],
  displayFields: [
    { label: 'Time (city local)', kind: 'text', path: 'local_time' },
    { label: 'Sky', kind: 'text', path: 'weather[0].main' },
    { label: 'Sky detail', kind: 'text', path: 'weather[0].description' },
    { label: 'Cloud cover %', kind: 'number', path: 'clouds.all' },
    { label: 'Temperature', kind: 'number', path: 'main.temp' },
    { label: 'Chance of rain (0 to 1)', kind: 'number', path: 'pop' },
    { label: 'Wind speed', kind: 'number', path: 'wind.speed' },
    { label: 'Day or night (d or n)', kind: 'text', path: 'sys.pod' },
    { label: 'Weather icon', kind: 'image', template: 'https://openweathermap.org/img/wn/{{weather[0].icon}}@2x.png' },
  ],
  sample,
  /** @param {Record<string, string>} params @param {{env: any, fetch: typeof fetch}} ctx */
  async run(params, { env, fetch }) {
    const query = new URLSearchParams({ appid: needKey(env, KEY_ENV) });
    const lat = Number(params.lat);
    const lon = Number(params.lon);
    if (params.q?.trim()) query.set('q', params.q.trim().slice(0, 100));
    else if (params.lat && params.lon && Number.isFinite(lat) && Number.isFinite(lon)) {
      query.set('lat', String(lat));
      query.set('lon', String(lon));
    } else throw new ProviderError(400, 'Give a city (q) or lat and lon');
    query.set('units', params.units === 'imperial' ? 'imperial' : 'metric');

    const body = await getJson(fetch, 'OpenWeather', `https://api.openweathermap.org/data/2.5/forecast?${query}`);
    const offset = body.city?.timezone ?? 0;
    // local_time is added so a result card can show "Wed 26 Nov, 11:00 pm" without date code in config.
    const items = (body.list ?? []).map((/** @type {any} */ slot) => ({ ...slot, local_time: localTime(slot.dt, offset) }));
    return { items, meta: { city: body.city?.name, country: body.city?.country, timezone: offset } };
  },
});
