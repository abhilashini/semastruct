// @ts-check
// Questions. `questionEditor` edits one question (used inline by the settings rows, and for the other questions).
// `renderQuestions` lists the questions no API setting asks on its own, and adds new ones. Fields come from each type's `editor`.
import { h } from '../../dom.js';
import { get, names } from '../../registry.js';
import { bindingOf } from '../bindings.js';
import { paramHint } from '../hints.js';
import { liveFor } from '../pop-live.js';
import { checkMapsTo, choicesFor, paramsByQuestion, usedValues } from '../maps.js';
import { addQuestion, moveQuestion, questionIdFrom, removeQuestion, setIn, toValue, updateQuestion } from '../model.js';
import { createCombobox } from './combobox.js';
import { isMixed, mixedNames } from './modes.js';
import { checkField, drawer, selectField, textField } from './field.js';
/** @typedef {ReturnType<typeof import('../state.js').createState>} State */
/** @param {string} type */
const editorOf = (type) => get('question', type)?.editor;
/** Which param each question fills on its own, as "id=param" pairs: a question edited in a row is left out of the list. @param {any} config @param {any} kit */
export const askedIds = (config, kit) => Object.entries(paramsByQuestion(config, kit)).filter(([, p]) => !isMixed(config, p.name)).map(([id]) => id);
/** Rebuild when questions are added, removed, moved or retyped, an option list changes length, or the bindings change. */
export const signature = (/** @type {any} */ config) => {
  const params = config.data_source?.type === 'api' ? config.data_source.params ?? {} : {};
  const fed = Object.entries(params).filter(([name, v]) => bindingOf(name, v).kind === 'question' && !isMixed(config, name)).map(([name, v]) => `${name}=${v}`).join(',');
  return `${config.data_source?.provider ?? ''}~${config.theme?.structure ?? ''}~${fed}~${mixedNames(config)}~${(config.questions ?? []).map((/** @type {any} */ q) => `${q.id}:${q.type}:${Array.isArray(q.options) ? q.options.length : '-'}`).join('|')}`;
};
/**
 * One question's editor.
 * @param {State} state @param {{info?: Record<string, any>}} ctx @param {number} i
 * @param {{param?: any, inline?: boolean}} [opts] `param`: the API setting this question fills. `inline`: shown inside a settings row (no Remove, wording folded away)
 */
