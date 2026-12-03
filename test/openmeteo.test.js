import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import openmeteo, { THRESHOLDS, buildHours, createRunner, findWindows, moonLit } from '../api/_providers/openmeteo.js';
import { providers } from '../api/_providers/index.js';
import { checkInputs } from '../api/_lib/kit.js';
import { ProviderError } from '../api/_lib/provider.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/openmeteo-athens.json', import.meta.url), 'utf8'));
const phases = JSON.parse(readFileSync(new URL('./fixtures/moon-phases.json', import.meta.url), 'utf8'));
const sample = JSON.parse(readFileSync(new URL('../api/_providers/samples/openmeteo.json', import.meta.url), 'utf8'));
const MINUTE = 60000;

// ---------------------------------------------------------------- the numbers the author approved
test('the thresholds are exactly the ones the author confirmed', () => {
  assert.deepEqual(THRESHOLDS, {
    windows: { defaultHours: 2, maxWindows: 5, closestWindows: 3, lookaheadHours: 48 },
    stargazing: { cloudPct: { max: 25, ideal: 10 }, moonLitPct: { max: 40, ideal: 15 }, rainMm: { max: 0.1 }, minutesAfterSunset: 60, localHours: [[19, 1]] },
    running: { feelsLikeC: { min: 5, max: 22, idealMin: 10, idealMax: 16 }, windKmh: { max: 25, ideal: 10 }, rainChancePct: { max: 30 }, europeanAqi: { max: 40 }, localHours: [[5, 21]] },
    laundry: { sunWm2: { min: 200, ideal: 500 }, humidityPct: { max: 70, ideal: 50 }, windKmh: { min: 5, ideal: 10 }, tempC: { min: 10 }, rainChancePct: { max: 20 } },
    meal: { rainChancePct: { max: 20 }, feelsLikeC: { min: 15, max: 30, idealMin: 20, idealMax: 26 }, windKmh: { max: 20, ideal: 10 }, localHours: [[11, 15], [17, 21]] },
    cache: { forecastMinutes: 30, staleHours: 3, geocodeHours: 24, entries: 500, coordDecimals: 2 },
    timeouts: { geocodeMs: 4000, weatherMs: 6000 },
  });
});

// ---------------------------------------------------------------- helpers: hand-made hours in UTC
const BASE = Date.UTC(2026, 5, 10) / 1000;
/** `count` consecutive hours starting at UTC hour `from`, all good for stargazing and running unless changed. */
function hours(from, count, over = {}) {
  return Array.from({ length: count }, (_, i) => {
    const o = typeof over === 'function' ? over(i) : over;
    return {
      t: BASE + (from + i) * 3600, localHour: (from + i) % 24, cloud: 5, humidity: 50, feels: 13, temp: 15, wind: 10, isDay: 0,
      rain: 0, chance: 0, sun: 600, afterSunset: true, aqi: 20, moon: 10, ...o,
    };
  });
}
const find = (rows, activity, n = 2) => findWindows(rows, activity, n, 'UTC');

