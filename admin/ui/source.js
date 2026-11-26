// @ts-check
// The Data source section: an API provider with templated params, or a local matrix.
import { h } from '../../core/dom.js';
import { buildParams } from '../../core/run.js';
import { setIn, setProvider, toValue, useMatrix } from '../model.js';
import { insertPlaceholder, runsTogether, sampleAnswers } from '../sample.js';
import { selectField, textField } from './field.js';

/** Rebuild when the source type or provider changes, or when the list of question ids changes. */
export const signature = (/** @type {any} */ config) =>
  [config.data_source?.type, config.data_source?.provider, (config.questions ?? []).map((/** @type {any} */ q) => q.id).join(',')].join('|');

/** @type {(() => void) | undefined} */
let stopExample;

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

    // Answers are inserted into the "target" box: the last one you clicked in, or the first by default.
    // It is highlighted and named, so you can always see where a click on an answer will land.
    /** @type {HTMLInputElement | null} */
    let target = null;
    const targetName = h('strong', {}, '');
    /** @param {HTMLInputElement} input */
    const setTarget = (input) => {
      target = input;
      for (const el of document.querySelectorAll('[data-section="source"] .param-field')) el.classList.toggle('target', el.contains(input));
      targetName.textContent = input.closest('.field')?.querySelector('label')?.textContent ?? '';
    };
    const params = (providers[ds.provider] ?? []).map((/** @type {string} */ name) => {
      const help = about?.params?.[name] ?? '';
      const field = textField({
        label: name,
        value: ds.params?.[name] ?? '',
        hint: help,
        onInput: (v) => {
          state.update((s) => ({ ...s, config: setIn(s.config, ['data_source', 'params', name], toValue(v)) }), 'text');
          const hint = /** @type {HTMLElement} */ (field.querySelector('.hint'));
          hint.textContent = runsTogether(v) ? `${help} Put a space between answers, or they run together.`.trim() : help;
          hint.classList.toggle('bad', runsTogether(v));
        },
      });
      field.classList.add('param-field');
      const input = /** @type {HTMLInputElement} */ (field.querySelector('input'));
      input.addEventListener('focus', () => setTarget(input));
      return field;
    });
    const firstInput = /** @type {HTMLInputElement | null} */ (params[0]?.querySelector('input') ?? null);
    if (firstInput) queueMicrotask(() => setTarget(firstInput)); // after the fields are in the page

    const chips = (config.questions ?? []).map((/** @type {any} */ q) =>
      h('button', {
        type: 'button', class: 'chip', 'aria-label': `Insert answer ${q.id}`,
        onclick: () => {
          if (!target) return;
          const at = target.selectionStart ?? target.value.length;
          const done = insertPlaceholder(target.value, at, target.selectionEnd ?? at, q.id);
          target.value = done.text;
          target.dispatchEvent(new Event('input', { bubbles: true }));
          target.focus();
          target.setSelectionRange(done.cursor, done.cursor);
        },
      }, `{{${q.id}}}`),
    );

    // What a request would look like with the default answers, kept current as you edit.
    const example = h('code', { class: 'example' });
    const refresh = () => {
      const s = state.get();
      const filled = s.config.data_source?.type === 'api' ? buildParams(s.config.data_source.params ?? {}, sampleAnswers(s.config)) : {};
      // Show params in the provider's own order, not the order they happened to be typed.
      const order = providers[s.config.data_source?.provider] ?? [];
      example.textContent = order.filter((k) => k in filled).map((k) => `${k}=${filled[k]}`).join('  ·  ') || '(no params yet)';
    };
    stopExample?.();
    stopExample = state.subscribe(refresh);
    refresh();

    return h('div', { class: 'stack' }, provider, keyLine, howTo,
      h('p', { class: 'hint' }, 'Each param is a template. {{name}} is replaced by the visitor\'s answer, exactly where you put it, so the text is built left to right. Add your own words around the answers, for example "{{diet}} {{cuisine}} recipe", and keep spaces between them.'),
      h('p', { class: 'hint' }, 'Click an answer to insert it into the box marked below: ', targetName, '. Click in another box to change where answers go.'),
      h('div', { class: 'chips' }, chips.length ? chips : h('span', { class: 'muted' }, 'Add a question to insert its answer.')),
      params,
      h('div', { class: 'example-box' }, h('span', { class: 'hint' }, 'Example request with default answers:'), example));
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
