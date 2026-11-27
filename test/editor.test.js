import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../core/builtins.js';
import { get, names } from '../core/registry.js';
import { validateConfig } from '../core/validate.js';
import { providerParams } from '../api/_providers/index.js';
import { addQuestion, blankConfig } from '../core/admin/model.js';

test('every built-in question type describes its editor', () => {
  assert.deepEqual(names('question').sort(), ['multi', 'single', 'slider', 'text']);
  for (const type of names('question')) {
    const editor = get('question', type).editor;
    assert.equal(typeof editor.name, 'string', type);
    assert.equal(typeof editor.options, 'boolean', type);
    assert.equal(typeof editor.blank, 'function', type);
    for (const f of editor.fields) {
      assert.ok(f.key && f.label, `${type} field`);
      assert.ok(['text', 'number', 'bool'].includes(f.kind), `${type}.${f.key} kind`);
    }
  }
});

test('a blank question of every type is valid once added to a config', () => {
  let config = blankConfig();
  for (const type of names('question')) config = addQuestion(config, get('question', type).editor.blank());
  assert.equal(config.questions.length, 5);
  assert.deepEqual(validateConfig(config, { providers: providerParams() }), []);
  assert.equal(get('question', 'single').editor.blank().type, 'single');
});

test('choice types ask for options; others do not', () => {
  assert.equal(get('question', 'single').editor.options, true);
  assert.equal(get('question', 'multi').editor.options, true);
  assert.equal(get('question', 'slider').editor.options, false);
  assert.equal(get('question', 'text').editor.options, false);
});
