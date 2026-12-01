// @ts-check
// The Replies step (matrix apps only): say what to show for which answers.
// Four tabs: Replies (a table), Word swaps, All combinations, and Paste JSON.
import { h } from '../../dom.js';
import { answerOf } from '../../questions/shared.js';
import { setIn } from '../model.js';
import { exampleBase } from '../replies.js';
import { combinationsView } from './combinations.js';
import { textField } from './field.js';
import { jsonView } from './matrix-json.js';
import { repliesView } from './replies.js';
import { wordsView } from './words.js';
/** Rebuild when the source changes or the questions or their answers change, so the tables stay right. */
export const signature = (/** @type {any} */ config) =>
  `${config.data_source?.type}|${(config.questions ?? []).map((/** @type {any} */ q) => `${q.id}:${q.type}:${(q.options ?? []).map(answerOf).join(',')}`).join('|')}`;
/** Stops the previous render's live updates. @type {Array<() => void>} */
let stops = [];
const TABS = /** @type {const} */ ([['replies', 'Replies'], ['words', 'Word swaps'], ['combos', 'All combinations'], ['json', 'Paste JSON']]);
/** @param {ReturnType<typeof import('../state.js').createState>} state */
export function renderNotes(state) {
  for (const stop of stops) stop();
  stops = [];
  const { config } = state.get();
  const ds = config.data_source ?? {};
  if (ds.type !== 'local_matrix') return h('span', {});
  const hasEntries = () => Array.isArray(state.get().matrix?.entries);
  /** What the examples use: the first answers, unless a combination was clicked. And a seed, so an example reads the same until "Try another wording". */
  const shared = {
    override: /** @type {Record<string, any>} */ ({}),
    seed: String(Math.floor(Math.random() * 1e9)),
    base() { return { ...exampleBase(state.get().config), ...this.override }; },
  };
  /** @type {(typeof TABS)[number][0]} */
  let tab = 'replies';
  /** @type {Record<string, {el: HTMLElement, stop: () => void, redraw: () => void}>} */
  const views = {};
  const make = {
    replies: () => repliesView(state, { example: () => ({ answers: shared.base(), seed: shared.seed }), reroll: () => { shared.seed = String(Math.floor(Math.random() * 1e9)); }, base: () => shared.base() }),
    words: () => wordsView(state),
    combos: () => combinationsView(state, { pick: (answers) => { shared.override = answers; tab = 'replies'; views.replies?.redraw(); show(); } }),
    json: () => jsonView(state),
  };
  const bar = h('div', { class: 'reply-tabs', role: 'tablist', 'aria-label': 'Ways to write replies' });
  const body = h('div', { class: 'stack' });
  const note = h('p', { class: 'hint' });
  const questions = () => /** @type {any[]} */ (state.get().config.questions ?? []);
  const file = textField({ label: 'Matrix file name', value: ds.file ?? 'matrix.json', hint: 'A plain .json name. Generated apps write the matrix to this file.', onInput: (v) => state.update((s) => ({ ...s, config: setIn(s.config, ['data_source', 'file'], v) }), 'text') });
  const section = h('section', { class: 'panel step-panel' }, h('h2', {}, 'What should it say?'), bar, note, body, file);
  function show() {
    const entries = hasEntries();
    if (!entries) tab = 'json';
    note.hidden = entries;
    note.textContent = entries ? '' : 'This file uses the older "parts" format. It still works. To use the table, paste a matrix that starts with {"entries": []}.';
    bar.replaceChildren(...TABS.filter(([id]) => entries || id === 'json').map(([id, text]) =>
      h('button', { type: 'button', role: 'tab', class: tab === id ? 'on' : '', 'data-tab': id, 'aria-selected': String(tab === id), onclick: () => { tab = id; show(); } }, text)));
    if (!views[tab]) { views[tab] = make[tab](); stops.push(views[tab].stop); }
    else views[tab].redraw();
    body.replaceChildren(views[tab].el);
  }
  // A pasted matrix can switch the file between the older and newer format: rebuild the tabs when it does.
  let was = hasEntries();
  stops.push(state.subscribe((_s, kind) => { if (kind === 'structure' && hasEntries() !== was) { was = hasEntries(); show(); } }));
  show();
  if (!questions().length) note.hidden = false, note.textContent = 'Add questions first. Replies are written for the answers to them.';
  return section;
}
