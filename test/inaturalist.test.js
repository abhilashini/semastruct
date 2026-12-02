import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import provider, { KINDS, MONTHS, RULES, toItems } from '../api/_providers/inaturalist.js';
import { checkInputs } from '../api/_lib/kit.js';
import { providers } from '../api/_providers/index.js';

// A saved real answer (first six species, London, May, birds) and a geocode answer. Offline.
const counts = JSON.parse(readFileSync(new URL('./fixtures/inaturalist-species-counts.json', import.meta.url), 'utf8'));
const geo = [{ lat: '51.5074456', lon: '-0.1277653', display_name: 'Greater London, England, United Kingdom' }];
const clone = (v) => JSON.parse(JSON.stringify(v));

/** A fetch that serves the saved answers and records every request. */
function fakeFetch({ geocode = geo, answer = counts, status = 200 } = {}) {
  const calls = [];
  const fn = async (url, init = {}) => {
    const u = new URL(String(url));
    calls.push({ host: u.host, params: Object.fromEntries(u.searchParams), headers: init.headers });
    return new Response(JSON.stringify(u.host.includes('nominatim') ? geocode : answer), { status });
  };
  fn.calls = calls;
  return fn;
}
const search = (fetch, params) => provider.run({ kind: 'Aves', month: '5', ...params }, { env: {}, fetch });
const inat = (fetch) => fetch.calls.find((c) => c.host === 'api.inaturalist.org');

test('the rules are pinned', () => {
  assert.deepEqual(RULES.radiusKm, { default: 10, min: 1, max: 50 });
  assert.equal(RULES.batch, 40);
  assert.equal(RULES.locale, 'en');
  assert.equal(RULES.rank, 'species');
  assert.equal(RULES.verifiable, 'true');
  assert.equal(RULES.cityCacheMs, 24 * 60 * 60 * 1000);
});

test('kinds of life map to the API names, with plain labels', () => {
  assert.deepEqual(
    KINDS.map((k) => [k.label, k.value]),
    [['Birds', 'Aves'], ['Mammals', 'Mammalia'], ['Reptiles', 'Reptilia'], ['Amphibians', 'Amphibia'], ['Insects', 'Insecta'], ['Plants', 'Plantae'], ['Fungi', 'Fungi']],
  );
});

