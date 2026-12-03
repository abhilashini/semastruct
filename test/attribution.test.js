// @ts-check
// Every source says who its data comes from, and the browser is told. A new provider is checked here with no edit to this file.
import assert from 'node:assert/strict';
import test from 'node:test';
import { defineProvider } from '../api/_lib/kit.js';
import { providerSchema, providers } from '../api/_providers/index.js';
/** @param {any} [attribution] */
const make = (attribution) => defineProvider({
  id: 'demo', label: 'Demo', keyEnv: null, quota: 'A test source.', ...(attribution === undefined ? {} : { attribution }),
  inputs: [{ name: 'q', label: 'Search', type: 'text', required: true, help: 'What to look for.' }],
  apiRequests: [{ label: 'Search', method: 'GET', url: 'https://example.test/search', query: { q: '{{q}}' } }],
  itemsPath: 'items', displayFields: [{ label: 'Title', kind: 'text', path: 'title' }],
  sample: { items: [{ title: 'a' }, { title: 'b' }, { title: 'c' }] },
});
test('every registered provider names its source, with an https link', () => {
  for (const [id, p] of Object.entries(providers)) {
    const a = /** @type {any} */ (p).attribution;
    assert.ok(a && typeof a.text === 'string' && a.text.trim() !== '', `${id} has no attribution text`);
    assert.match(a.url, /^https:\/\/\S+$/, `${id} needs an https link`);
  }
});
test('the browser is sent each source, next to the params it already gets', () => {
  const schema = providerSchema();
  for (const id of Object.keys(providers)) assert.equal(schema[id].attribution.text, /** @type {any} */ (providers[id]).attribution.text);
});
test('a mistake in `attribution` is refused when the file loads', () => {
  for (const bad of [{}, { text: 'Data' }, { url: 'https://example.test/' }, { text: '', url: 'https://example.test/' }, { text: 'x'.repeat(81), url: 'https://example.test/' },
    { text: 'Data', url: 'http://example.test/' }, { text: 'Data', url: 'javascript:alert(1)' }, { text: 'Data', url: 'https://exa mple.test' }, 'Data', []]) {
    assert.throws(() => make(bad), /is not valid/, JSON.stringify(bad));
  }
  assert.doesNotThrow(() => make({ text: 'Data from Demo', url: 'https://example.test/' }));
  assert.doesNotThrow(() => make(), 'a provider may still go without one in a test');
});
