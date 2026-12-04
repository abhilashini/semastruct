import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MAX_LINK, decodeAnswers, describeAnswers, encodeAnswers } from '../core/answers.js';
const adventure = JSON.parse(readFileSync(new URL('./fixtures/apps/adventure/config.json', import.meta.url), 'utf8'));
const workout = JSON.parse(readFileSync(new URL('./fixtures/apps/workout/config.json', import.meta.url), 'utf8'));
const qs = adventure.questions;
const mixed = workout.questions; // single, single, slider, single
test('answers survive a trip through a link', () => {
  const answers = { city: 'Bengaluru', vibe: 'leisure=park', time: 1500 };
  assert.deepEqual(decodeAnswers(`#${encodeAnswers(answers)}`, qs), answers);
  assert.deepEqual(decodeAnswers(encodeAnswers(answers), qs), answers); // with or without the #
});
test('a slider and a multi-choice survive too', () => {
  const multi = [{ id: 'm', type: 'multi', label: 'M', options: [{ label: 'A' }, { label: 'B', maps_to: 'b' }, { label: 'C' }] }, mixed.find((q) => q.type === 'slider')];
  const slider = multi[1].id;
  const answers = { m: ['A', 'b'], [slider]: 25 };
  assert.deepEqual(decodeAnswers(encodeAnswers(answers), multi), answers);
});
test('values that no option could produce are dropped', () => {
  const link = encodeAnswers({ city: 'X', vibe: 'amenity=bar', time: 99999, ghost: 'boo' });
  assert.deepEqual(decodeAnswers(link, qs), { city: 'X' });
});
test('a slider outside its range, a wrong type and long text are dropped or cut', () => {
  const slider = mixed.find((q) => q.type === 'slider');
  assert.deepEqual(decodeAnswers(encodeAnswers({ [slider.id]: slider.max + 1 }), [slider]), {});
  assert.deepEqual(decodeAnswers(encodeAnswers({ [slider.id]: '10' }), [slider]), {});
  const city = decodeAnswers(encodeAnswers({ city: 'x'.repeat(500) }), qs);
  assert.equal(city.city.length, 200);
});
test('rubbish never throws and never invents an answer (random links)', () => {
  let seed = Number(process.env.PBT_SEED ?? 11);
  const next = (n) => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed % n; };
  const junk = ['', '#', '#answers=', '#answers=%', '#answers=null', '#answers=[]', '#answers=%7B%7D', '#answers=%7B%22city%22%3A%7B%7D%7D', 'answers=' + 'a'.repeat(MAX_LINK + 5), '#other=1', '#answers=%7B%22__proto__%22%3A1%7D'];
  for (let i = 0; i < 300; i++) {
    const text = i < junk.length ? junk[i] : '#answers=' + Array.from({ length: next(40) }, () => '%{}[]":,abc123'[next(15)]).join('');
    const out = decodeAnswers(text, qs);
    for (const [id, v] of Object.entries(out)) {
      const q = qs.find((x) => x.id === id);
      assert.ok(q, `PBT_SEED=${process.env.PBT_SEED ?? 11} unknown id ${id} from ${text}`);
      assert.ok(typeof v === 'string' || typeof v === 'number');
    }
  }
});
test('describeAnswers uses the visitor’s words: option labels, not the values sent', () => {
  const said = describeAnswers(qs, { city: 'Bengaluru', vibe: 'leisure=park', time: 1500 });
  assert.deepEqual(said.map((s) => s.text), ['Bengaluru', 'Calm', 'Under an hour']);
  assert.deepEqual(said.map((s) => s.question), ['Which city are you in?', 'What kind of outing?', 'How much time do you have?']);
  assert.deepEqual(describeAnswers(qs, { city: '', vibe: undefined }), []);
});
test('describeAnswers joins several choices and shows a slider as its number', () => {
  const multi = [{ id: 'm', type: 'multi', label: 'M', options: [{ label: 'A' }, { label: 'B', maps_to: 'b' }] }, { id: 's', type: 'slider', label: 'S', min: 0, max: 9 }];
  assert.deepEqual(describeAnswers(multi, { m: ['A', 'b'], s: 4 }).map((s) => s.text), ['A, B', '4']);
});
import { decodeSeed } from '../core/answers.js';
test('a link carries the seed that chose between wordings, and nothing else rides along', () => {
  const answers = { city: 'Pune', vibe: 'leisure=park', time: 1500 };
  const link = encodeAnswers(answers, '48151623');
  assert.deepEqual(decodeAnswers(`#${link}`, qs), answers);
  assert.equal(decodeSeed(`#${link}`), '48151623');
  assert.equal(decodeSeed(encodeAnswers(answers)), undefined);
});
test('a seed must be a plain short number, and a link with a bad seed still gives its answers', () => {
  for (const bad of ['seed=abc', 'seed=', 'seed=1234567890123', 'seed=-5', 'seed=1.5', 'seed=%3Cb%3E']) assert.equal(decodeSeed(`#answers=%7B%7D&${bad}`), undefined, bad);
  assert.deepEqual(decodeAnswers(`#${encodeAnswers({ city: 'X' })}&seed=abc`, qs), { city: 'X' });
  assert.equal(decodeSeed('#answers=%7B%7D&seed=12'), '12');
});
