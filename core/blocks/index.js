// @ts-check
// Content blocks for matrix responses. Each has what the admin needs to edit it (`editor`), a check, and a renderer.
// Add a block by registering one: register('block', 'name', { editor, validate, render }). The core does not change.
import { h } from '../dom.js';
import { register } from '../registry.js';
const isText = (/** @type {any} */ v) => typeof v === 'string' && v.trim() !== '';
/** Text, or a list of ways to say it (one is chosen each time). @param {any} v */
const isWays = (v) => isText(v) || (Array.isArray(v) && v.length > 0 && v.every(isText));
/** @param {any} block @param {(m: string) => void} bad */
const needWays = (block, bad) => { if (!isWays(block.text)) bad('text is required, as text or as a list of ways to say it'); };
/** @param {string} key @param {string} label @param {(m: string) => void} bad @param {any} block */
const needText = (block, key, label, bad) => { if (!isText(block[key])) bad(`${label} is required`); };
register('block', 'text', {
  // `ways`: the text may be a list of alternatives, and one is chosen each time (see matrix.js).
  editor: { name: 'Text', fields: [{ key: 'heading', label: 'Heading (optional)', kind: 'text', optional: true }, { key: 'text', label: 'Text', kind: 'ways' }] },
  /** @param {any} block @param {(m: string) => void} bad */
  validate: (block, bad) => { needWays(block, bad); if (block.heading !== undefined && typeof block.heading !== 'string') bad('heading must be text'); },
  /** @param {any} item */
  render: (item) => h('div', { class: 'block-text' }, item.heading ? h('strong', {}, item.heading) : null, h('p', {}, item.text)),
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
  editor: { name: 'Warning', fields: [{ key: 'text', label: 'Text', kind: 'ways' }] },
  /** @param {any} block @param {(m: string) => void} bad */
  validate: (block, bad) => needWays(block, bad),
  /** @param {any} item */
  render: (item) => h('div', { class: 'block-warning', role: 'note' }, h('strong', {}, 'Careful: '), item.text),
});
