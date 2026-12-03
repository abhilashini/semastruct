// @ts-check
// The Results step, second half: which results first, how many, and (folded away) which to keep.
// The config calls this `transform`; the editor describes it in plain words.
import { h } from '../../dom.js';
import { names } from '../../registry.js';
import { directionLabels, distinctSample, fieldChoices, matchChoice, opLabel, refineChoices } from '../fields.js';
import { refinePlaceholders } from '../hints.js';
import { addFilter, removeFilter, setLimit, setSort, toValue, updateFilter } from '../model.js';
import { drawer, textField } from './field.js';
/** Rebuild when rules are added or removed, or the examples change (source, first question). */
export const signature = (/** @type {any} */ config) =>
  `${config.transform?.filter?.length ?? 0}|${config.data_source?.provider ?? ''}|${config.questions?.[0]?.id ?? ''}`;
let counter = 0;
/** A labelled select. @param {string} label @param {{value: string, label: string}[]} options @param {string} value @param {(v: string) => void} onChange @param {string} [path] */
function pick(label, options, value, onChange, path) {
  const id = `rf${++counter}`;
  const select = /** @type {HTMLSelectElement} */ (h('select', { id }, options.map((o) => h('option', { value: o.value, selected: o.value === value }, o.label))));
  select.addEventListener('change', () => onChange(select.value));
  return h('div', { class: 'field', 'data-path': path ?? null }, h('label', { for: id }, label), select);
}
/** @param {ReturnType<typeof import('../state.js').createState>} state @param {{info?: Record<string, any>}} [ctx] */
export function renderTransform(state, ctx = {}) {
  const { config } = state.get();
  const t = config.transform ?? {};
  const kit = config.data_source?.type === 'api' ? ctx.info?.[config.data_source.provider] : undefined;
  const items = kit?.sample?.items ?? [];
  const ex = refinePlaceholders(kit, config);
  const all = fieldChoices(config, ctx.info);
  const choices = refineChoices(all);
  /** @type {(fn: (c: any) => any, kind?: 'text' | 'structure') => void} */
  const change = (fn, kind = 'text') => state.update((s) => ({ ...s, config: fn(s.config) }), kind);
  const ops = names('operator').map((o) => ({ value: o, label: opLabel(o) }));
  // ---- which first: one choice, "Distance in metres: lowest first"
  const orders = choices.flatMap((c) => {
    const d = directionLabels(c.kind);
    return [{ value: `${c.value}|asc`, label: `${c.label}: ${d.asc}` }, { value: `${c.value}|desc`, label: `${c.label}: ${d.desc}` }];
  });
  const current = t.sort ? `${t.sort.path}|${t.sort.dir ?? 'asc'}` : '';
  const known = orders.some((o) => o.value === current);
  /** The sort for a choice such as "score|desc", with the field's plain name so visitors can be told how it is ordered. @param {string} v */
  const sortOf = (v) => {
    const path = v.slice(0, v.lastIndexOf('|'));
    const label = choices.find((c) => c.value === path)?.label;
    return { path, dir: v.slice(v.lastIndexOf('|') + 1), ...(label ? { label } : {}) };
  };
  const first = pick('Which results first?', [
    { value: '', label: 'As the source gives them' },
    ...(current && !known ? [{ value: current, label: `${t.sort.path} (your own)` }] : []),
    ...orders,
  ], current, (v) => change((c) => setSort(c, v ? sortOf(v) : undefined), 'structure'), '$.transform.sort');
  const limit = textField({
    label: 'How many items should be shown?', path: '$.transform.limit', type: 'number', value: t.limit ?? '', hint: 'Fewer is kinder. Leave empty to show all of them.',
    onInput: (v) => { const n = Number(v); change((c) => setLimit(c, v.trim() !== '' && Number.isInteger(n) && n > 0 ? n : undefined)); },
  });
  // ---- keep only some (folded away)
  /** @param {string} current */
  const fieldOptions = (current) => [
    ...(current && !matchChoice(current, choices) ? [{ value: current, label: `${current} (your own)` }] : []),
    ...(current ? [] : [{ value: '', label: 'Choose a field…' }]),
    ...choices.map((c) => ({ value: c.value, label: c.label })),
  ];
  /** @param {string} label @param {string} current @param {(v: string) => void} onSet */
  const fieldControl = (label, current, onSet) => choices.length ? pick(label, fieldOptions(current), current, onSet) : textField({ label, value: current, placeholder: ex.path || undefined, onInput: onSet });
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
    return h('div', { class: 'rule', 'data-path': `$.transform.filter[${i}]` }, h('p', { class: 'hint' }, 'Keep a result only when…'),
      fieldControl(`Rule ${i + 1}: this field`, r.path ?? '', (v) => change((c) => updateFilter(c, i, { path: v }))),
      pick(`Rule ${i + 1}: it`, ops, r.op, (v) => change((c) => updateFilter(c, i, { op: v }))),
      value,
      h('button', { type: 'button', class: 'mini danger', 'aria-label': `Remove rule ${i + 1}`, onclick: () => change((c) => removeFilter(c, i), 'structure') }, 'Remove'));
  });
  const keep = drawer('keep-some', 'Keep only some results', h('div', { class: 'stack' }, rules, h('button', { type: 'button', class: 'mini', onclick: () => change((c) => addFilter(c), 'structure') }, 'Add a rule')));
  if (rules.length) keep.open = true;
  return h('section', { class: 'panel step-panel' }, h('h2', {}, 'Order and number of items'),
    first, limit,
    keep);
}