test('a long good run gives one window of exactly the hours asked, the best stretch', () => {
  // wind 10 is ideal (score 100); wind 17.5 is half way to the 25 limit (score 50), so hours 3 and 4 are best
  const rows = hours(8, 6, (i) => ({ wind: [17.5, 17.5, 17.5, 10, 10, 17.5][i] }));
  const out = find(rows, 'running');
  assert.equal(out.length, 1);
  assert.equal(out[0].hours, 2);
  assert.equal(out[0].start, '2026-06-10T11:00');
  assert.equal(out[0].end, '2026-06-10T13:00');
  assert.equal(out[0].score, 100);
  assert.equal(out[0].fits, 'yes');
});
test('separate runs give separate windows, best first, and they never overlap', () => {
  const rows = [...hours(6, 2, { wind: 17.5 }), ...hours(9, 2, { wind: 10 }), ...hours(12, 2, { wind: 17.5 }), ...hours(15, 3, { wind: 10 })];
  const out = find(rows, 'running');
  assert.deepEqual(out.map((w) => w.start), ['2026-06-10T09:00', '2026-06-10T15:00', '2026-06-10T06:00', '2026-06-10T12:00']);
  assert.deepEqual(out.map((w) => w.score), [100, 100, 75, 75]);
  const spans = out.map((w) => [w.start, w.end]);
  for (const [i, [s, e]] of spans.entries()) for (const [s2, e2] of spans.slice(i + 1)) assert.ok(e <= s2 || e2 <= s, 'no overlap');
});
test('at most five windows come back', () => {
  const rows = Array.from({ length: 7 }, (_, k) => hours(5 + k * 3, 2)).flat();
  assert.equal(find(rows, 'running').length, 5);
});
test('a limit is allowed exactly at its value and refused just past it', () => {
  const from = { stargazing: 22, running: 8, laundry: 11, meal: 12 };
  const ok = (over, activity = 'stargazing') => find(hours(from[activity], 2, over), activity)[0]?.fits === 'yes';
  assert.equal(ok({ cloud: 25 }), true);
  assert.equal(ok({ cloud: 25.1 }), false);
  assert.equal(ok({ moon: 40 }), true);
  assert.equal(ok({ moon: 40.1 }), false);
  assert.equal(ok({ rain: 0.1 }), true);
  assert.equal(ok({ rain: 0.11 }), false);
  assert.equal(ok({ chance: 30 }, 'running'), true);
  assert.equal(ok({ chance: 31 }, 'running'), false);
  assert.equal(ok({ aqi: 40 }, 'running'), true);
  assert.equal(ok({ aqi: 41 }, 'running'), false);
  assert.equal(ok({ feels: 5 }, 'running'), true);
  assert.equal(ok({ feels: 22.1 }, 'running'), false);
  assert.equal(ok({ wind: 25.1 }, 'running'), false);
  assert.equal(ok({ isDay: 1, sun: 200, humidity: 70, wind: 5, temp: 10, chance: 20 }, 'laundry'), true);
  assert.equal(ok({ isDay: 1, sun: 199 }, 'laundry'), false);
  assert.equal(ok({ isDay: 1, humidity: 71 }, 'laundry'), false);
  assert.equal(ok({ isDay: 1, wind: 4.9 }, 'laundry'), false);
  assert.equal(ok({ isDay: 1, temp: 9.9 }, 'laundry'), false);
  assert.equal(ok({ isDay: 1, chance: 21 }, 'laundry'), false);
  assert.equal(ok({ chance: 20, feels: 15, wind: 20 }, 'meal'), true);
  assert.equal(ok({ feels: 30.1 }, 'meal'), false);
  assert.equal(ok({ feels: 22, wind: 20.1 }, 'meal'), false);
});
test('scores: 100 at the ideal, 0 at the limit, in a straight line, equal weights', () => {
  assert.equal(find(hours(22, 2, { cloud: 10, moon: 15 }), 'stargazing')[0].score, 100);
  assert.equal(find(hours(22, 2, { cloud: 25, moon: 40 }), 'stargazing')[0].score, 0);
  assert.equal(find(hours(22, 2, { cloud: 25, moon: 15 }), 'stargazing')[0].score, 50);
  assert.equal(find(hours(8, 2, { feels: 5 }), 'running')[0].score, 50);
  assert.equal(find(hours(8, 2, { feels: 22, wind: 10 }), 'running')[0].score, 50);
});
test('a missing value means the hour does not qualify', () => {
  const rows = hours(22, 2, { cloud: null });
  const out = find(rows, 'stargazing');
  assert.equal(out[0].fits, 'no');
  assert.match(out[0].reason, /cloud unavailable/);
});
test('times of day: stargazing runs past midnight to 01:00, running stops at 21:00, the meal skips the afternoon gap', () => {
  assert.deepEqual(find(hours(23, 3), 'stargazing', 3), [], 'hour 01 is outside 19:00 to 01:00, so three hours in a row cannot be found');
  assert.equal(find(hours(23, 2), 'stargazing')[0].fits, 'yes');
  assert.equal(find(hours(23, 2), 'stargazing')[0].end, '2026-06-11T01:00');
  assert.equal(find(hours(19, 2), 'running')[0].fits, 'yes');
  assert.deepEqual(find(hours(20, 2), 'running'), [], 'the hour starting 21:00 is not used, so 20:00 to 22:00 is not found');
  assert.equal(find(hours(19, 2), 'running')[0].end, '2026-06-10T21:00');
  assert.equal(find(hours(4, 1), 'running', 1).length, 0, 'before 05:00 nothing is used');
  assert.deepEqual(find(hours(13, 5, { feels: 22 }), 'meal', 3), [], 'no three hours in a row across 15:00 to 17:00');
  assert.equal(find(hours(17, 3, { feels: 22 }), 'meal', 3)[0].fits, 'yes');
});
test('stargazing needs the hour to be night and an hour past sunset', () => {
  assert.equal(find(hours(22, 2, { afterSunset: false }), 'stargazing').filter((w) => w.fits === 'yes').length, 0);
  assert.equal(find(hours(22, 2, { isDay: 1 }), 'stargazing').filter((w) => w.fits === 'yes').length, 0);
});
test('with nothing fitting, the three closest come back, marked and named', () => {
  const rows = [...hours(6, 2, { feels: 30 }), ...hours(10, 2, { feels: 30, wind: 40 }), ...hours(14, 2, { feels: 22.5 })];
  const out = find(rows, 'running');
  assert.equal(out.length, 3);
  for (const w of out) {
    assert.equal(w.fits, 'no');
    assert.match(w.when, /^Closest: /);
    assert.match(w.reason, /^Does not fit: feels like \d+ °C \(5–22 °C\)/);
  }
  assert.deepEqual(out.map((w) => w.start), ['2026-06-10T14:00', '2026-06-10T06:00', '2026-06-10T10:00'], 'fewest failures first, then the smallest miss');
  assert.doesNotMatch(out[0].reason, /wind/);
  assert.match(out[2].reason, /wind 40 km\/h \(max 25 km\/h\)/);
});
test('nothing at all when no hour falls in the activity\'s time of day', () => {
  assert.deepEqual(find(hours(2, 2), 'running'), []);
});
test('running without air quality is judged without it and says so', () => {
  const out = find(hours(8, 2, { aqi: null }), 'running');
  assert.equal(out[0].fits, 'yes');
  assert.match(out[0].reason, /air quality index unavailable/);
});
test('the reason reads like the author\'s example, with the moon marked approximate', () => {
  const out = find(hours(22, 2, { cloud: 8, moon: 12 }), 'stargazing');
  assert.equal(out[0].reason, 'cloud 8%, moon ≈12% lit (approx.), no rain');
  assert.equal(out[0].credit, 'Weather data by Open-Meteo.com');
});
test('local times follow the city, including a clock change', () => {
  // Berlin fell back on 25 Oct 2026: 00:00 UTC is 02:00 CEST, 01:00 UTC is 02:00 CET, 02:00 UTC is 03:00 CET
  const t0 = Date.UTC(2026, 9, 25, 0) / 1000;
  const rows = Array.from({ length: 6 }, (_, i) => ({ ...hours(8, 1)[0], t: t0 + i * 3600 }));
  const out = findWindows(rows, 'running', 2, 'Europe/Berlin');
  assert.equal(out[0].start, '2026-10-25T02:00');
  assert.equal(out[0].end, '2026-10-25T03:00', 'two real hours later the clock reads 03:00');
  assert.equal(out[0].when, 'Sun 25 Oct 02:00–03:00');
});