test('months are January to December, sent as 1 to 12', async () => {
  assert.deepEqual(MONTHS.map((m) => m.value), ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']);
  assert.equal(MONTHS[0].label, 'January');
  assert.equal(MONTHS[11].label, 'December');
  const fetch = fakeFetch();
  await search(fetch, { city: 'Monthtown', month: '12' });
  assert.equal(inat(fetch).params.month, '12');
});

test('every kind is sent as iconic_taxa', async () => {
  for (const [i, k] of KINDS.entries()) {
    const fetch = fakeFetch();
    await search(fetch, { city: `Kindtown ${i}`, kind: k.value });
    assert.equal(inat(fetch).params.iconic_taxa, k.value);
  }
});

test('the request carries the fixed rules and the geocoded place', async () => {
  const fetch = fakeFetch();
  await search(fetch, { city: 'Requesttown' });
  assert.deepEqual(inat(fetch).params, {
    lat: '51.5074456', lng: '-0.1277653', radius: '10', month: '5', iconic_taxa: 'Aves', locale: 'en', verifiable: 'true', per_page: '40',
  });
  for (const c of fetch.calls) assert.match(c.headers['user-agent'], /semastruct/);
});

test('the radius defaults to 10 and is kept within 1 and 50', async () => {
  const radius = async (value, city) => {
    const fetch = fakeFetch();
    await search(fetch, { city, ...(value === undefined ? {} : { radius_km: value }) });
    return inat(fetch).params.radius;
  };
  assert.equal(await radius(undefined, 'Radius a'), '10');
  assert.equal(await radius('0', 'Radius b'), '1');
  assert.equal(await radius('-5', 'Radius c'), '1');
  assert.equal(await radius('1', 'Radius d'), '1');
  assert.equal(await radius('50', 'Radius e'), '50');
  assert.equal(await radius('51', 'Radius f'), '50');
  assert.equal(await radius('9999', 'Radius g'), '50');
  assert.equal(await radius('abc', 'Radius h'), '10');
  // the shared input check moves numbers into range too
  assert.equal(checkInputs(provider, { city: 'x', kind: 'Aves', month: '5', radius_km: '200' }).radius_km, '50');
  assert.equal(checkInputs(provider, { city: 'x', kind: 'Aves', month: '5', radius_km: '0' }).radius_km, '1');
});

test('the saved answer maps to items, most sighted first', async () => {
  const { items } = await search(fakeFetch(), { city: 'Maptown' });
  assert.equal(items.length, 6);
  assert.deepEqual(items[0], {
    common_name: 'Egyptian Goose', scientific_name: 'Alopochen aegyptiaca', sightings: 616,
    photo: 'https://inaturalist-open-data.s3.amazonaws.com/photos/130517490/medium.jpeg',
    photo_credit: '(c) Luís Lourenço, some rights reserved (CC BY-NC-ND), uploaded by Luís Lourenço', taxon_id: 72486,
  });
  const counts6 = items.map((i) => i.sightings);
  assert.deepEqual(counts6, [...counts6].sort((a, b) => b - a));
});

test('a result whose rank is not species is dropped', () => {
  const rows = clone(counts.results);
  rows[1].taxon.rank = 'genus';
  rows[2].taxon.rank = 'subspecies';
  const names = toItems(rows).map((i) => i.scientific_name);
  assert.equal(names.length, 4);
  assert.ok(!names.includes(counts.results[1].taxon.name));
  assert.ok(!names.includes(counts.results[2].taxon.name));
});

test('a species with no photo is dropped', () => {
  const rows = clone(counts.results);
  rows[0].taxon.default_photo = null;
  delete rows[1].taxon.default_photo;
  rows[2].taxon.default_photo = { attribution: 'someone' };
  rows[3].taxon.default_photo = { medium_url: 'http://insecure.example/x.jpg' };
  const names = toItems(rows).map((i) => i.scientific_name);
  assert.deepEqual(names, counts.results.slice(4).map((r) => r.taxon.name));
});

test('with no common name, the scientific name stands in for it', () => {
  const rows = clone(counts.results);
  delete rows[0].taxon.preferred_common_name;
  rows[1].taxon.preferred_common_name = '   ';
  const [a, b, c] = toItems(rows);
  assert.equal(a.common_name, a.scientific_name);
  assert.equal(a.common_name, 'Alopochen aegyptiaca');
  assert.equal(b.common_name, b.scientific_name);
  assert.equal(c.common_name, 'Grey Heron');
});

test('an empty or odd answer gives no items', () => {
  assert.deepEqual(toItems(undefined), []);
  assert.deepEqual(toItems(null), []);
  assert.deepEqual(toItems([{ count: 3 }, null]), []);
});

test('the city lookup is cached, the species search is not', async () => {
  const fetch = fakeFetch();
  await search(fetch, { city: 'Cachetown' });
  await search(fetch, { city: '  cachetown ', month: '6' });
  assert.equal(fetch.calls.filter((c) => c.host.includes('nominatim')).length, 1);
  assert.equal(fetch.calls.filter((c) => c.host === 'api.inaturalist.org').length, 2);
});

test('bad input is refused before anything is sent', async () => {
  for (const params of [{ city: '' }, { city: 'x' }, { city: 'a'.repeat(101) }, { city: 'Ok City', kind: 'Aliens' }, { city: 'Ok City', month: '13' }, { city: 'Ok City', month: '0' }]) {
    const fetch = fakeFetch();
    await assert.rejects(search(fetch, params), (e) => e.status === 400 && !/https?:/.test(e.message));
    assert.equal(fetch.calls.length, 0);
  }
});

test('a city that cannot be found gives a short plain sentence with no URL', async () => {
  await assert.rejects(search(fakeFetch({ geocode: [] }), { city: 'Nowhereville' }), (e) => {
    assert.equal(e.status, 404);
    assert.equal(e.message, 'Could not find that city. Check the spelling.');
    return true;
  });
});

test('upstream failures never show a URL', async () => {
  await assert.rejects(search(fakeFetch({ status: 500 }), { city: 'Failtown' }), (e) => !/https?:|\.org|\.com/.test(e.message));
  const geoOk = fakeFetch({ answer: {} });
  const fetch = async (url, init) => (String(url).includes('nominatim') ? geoOk(url, init) : new Response('no', { status: 429 }));
  await assert.rejects(search(fetch, { city: 'Busytown' }), (e) => e.status === 503 && !/https?:|\.org|\.com/.test(e.message));
});

test('the provider is registered, needs no key, and every display field resolves in the sample', () => {
  assert.equal(providers.inaturalist, provider);
  assert.equal(provider.keyEnv, null);
  assert.equal(provider.label, 'iNaturalist (nature sightings)');
  assert.ok(provider.sample.items.length >= 3);
  for (const item of provider.sample.items) {
    for (const key of ['common_name', 'scientific_name', 'sightings', 'photo', 'photo_credit', 'taxon_id']) {
      assert.ok(item[key] !== undefined && item[key] !== '', `${key} is filled`);
    }
  }
});
