// @ts-check
// The Data source section: an API provider with templated params, or a local matrix.
import { h } from '../../core/dom.js';
import { setIn, setProvider, toValue, useMatrix } from '../model.js';
import { selectField, textField } from './field.js';

/** Rebuild when the source type or provider changes, or when the list of question ids changes. */
export const signature = (/** @type {any} */ config) =>
  [config.data_source?.type, config.data_source?.provider, (config.questions ?? []).map((/** @type {any} */ q) => q.id).join(',')].join('|');

/** @param {ReturnType<typeof import('../state.js').createState>} state @param {{providers: Record<string, string[]>}} ctx */
export function renderSource(state, { providers }) {
  const { config } = state.get();
  const ds = config.data_source ?? {};
  const providerIds = Object.keys(providers);

  const mode = selectField({
    label: 'Where do results come from?',
    value: ds.type === 'local_matrix' ? 'local_matrix' : 'api',
    options: [{ value: 'api', label: 'Search an API' }, { value: 'local_matrix', label: 'A local matrix (JSON file)' }],
    onChange: (value) => {
      if (value === 'local_matrix') state.update((s) => ({ ...s, config: useMatrix(s.config), matrix: s.matrix ?? { parts: [] } }), 'structure');
      else state.update((s) => ({ ...s, config: setProvider(s.config, providerIds[0], providers[providerIds[0]]), matrix: undefined }), 'structure');
    },
  });

  return h('section', { class: 'panel' }, h('h2', {}, 'Data source'), mode, ds.type === 'local_matrix' ? matrixPart() : apiPart());

  function apiPart() {
    const provider = selectField({
      label: 'Provider',
      value: ds.provider,
      options: providerIds.map((id) => ({ value: id, label: id })),
      hint: 'Providers hold their own keys and hosts. The config only names one.',
      onChange: (value) => state.update((s) => ({ ...s, config: setProvider(s.config, value, providers[value]) }), 'structure'),
    });

    /** @type {HTMLInputElement | HTMLTextAreaElement | null} */
    let lastInput = null;
    const params = (providers[ds.provider] ?? []).map((/** @type {string} */ name) => {
      const field = textField({
        label: name,
        value: ds.params?.[name] ?? '',
        onInput: (v) => state.update((s) => ({ ...s, config: setIn(s.config, ['data_source', 'params', name], toValue(v)) }), 'text'),
      });
      const input = /** @type {HTMLInputElement} */ (field.querySelector('input'));
      input.addEventListener('focus', () => (lastInput = input));
      return field;
    });

    const chips = (config.questions ?? []).map((/** @type {any} */ q) =>
      h('button', {
        type: 'button', class: 'chip', 'aria-label': `Insert answer ${q.id}`,
        onclick: () => {
          const target = lastInput ?? /** @type {HTMLInputElement | null} */ (document.querySelector('[data-section="source"] input'));
          if (!target) return;
          const at = target.selectionStart ?? target.value.length;
          target.value = `${target.value.slice(0, at)}{{${q.id}}}${target.value.slice(target.selectionEnd ?? at)}`;
          target.dispatchEvent(new Event('input', { bubbles: true }));
          target.focus();
        },
      }, `{{${q.id}}}`),
    );

    return h('div', { class: 'stack' }, provider,
      h('p', { class: 'hint' }, 'Each param is a template. Click an answer to insert it where the cursor is.'),
      h('div', { class: 'chips' }, chips.length ? chips : h('span', { class: 'muted' }, 'Add a question to insert its answer.')),
      params);
  }

  function matrixPart() {
    const error = h('p', { class: 'error-text', role: 'alert', hidden: true });
    const file = textField({ label: 'Matrix file name', value: ds.file ?? 'matrix.json', hint: 'A plain .json name. Generated apps write the matrix to this file.', onInput: (v) => state.update((s) => ({ ...s, config: setIn(s.config, ['data_source', 'file'], v) }), 'text') });
    const box = textField({
      label: 'Matrix (JSON)', multiline: true, rows: 10, value: JSON.stringify(state.get().matrix ?? { parts: [] }, null, 2),
      hint: 'Parts are joined in order. A part\'s text is a string, or a map of strings chosen by the answer to "by".',
      onInput: (text) => {
        try {
          const parsed = JSON.parse(text);
          /** @type {any} */ (error).hidden = true;
          state.update((s) => ({ ...s, matrix: parsed }), 'text');
        } catch (err) {
          error.textContent = `Not applied: ${/** @type {Error} */ (err).message}`;
          /** @type {any} */ (error).hidden = false;
        }
      },
    });
    return h('div', { class: 'stack' }, file, box, error);
  }
}