// ---------------------------------------------------------------- the moon
test('the moon figure is checked against 198 real phase times and stays inside its measured error', () => {
  const want = { 'New Moon': 0, 'First Quarter': 50, 'Full Moon': 100, 'Last Quarter': 50 };
  assert.equal(phases.events.length, 198);
  let worst = 0;
  for (const [t, phase] of phases.events) {
    const err = Math.abs(moonLit(t) - want[phase]);
    worst = Math.max(worst, err);
    if (phase === 'New Moon' || phase === 'Full Moon') assert.ok(err < 1, `${phase} at ${new Date(t).toISOString()} was ${err.toFixed(2)} points off`);
  }
  assert.ok(worst < 10.5, `worst error ${worst.toFixed(2)} points`);
  assert.ok(worst > 9, 'the measured worst case is about 10 points; update the notes if the method improves');
});
test('the moon is bright at a full moon, dark at a new moon, and does not go out of range', () => {
  assert.ok(moonLit(Date.UTC(2026, 11, 24, 1, 28)) > 99);
  assert.ok(moonLit(Date.UTC(2026, 11, 9, 0, 52)) < 1);
  for (const t of [-1e12, 0, 4e12]) assert.ok(moonLit(t) >= 0 && moonLit(t) <= 100);
});

// ---------------------------------------------------------------- the real answer saved in the fixture
const asResponse = (body, status = 200) => new Response(JSON.stringify(body), { status });
function replay({ fail = [] } = {}) {
  /** @type {string[]} */
  const calls = [];
  const fetchFn = async (url) => {
    const u = new URL(url);
    const kind = u.hostname.startsWith('geocoding') ? 'geocode' : u.hostname.startsWith('air') ? 'air' : 'forecast';
    calls.push(`${kind} ${u.search}`);
    if (fail.includes(kind)) return asResponse({ error: true }, 429);
    return asResponse(fixture[kind]);
  };
  return { fetchFn, calls, count: (kind) => calls.filter((c) => c.startsWith(kind)).length };
}
const params = (over = {}) => ({ city: 'Athens', activity: 'running', hours: '2', ...over });

