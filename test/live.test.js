import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appKey, describeIssues } from '../core/admin/live.js';

test('describeIssues labels and truncates', () => {
  assert.deepEqual(describeIssues([]), { valid: true, label: 'Valid', shown: [], more: 0 });
  const one = describeIssues([{ path: '$.id', message: 'bad' }]);
  assert.equal(one.label, '1 problem');
  const many = describeIssues(Array.from({ length: 11 }, (_, i) => ({ path: `$.q${i}`, message: 'm' })));
  assert.deepEqual([many.label, many.shown.length, many.more], ['11 problems', 8, 3]);
  assert.equal(describeIssues(Array.from({ length: 11 }, () => ({ path: 'p', message: 'm' })), 20).more, 0);
});

test('appKey changes only when the app changes', () => {
  const a = { id: 'x', questions: [] };
  assert.equal(appKey(a, undefined), appKey(structuredClone(a), undefined));
  assert.notEqual(appKey(a, undefined), appKey({ ...a, id: 'y' }, undefined));
  assert.notEqual(appKey(a, undefined), appKey(a, { parts: [] }));
  assert.equal(appKey(a, undefined), appKey(a, null));
});
