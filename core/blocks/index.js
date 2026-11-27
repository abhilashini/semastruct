// @ts-check
// Content blocks for matrix responses. Each has what the admin needs to edit it (`editor`), a check, and a renderer.
// Add a block by registering one: register('block', 'name', { editor, validate, render }). The core does not change.
import { h } from '../dom.js';
import { register } from '../registry.js';
const isText = (/** @type {any} */ v) => typeof v === 'string' && v.trim() !== '';
/** @param {string} key @param {string} label @param {(m: string) => void} bad @param {any} block */
const needText = (block, key, label, bad) => { if (!isText(block[key])) bad(`${label} is required`); };
register('block', 'text', {
  editor: { name: 'Text', fields: [{ key: 'text', label: 'Text', kind: 'long' }] },
  /** @param {any} block @param {(m: string) => void} bad */
  validate: (block, bad) => needText(block, 'text', 'text', bad),
  /** @param {any} item */
  render: (item) => h('p', { class: 'block-text' }, item.text),
});
register('block', 'recommendation', {
  editor: { name: 'Recommendation', fields: [{ key: 'title', label: 'Title', kind: 'text' }, { key: 'description', label: 'Description', kind: 'long' }] },
  /** @param {any} block @param {(m: string) => void} bad */
  validate: (block, bad) => { needText(block, 'title', 'title', bad); if (block.description !== undefined && typeof block.description !== 'string') bad('description must be text'); },
  /** @param {any} item */
  render: (item) => h('div', { class: 'block-reco' }, h('h3', {}, item.title), item.description ? h('p', {}, item.description) : null),
});
register('block', 'steps', {
  editor: { name: 'Steps', fields: [{ key: 'items', label: 'One step per line', kind: 'lines' }] },
  /** @param {any} block @param {(m: string) => void} bad */
  validate: (block, bad) => { if (!Array.isArray(block.items) || block.items.length === 0 || !block.items.every(isText)) bad('items must be a list of text, with at least one'); },
  /** @param {any} item */
  render: (item) => h('ol', { class: 'block-steps' }, (item.items ?? []).map((/** @type {string} */ s) => h('li', {}, s))),
});
register('block', 'warning', {
  editor: { name: 'Warning', fields: [{ key: 'text', label: 'Text', kind: 'long' }] },
  /** @param {any} block @param {(m: string) => void} bad */
  validate: (block, bad) => needText(block, 'text', 'text', bad),
  /** @param {any} item */
  render: (item) => h('div', { class: 'block-warning', role: 'note' }, h('strong', {}, 'Careful: '), item.text),
});
