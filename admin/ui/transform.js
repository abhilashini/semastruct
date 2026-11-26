// @ts-check
// The Transform section: filter, sort, and limit the raw results. Optional.
import { h } from '../../core/dom.js';
import { names } from '../../core/registry.js';
import { addFilter, removeFilter, setLimit, setSort, toValue, updateFilter } from '../model.js';
import { selectField, textField } from './field.js';

/** Rebuild when rules are added or removed, or the sort appears or goes. */
export const signature = (/** @type {any} */ config) => `${config.transform?.filter?.length ?? 0}|${config.transform?.sort ? 's' : '-'}`;

/** @param {ReturnType<typeof import('../state.js').createState>} state */
export function renderTransform(state) {
  const t = state.get().config.transform ?? {};
  /** @type {(fn: (c: any) => any, kind?: 'text' | 'structure') => void} */
  const change = (fn, kind = 'text') => state.update((s) => ({ ...s, config: fn(s.config) }), kind);
  const ops = names('operator').map((o) => ({ value: o, label: o }));

  const rules = (t.filter ?? []).map((/** @type {any} */ r, /** @type {number} */ i) =>
    h('div', { class: 'rule' },
      textField({ label: `Filter ${i + 1}: path`, value: r.path ?? '', placeholder: 'clouds.all', onInput: (v) => change((c) => updateFilter(c, i, { path: v })) }),
      selectField({ label: 'Operator', value: r.op, options: ops, onChange: (v) => change((c) => updateFilter(c, i, { op: v })) }),
      textField({ label: 'Value', value: Array.isArray(r.value) ? r.value.join(', ') : String(r.value ?? ''), placeholder: '{{max_clouds}} or Clear', onInput: (v) => change((c) => updateFilter(c, i, { value: toValue(v) })) }),
      h('button', { type: 'button', class: 'mini danger', 'aria-label': `Remove filter ${i + 1}`, onclick: () => change((c) => removeFilter(c, i), 'structure') }, 'Remove')),
  );

  const sort = t.sort
    ? h('div', { class: 'rule' },
        textField({ label: 'Sort by (path)', value: t.sort.path ?? '', onInput: (v) => change((c) => setSort(c, { ...c.transform.sort, path: v })) }),
        selectField({ label: 'Direction', value: t.sort.dir ?? 'asc', options: [{ value: 'asc', label: 'Ascending' }, { value: 'desc', label: 'Descending' }], onChange: (v) => change((c) => setSort(c, { ...c.transform.sort, dir: v })) }),
        h('button', { type: 'button', class: 'mini danger', onclick: () => change((c) => setSort(c, undefined), 'structure') }, 'Remove sort'))
    : h('button', { type: 'button', class: 'mini', onclick: () => change((c) => setSort(c, { path: '', dir: 'asc' }), 'structure') }, 'Add sort');

  const limit = textField({
    label: 'Limit', type: 'number', value: t.limit ?? '', hint: 'Keep only the first N results after filtering and sorting.',
    onInput: (v) => { const n = Number(v); change((c) => setLimit(c, v.trim() !== '' && Number.isInteger(n) && n > 0 ? n : undefined)); },
  });

  return h('section', { class: 'panel' }, h('h2', {}, 'Transform (optional)'),
    h('p', { class: 'hint' }, 'Paths look like clouds.all or weather[0].main. Values may use {{question_id}}. For "in", separate values with commas.'),
    rules, h('button', { type: 'button', class: 'mini', onclick: () => change((c) => addFilter(c), 'structure') }, 'Add filter'), sort, limit);
}
