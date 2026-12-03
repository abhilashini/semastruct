import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../core/builtins.js';
import { providers } from '../api/_providers/index.js';
import { suggestedWhen } from '../core/admin/fields.js';
import { hasClock, suggestWhen, whenParts } from '../core/when.js';
const api = (provider) => ({ data_source: { type: 'api', provider } });
const info = { openmeteo: providers.openmeteo, youtube: providers.youtube, mealdb: providers.mealdb };
test('the sample of a provider says which result value is the time', () => {
  assert.equal(suggestedWhen(api('openmeteo'), info), 'start', 'ISO date-times win over the words "Fri 4 Dec 13:00"');
  assert.equal(suggestedWhen(api('youtube'), info), '', 'a video list has no time');
  assert.equal(suggestedWhen(api('mealdb'), info), '');
  assert.equal(suggestedWhen({ data_source: { type: 'local_matrix' } }, info), '');
  assert.equal(suggestedWhen(api('nothing'), info), '');
});
test('a value only counts when every sample item has it, and a date with a time beats a date alone', () => {
  const read = (item, path) => item[path];
  const choices = [{ value: 'day', kind: 'text' }, { value: 'at', kind: 'text' }, { value: 'name', kind: 'text' }, { value: 'n', kind: 'number' }];
  assert.equal(suggestWhen(choices, [{ day: '2026-12-04', at: '2026-12-04T13:00', name: 'x', n: 1 }, { day: '2026-12-05', at: '2026-12-05T09:30', name: 'y', n: 2 }], read), 'at');
  assert.equal(suggestWhen(choices, [{ day: '2026-12-04', at: '2026-12-04T13:00' }, { day: 'soon', at: '' }], read), '');
  assert.equal(suggestWhen(choices, [], read), '');
});
test('clock times inside words are noticed', () => {
  assert.equal(hasClock('Fri 4 Dec 13:00\u201315:00'), true);
  assert.equal(hasClock('Sat 5 Dec'), false);
  assert.equal(whenParts('2026-12-05 09:30').time, '09:30');
});
