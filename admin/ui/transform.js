// @ts-check
// "Refine results": keep some results, put them in order, and show only the first few. Optional.
// The config calls this `transform`; the editor describes it in plain sentences.
import { h } from '../../core/dom.js';
import { names } from '../../core/registry.js';
import { directionLabels, distinctSample, fieldChoices, matchChoice, opLabel, refineChoices } from '../fields.js';
import { refinePlaceholders } from '../hints.js';
import { addFilter, removeFilter, setLimit, setSort, toValue, updateFilter } from '../model.js';
import { textField } from './field.js';
/** Rebuild when rules are added or removed, the sort appears or goes, or the examples change (provider, first question). */
export const signature = (/** @type {any} */ config) =>
  `${config.transform?.filter?.length ?? 0}|${config.transform?.sort ? 's' : '-'}|${config.data_source?.provider ?? ''}|${config.questions?.[0]?.id ?? ''}|${config.data_source?.type === 'api' ? (config.transform?.sort?.path ?? '') : ''}`;
let counter = 0;
/** A labelled select. @param {string} label @param {{value: string, label: string}[]} options @param {string} value @param {(v: string) => void} onChange */
function pick(label, options, value, onChange) {
  const id = `rf${++counter}`;
  const select = /** @type {HTMLSelectElement} */ (h('select', { id }, options.map((o) => h('option', { value: o.value, selected: o.value === value }, o.label))));
  select.addEventListener('change', () => onChange(select.value));
  return h('div', { class: 'field' }, h('label', { for: id }, label), select);
}
/** @param {ReturnType<typeof import('../state.js').createState>} state @param {{info?: Record<string, any>}} [ctx] */
export function renderTransform(state, ctx = {}) {
  const { config } = state.get();
  const t = config.transform ?? {};
  const kit = config.data_source?.type === 'api' ? ctx.info?.[config.data_source.provider] : undefined;
  const items = kit?.sample?.items ?? [];
  const ex = refinePlaceholders(kit, config);
  const choices = refineChoices(fieldChoices(config, ctx.info));
  /** @type {(fn: (c: any) => any, kind?: 'text' | 'structure') => void} */
  const change = (fn, kind = 'text') => state.update((s) => ({ ...s, config: fn(s.config) }), kind);
  const ops = names('operator').map((o) => ({ value: o, label: opLabel(o) }));
  /** The field choices, plus the current path if it is not one of them. @param {string} current */
  const fieldOptions = (current) => [
    ...(current && !matchChoice(current, choices) ? [{ value: current, label: `${current} (your own)` }] : []),
    ...(current ? [] : [{ value: '', label: 'Choose a field…' }]),
    ...choices.map((c) => ({ value: c.value, label: c.label })),
  ];
  /** A field picker when the provider lists fields, a path box otherwise. @param {string} label @param {string} current @param {(v: string) => void} onSet */
  const fieldControl = (label, current, onSet) =>
    choices.length ? pick(label, fieldOptions(current), current, onSet) : textField({ label, value: current, placeholder: ex.path || undefined, onInput: onSet });
  const rules = (t.filter ?? []).map((/** @type {any} */ r, /** @type {number} */ i) => {
    const listId = `rf-values-${i}`;
    const suggestions = distinctSample(r.path ?? '', items);
    const value = textField({
      label: `Rule ${i + 1}: the value`, value: Array.isArray(r.value) ? r.value.join(', ') : String(r.value ?? ''),
      hint: r.op === 'in' ? 'Separate values with commas. An answer works too, like {{name}}.' : 'A number or text. An answer works too, like {{name}}.',
      placeholder: ex.answer || undefined, onInput: (v) => change((c) => updateFilter(c, i, { value: toValue(v) })),
    });
    if (suggestions.length) {
      value.querySelector('input')?.setAttribute('list', listId);
      value.append(h('datalist', { id: listId }, suggestions.map((s) => h('option', { value: s }))));
    }
    return h('div', { class: 'rule' }, h('p', { class: 'hint' }, `Keep a result only when…`),
      fieldControl(`Rule ${i + 1}: this field`, r.path ?? '', (v) => change((c) => updateFilter(c, i, { path: v }))),
      pick(`Rule ${i + 1}: it`, ops, r.op, (v) => change((c) => updateFilter(c, i, { op: v }))),
      value,
      h('button', { type: 'button', class: 'mini danger', 'aria-label': `Remove rule ${i + 1}`, onclick: () => change((c) => removeFilter(c, i), 'structure') }, 'Remove'));
  });
  const kindOf = (/** @type {string} */ path) => (fieldChoices(config, ctx.info).find((c) => c.value === path)?.kind);
  const labels = directionLabels(kindOf(t.sort?.path ?? ''));
  const sort = t.sort
    ? h('div', { class: 'rule' }, h('p', { class: 'hint' }, 'Then put the results in order by…'),
        fieldControl('Order by', t.sort.path ?? '', (v) => change((c) => setSort(c, { ...c.transform.sort, path: v }), 'structure')),
        pick('Order', [{ value: 'asc', label: labels.asc }, { value: 'desc', label: labels.desc }], t.sort.dir ?? 'asc', (v) => change((c) => setSort(c, { ...c.transform.sort, dir: v }))),
        h('button', { type: 'button', class: 'mini danger', onclick: () => change((c) => setSort(c, undefined), 'structure') }, 'Remove ordering'))
    : h('button', { type: 'button', class: 'mini', onclick: () => change((c) => setSort(c, { path: '', dir: 'asc' }), 'structure') }, 'Put results in order');
  const limit = textField({
    label: 'Show only the first', type: 'number', value: t.limit ?? '', hint: 'Leave empty to show all of them. Counted after keeping and ordering.',
    onInput: (v) => { const n = Number(v); change((c) => setLimit(c, v.trim() !== '' && Number.isInteger(n) && n > 0 ? n : undefined)); },
  });
  return h('section', { class: 'panel' }, h('h2', {}, 'Refine results (optional)'),
    h('p', { class: 'hint' }, `Keep only some results, put them in order, and cap how many show${ex.path ? `. For example: keep results where "${ex.path}" is less than a number` : ''}. This is the config's "transform".`),
    rules, h('button', { type: 'button', class: 'mini', onclick: () => change((c) => addFilter(c), 'structure') }, 'Keep only some results'), sort, limit);
}
