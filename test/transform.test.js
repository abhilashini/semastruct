import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyTransform } from '../core/transform.js';
import { register, get, has, names } from '../core/registry.js';

const slots = [
  { dt: 1, clouds: { all: 40 }, weather: [{ main: 'Clear' }], sys: { pod: 'n' } },
  { dt: 2, clouds: { all: 2 }, weather: [{ main: 'Clear' }], sys: { pod: 'n' } },
  { dt: 3, clouds: { all: 5 }, weather: [{ main: 'Clouds' }], sys: { pod: 'n' } },
  { dt: 4, clouds: { all: 8 }, weather: [{ main: 'Clear' }], sys: { pod: 'd' } },
  { dt: 5, clouds: { all: 9 }, weather: [{ main: 'Clear' }], sys: { pod: 'n' } },
];

const stargazing = {
  filter: [
    { path: 'clouds.all', op: '<', value: '{{max_clouds}}' },
    { path: 'weather[0].main', op: '==', value: 'Clear' },
    { path: 'sys.pod', op: '==', value: 'n' },
  ],
  sort: { path: 'clouds.all', dir: 'asc' },
  limit: 1,
};

test('stargazing transform picks the clearest night slot', () => {
  const out = applyTransform(slots, stargazing, { max_clouds: 10 });
  assert.deepEqual(out.map((s) => s.dt), [2]);
});

test('answers change the threshold', () => {
  const out = applyTransform(slots, { ...stargazing, limit: 5 }, { max_clouds: 50 });
  assert.deepEqual(out.map((s) => s.dt), [2, 5, 1]);
});

test('no transform returns items unchanged', () => {
  assert.equal(applyTransform(slots, undefined), slots);
});

test('sort desc and limit, without mutating the input', () => {
  const copy = [...slots];
  const out = applyTransform(slots, { sort: { path: 'clouds.all', dir: 'desc' }, limit: 2 });
  assert.deepEqual(out.map((s) => s.dt), [1, 5]);
  assert.deepEqual(slots, copy);
});

test('items missing the path are filtered out and sort last', () => {
  const items = [{ n: 3 }, {}, { n: 1 }];
  assert.deepEqual(applyTransform(items, { filter: [{ path: 'n', op: '<', value: 5 }] }), [{ n: 3 }, { n: 1 }]);
  assert.deepEqual(applyTransform(items, { sort: { path: 'n' } }), [{ n: 1 }, { n: 3 }, {}]);
});

test('"in" accepts arrays and comma lists', () => {
  const items = [{ k: 'a' }, { k: 'b' }, { k: 'c' }];
  const rule = (value) => ({ filter: [{ path: 'k', op: 'in', value }] });
  assert.equal(applyTransform(items, rule(['a', 'c'])).length, 2);
  assert.equal(applyTransform(items, rule('b, c')).length, 2);
  assert.equal(applyTransform(items, rule('{{picked}}'), { picked: ['a'] }).length, 1);
});

test('unknown operator throws', () => {
  assert.throws(() => applyTransform([{}], { filter: [{ path: 'a', op: '~', value: 1 }] }), /Unknown operator "~"/);
});

test('registry lists, reads, and accepts new operators', () => {
  assert.deepEqual(names('operator').sort(), ['<', '==', '>', 'in']);
  register('operator', 'startsWith', (a, b) => String(a).startsWith(String(b)));
  assert.equal(has('operator', 'startsWith'), true);
  assert.equal(get('operator', 'nope'), undefined);
  const out = applyTransform([{ s: 'abc' }, { s: 'xbc' }], { filter: [{ path: 's', op: 'startsWith', value: 'a' }] });
  assert.equal(out.length, 1);
});
