// @ts-check
// The Idea step: what the app is called and promises, and where its answers come from.
import { h } from '../../dom.js';
import { resultPlaceholders } from '../hints.js';
import { paramsByQuestion } from '../maps.js';
import { appIdFrom, removeQuestion, setIn, setProvider, useMatrix } from '../model.js';
import { textField } from './field.js';
const NEW = '__new';
const MATRIX = '__matrix';
/** Rebuild when the source changes. Typing a name must not rebuild, or the cursor would jump. */
export const signature = (/** @type {any} */ config) => `${config.data_source?.type}|${config.data_source?.provider ?? ''}`;
/** @param {ReturnType<typeof import('../state.js').createState>} state @param {{providers: Record<string, string[]>, info?: Record<string, any>, takenIds?: () => string[]}} ctx */
export function renderIdea(state, { providers, info = {}, takenIds = () => [] }) {
  const { config } = state.get();
  const ds = config.data_source ?? {};
  const edit = (/** @type {string} */ key) => (/** @type {string} */ value) => state.update((s) => ({ ...s, config: setIn(s.config, [key], value) }), 'text');
  const ids = Object.keys(providers);
  const ready = ids.filter((id) => !info[id]?.key || info[id].key.configured);
  const needsKey = ids.filter((id) => info[id]?.key && !info[id].key.configured);
  const name = (/** @type {string} */ id) => info[id]?.label ?? id;
  const option = (/** @type {string} */ value, /** @type {string} */ label) => h('option', { value, selected: (ds.type === 'local_matrix' ? MATRIX : ds.provider) === value }, label);
  const select = /** @type {HTMLSelectElement} */ (h('select', { id: 'source-select' },
    h('optgroup', { label: 'Ready to use' }, ready.map((id) => option(id, name(id)))),
    needsKey.length ? h('optgroup', { label: 'Needs a key on the server' }, needsKey.map((id) => option(id, name(id)))) : null,
    h('optgroup', { label: 'Your own' }, option(MATRIX, 'My own content (a matrix)')),
    h('optgroup', { label: 'Something new' }, h('option', { value: NEW }, '+ Add a new data source…'))));
  const addNote = h('div', { class: 'note', hidden: true },
    h('b', {}, 'Adding a source that is not listed?'),
    ' Soon you will paste an example request and it will be set up for you. Today it is one small file: copy ', h('code', {}, 'api/_providers/places.js'), ', change its host, settings and result fields, and list it in ', h('code', {}, 'api/_providers/index.js'),
    '. It then appears in this list, and nothing else in the app changes.');
  const about = h('p', { class: 'hint', id: 'source-about' });
  const describe = () => {
    const matrix = state.get().config.data_source?.type === 'local_matrix';
    const key = info[state.get().config.data_source?.provider]?.key;
    about.className = `hint ${!matrix && key && !key.configured ? 'bad' : ''}`;
    about.textContent = matrix ? 'You write what to show for each combination of answers. You will add it after the questions.'
      : !key ? `${name(ds.provider)} is set up. It needs no key.`
      : key.configured ? `${name(ds.provider)} is set up. Its key stays on the server and never goes into your app.`
      : `${name(ds.provider)} needs ${key.env} on the server. Add it to .env.local, then reload.`;
  };
  describe();
  select.addEventListener('change', () => {
    const value = select.value;
    if (value === NEW) {
      /** @type {any} */ (addNote).hidden = false;
      select.value = ds.type === 'local_matrix' ? MATRIX : ds.provider; // the app keeps its current source
      return;
    }
    /** @type {any} */ (addNote).hidden = true;
    if (value === MATRIX) state.update((s) => ({ ...s, config: useMatrix(s.config), matrix: s.matrix ?? { entries: [] } }), 'structure');
    else state.update((s) => {
      // Questions that were made for the old source's settings mean nothing to the new one, so they go with it.
      let c = s.config;
      for (const id of Object.keys(paramsByQuestion(c, info[c.data_source?.provider]))) c = removeQuestion(c, c.questions.findIndex((/** @type {any} */ q) => q.id === id));
      // The old source's result fields point at things the new one does not return, so start from the new source's own.
      const suggested = Object.fromEntries(Object.entries(resultPlaceholders(info[value])).filter(([, v]) => v));
      c = setProvider(c, value, providers[value]);
      const layout = c.results?.layout === 'response' ? 'grid' : c.results?.layout; // the response layout is for matrix apps
      return { ...s, config: { ...c, results: { ...c.results, layout, fields: suggested } }, matrix: undefined };
    }, 'structure');
  });
  return h('section', { class: 'panel step-panel' },
    h('h2', {}, "What's your micro app about?"),
    h('p', { class: 'sub' }, "Say it the way you'd tell a friend."),
    textField({ label: 'Give it a name', value: config.title, onInput: (v) => state.update((s) => {
      // The app's id (its folder name) follows its name until the app is first saved or created, then stays put.
      const follows = !s.from && s.config.id === appIdFrom(s.config.title, takenIds());
      const named = setIn(s.config, ['title'], v);
      return { ...s, config: follows ? setIn(named, ['id'], appIdFrom(v, takenIds())) : named };
    }, 'text') }),
    textField({ label: 'What does it promise a visitor?', value: config.description ?? '', onInput: edit('description') }),
    h('div', { class: 'field' }, h('label', { for: 'source-select' }, 'Where will the answers come from?'), select, about),
    addNote);
}
