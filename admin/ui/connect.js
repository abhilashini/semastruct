// @ts-check
// The Connect step's API half: one box per API param (required first, either-or groups, optional in a drawer),
// and answer chips that fill them. A param the provider requires is flagged until it is connected.
import { h } from '../../core/dom.js';
import { isBound } from '../../core/validate.js';
import { setIn, toValue } from '../model.js';
import { groupParams, paramHint, paramPlaceholder, templateExample } from '../hints.js';
import { insertPlaceholder, runsTogether } from '../sample.js';

/** Rebuild when the source type or provider changes, or when the list of question ids changes. */
export const signature = (/** @type {any} */ config) =>
  [config.data_source?.type, config.data_source?.provider, (config.questions ?? []).map((/** @type {any} */ q) => q.id).join(',')].join('|');

/** Stops the previous render's live updates, so they never pile up. @type {(() => void) | undefined} */
let stopLive;

/** @param {ReturnType<typeof import('../state.js').createState>} state @param {{providers: Record<string, string[]>, info?: Record<string, any>}} ctx */
export function renderConnect(state, { providers, info = {} }) {
  stopLive?.();
  const { config } = state.get();
  const ds = config.data_source ?? {};
  if (ds.type !== 'api') {
    return h('section', { class: 'panel' }, h('h2', {}, 'Connect answers'), h('p', { class: 'hint' }, 'A matrix app uses the answers directly, so there is no API to connect. Add your questions above.'));
  }
  const about = info[ds.provider];

  // Answers are inserted into the "target" box: the last one you clicked in, or the first by default.
  // It is highlighted and named, so you can always see where a click on an answer will land.
  /** @type {HTMLInputElement | null} */
  let target = null;
  const targetName = h('strong', {}, '');
  /** @param {HTMLInputElement} input */
  const setTarget = (input) => {
    target = input;
    for (const el of document.querySelectorAll('[data-section="connect"] .param-field')) el.classList.toggle('target', el.contains(input));
    targetName.textContent = input.closest('.field')?.querySelector('label')?.textContent ?? '';
  };

  // One box per param. A param the kit marks required is flagged until it is connected or given a value.
  /** @type {{param: any, flag: HTMLElement}[]} */
  const flagged = [];
  /** @param {any} p @param {string} [badge] */
  function paramField(p, badge) {
    const id = `param-${p.name}`;
    const listId = `${id}-values`;
    const help = [p.help, paramHint(p)].filter(Boolean).join(' ');
    const input = /** @type {HTMLInputElement} */ (h('input', {
      id, type: 'text', autocomplete: 'off', value: String(ds.params?.[p.name] ?? ''),
      placeholder: paramPlaceholder(p, config), list: p.type === 'enum' ? listId : undefined,
    }));
    const hint = h('p', { class: 'hint' }, help);
    const flag = h('p', { class: 'flag', role: 'status', hidden: true }, 'Required. Connect it to a question, or type a value.');
    input.addEventListener('focus', () => setTarget(input));
    input.addEventListener('input', () => {
      state.update((s) => ({ ...s, config: setIn(s.config, ['data_source', 'params', p.name], toValue(input.value)) }), 'text');
      hint.textContent = runsTogether(input.value) ? `${help} Put a space between answers, or they run together.`.trim() : help;
      hint.classList.toggle('bad', runsTogether(input.value));
    });
    if (p.required) flagged.push({ param: p, flag });
    return h('div', { class: `field param-field${p.required ? ' required' : ''}` },
      h('div', { class: 'param-head' }, h('label', { for: id }, p.name), badge ? h('span', { class: `badge ${p.required ? 'req' : ''}` }, badge) : null),
      input,
      p.type === 'enum' ? h('datalist', { id: listId }, p.values.map((/** @type {any} */ v) => h('option', { value: v.value }, v.label))) : null,
      hint, flag);
  }

  // Required first, then the either-or groups, then the optional ones in a drawer.
  const kit = about?.params ? about : undefined;
  const grouped = groupParams(kit);
  const bound = (/** @type {string} */ name) => isBound(state.get().config.data_source?.params?.[name]);
  const groupFlag = h('p', { class: 'flag', role: 'status', hidden: true });
  const groupText = (kit?.oneOf ?? []).map((/** @type {string[]} */ g) => g.map((n) => `"${n}"`).join(' and ')).join(', or ');

  const blocks = [];
  if (!kit) {
    // No kit (the details did not load): fall back to a plain list so the editor still works.
    blocks.push(h('div', { class: 'param-block' }, ...(providers[ds.provider] ?? []).map((/** @type {string} */ name) => paramField({ name, type: 'text', required: false, help: '' }))));
  } else {
    if (grouped.required.length) blocks.push(h('div', { class: 'param-block' }, h('h3', {}, 'Required'), ...grouped.required.map((p) => paramField(p, 'required'))));
    if (grouped.groups.length) {
      blocks.push(h('div', { class: 'param-block' }, h('h3', {}, `Give one of these`),
        ...grouped.groups.map((g, i) => h('div', { class: 'param-group' }, h('p', { class: 'group-title' }, `Option ${i + 1}: ${g.map((p) => p.name).join(' + ')}`), ...g.map((p) => paramField(p, 'one of')))),
        groupFlag));
    }
    if (grouped.optional.length) {
      const anySet = grouped.optional.some((p) => bound(p.name));
      blocks.push(h('details', { class: 'drawer', open: anySet }, h('summary', {}, `Optional settings (${grouped.optional.length})`), ...grouped.optional.map((p) => paramField(p, 'optional'))));
    }
  }
  const firstInput = /** @type {HTMLInputElement | null} */ (blocks[0]?.querySelector('input') ?? null);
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

  // Keep the "required" flags in step with what is typed.
  const refresh = () => {
    for (const { param, flag } of flagged) /** @type {any} */ (flag).hidden = bound(param.name);
    const missing = grouped.groups.length > 0 && !grouped.groups.some((g) => g.every((p) => bound(p.name)));
    groupFlag.textContent = missing ? `${ds.provider} needs ${groupText}.` : '';
    /** @type {any} */ (groupFlag).hidden = !missing;
  };
  stopLive = state.subscribe(refresh);
  refresh();

  const example = templateExample(config);
  return h('section', { class: 'panel' }, h('h2', {}, 'Connect answers to the API'),
    h('p', { class: 'hint' }, `Each box is a template. {{name}} is replaced by the visitor's answer, exactly where you put it, so the text is built left to right.${example ? ` With your questions that could be "${example}".` : ''} Keep spaces between answers.`),
    h('p', { class: 'hint' }, 'Click an answer to insert it into the box marked below: ', targetName, '. Click in another box to change where answers go.'),
    h('div', { class: 'chips' }, chips.length ? chips : h('span', { class: 'muted' }, 'Add a question to insert its answer.')),
    ...blocks);
}
