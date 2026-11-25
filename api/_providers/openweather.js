// @ts-check
import { ProviderError, getJson, needKey } from '../_lib/provider.js';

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

export default {
  id: 'openweather',
  allowedParams: ['q', 'lat', 'lon', 'units'],
  /** @param {Record<string, string>} params @param {{env: any, fetch: typeof fetch}} ctx */
  async run(params, { env, fetch }) {
    const query = new URLSearchParams({ appid: needKey(env, 'OW_DATA_KW') });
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
};