test('the saved sample is exactly what the provider returns for the saved real answer', async () => {
  const { fetchFn } = replay();
  const out = await createRunner({ now: () => fixture.capturedAt }).run(params(), { fetch: fetchFn });
  assert.deepEqual(out.items, sample.items);
  assert.ok(sample.items.length >= 3);
  assert.ok(sample.items.every((i) => i.fits === 'yes' && i.credit === 'Weather data by Open-Meteo.com'));
  const scores = sample.items.map((i) => i.score);
  assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
});
test('the requests carry rounded coordinates, the city\'s own timezone and unix time, and nothing secret', async () => {
  const { fetchFn, calls } = replay();
  await createRunner({ now: () => fixture.capturedAt }).run(params(), { fetch: fetchFn });
  const forecast = calls.find((c) => c.startsWith('forecast'));
  assert.match(forecast, /latitude=37\.98&longitude=23\.73/);
  assert.match(forecast, /timezone=Europe%2FAthens/);
  assert.match(forecast, /timeformat=unixtime/);
  assert.match(forecast, /forecast_hours=50/);
  assert.ok(calls.every((c) => !/key|token|apikey/i.test(c)));
});
test('buildHours reads rain, rain chance and sun from the hour after, and keeps 48 hours from the next full hour', () => {
  const t = fixture.forecast.hourly.time;
  const forecast = { time: t, series: fixture.forecast.hourly, sunsets: fixture.forecast.daily.sunset };
  const start = Math.ceil(fixture.capturedAt / 1000 / 3600) * 3600;
  const rows = buildHours(forecast, null, start, 'Europe/Athens');
  assert.equal(rows.length, 48);
  assert.equal(rows[0].t, start);
  const i = t.indexOf(start);
  assert.equal(rows[0].cloud, fixture.forecast.hourly.cloud_cover[i]);
  assert.equal(rows[0].rain, fixture.forecast.hourly.precipitation[i + 1]);
  assert.equal(rows[0].sun, fixture.forecast.hourly.shortwave_radiation[i + 1]);
  assert.equal(rows[0].aqi, null);
});
test('the hour starting at t takes rain, rain chance and sun stamped t + 1 hour, and the rest stamped t', () => {
  const t0 = BASE;
  const time = [t0, t0 + 3600, t0 + 7200];
  const series = {
    cloud_cover: [10, 20, 30], precipitation: [1, 2, 3], precipitation_probability: [11, 22, 33], shortwave_radiation: [100, 200, 300],
    relative_humidity_2m: [], apparent_temperature: [], temperature_2m: [], wind_speed_10m: [], is_day: [],
  };
  const rows = buildHours({ time, series, sunsets: [] }, { time, aqi: [5, 6, 7] }, t0, 'UTC');
  assert.deepEqual([rows[0].cloud, rows[0].rain, rows[0].chance, rows[0].sun, rows[0].aqi], [10, 2, 22, 200, 5]);
  assert.deepEqual([rows[1].cloud, rows[1].rain, rows[1].chance, rows[1].sun, rows[1].aqi], [20, 3, 33, 300, 6]);
  assert.deepEqual([rows[2].rain, rows[2].chance, rows[2].sun], [null, null, null], 'no hour after the last: missing, so it does not qualify');
});
test('one forecast serves every activity and hour length, for 30 minutes', async () => {
  let clock = fixture.capturedAt;
  const { fetchFn, count } = replay();
  const runner = createRunner({ now: () => clock });
  await runner.run(params(), { fetch: fetchFn });
  await runner.run(params({ activity: 'stargazing', hours: '4' }), { fetch: fetchFn });
  await runner.run(params({ activity: 'laundry', city: 'athens' }), { fetch: fetchFn });
  assert.equal(count('geocode'), 1, 'a city is looked up once');
  assert.equal(count('forecast'), 1);
  assert.equal(count('air'), 1, 'only running asks for air quality');
  clock += 29 * MINUTE;
  await runner.run(params(), { fetch: fetchFn });
  assert.equal(count('forecast'), 1);
  clock += 2 * MINUTE;
  await runner.run(params(), { fetch: fetchFn });
  assert.equal(count('forecast'), 2, 'after 30 minutes it is fetched again');
});
test('visitors asking at the same moment share one request', async () => {
  const { fetchFn, count } = replay();
  const runner = createRunner({ now: () => fixture.capturedAt });
  await Promise.all([1, 2, 3].map(() => runner.run(params(), { fetch: fetchFn })));
  assert.equal(count('geocode'), 1);
  assert.equal(count('forecast'), 1);
  assert.equal(count('air'), 1);
});
test('when Open-Meteo is limited or down, a forecast up to three hours old is used, then the error', async () => {
  let clock = fixture.capturedAt;
  const ok = replay();
  const runner = createRunner({ now: () => clock });
  await runner.run(params(), { fetch: ok.fetchFn });
  const bad = replay({ fail: ['forecast', 'air'] });
  clock += 2 * 3600 * 1000 + 59 * MINUTE;
  const stale = await runner.run(params(), { fetch: bad.fetchFn });
  assert.equal(stale.meta.stale, true);
  assert.ok(stale.items.length > 0);
  clock += 2 * MINUTE;
  await assert.rejects(runner.run(params(), { fetch: bad.fetchFn }), (err) => err instanceof ProviderError && err.status === 503);
});
test('if air quality fails, running still answers and the reason says it was left out', async () => {
  const { fetchFn } = replay({ fail: ['air'] });
  const out = await createRunner({ now: () => fixture.capturedAt }).run(params(), { fetch: fetchFn });
  assert.equal(out.meta.airQuality, 'unavailable');
  assert.ok(out.items.length > 0);
  assert.ok(out.items.every((i) => /air quality index unavailable/.test(i.reason)));
});
test('stargazing on the real answer gives windows only at night in the city\'s time', async () => {
  const { fetchFn } = replay();
  const out = await createRunner({ now: () => fixture.capturedAt }).run(params({ activity: 'stargazing' }), { fetch: fetchFn });
  assert.ok(out.items.length > 0);
  for (const w of out.items) {
    const hour = Number(w.start.slice(11, 13));
    assert.ok(hour >= 19 || hour < 1, `${w.start} is not between 19:00 and 01:00`);
    if (w.fits === 'yes') assert.match(w.reason, /moon ≈\d+% lit \(approx\.\)/);
  }
});

