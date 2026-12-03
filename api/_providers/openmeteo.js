// @ts-check
// The best time in the next two days for an outdoor activity, from Open-Meteo: geocoding (city -> coordinates and
// timezone), the hourly forecast, and air quality (running only). No key. Weather data by Open-Meteo.com (CC BY 4.0),
// free for non-commercial use. Requests go out together at most once per place per cache window, so many visitors
// share one fetch.
import { createCache } from '../_lib/guard.js';
import { ProviderError, getJson } from '../_lib/provider.js';
import { defineProvider } from '../_lib/kit.js';
import sample from './samples/openmeteo.json' with { type: 'json' };

// Confirmed by the author. test/openmeteo.test.js pins every number in this block.
// "max" means at most, "min" at least. An "ideal" scores 100; the limit scores 0; a limit alone is pass or fail.
// localHours are [from, to) in the city's own clock; a range with to < from runs past midnight.
export const THRESHOLDS = {
  windows: { defaultHours: 2, maxWindows: 5, closestWindows: 3, lookaheadHours: 48 },
  stargazing: {
    cloudPct: { max: 25, ideal: 10 },
    moonLitPct: { max: 40, ideal: 15 },
    rainMm: { max: 0.1 },
    minutesAfterSunset: 60,
    localHours: [[19, 1]],
  },
  running: {
    feelsLikeC: { min: 5, max: 22, idealMin: 10, idealMax: 16 },
    windKmh: { max: 25, ideal: 10 },
    rainChancePct: { max: 30 },
    europeanAqi: { max: 40 },
    localHours: [[5, 21]],
  },
  laundry: {
    sunWm2: { min: 200, ideal: 500 },
    humidityPct: { max: 70, ideal: 50 },
    windKmh: { min: 5, ideal: 10 },
    tempC: { min: 10 },
    rainChancePct: { max: 20 },
  },
  meal: {
    rainChancePct: { max: 20 },
    feelsLikeC: { min: 15, max: 30, idealMin: 20, idealMax: 26 },
    windKmh: { max: 20, ideal: 10 },
    localHours: [[11, 15], [17, 21]],
  },
  cache: { forecastMinutes: 30, staleHours: 3, geocodeHours: 24, entries: 500, coordDecimals: 2 },
  timeouts: { geocodeMs: 4000, weatherMs: 6000 },
};
const T = THRESHOLDS;

const CREDIT = 'Weather data by Open-Meteo.com';
const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const AIR_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const HOURLY = ['temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'precipitation', 'precipitation_probability', 'cloud_cover', 'wind_speed_10m', 'shortwave_radiation', 'is_day'];
const FETCH_HOURS = T.windows.lookaheadHours + 2; // the next full hour, 48 hours, and the "preceding hour" stamp after the last one
const HOUR = 3600;

// ---------------------------------------------------------------- moon (approximate)
const SYNODIC_DAYS = 29.530588853;
const NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14);
/**
 * How much of the moon's disc is lit, 0 to 100, from the mean lunar cycle. Approximate: the real phase drifts from
 * the mean cycle by up to about half a day. It ignores whether the moon is above the horizon.
 * @param {number} ms milliseconds since 1970
 */
export function moonLit(ms) {
  const age = ((((ms - NEW_MOON_MS) / 86400000) % SYNODIC_DAYS) + SYNODIC_DAYS) % SYNODIC_DAYS;
  return (100 * (1 - Math.cos((2 * Math.PI * age) / SYNODIC_DAYS))) / 2;
}

