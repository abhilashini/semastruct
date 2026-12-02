// @ts-check
// The Replies table. One row per reply: a dropdown per question, then what to show. A finished row is frozen
// into plain text; there is always one empty row under the finished ones.
// A reply that this table cannot show (several parts, ways to say it, a heading, an "any of" answer) is listed
// as it is and can be removed, but is edited in Paste JSON.
import { h } from '../../dom.js';
import { answerOf } from '../../questions/shared.js';
import { coverage } from '../coverage.js';
import { choiceQuestions, summary } from '../replies.js';
/** @typedef {ReturnType<typeof import('../state.js').createState>} State */
/** What a reply can show, as the author sees it. */
export const KINDS = /** @type {const} */ ({ text: 'Text', steps: 'Steps', recommendation: 'Tip', warning: 'Warning' });
/** @typedef {{match: Record<string, any>, kind: keyof typeof KINDS, title: string, text: string, editing: boolean}} Draft */
/** A reply the table can edit: one plain block, and each answer a single value. @param {any} entry @param {any[]} cq */
export function isSimple(entry, cq) {
  const b = entry?.content?.length === 1 ? entry.content[0] : null;
  if (!b || !Object.hasOwn(KINDS, b.type) || b.heading !== undefined) return false;
  if (b.type === 'steps' ? !Array.isArray(b.items) : typeof (b.type === 'recommendation' ? b.description : b.text) !== 'string') return false;
  if (b.type === 'recommendation' && typeof b.title !== 'string') return false;
  const ids = new Set(cq.map((q) => q.id));
  return Object.entries(entry.match ?? {}).every(([k, v]) => ids.has(k) && (typeof v === 'string' || typeof v === 'number'));
}
/** The form a reply is edited in. @param {any} entry @returns {Draft} */
export function draftFrom(entry) {
  const b = entry.content[0];
  return { match: { ...entry.match }, kind: b.type, title: b.title ?? '', text: b.type === 'steps' ? b.items.join('\n') : String(b.type === 'recommendation' ? b.description : b.text), editing: true };
}
/** A blank form. @returns {Draft} */
export const blankDraft = () => ({ match: {}, kind: 'text', title: '', text: '', editing: false });
/** A reply can be saved when it says something. @param {Draft} d */
export const canSave = (d) => d.text.trim() !== '' && (d.kind !== 'recommendation' || d.title.trim() !== '');
/** The reply a form describes. @param {Draft} d */
export function entryFrom(d) {
  const text = d.text.trim();
  const block = d.kind === 'steps' ? { type: 'steps', items: d.text.split('\n').map((x) => x.trim()).filter(Boolean) }
    : d.kind === 'recommendation' ? { type: 'recommendation', title: d.title.trim(), description: text }
      : { type: d.kind, text };
  return { match: { ...d.match }, content: [block] };
}
/**
 * @param {State} state
 */
