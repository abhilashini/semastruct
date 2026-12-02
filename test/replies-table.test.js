// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blankDraft, canSave, draftFrom, entryFrom, isSimple } from '../core/admin/ui/replies.js';
const cq = [{ id: 'what', options: [{ label: 'a list' }] }, { id: 'n', options: [{ label: 'five', maps_to: 5 }] }];
test('a plain reply with one thing to show can be edited in the table', () => {
  assert.equal(isSimple({ match: { what: 'a list', n: 5 }, content: [{ type: 'text', text: 'x' }] }, cq), true);
  assert.equal(isSimple({ match: {}, content: [{ type: 'steps', items: ['a'] }] }, cq), true);
});
test('anything the table cannot show is left to Paste JSON', () => {
  const text = (/** @type {any} */ t) => ({ type: 'text', text: t });
  assert.equal(isSimple({ match: {}, content: [text('a'), text('b')] }, cq), false, 'two parts');
  assert.equal(isSimple({ match: {}, content: [text(['a', 'b'])] }, cq), false, 'ways to say it');
  assert.equal(isSimple({ match: {}, content: [{ ...text('a'), heading: 'H' }] }, cq), false, 'a heading');
  assert.equal(isSimple({ match: { what: ['a list', 'b'] }, content: [text('a')] }, cq), false, 'an any-of answer');
  assert.equal(isSimple({ match: { n: { min: 1 } }, content: [text('a')] }, cq), false, 'a range');
  assert.equal(isSimple({ match: { nope: 'x' }, content: [text('a')] }, cq), false, 'a question with no list');
});
test('a form is saved as the reply it describes, and "any" leaves the answer out', () => {
  const d = { ...blankDraft(), kind: /** @type {const} */ ('recommendation'), title: ' Palace ', text: ' Walk. ', match: { what: 'a list' } };
  assert.deepEqual(entryFrom(d), { match: { what: 'a list' }, content: [{ type: 'recommendation', title: 'Palace', description: 'Walk.' }] });
  assert.deepEqual(entryFrom({ ...blankDraft(), kind: 'steps', text: 'a\n\n b \n' }), { match: {}, content: [{ type: 'steps', items: ['a', 'b'] }] });
});
test('editing a reply and saving it unchanged gives the same reply back', () => {
  for (const content of [{ type: 'text', text: 'x' }, { type: 'warning', text: 'w' }, { type: 'steps', items: ['a', 'b'] }, { type: 'recommendation', title: 't', description: 'd' }]) {
    const entry = { match: { what: 'a list' }, content: [content] };
    assert.deepEqual(entryFrom(draftFrom(entry)), entry);
  }
});
test('Done needs something to say, and a tip needs a title', () => {
  assert.equal(canSave(blankDraft()), false);
  assert.equal(canSave({ ...blankDraft(), text: '  ' }), false);
  assert.equal(canSave({ ...blankDraft(), text: 'x' }), true);
  assert.equal(canSave({ ...blankDraft(), kind: 'recommendation', text: 'x' }), false);
  assert.equal(canSave({ ...blankDraft(), kind: 'recommendation', text: 'x', title: 't' }), true);
});