// ---------------------------------------------------------------- local time
/** @type {Map<string, {numeric: Intl.DateTimeFormat, label: Intl.DateTimeFormat}>} */
const formats = new Map();
/** @param {string} timeZone */
function formatsFor(timeZone) {
  let f = formats.get(timeZone);
  if (!f) {
    f = {
      numeric: new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
      label: new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short', day: 'numeric', month: 'short' }),
    };
    formats.set(timeZone, f);
  }
  return f;
}
/** @param {any} timeZone */
function validZone(timeZone) {
  if (typeof timeZone !== 'string' || timeZone.length > 60) return false;
  try { formatsFor(timeZone); return true; } catch { return false; }
}
/** @param {Intl.DateTimeFormat} fmt @param {number} sec */
const partsOf = (fmt, sec) => Object.fromEntries(fmt.formatToParts(new Date(sec * 1000)).map((p) => [p.type, p.value]));
/** Local clock for a moment. @param {number} sec @param {string} tz */
function localClock(sec, tz) {
  const f = formatsFor(tz);
  const n = partsOf(f.numeric, sec);
  const l = partsOf(f.label, sec);
  return { iso: `${n.year}-${n.month}-${n.day}T${n.hour}:${n.minute}`, hour: Number(n.hour), time: `${n.hour}:${n.minute}`, day: `${l.weekday} ${l.day} ${l.month}` };
}
/** @param {number} hour @param {number[][]} ranges */
const inHours = (hour, ranges) => ranges.some(([a, b]) => (a <= b ? hour >= a && hour < b : hour >= a || hour < b));

// ---------------------------------------------------------------- what each activity cares about
/**
 * @typedef {{id: string, label: string, get: (row: any) => number | null | undefined, kind: 'max' | 'min' | 'band', unit: string,
 *   max?: number, min?: number, ideal?: number, idealMin?: number, idealMax?: number,
 *   optional?: boolean, agg?: 'mean' | 'sum', say?: (v: number) => string}} Cond
 */
/** @param {string} id @param {string} label @param {Cond['get']} get @param {{max: number, ideal?: number}} s @param {string} unit @param {Partial<Cond>} [o] @returns {Cond} */
const atMost = (id, label, get, s, unit, o = {}) => ({ id, label, get, kind: 'max', max: s.max, ideal: s.ideal, unit, ...o });
/** @param {string} id @param {string} label @param {Cond['get']} get @param {{min: number, ideal?: number}} s @param {string} unit @param {Partial<Cond>} [o] @returns {Cond} */
const atLeast = (id, label, get, s, unit, o = {}) => ({ id, label, get, kind: 'min', min: s.min, ideal: s.ideal, unit, ...o });
/** @param {string} id @param {string} label @param {Cond['get']} get @param {{min: number, max: number, idealMin: number, idealMax: number}} s @param {string} unit @param {Partial<Cond>} [o] @returns {Cond} */
const between = (id, label, get, s, unit, o = {}) => ({ id, label, get, kind: 'band', min: s.min, max: s.max, idealMin: s.idealMin, idealMax: s.idealMax, unit, ...o });

const sayRain = (/** @type {number} */ v) => (v < 0.05 ? 'no rain' : `rain ${v.toFixed(1)} mm`);
const rainChance = (/** @type {{max: number}} */ s) => atMost('chance', 'rain chance', (r) => r.chance, s, '%');

/** @type {Record<string, {label: string, allowed: (row: any) => boolean, conds: Cond[]}>} */
const ACTIVITIES = {
  stargazing: {
    label: 'Stargazing',
    allowed: (r) => r.isDay === 0 && r.afterSunset === true && inHours(r.localHour, T.stargazing.localHours),
    conds: [
      atMost('cloud', 'cloud', (r) => r.cloud, T.stargazing.cloudPct, '%'),
      atMost('moon', 'moon', (r) => r.moon, T.stargazing.moonLitPct, '%', { say: (v) => `moon ≈${Math.round(v)}% lit (approx.)` }),
      atMost('rain', 'rain', (r) => r.rain, T.stargazing.rainMm, ' mm', { agg: 'sum', say: sayRain }),
    ],
  },
  running: {
    label: 'Running',
    allowed: (r) => inHours(r.localHour, T.running.localHours),
    conds: [
      between('feels', 'feels like', (r) => r.feels, T.running.feelsLikeC, ' °C'),
      atMost('wind', 'wind', (r) => r.wind, T.running.windKmh, ' km/h'),
      rainChance(T.running.rainChancePct),
      atMost('aqi', 'air quality index', (r) => r.aqi, T.running.europeanAqi, '', { optional: true }),
    ],
  },
  laundry: {
    label: 'Drying laundry',
    allowed: (r) => r.isDay === 1,
    conds: [
      atLeast('sun', 'sun', (r) => r.sun, T.laundry.sunWm2, ' W/m²'),
      atMost('humidity', 'humidity', (r) => r.humidity, T.laundry.humidityPct, '%'),
      atLeast('wind', 'wind', (r) => r.wind, T.laundry.windKmh, ' km/h'),
      atLeast('temp', 'temperature', (r) => r.temp, T.laundry.tempC, ' °C'),
      rainChance(T.laundry.rainChancePct),
    ],
  },
  meal: {
    label: 'Outdoor meal',
    allowed: (r) => inHours(r.localHour, T.meal.localHours),
    conds: [
      between('feels', 'feels like', (r) => r.feels, T.meal.feelsLikeC, ' °C'),
      atMost('wind', 'wind', (r) => r.wind, T.meal.windKmh, ' km/h'),
      rainChance(T.meal.rainChancePct),
    ],
  },
};
const ACTIVITY_IDS = Object.keys(ACTIVITIES);

