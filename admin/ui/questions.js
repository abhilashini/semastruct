// @ts-check
// The Questions section: add, remove, reorder, and edit questions. Fields come from each type's `editor`.
import { h } from '../../core/dom.js';
import { get, names } from '../../core/registry.js';
import { paramHint } from '../hints.js';
import { bindingOf } from '../bindings.js';
import { checkMapsTo, choicesFor, paramsByQuestion, usedValues } from '../maps.js';
import { createCombobox } from './combobox.js';
import { addQuestion, moveQuestion, removeQuestion, renameQuestion, setIn, toValue, updateQuestion } from '../model.js';
import { checkField, selectField, textField } from './field.js';

/** Rebuild only when questions are added, removed, or moved, or an option list changes length. */
export const signature = (/** @type {any} */ config) => {
  const params = config.data_source?.type === 'api' ? config.data_source.params ?? {} : {};
  const fed = Object.entries(params).map(([name, v]) => `${name}=${bindingOf(name, v).kind === 'question' ? v : ''}`).join(',');
  return `${config.data_source?.provider ?? ''}~${fed}~${(config.questions ?? []).map((/** @type {any} */ q) => `${q.type}:${Array.isArray(q.options) ? q.options.length : '-'}`).join('|')}`;
};

/** @param {string} type */
const editorOf = (type) => get('question', type)?.editor;