// ---------------------------------------------------------------- inputs and errors
test('inputs are checked before the provider runs, and again inside it', async () => {
  const def = providers.openmeteo;
  assert.throws(() => checkInputs(def, { city: 'Athens', activity: 'skiing' }), /one of the listed values/);
  assert.throws(() => checkInputs(def, { activity: 'running' }), /"City" is required/);
  assert.equal(checkInputs(def, { city: 'Athens', activity: 'running', hours: '99' }).hours, '6');
  assert.equal(checkInputs(def, { city: 'Athens', activity: 'running', hours: '0' }).hours, '1');
  const { fetchFn, count } = replay();
  const run = createRunner({ now: () => fixture.capturedAt }).run;
  for (const bad of [{ city: 'A' }, { city: 'x'.repeat(101) }, { city: 'Ath\nens' }, { city: 'Athens', activity: 'skiing' }]) {
    await assert.rejects(run(params(bad), { fetch: fetchFn }), (err) => err instanceof ProviderError && err.status === 400);
  }
  assert.equal(count('geocode'), 0, 'nothing is sent for a bad input');
  const two = await run(params({ hours: 'abc' }), { fetch: fetchFn });
  assert.equal(two.meta.hours, 2, 'default is 2 hours');
  const six = await run(params({ hours: '9.7' }), { fetch: fetchFn });
  assert.equal(six.meta.hours, 6);
});
test('an error never contains a URL, a host or a query', async () => {
  const withUrl = (url) => `request to ${url} failed`;
  const cases = {
    'network error': async (url) => { throw new Error(withUrl(url)); },
    'server error': async () => asResponse({ reason: 'secret=1' }, 500),
    'rate limited': async () => asResponse({}, 429),
    'not json': async () => new Response('<html>https://api.open-meteo.com/v1</html>', { status: 200 }),
    'wrong shape': async () => asResponse({ hourly: { time: 'nope' } }),
    'odd place': async () => asResponse({ results: [{ latitude: 'x', longitude: 1, timezone: 'Mars/Base' }] }),
    'no such city': async () => asResponse({ generationtime_ms: 1 }),
  };
  for (const [name, fetchFn] of Object.entries(cases)) {
    await assert.rejects(createRunner({ now: () => fixture.capturedAt }).run(params(), { fetch: fetchFn }), (err) => {
      assert.ok(err instanceof ProviderError, `${name}: a safe error`);
      assert.doesNotMatch(err.message, /https?:|open-meteo\.com|\?|=|\/v1/i, `${name}: "${err.message}"`);
      return true;
    });
  }
  const { fetchFn } = replay();
  const forecastDown = async (url) => (new URL(url).hostname.startsWith('api.') ? asResponse({}, 500) : fetchFn(url));
  await assert.rejects(createRunner({ now: () => fixture.capturedAt }).run(params(), { fetch: forecastDown }), (err) => err.status === 502 && !/https?:/.test(err.message));
});

// ---------------------------------------------------------------- what the admin reads
test('the provider describes itself: no key, attribution and limits in the quota, three requests, every field in the sample', () => {
  assert.equal(openmeteo.keyEnv, null);
  assert.match(openmeteo.quota, /Weather data by Open-Meteo\.com/);
  assert.match(openmeteo.quota, /CC BY 4\.0/);
  assert.match(openmeteo.quota, /non-commercial/);
  for (const n of ['10,000', '5,000', '600']) assert.ok(openmeteo.quota.includes(n), n);
  assert.match(openmeteo.quota, /Vercel/);
  assert.equal(openmeteo.apiRequests.length, 3);
  assert.deepEqual(openmeteo.inputs.find((p) => p.name === 'activity').values.map((v) => v.value), ['stargazing', 'running', 'laundry', 'meal']);
  assert.ok(openmeteo.displayFields.some((f) => f.path === 'credit'));
  for (const f of openmeteo.displayFields) assert.ok(sample.items.every((i) => i[f.path] !== undefined && i[f.path] !== ''), f.label);
});