const mean = (/** @type {number[]} */ xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
/** 100 at `good`, 0 at `bad`, straight line between. */
function line(/** @type {number} */ v, /** @type {number} */ good, /** @type {number} */ bad) {
  if (good === bad) return 100;
  return 100 * Math.min(1, Math.max(0, (v - bad) / (good - bad)));
}
/** How far past a limit, as a share of the width it is judged over. */
const span = (/** @type {number} */ limit, /** @type {number | undefined} */ ideal) => Math.abs(limit - (ideal ?? 0)) || Math.abs(limit) || 1;
const isScored = (/** @type {Cond} */ c) => (c.kind === 'band' ? c.idealMin !== undefined : c.ideal !== undefined);

/** One condition for one hour. @param {Cond} c @param {any} row */
function check(c, row) {
  const raw = c.get(row);
  const v = typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
  if (v === null) return c.optional ? { skip: true } : { ok: false, miss: 1, score: isScored(c) ? 0 : null };
  if (c.kind === 'max') {
    const ok = v <= /** @type {number} */ (c.max);
    return { ok, miss: ok ? 0 : (v - /** @type {number} */ (c.max)) / span(/** @type {number} */ (c.max), c.ideal), score: c.ideal === undefined ? null : line(v, c.ideal, /** @type {number} */ (c.max)) };
  }
  if (c.kind === 'min') {
    const lo = /** @type {number} */ (c.min);
    const ok = v >= lo;
    return { ok, miss: ok ? 0 : (lo - v) / span(lo, c.ideal), score: c.ideal === undefined ? null : line(v, c.ideal, lo) };
  }
  const lo = /** @type {number} */ (c.min), hi = /** @type {number} */ (c.max), iLo = /** @type {number} */ (c.idealMin), iHi = /** @type {number} */ (c.idealMax);
  const ok = v >= lo && v <= hi;
  const miss = v < lo ? (lo - v) / (hi - lo) : v > hi ? (v - hi) / (hi - lo) : 0;
  const score = v < iLo ? line(v, iLo, lo) : v > iHi ? line(v, iHi, hi) : 100;
  return { ok, miss, score };
}
/** All of an activity's conditions for one hour. @param {{conds: Cond[]}} spec @param {any} row */
function evaluate(spec, row) {
  /** @type {string[]} */
  const fails = [];
  let miss = 0;
  /** @type {number[]} */
  const scores = [];
  for (const c of spec.conds) {
    const r = check(c, row);
    if (r.skip) continue;
    if (!r.ok) { fails.push(c.id); miss += r.miss ?? 0; }
    if (r.score !== null && r.score !== undefined) scores.push(r.score);
  }
  return { ok: fails.length === 0, fails, miss, score: scores.length ? mean(scores) : 0 };
}

/** Split hours into stretches of consecutive hours. @template {{t: number}} R @param {R[]} rows @returns {R[][]} */
function runsOf(rows) {
  /** @type {R[][]} */
  const runs = [];
  for (const row of rows) {
    const last = runs[runs.length - 1];
    if (last && row.t - last[last.length - 1].t === HOUR) last.push(row);
    else runs.push([row]);
  }
  return runs;
}
const limitText = (/** @type {Cond} */ c) => (c.kind === 'max' ? `max ${c.max}${c.unit}` : c.kind === 'min' ? `min ${c.min}${c.unit}` : `${c.min}–${c.max}${c.unit}`);
const say = (/** @type {Cond} */ c, /** @type {number} */ v) => (c.say ? c.say(v) : `${c.label} ${Math.round(v)}${c.unit}`);

/** Reason for a stretch that fits: the average of each condition, rain as a total. */
function fitReason(/** @type {Cond[]} */ conds, /** @type {any[]} */ stretch) {
  return conds.map((c) => {
    const vals = stretch.map((r) => c.get(r)).filter((v) => typeof v === 'number' && Number.isFinite(v));
    if (!vals.length) return `${c.label} unavailable`;
    const v = c.agg === 'sum' ? vals.reduce((a, b) => a + b, 0) : mean(vals);
    return say(c, v) + (c.optional && vals.length < stretch.length ? ' (some hours unavailable)' : '');
  }).join(', ');
}
/** Reason for a stretch that does not fit: each failing condition at its worst hour, with its limit. */
function missReason(/** @type {Cond[]} */ conds, /** @type {any[]} */ stretch) {
  /** @type {string[]} */
  const parts = [];
  for (const c of conds) {
    let worst = null;
    let missing = false;
    for (const row of stretch) {
      const r = check(c, row);
      if (r.skip || r.ok) continue;
      const v = c.get(row);
      if (typeof v !== 'number' || !Number.isFinite(v)) missing = true;
      else if (!worst || (r.miss ?? 0) > worst.miss) worst = { miss: r.miss ?? 0, v };
    }
    if (worst) parts.push(`${say(c, worst.v)} (${limitText(c)})`);
    else if (missing) parts.push(`${c.label} unavailable`);
  }
  const unavailable = conds.filter((c) => c.optional && stretch.every((r) => typeof c.get(r) !== 'number'));
  return `Does not fit: ${parts.join(', ')}${unavailable.length ? `; ${unavailable.map((c) => c.label).join(', ')} unavailable` : ''}`;
}

/**
 * Rank the stretches of exactly `n` hours. Hours outside the activity's time of day are never used. When no
 * stretch fits every limit, the closest ones are returned instead, marked as not fitting.
 * @param {any[]} rows hourly rows, from buildHours
 * @param {string} activity
 * @param {number} n hours in a row
 * @param {string} tz
 */
export function findWindows(rows, activity, n, tz) {
  const spec = ACTIVITIES[activity];
  const open = rows.filter((r) => spec.allowed(r)).map((r) => ({ ...r, ev: evaluate(spec, r) }));
  /** @param {any[]} stretch @param {boolean} fits */
  const make = (stretch, fits) => {
    const first = stretch[0].t;
    const end = first + n * HOUR;
    const a = localClock(first, tz);
    const b = localClock(end, tz);
    return {
      t: first,
      score: mean(stretch.map((r) => r.ev.score)),
      fails: stretch.reduce((s, r) => s + r.ev.fails.length, 0),
      miss: stretch.reduce((s, r) => s + r.ev.miss, 0),
      item: {
        start: a.iso,
        end: b.iso,
        when: `${fits ? '' : 'Closest: '}${a.day} ${a.time}–${b.time}`,
        hours: n,
        score: 0,
        fits: fits ? 'yes' : 'no',
        reason: fits ? fitReason(spec.conds, stretch) : missReason(spec.conds, stretch),
        credit: CREDIT,
      },
    };
  };
  /** @param {any[][]} runs @returns {any[][]} every stretch of n hours */
  const stretches = (runs) => runs.flatMap((run) => Array.from({ length: Math.max(0, run.length - n + 1) }, (_, i) => run.slice(i, i + n)));
  /** Highest first, never overlapping. @param {ReturnType<typeof make>[]} ranked @param {number} cap */
  const pick = (ranked, cap) => {
    /** @type {typeof ranked} */
    const out = [];
    for (const w of ranked) {
      if (out.length >= cap) break;
      if (out.every((o) => w.t >= o.t + n * HOUR || w.t + n * HOUR <= o.t)) out.push(w);
    }
    return out;
  };
  const done = (/** @type {ReturnType<typeof make>[]} */ list) => list.map((w) => ({ ...w.item, score: Math.round(w.score) }));

  // fits: the best stretch inside each run of hours that all pass
  const best = runsOf(open.filter((r) => r.ev.ok)).flatMap((run) => {
    const all = stretches([run]).map((s) => make(s, true));
    return all.length ? [all.reduce((a, b) => (b.score > a.score ? b : a))] : [];
  });
  if (best.length) return done(pick(best.sort((a, b) => b.score - a.score || a.t - b.t), T.windows.maxWindows));

  // nothing fits: the closest stretches, fewest failures first
  const near = stretches(runsOf(open)).map((s) => make(s, false));
  near.sort((a, b) => a.fails - b.fails || a.miss - b.miss || b.score - a.score || a.t - b.t);
  return done(pick(near, T.windows.closestWindows));
}

// ---------------------------------------------------------------- reading the answers
const num = (/** @type {any} */ v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
/**
 * One row per hour for the next 48 hours from `startSec`. The hour starting at t uses values stamped t for
 * instant readings, and values stamped t + 1 hour for those Open-Meteo gives for the preceding hour.
 * @param {{time: number[], series: Record<string, any[]>, sunsets: number[]}} forecast
 * @param {{time: number[], aqi: any[]} | null} air
 * @param {number} startSec
 * @param {string} tz
 */
export function buildHours(forecast, air, startSec, tz) {
  const at = new Map(forecast.time.map((t, i) => [t, i]));
  const airAt = new Map((air?.time ?? []).map((t, i) => [t, i]));
  const read = (/** @type {string} */ name, /** @type {number} */ t) => (at.has(t) ? num(forecast.series[name]?.[/** @type {number} */ (at.get(t))]) : null);
  return forecast.time
    .filter((t) => t >= startSec && t < startSec + T.windows.lookaheadHours * HOUR)
    .map((t) => {
      const sunset = [...forecast.sunsets].reverse().find((s) => s <= t);
      return {
        t,
        localHour: localClock(t, tz).hour,
        cloud: read('cloud_cover', t),
        humidity: read('relative_humidity_2m', t),
        feels: read('apparent_temperature', t),
        temp: read('temperature_2m', t),
        wind: read('wind_speed_10m', t),
        isDay: read('is_day', t),
        rain: read('precipitation', t + HOUR),
        chance: read('precipitation_probability', t + HOUR),
        sun: read('shortwave_radiation', t + HOUR),
        afterSunset: sunset === undefined ? null : t >= sunset + T.stargazing.minutesAfterSunset * 60,
        aqi: airAt.has(t) ? num(air?.aqi[/** @type {number} */ (airAt.get(t))]) : null,
        moon: moonLit(t * 1000),
      };
    });
}

const ODD = 'Open-Meteo sent an unexpected answer';
/** Any failure that is not already a safe ProviderError becomes one, so no raw error text reaches the visitor. @template T @param {() => Promise<T>} fn @returns {Promise<T>} */
async function safely(fn) {
  try { return await fn(); } catch (err) { throw err instanceof ProviderError ? err : new ProviderError(502, ODD); }
}
/** @param {any} body */
function hourlyOf(body) {
  const time = body?.hourly?.time;
  if (!Array.isArray(time) || !time.every((t) => Number.isFinite(t))) throw new ProviderError(502, ODD);
  return { time: /** @type {number[]} */ (time), get: (/** @type {string} */ n) => (Array.isArray(body.hourly[n]) ? body.hourly[n] : []) };
}

// ---------------------------------------------------------------- the runner (clock injected so tests are exact)
/** @param {{now?: () => number}} [o] */
export function createRunner({ now = Date.now } = {}) {
  const cap = { max: T.cache.entries, now };
  const places = createCache({ ttlMs: T.cache.geocodeHours * 3600000, ...cap });
  const forecasts = createCache({ ttlMs: T.cache.staleHours * 3600000, ...cap });
  const airs = createCache({ ttlMs: T.cache.staleHours * 3600000, ...cap });
  /** @type {Map<string, Promise<any>>} */
  const pending = new Map();

  /** Fresh within the window, else fetch (shared by anyone asking at once), else stale up to staleHours when the fetch fails. */
  async function through(/** @type {ReturnType<typeof createCache>} */ cache, /** @type {string} */ key, /** @type {() => Promise<any>} */ load) {
    const hit = cache.get(key);
    if (hit && now() - hit.at <= T.cache.forecastMinutes * 60000) return { data: hit.data, stale: false };
    const id = `${cache === airs ? 'air' : 'weather'}|${key}`;
    let p = pending.get(id);
    if (!p) {
      p = safely(load).then((data) => { cache.set(key, { at: now(), data }); return data; }).finally(() => pending.delete(id));
      pending.set(id, p);
    }
    try {
      return { data: await p, stale: false };
    } catch (err) {
      if (err instanceof ProviderError && hit) return { data: hit.data, stale: true };
      throw err;
    }
  }

  /** @param {string} city @param {typeof fetch} fetchFn */
  async function geocode(city, fetchFn) {
    const key = city.toLowerCase();
    const hit = places.get(key);
    if (hit) return hit;
    const id = `geo|${key}`;
    let p = pending.get(id);
    if (!p) {
      p = lookup(city, fetchFn).then((place) => { places.set(key, place); return place; }).finally(() => pending.delete(id));
      pending.set(id, p);
    }
    return p;
  }
  /** @param {string} city @param {typeof fetch} fetchFn */
  async function lookup(city, fetchFn) {
    const url = `${GEOCODE_URL}?${new URLSearchParams({ name: city, count: '1', language: 'en', format: 'json' })}`;
    const body = await safely(() => getJson(fetchFn, 'Open-Meteo geocoding', url, {}, T.timeouts.geocodeMs));
    const r = body?.results?.[0];
    if (!r) throw new ProviderError(404, `Could not find "${city}"`);
    const ok = Number.isFinite(r.latitude) && Math.abs(r.latitude) <= 90 && Number.isFinite(r.longitude) && Math.abs(r.longitude) <= 180 && validZone(r.timezone);
    if (!ok) throw new ProviderError(502, ODD);
    return { latitude: /** @type {number} */ (r.latitude), longitude: /** @type {number} */ (r.longitude), timezone: /** @type {string} */ (r.timezone), name: [r.name, r.admin1, r.country].filter((x) => typeof x === 'string' && x).join(', ') };
  }

  /** @param {typeof fetch} fetchFn @param {string} lat @param {string} lon @param {string} tz */
  async function loadForecast(fetchFn, lat, lon, tz) {
    const query = new URLSearchParams({
      latitude: lat, longitude: lon, hourly: HOURLY.join(','), daily: 'sunset', timezone: tz,
      timeformat: 'unixtime', forecast_hours: String(FETCH_HOURS), past_days: '1', forecast_days: '3',
    });
    const body = await getJson(fetchFn, 'Open-Meteo forecast', `${FORECAST_URL}?${query}`, {}, T.timeouts.weatherMs);
    const h = hourlyOf(body);
    const sunsets = (Array.isArray(body.daily?.sunset) ? body.daily.sunset : []).filter((/** @type {any} */ s) => Number.isFinite(s)).sort((/** @type {number} */ a, /** @type {number} */ b) => a - b);
    return { time: h.time, series: Object.fromEntries(HOURLY.map((n) => [n, h.get(n)])), sunsets };
  }
  /** @param {typeof fetch} fetchFn @param {string} lat @param {string} lon @param {string} tz */
  async function loadAir(fetchFn, lat, lon, tz) {
    const query = new URLSearchParams({ latitude: lat, longitude: lon, hourly: 'european_aqi', timezone: tz, timeformat: 'unixtime', forecast_hours: String(FETCH_HOURS) });
    const body = await getJson(fetchFn, 'Open-Meteo air quality', `${AIR_URL}?${query}`, {}, T.timeouts.weatherMs);
    const h = hourlyOf(body);
    return { time: h.time, aqi: h.get('european_aqi') };
  }

  return {
    /** @param {Record<string, string>} params @param {{env?: any, fetch: typeof fetch}} ctx */
    async run(params, { fetch: fetchFn }) {
      const city = String(params.city ?? '').trim();
      if (city.length < 2 || city.length > 100 || /[\u0000-\u001f\u007f]/.test(city)) throw new ProviderError(400, 'Enter a city name');
      const activity = String(params.activity ?? '');
      if (!ACTIVITY_IDS.includes(activity)) throw new ProviderError(400, '"Activity" must be one of the listed values');
      const asked = Number.parseInt(params.hours ?? '', 10);
      const hours = Number.isNaN(asked) ? T.windows.defaultHours : Math.min(6, Math.max(1, asked));

      const place = await geocode(city, fetchFn);
      const d = T.cache.coordDecimals;
      const lat = place.latitude.toFixed(d);
      const lon = place.longitude.toFixed(d);
      const key = `${lat},${lon},${place.timezone}`;
      const wantsAir = activity === 'running';
      const [weather, air] = await Promise.all([
        through(forecasts, key, () => loadForecast(fetchFn, lat, lon, place.timezone)),
        wantsAir
          ? through(airs, key, () => loadAir(fetchFn, lat, lon, place.timezone)).catch((err) => { if (err instanceof ProviderError) return null; throw err; })
          : null,
      ]);
      const start = Math.ceil(now() / 1000 / HOUR) * HOUR;
      const rows = buildHours(weather.data, air?.data ?? null, start, place.timezone);
      return {
        items: findWindows(rows, activity, hours, place.timezone),
        meta: {
          place: place.name, latitude: Number(lat), longitude: Number(lon), timezone: place.timezone,
          activity: ACTIVITIES[activity].label, hours, stale: weather.stale,
          airQuality: wantsAir ? (air ? 'used' : 'unavailable') : 'not used',
          moon: 'approximate', credit: CREDIT,
        },
      };
    },
  };
}

export default defineProvider({
  id: 'openmeteo',
  label: 'Best outdoor time (Open-Meteo)',
  keyEnv: null,
  quota: 'Weather data by Open-Meteo.com (CC BY 4.0), free for non-commercial use under 10,000 calls a day, 5,000 an hour and 600 a minute, and hosts such as Vercel may be limited sooner.',
  attribution: { text: 'Weather data by Open-Meteo.com', url: 'https://open-meteo.com/' },
  inputs: [
    { name: 'city', label: 'City', type: 'text', required: true, help: 'The city or town. Add a country after a comma to narrow it, such as "Paris, France".' },
    {
      name: 'activity', label: 'Activity', type: 'enum', required: true,
      help: 'What the visitor wants to do outdoors.',
      values: ACTIVITY_IDS.map((value) => ({ value, label: ACTIVITIES[value].label })),
    },
    { name: 'hours', label: 'Hours in a row', type: 'number', required: false, min: 1, max: 6, default: T.windows.defaultHours, help: 'How many hours in a row are needed, 1 to 6 (default 2).' },
  ],
  apiRequests: [
    { label: '1. Find the city', method: 'GET', url: GEOCODE_URL, query: { name: '{{city}}', count: '1', language: 'en', format: 'json' } },
    {
      label: '2. Hourly forecast for the next two days', method: 'GET', url: FORECAST_URL,
      query: {
        latitude: '{{prev.latitude}}', longitude: '{{prev.longitude}}', timezone: '{{prev.timezone}}', hourly: HOURLY.join(','), daily: 'sunset',
        timeformat: 'unixtime', forecast_hours: String(FETCH_HOURS), past_days: '1', forecast_days: '3',
      },
      note: 'Kept for 30 minutes per place, so many visitors share one request.',
    },
    {
      label: '3. Air quality (running only)', method: 'GET', url: AIR_URL,
      query: { latitude: '{{prev.latitude}}', longitude: '{{prev.longitude}}', timezone: '{{prev.timezone}}', hourly: 'european_aqi', timeformat: 'unixtime', forecast_hours: String(FETCH_HOURS) },
      note: 'Sent with step 2 for the same place. If it fails, running is judged without it and the reason says so.',
    },
  ],
  displayFields: [
    { label: 'When', kind: 'text', path: 'when' },
    { label: 'Starts (city time)', kind: 'text', path: 'start' },
    { label: 'Ends (city time)', kind: 'text', path: 'end' },
    { label: 'Hours in a row', kind: 'number', path: 'hours' },
    { label: 'Score (0 to 100)', kind: 'number', path: 'score' },
    { label: 'Why (the moon figure is approximate)', kind: 'text', path: 'reason' },
    { label: 'Fits every limit (yes or no)', kind: 'text', path: 'fits' },
    { label: 'Data credit', kind: 'text', path: 'credit' },
  ],
  sample,
  run: createRunner().run,
});