export function questionEditor(state, ctx, i, { param, inline = false } = {}) {
  const { config } = state.get();
  const q = config.questions[i];
  /** @type {(fn: (c: any) => any, kind?: 'text' | 'structure') => void} */
  const change = (fn, kind = 'text') => state.update((s) => ({ ...s, config: fn(s.config) }), kind);
  const editor = editorOf(q.type);
  const last = config.questions.length - 1;
  const head = h('div', { class: 'qhead' },
    h('strong', {}, inline ? 'What visitors see' : `${i + 1}. ${editor?.name ?? q.type}`),
    h('div', { class: 'app-actions' },
      h('button', { type: 'button', class: 'mini', disabled: i === 0, 'aria-label': `Move question ${i + 1} up`, onclick: () => change((c) => moveQuestion(c, i, i - 1), 'structure') }, 'Up'),
      h('button', { type: 'button', class: 'mini', disabled: i === last, 'aria-label': `Move question ${i + 1} down`, onclick: () => change((c) => moveQuestion(c, i, i + 1), 'structure') }, 'Down'),
      inline ? null : h('button', { type: 'button', class: 'mini danger', 'aria-label': `Remove question ${i + 1}`, onclick: () => change((c) => removeQuestion(c, i), 'structure') }, 'Remove')));
  const at = `$.questions[${i}]`;
  if (!editor) return h('article', { class: 'qcard', 'data-path': at }, head, jsonBox());
  const body = [
    textField({ label: inline ? 'What should it ask?' : 'Label', path: `${at}.label`, value: q.label ?? '', onInput: (v) => change((c) => updateQuestion(c, i, { label: v })) }),
    checkField({ label: 'Required', checked: Boolean(q.required), onChange: (on) => change((c) => updateQuestion(c, i, { required: on ? true : undefined })) }),
    (editor.fields ?? []).length ? h('div', { class: 'extra-fields' }, (editor.fields ?? []).map((/** @type {any} */ f) => extraField(f))) : null,
  ];
  if (editor.options) {
    const opts = optionsEditor();
    body.push(inline ? drawer(`choices-${q.id}`, 'Wording and values of the choices', opts) : opts);
  }
  return h('article', { class: 'qcard', 'data-path': at }, head, ...body);
  /** @param {{key: string, label: string, kind: string, info?: string}} f */
  function extraField(f) {
    const set = (/** @type {any} */ value) => change((c) => updateQuestion(c, i, { [f.key]: value }));
    if (f.kind === 'bool') return checkField({ label: f.label, checked: Boolean(q[f.key]), onChange: (on) => set(on ? true : undefined) });
    const live = f.info ? liveFor(f.key, () => state.get().config.questions[i] ?? q) : undefined;
    if (f.kind === 'number') return textField({ label: f.label, info: f.info, live, path: `${at}.${f.key}`, type: 'number', value: q[f.key] ?? '', onInput: (v) => { const n = Number(v); set(v.trim() !== '' && Number.isFinite(n) ? n : undefined); } });
    return textField({ label: f.label, info: f.info, live, path: `${at}.${f.key}`, value: q[f.key] ?? '', onInput: (v) => set(v) });
  }
  function optionsEditor() {
    const options = q.options ?? [];
    const edit = (/** @type {(list: any[]) => any[]} */ fn, kind = 'text') =>
      change((c) => updateQuestion(c, i, { options: fn(structuredClone(c.questions[i].options ?? [])) }), /** @type {any} */ (kind));
    /** @param {number} j @param {string} v */
    const setMaps = (j, v) => edit((l) => { if (v === '') delete l[j].maps_to; else l[j].maps_to = toValue(v); return l; });
    const live = () => state.get().config.questions[i]?.options ?? [];
    const rows = options.map((/** @type {any} */ o, /** @type {number} */ j) => {
      const label = textField({ label: `Option ${j + 1} label`, path: `${at}.options[${j}].label`, value: o.label ?? '', onInput: (v) => edit((l) => { l[j].label = v; return l; }) });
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
      const sentenceMode = state.get().config.theme?.structure === 'sentence' && q.type === 'single';
      const say = sentenceMode ? textField({ label: 'In a sentence', live: liveFor('say', () => state.get().config.questions[i] ?? q), info: 'What this choice says inside a sentence. Example: the choice "Foodie" can say "a food trip", so it reads "I want a food trip".', value: o.say ?? '', placeholder: String(o.label ?? '').toLowerCase(), onInput: (v) => edit((l) => { if (v === '') delete l[j].say; else l[j].say = v; return l; }) }) : null;
      return h('div', { class: say ? 'opt-row with-say' : 'opt-row', 'data-path': `${at}.options[${j}]` }, label, maps, say,
        h('button', { type: 'button', class: 'mini danger', disabled: options.length <= 1, 'aria-label': `Remove option ${j + 1} of question ${i + 1}`, onclick: () => edit((l) => l.filter((/** @type {any} */ _, /** @type {number} */ k) => k !== j), 'structure') }, 'Remove'));
    });
    return h('div', { class: 'options', 'data-path': `${at}.options` }, h('p', { class: 'hint' }, param ? `"Maps to" is the ${param.name} value sent to the API${param.type === 'enum' ? '. Type to search the list' : ''}.` : '"Maps to" is the value used in the query; it defaults to the label.'), rows,
      h('button', { type: 'button', class: 'mini', onclick: () => edit((l) => [...l, { label: `Option ${l.length + 1}` }], 'structure') }, 'Add option'));
  }
  /** A question type without an editor description is edited as JSON. */
  function jsonBox() {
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
}
/** @param {State} state @param {{info?: Record<string, any>}} [ctx] */
export function renderQuestions(state, ctx = {}) {
  const { config } = state.get();
  const api = config.data_source?.type === 'api';
  const kit = api ? ctx.info?.[config.data_source.provider] : undefined;
  const asked = new Set(askedIds(config, kit));
  const feeds = paramsByQuestion(config, kit);
  const mixedIn = (/** @type {string} */ id) => feeds[id] && isMixed(config, feeds[id].name);
  /** @type {(fn: (c: any) => any, kind?: 'text' | 'structure') => void} */
  const change = (fn, kind = 'text') => state.update((s) => ({ ...s, config: fn(s.config) }), kind);
  const types = names('question').map((t) => ({ value: t, label: editorOf(t)?.name ?? t }));
  let chosen = types[0]?.value ?? 'text';
  const wording = textField({ label: 'What do you want to ask?', value: '', placeholder: 'For example: How are you feeling?', onInput: () => {} });
  const add = selectField({ label: 'How will they answer?', value: chosen, options: types, onChange: (v) => (chosen = v) });
  const addButton = h('button', { type: 'button', class: 'secondary', onclick: () => {
    const input = /** @type {HTMLInputElement} */ (wording.querySelector('input'));
    const text = input.value.trim();
    if (!text) return input.focus();
    const blank = editorOf(chosen)?.blank?.() ?? { type: chosen };
    // The id is made from the wording, once, and never shown. It is what templates and responses refer to.
    change((c) => addQuestion(c, { ...blank, id: questionIdFrom(c, text), label: text }), 'structure');
  } }, 'Add');
  const cards = config.questions.flatMap((/** @type {any} */ q, /** @type {number} */ i) => (asked.has(q.id) ? [] : [questionEditor(state, ctx, i, { param: mixedIn(q.id) ? undefined : feeds[q.id] })]));
  return h('section', { class: 'panel step-panel', 'data-path': '$.questions' },
    h('h2', {}, api ? 'Extra questions' : 'What will you ask?'),
    h('p', { class: 'sub' }, api ? 'Questions that are not a setting of their own, such as ones you combine into a text setting.' : 'Your visitors will answer these questions. Next you will write what to show for each combination of answers.'),
    cards.length ? cards : h('p', { class: 'hint' }, api ? 'None yet.' : 'No questions yet.'),
    h('div', { class: 'add-row' }, wording, add, addButton));
}
