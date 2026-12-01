// @ts-check
// Design mock for the matrix (Responses) step. Nothing here is saved or sent anywhere.
// Open it with `npm run dev` at http://localhost:3000/mock/matrix/
// The screens are in views-*.js, the logic in model.js, the data in sample.js. See model.js for where each piece would move.
import '../../core/builtins.js';
import { h } from '../../core/dom.js';
import { register } from '../../core/registry.js';
import { applyTheme } from '../../core/themes.js';
import { matrix, questions, sampleAnswers } from './sample.js';
import { createStore } from './store.js';
import { responsesView } from './views-responses.js';
import { combinationsView, wordsView } from './views-other.js';
import { previewView } from './views-preview.js';
import { jsonView } from './views-json.js';

applyTheme(document.documentElement, { mode: 'light' });
// The real text block has no heading yet. The mock draws one; the real block would gain an optional `heading`.
register('block', 'text', {
  editor: { name: 'Text', fields: [{ key: 'text', label: 'Text', kind: 'long' }] },
  validate: () => {},
  render: (/** @type {any} */ item) => h('div', { class: 'block-text' }, item.heading ? h('strong', {}, item.heading) : null, h('p', {}, item.text)),
});

const store = createStore({ questions, matrix: structuredClone(matrix), answers: { ...sampleAnswers }, seed: '48151623' });
const TABS = [['responses', 'Replies', responsesView], ['words', 'Word swaps', wordsView], ['combos', 'All combinations', combinationsView], ['json', 'Paste JSON', jsonView]];
const views = Object.fromEntries(TABS.map(([id, , make]) => [id, /** @type {any} */ (make)(store)]));
const holder = h('div', { class: 'stack' });
const tabs = h('span', { class: 'seg', role: 'tablist', 'aria-label': 'Views' });
function show(/** @type {string} */ id) {
  holder.replaceChildren(views[id]);
  tabs.replaceChildren(...TABS.map(([tab, name]) => h('button', { type: 'button', role: 'tab', class: tab === id ? 'on' : '', 'aria-selected': String(tab === id), 'data-tab': tab, onclick: () => show(/** @type {string} */ (tab)) }, name)));
}
show('responses');
const old = 50;
document.getElementById('left')?.append(
  h('section', { class: 'panel step-panel' },
    h('h2', {}, 'What should it say back?'),
    h('p', { class: 'sub' }, 'Your visitors answer the questions. When they give particular answers, show a reply. You can write a reply several ways, and one is chosen each time.'),
    h('div', { class: 'note' }, h('b', {}, 'This app today: '), `${old} hand-written replies, one for each role, improvement and format, repeating the same sentence with a different verb. `, h('b', {}, 'Here: '), `${matrix.entries.length} replies and 1 word swap.`),
    tabs, holder));
document.getElementById('right')?.append(previewView(store));