/** @param {ReturnType<typeof import('../state.js').createState>} state @param {{info?: Record<string, any>}} [ctx] */
export function renderQuestions(state, ctx = {}) {
  const { config } = state.get();
  const kit = config.data_source?.type === 'api' ? ctx.info?.[config.data_source.provider] : undefined;
  const feeds = paramsByQuestion(config, kit);
  /** @type {(fn: (c: any) => any, kind?: 'text' | 'structure') => void} */
  const change = (fn, kind = 'text') => state.update((s) => ({ ...s, config: fn(s.config) }), kind);

  // --- add control ---
  const types = names('question').map((t) => ({ value: t, label: editorOf(t)?.name ?? t }));
  let chosen = types[0]?.value ?? 'text';
  const add = selectField({ label: 'Add a question', value: chosen, options: types, onChange: (v) => (chosen = v) });
  const addButton = h('button', { type: 'button', class: 'secondary', onclick: () => {
    const blank = editorOf(chosen)?.blank?.() ?? { type: chosen, label: 'New question' };
    change((c) => addQuestion(c, blank), 'structure');
  } }, 'Add');

  const cards = config.questions.map((/** @type {any} */ q, /** @type {number} */ i) => card(q, i));

  /** @param {any} q @param {number} i */
  function card(q, i) {
    const editor = editorOf(q.type);
    const last = config.questions.length - 1;
    const head = h(
      'div',
      { class: 'qhead' },
      h('strong', {}, `${i + 1}. ${editor?.name ?? q.type}`),
      h('div', { class: 'app-actions' },
        h('button', { type: 'button', class: 'mini', disabled: i === 0, 'aria-label': `Move question ${i + 1} up`, onclick: () => change((c) => moveQuestion(c, i, i - 1), 'structure') }, 'Up'),
        h('button', { type: 'button', class: 'mini', disabled: i === last, 'aria-label': `Move question ${i + 1} down`, onclick: () => change((c) => moveQuestion(c, i, i + 1), 'structure') }, 'Down'),
        h('button', { type: 'button', class: 'mini danger', 'aria-label': `Remove question ${i + 1}`, onclick: () => change((c) => removeQuestion(c, i), 'structure') }, 'Remove')),
    );
    if (!editor) return h('article', { class: 'qcard' }, head, jsonBox(q, i));

    const body = [
      textField({ label: 'Id', value: q.id, hint: 'Use {{id}} in the data source to insert the answer. Renaming updates those placeholders.', onInput: (v) => change((c) => renameQuestion(c, i, v)) }),
      textField({ label: 'Label', value: q.label ?? '', onInput: (v) => change((c) => updateQuestion(c, i, { label: v })) }),
      checkField({ label: 'Required', checked: Boolean(q.required), onChange: (on) => change((c) => updateQuestion(c, i, { required: on ? true : undefined })) }),
      (editor.fields ?? []).length ? h('div', { class: 'extra-fields' }, (editor.fields ?? []).map((/** @type {any} */ f) => extraField(q, i, f))) : null,
    ];
    if (editor.options) body.push(optionsEditor(q, i));
    return h('article', { class: 'qcard' }, head, ...body);
  }

  /** @param {any} q @param {number} i @param {{key: string, label: string, kind: string}} f */
  function extraField(q, i, f) {
    const set = (/** @type {any} */ value) => change((c) => updateQuestion(c, i, { [f.key]: value }));
    if (f.kind === 'bool') return checkField({ label: f.label, checked: Boolean(q[f.key]), onChange: (on) => set(on ? true : undefined) });
    if (f.kind === 'number') {
      return textField({ label: f.label, type: 'number', value: q[f.key] ?? '', onInput: (v) => { const n = Number(v); set(v.trim() !== '' && Number.isFinite(n) ? n : undefined); } });
    }
    return textField({ label: f.label, value: q[f.key] ?? '', onInput: (v) => set(v) });
  }

  /** @param {any} q @param {number} i */
  function optionsEditor(q, i) {
    const options = q.options ?? [];
    const edit = (/** @type {(list: any[]) => any[]} */ fn, kind = 'text') =>
      change((c) => updateQuestion(c, i, { options: fn(structuredClone(c.questions[i].options ?? [])) }), /** @type {any} */ (kind));
    const param = feeds[q.id];
    /** Edits one option's maps_to; an empty value means "same as the label". @param {number} j @param {string} v */
    const setMaps = (j, v) => edit((l) => { if (v === '') delete l[j].maps_to; else l[j].maps_to = toValue(v); return l; });
    const live = () => state.get().config.questions[i]?.options ?? [];
    const rows = options.map((/** @type {any} */ o, /** @type {number} */ j) => {
      const label = textField({ label: `Option ${j + 1} label`, value: o.label ?? '', onInput: (v) => edit((l) => { l[j].label = v; return l; }) });
      let maps;
      if (param?.type === 'enum' && param.values?.length) {
        maps = createCombobox({
          label: 'Maps to', value: String(o.maps_to ?? ''), choices: choicesFor(param, String(o.maps_to ?? '')), allowCustom: Boolean(param.allowCustom),
          check: (v) => checkMapsTo(param, v), placeholder: 'search the values…', disabled: () => usedValues(live(), j), onCommit: (v) => setMaps(j, v),
        }).el;
      } else if (param) {
        const problem = h('p', { class: 'flag', role: 'status', hidden: !checkMapsTo(param, o.maps_to ?? '') }, checkMapsTo(param, o.maps_to ?? ''));
        maps = textField({
          label: 'Maps to', value: o.maps_to ?? '', placeholder: 'same as label', hint: paramHint(param) || undefined,
          onInput: (v) => { setMaps(j, v); problem.textContent = checkMapsTo(param, v); /** @type {any} */ (problem).hidden = !problem.textContent; },
        });
        maps.append(problem);
      } else {
        maps = textField({ label: 'Maps to', value: o.maps_to ?? '', placeholder: 'same as label', onInput: (v) => setMaps(j, v) });
      }
      return h('div', { class: 'opt-row' }, label, maps,
        h('button', { type: 'button', class: 'mini danger', disabled: options.length <= 1, 'aria-label': `Remove option ${j + 1} of question ${i + 1}`, onclick: () => edit((l) => l.filter((/** @type {any} */ _, /** @type {number} */ k) => k !== j), 'structure') }, 'Remove'));
    });
    return h('div', { class: 'options' }, h('p', { class: 'hint' }, param ? `Options. "Maps to" is the ${param.name} value sent to the API${param.type === 'enum' ? '. Type to search the list' : ''}.` : 'Options. "Maps to" is the value used in the query; it defaults to the label.'), rows,
      h('button', { type: 'button', class: 'mini', onclick: () => edit((l) => [...l, { label: `Option ${l.length + 1}` }], 'structure') }, 'Add option'));
  }

  /** A question type without an editor description is edited as JSON. @param {any} q @param {number} i */
  function jsonBox(q, i) {
    const error = h('p', { class: 'error-text', role: 'alert', hidden: true });
    const box = textField({ label: 'This question type has no form. Edit it as JSON.', multiline: true, rows: 8, value: JSON.stringify(q, null, 2), onInput: (text) => {
      try {
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('A question must be an object');
        /** @type {any} */ (error).hidden = true;
        change((c) => setIn(c, ['questions', i], parsed));
      } catch (err) {
        error.textContent = `Not applied: ${/** @type {Error} */ (err).message}`;
        /** @type {any} */ (error).hidden = false;
      }
    } });
    return h('div', {}, box, error);
  }

  return h('section', { class: 'panel' }, h('h2', {}, 'Questions'), cards, h('div', { class: 'add-row' }, add, addButton));
}
