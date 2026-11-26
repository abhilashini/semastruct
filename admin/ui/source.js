// @ts-check
// The Data source section: an API provider with templated params, or a local matrix.
import { h } from '../../core/dom.js';
import { setIn, setProvider, toValue, useMatrix } from '../model.js';
import { selectField, textField } from './field.js';

/** Rebuild when the source type or provider changes. */
export const signature = (/** @type {any} */ config) => `${config.data_source?.type}|${config.data_source?.provider}`;

/** @param {ReturnType<typeof import('../state.js').createState>} state @param {{providers: Record<string, string[]>, info?: Record<string, any>}} ctx */
export function renderSource(state, { providers, info = {} }) {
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
    const about = info[ds.provider];
    const provider = selectField({
      label: 'Provider',
      value: ds.provider,
      options: providerIds.map((id) => ({ value: id, label: info[id]?.label ?? id })),
      hint: 'A provider is a server-side adapter. It owns the API host and the key; a config only names it.',
      onChange: (value) => state.update((s) => ({ ...s, config: setProvider(s.config, value, providers[value]) }), 'structure'),
    });

    // Where does the key come from, and is it set? (never the value)
    const key = about?.key;
    const keyLine = h('p', { class: `hint key ${key ? (key.configured ? 'ok' : 'bad') : ''}` },
      !about ? 'Provider details could not be loaded from /api/provider-info. If you changed server code, restart npm run dev.'
      : !key ? 'No API key needed.'
      : key.configured ? `Key ${key.env} is set on the server.`
      : `Key ${key.env} is not set. Add it to .env.local (and to the Vercel project's environment variables), then reload. /api/health shows the same status.`);
    const howTo = h('details', { class: 'howto' }, h('summary', {}, 'Adding another provider'),
      h('ol', {},
        h('li', {}, 'Create api/_providers/<name>.js with its host, allowed params, and the name of its key variable.'),
        h('li', {}, 'List it in api/_providers/index.js.'),
        h('li', {}, 'Add the key name to .env.example, and the value to .env.local and to Vercel. Keys never go through this admin.')));

    return h('div', { class: 'stack' }, provider, keyLine, howTo);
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
