// @ts-check
// scripts/check-matrix.js: what passes, and one deliberate breakage for each thing it is meant to catch.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { LIMIT, checkBundle } from '../scripts/check-matrix.js';
const dir = fileURLToPath(new URL('./fixtures/matrix/', import.meta.url));
const script = fileURLToPath(new URL('../scripts/check-matrix.js', import.meta.url));
const load = (/** @type {string} */ name) => JSON.parse(readFileSync(join(dir, `${name}.app.json`), 'utf8'));
const check = (/** @type {any} */ bundle) => checkBundle(JSON.stringify(bundle));
const has = (/** @type {string[]} */ problems, /** @type {RegExp} */ pattern) => problems.some((p) => pattern.test(p));
test('the three example apps have no problems, and every combination is tried', () => {
  for (const name of ['git-rescue', 'memory-tricks', 'features']) {
    const r = check(load(name));
    assert.deepEqual(r.problems, [], name);
    assert.equal(r.sampled, false, name);
    assert.ok(r.combinations > 0, name);
  }
});
test('git rescue counts its optional question as "left empty" too (13 x 2 x 3 = 78)', () => {
  assert.equal(check(load('git-rescue')).combinations, 78);
});
test('an answer that does not exist is named (the admin import check)', () => {
  const b = load('features');
  b.matrix.entries[2].match.where_are_you_going = ['Beach', 'Moon'];
  assert.ok(has(check(b).problems, /"Moon" is not one of the answers/));
});
test('a {{name}} that is not a question or word is named', () => {
  const b = load('features');
  b.matrix.entries[0].content[0].text = 'Hello {{nobody}}';
  assert.ok(has(check(b).problems, /\{\{nobody\}\}/));
});
test('a question id that is not what the admin makes from its wording is reported', () => {
  const b = load('features');
  b.config.questions[0].id = 'where';
  b.matrix.entries.forEach((/** @type {any} */ e) => { if (e.match.where_are_you_going) { e.match.where = e.match.where_are_you_going; delete e.match.where_are_you_going; } });
  b.matrix.words.bag.by = ['where'];
  b.matrix.entries[0].content[0].text = 'Packing list for {{what_is_your_name}}, going to the {{where}}.';
  assert.ok(has(check(b).problems, /has the id "where", but the admin makes "where_are_you_going"/));
});
test('a reply no answers can reach is reported (a range outside the slider)', () => {
  const b = load('features');
  b.matrix.entries[3].match.how_many_days = { min: 20, max: 30 };
  assert.ok(has(check(b).problems, /Reply 4 can never apply/));
});
test('a combination that gets only the replies everyone sees is reported', () => {
  const b = load('git-rescue');
  b.matrix.entries = b.matrix.entries.filter((/** @type {any} */ e) => e.match.what_happened !== 'A merge conflict');
  const found = check(b).problems.find((p) => /get only the replies that every visitor sees/.test(p));
  assert.ok(found, 'a problem was reported');
  assert.match(found, /A merge conflict/);
});
test('a combination with no reply at all is reported', () => {
  const b = load('features');
  b.matrix.entries = [{ match: { where_are_you_going: 'Beach' }, content: [{ type: 'text', text: 'Sand.' }] }];
  b.matrix.words = {};
  assert.ok(has(check(b).problems, /get no reply at all.*for example: City/));
});
test('a word with no value for some answers is reported', () => {
  const b = load('features');
  delete b.matrix.words.bag.fallback;
  const found = check(b).problems.find((p) => /The word "bag" is empty/.test(p));
  assert.ok(found, 'a problem was reported');
  assert.match(found, /Mountains/);
});
test('a big set of answers is sampled the same way each time, and "can never apply" is not judged', () => {
  const options = ['a', 'b', 'c', 'd', 'e', 'f'].map((label) => ({ label }));
  const questions = ['one', 'two', 'three', 'four', 'five'].map((w) => ({ id: `${w}_question`, type: 'single', label: `${w} question`, required: true, options }));
  const bundle = { semastruct: 1, config: { id: 'big', title: 'Big', questions, data_source: { type: 'local_matrix', file: 'matrix.json' }, results: { layout: 'response', fields: {} } },
    matrix: { entries: [{ match: {}, content: [{ type: 'text', text: 'Always.' }] }, { match: { one_question: 'a', two_question: 'a', three_question: 'a', four_question: 'a', five_question: 'a' }, content: [{ type: 'text', text: 'Rare.' }] }] } };
  const one = check(bundle);
  assert.equal(one.sampled, true);
  assert.equal(one.combinations, LIMIT);
  assert.deepEqual(check(bundle).problems, one.problems);
  assert.ok(!has(one.problems, /can never apply/));
});
test('a file the admin would refuse is refused, with its reason', () => {
  assert.ok(has(checkBundle('{ not json').problems, /Not valid JSON/));
  assert.ok(has(check({ semastruct: 2, config: {} }).problems, /Unsupported bundle version/));
});
test('the command line exits 0 for a good file, 1 for a bad one, and prints the ids the admin makes', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'check-matrix-'));
  try {
    const good = spawnSync(process.execPath, [script, join(dir, 'features.app.json')], { encoding: 'utf8' });
    assert.equal(good.status, 0);
    assert.match(good.stdout, /No problems/);
    const b = load('features');
    b.matrix.entries[3].match.how_many_days = { min: 20, max: 30 };
    writeFileSync(join(tmp, 'bad.app.json'), JSON.stringify(b));
    const bad = spawnSync(process.execPath, [script, join(tmp, 'bad.app.json')], { encoding: 'utf8' });
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, /Reply 4 can never apply/);
    const ids = spawnSync(process.execPath, [script, '--id', 'What happened?', 'What happened?'], { encoding: 'utf8' });
    assert.equal(ids.status, 0);
    assert.match(ids.stdout, /what_happened_2/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