export function repliesView(state) {
  const root = h('div', { class: 'stack' });
  /** Forms in progress: 'new' for the empty row, or a reply's position for one being edited. @type {Map<string, Draft>} */
  const drafts = new Map();
  let ours = false; // true while this view is the one changing the matrix
  const questions = () => /** @type {any[]} */ (state.get().config.questions ?? []);
  /** @param {(m: any) => void} fn */
  const edit = (fn) => {
    const matrix = structuredClone(state.get().matrix ?? { entries: [] });
    fn(matrix);
    ours = true;
    try { state.update((s) => ({ ...s, matrix }), 'structure'); } finally { ours = false; }
  };
  const draftOf = (/** @type {string} */ key) => { let d = drafts.get(key); if (!d) { d = blankDraft(); drafts.set(key, d); } return d; };
  /** The words for an answer, as shown. @param {any} q @param {any} value */
  const labelOf = (q, value) => String((q.options ?? []).find((/** @type {any} */ o) => String(answerOf(o)) === String(value))?.label ?? value);
  function draw() {
    const matrix = state.get().matrix ?? { entries: [] };
    const entries = /** @type {any[]} */ (matrix.entries ?? []);
    const qs = questions();
    const cq = choiceQuestions(qs);
    const cols = cq.length + 3;
    /** @param {string} key @param {Draft} d @param {number | null} at */
    const formRows = (key, d, at) => {
      const cells = cq.map((q) => h('td', {}, h('select', { 'data-ask': q.id, 'aria-label': q.label, onchange: (/** @type {any} */ e) => { if (e.target.value === '') delete d.match[q.id]; else d.match[q.id] = q.options.map(answerOf).find((/** @type {any} */ a) => String(a) === e.target.value); } },
        h('option', { value: '' }, 'any'), q.options.map((/** @type {any} */ o) => h('option', { value: String(answerOf(o)), selected: String(d.match[q.id]) === String(answerOf(o)) && d.match[q.id] !== undefined }, o.label)))));
      const first = h('tr', { 'data-reply': key, class: 'draft' }, h('td', { class: 'num' }, String((at ?? entries.length) + 1)), ...cells,
        h('td', { class: 'show' }, d.editing ? h('span', { class: 'muted' }, 'Writing…') : h('button', { type: 'button', class: 'placeholder', 'data-write': key, onclick: () => { d.editing = true; draw(); } }, 'Click to write what to show…')),
        h('td', {}));
      if (!d.editing) return [first];
      const save = /** @type {HTMLButtonElement} */ (h('button', { type: 'button', class: 'primary', 'data-done': key, disabled: !canSave(d), onclick: () => {
        const reply = entryFrom(d);
        drafts.delete(key);
        edit((m) => { (m.entries ??= []); if (at === null) m.entries.push(reply); else m.entries[at] = reply; });
      } }, 'Done'));
      const text = h('textarea', { 'data-text': key, rows: d.kind === 'steps' ? 4 : 3, 'aria-label': d.kind === 'steps' ? 'One step per line' : 'Text', oninput: (/** @type {any} */ e) => { d.text = e.target.value; save.disabled = !canSave(d); } }, d.text);
      const title = d.kind === 'recommendation' ? h('label', {}, 'Title', h('input', { type: 'text', 'data-title': key, class: 'wide', value: d.title, oninput: (/** @type {any} */ e) => { d.title = e.target.value; save.disabled = !canSave(d); } })) : null;
      const kind = h('select', { 'data-kind': key, 'aria-label': 'Show as', onchange: (/** @type {any} */ e) => { d.kind = e.target.value; draw(); } }, Object.entries(KINDS).map(([k, name]) => h('option', { value: k, selected: d.kind === k }, name)));
      const cancel = h('button', { type: 'button', 'data-cancel': key, onclick: () => { if (at === null) drafts.set(key, blankDraft()); else drafts.delete(key); draw(); } }, 'Cancel');
      return [first, h('tr', { class: 'editor', 'data-editor': key }, h('td', {}), h('td', { colspan: String(cols - 1) },
        h('div', { class: 'edit' }, h('label', {}, 'Show as', kind), title, h('label', {}, d.kind === 'steps' ? 'One step per line' : d.kind === 'recommendation' ? 'Description' : 'Text', text), h('div', { class: 'edit-actions' }, save, cancel))))];
    };
    const frozen = entries.flatMap((e, i) => {
      const key = String(i);
      const simple = isSimple(e, cq);
      if (drafts.has(key)) return formRows(key, /** @type {Draft} */ (drafts.get(key)), i);
      const cells = cq.map((q) => h('td', {}, Object.hasOwn(e.match ?? {}, q.id) ? (Array.isArray(e.match[q.id]) ? e.match[q.id].map((v) => labelOf(q, v)).join(', ') : labelOf(q, e.match[q.id])) : h('span', { class: 'any' }, 'any')));
      return [h('tr', { 'data-reply': key, class: 'frozen' }, h('td', { class: 'num' }, String(i + 1)), ...cells,
        h('td', { class: 'show' }, summary(e), simple ? null : h('div', { class: 'fine' }, 'This reply has more than the table can show. Change it in Paste JSON.')),
        h('td', { class: 'acts' },
          simple ? h('button', { type: 'button', class: 'mini', 'data-edit': key, 'aria-label': `Edit reply ${i + 1}`, onclick: () => { drafts.set(key, draftFrom(e)); draw(); } }, 'Edit') : null,
          h('button', { type: 'button', class: 'mini danger', 'data-remove': key, 'aria-label': `Remove reply ${i + 1}`, onclick: () => { drafts.clear(); edit((m) => m.entries.splice(i, 1)); } }, 'Remove')))];
    });
    const cov = coverage(matrix, qs);
    root.replaceChildren(
      h('p', { class: 'sub' }, 'Each row says: when a visitor gives these answers, show this. "any" means whatever they chose. If several rows fit, they all show, in this order.'),
      h('div', { class: 'table-scroll' }, h('table', { class: 'grid-table reply-table', style: `min-width: ${cq.length * 150 + 400}px` },
        h('thead', {}, h('tr', {}, h('th', {}, '#'), ...cq.map((q) => h('th', {}, q.label)), h('th', {}, 'Then show'), h('th', {}))),
        h('tbody', {}, frozen, formRows('new', draftOf('new'), null)))),
      cov.applicable
        ? h('div', { class: 'note', 'data-coverage': '' }, h('b', {}, `${cov.total} answer combinations. `), `${cov.covered} have a reply of their own.`, cov.missing.length ? h('span', { class: 'gap' }, ` Missing: ${cov.missing.slice(0, 2).join('; ')}${cov.missing.length > 2 ? `; and ${cov.missing.length - 2} more` : ''}.`) : null)
        : h('p', { class: 'hint', 'data-coverage': '' }, cov.reason));
  }
  // Anything that changes the matrix from outside (a paste, another app) throws away forms in progress.
  const stop = state.subscribe((_s, kind) => { if (kind === 'structure' && !ours) drafts.clear(); if (kind === 'structure') draw(); });
  draw();
  return { el: root, stop, redraw: draw };
}
