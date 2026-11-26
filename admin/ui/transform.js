// @ts-check
// The Transform section: filter, sort, and limit the raw results. Optional.
import { h } from '../../core/dom.js';
import { names } from '../../core/registry.js';
import { refinePlaceholders } from '../hints.js';
import { addFilter, removeFilter, setLimit, setSort, toValue, updateFilter } from '../model.js';
import { selectField, textField } from './field.js';

/** Rebuild when rules are added or removed, the sort appears or goes, or the examples change (provider, first question). */
export const signature = (/** @type {any} */ config) =>
  `${config.transform?.filter?.length ?? 0}|${config.transform?.sort ? 's' : '-'}|${config.data_source?.provider ?? ''}|${config.questions?.[0]?.id ?? ''}`;

/** @param {ReturnType<typeof import('../state.js').createState>} state @param {{info?: Record<string, any>}} [ctx] */
export function renderTransform(state, ctx = {}) {
  const { config } = state.get();
  const t = config.transform ?? {};
  const kit = config.data_source?.type === 'api' ? ctx.info?.[config.data_source.provider] : undefined;
  const ex = refinePlaceholders(kit, config);
  /** @type {(fn: (c: any) => any, kind?: 'text' | 'structure') => void} */
  const change = (fn, kind = 'text') => state.update((s) => ({ ...s, config: fn(s.config) }), kind);
  const ops = names('operator').map((o) => ({ value: o, label: o }));

  const rules = (t.filter ?? []).map((/** @type {any} */ r, /** @type {number} */ i) =>
    h('div', { class: 'rule' },
      textField({ label: `Filter ${i + 1}: path`, value: r.path ?? '', placeholder: ex.path || undefined, onInput: (v) => change((c) => updateFilter(c, i, { path: v })) }),
      selectField({ label: 'Operator', value: r.op, options: ops, onChange: (v) => change((c) => updateFilter(c, i, { op: v })) }),
      textField({ label: 'Value', value: Array.isArray(r.value) ? r.value.join(', ') : String(r.value ?? ''), placeholder: ex.answer || undefined, onInput: (v) => change((c) => updateFilter(c, i, { value: toValue(v) })) }),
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
    h('p', { class: 'hint' }, `Paths point into each result${ex.path ? `, such as "${ex.path}"` : ''}. A value may be one of your answers${ex.answer ? `, such as ${ex.answer}` : ''}. For "in", separate values with commas.`),
    rules, h('button', { type: 'button', class: 'mini', onclick: () => change((c) => addFilter(c), 'structure') }, 'Add filter'), sort, limit);
}
