// @ts-check
// The Questions step, API half: one row per setting the API understands. For each, decide who fills it in:
// ask the visitor (a question is made and edited right there), mix several answers into text, or decide it yourself.
import { h } from '../../dom.js';
import { isBound } from '../../validate.js';
import { bindingOf, orderBySettings, questionsOf } from '../bindings.js';
import { groupParams, paramHint, paramPlaceholder } from '../hints.js';
import { questionFromParam } from '../maps.js';
import { addQuestion, removeQuestion, setIn, toValue, uniqueId, updateQuestion } from '../model.js';
import { insertPlaceholder, runsTogether } from '../sample.js';
import { getMode, setMode } from './modes.js';
import { questionEditor, signature as questionsSig } from './questions.js';
/** @typedef {ReturnType<typeof import('../state.js').createState>} State */
export const signature = (/** @type {any} */ config) => `${config.id}|${config.data_source?.type}|${config.data_source?.provider}|${questionsSig(config)}`;
/** Who can fill a setting: combining answers only makes sense for free text. */
const modesFor = (/** @type {any} */ p) => [['ask', 'Ask the visitor'], ...(p.type === 'text' ? [['mix', 'Combine answers']] : []), ['decide', "I'll decide"]];
/** @param {State} state @param {{providers: Record<string, string[]>, info?: Record<string, any>}} ctx */
export function renderSettings(state, ctx) {
  const { config } = state.get();
  const ds = config.data_source ?? {};
  if (ds.type !== 'api') return h('span', {});
  const kit = ctx.info?.[ds.provider]?.inputs ? ctx.info[ds.provider] : undefined;
  const label = ctx.info?.[ds.provider]?.label ?? ds.provider;
  /** @type {Set<string>} optional settings the author has added */
  const added = new Set();
  const box = h('div', { class: 'settings' });
  const section = h('section', { class: 'panel step-panel' }, h('h2', {}, 'What will you ask your visitors?'),
    h('p', { class: 'sub' }, kit ? `${label} understands the settings below. For each, decide who fills it in.` : `${label} details could not be loaded, so settings are shown as plain boxes.`),
    h('div', { class: 'apihead' }, h('span', {}, 'Setting'), h('span', {}, 'Who fills it in?')), box);
  const cur = () => state.get().config;
  const value = (/** @type {string} */ name) => cur().data_source?.params?.[name];
  const bound = (/** @type {string} */ name) => isBound(value(name));
  const questionIndex = (/** @type {string} */ id) => cur().questions.findIndex((/** @type {any} */ q) => q.id === id);
  /** @param {string} name */
  const modeOf = (name) => {
    const b = bindingOf(name, value(name));
    const chosen = getMode(cur(), name);
    if (chosen === 'mix') return 'mix'; // mixing wins over what the text looks like
    return b.kind === 'question' ? 'ask' : b.kind === 'text' ? 'mix' : b.kind === 'fixed' ? 'decide' : chosen ?? '';
  };
  /** Set a setting's value, leaving it out when empty. @param {string} name @param {any} v @param {'text' | 'structure'} [kind] */
  const setValue = (name, v, kind = 'text') => state.update((s) => ({ ...s, config: setIn(s.config, ['data_source', 'params', name], v === '' ? undefined : v) }), kind);
  /** Remove a question nothing refers to any more. @param {any} c @param {string} id */
  const dropIfUnused = (c, id) => {
    const used = Object.entries(c.data_source?.params ?? {}).some(([n, v]) => questionsOf(bindingOf(n, v)).includes(id));
    const at = c.questions.findIndex((/** @type {any} */ q) => q.id === id);
    return used || at < 0 ? c : removeQuestion(c, at);
  };
  /** The settings in the order they are listed below. */
  function settingOrder() {
    if (!kit) return ctx.providers[ds.provider] ?? [];
    const g = groupParams(kit);
    return [...g.required, ...g.groups.flat(), ...g.optional].map((p) => p.name);
  }
  /** @param {any} p @param {string} mode */
  function pickMode(p, mode) {
    const now = modeOf(p.name);
    if (mode === now) return;
    const was = bindingOf(p.name, value(p.name));
    setMode(cur(), p.name, mode);
    if (mode === 'mix') return void state.update((s) => ({ ...s }), 'structure'); // the text stays as it is: the start of the mix
    if (mode === 'ask' && was.kind === 'question' && questionIndex(was.question) >= 0) return void state.update((s) => ({ ...s }), 'structure');
    if (mode === 'ask') {
      state.update((s) => {
        const id = uniqueId(s.config, p.name);
        // The new question goes where its setting sits in this list, so visitors are asked in the order shown here.
        return { ...s, config: orderBySettings(setIn(addQuestion(s.config, { id, ...questionFromParam(p) }), ['data_source', 'params', p.name], `{{${id}}}`), settingOrder()) };
      }, 'structure');
      return;
    }
    state.update((s) => {
      let c = setIn(s.config, ['data_source', 'params', p.name], undefined);
      if (was.kind === 'question') c = dropIfUnused(c, was.question);
      return { ...s, config: c };
    }, 'structure');
    draw(); // the mode can change with nothing in the config to show it
  }
  /** One flag line that says what is missing, and goes away when it is fixed. @param {any} p */
  function flagFor(p) {
    const flag = h('p', { class: 'flag', role: 'status' }, 'Choose who fills this in: ask the visitor, or decide it yourself.');
    const sync = () => { /** @type {any} */ (flag).hidden = !p.required || bound(p.name); };
    sync();
    return { flag, sync };
  }
  /** @param {any} p */
  function row(p) {
    const mode = modeOf(p.name);
    const { flag, sync } = flagFor(p);
    const seg = h('span', { class: 'seg', role: 'group', 'aria-label': `Who fills in ${p.name}` },
      modesFor(p).map(([id, text]) => h('button', { type: 'button', class: mode === id ? 'on' : '', 'aria-pressed': String(mode === id), onclick: () => pickMode(p, id) }, text)));
    const top = h('div', { class: 'row-top' },
      h('div', {}, h('b', { class: 'setting-name' }, p.label ?? p.name), h('span', { class: `tag ${p.required ? '' : 'opt'}` }, p.required ? 'needed' : 'optional'), h('div', { class: 'hint' }, p.help ?? '')), seg);
    const inner = [];
    if (mode === 'ask') inner.push(askPart(p));
    else if (mode === 'mix') inner.push(mixPart(p, sync));
    else if (mode === 'decide') inner.push(decidePart(p, sync));
    return h('div', { class: `row-card${p.required ? ' needed' : ''}`, 'data-param': p.name, 'data-path': `$.data_source.params.${p.name}` }, top, ...inner, flag);
  }
  /** @param {any} p */
  function askPart(p) {
    const b = bindingOf(p.name, value(p.name));
    const i = b.kind === 'question' ? questionIndex(b.question) : -1;
    if (i < 0) return h('p', { class: 'hint' }, `There is no question called "${b.kind === 'question' ? b.question : ''}". Choose "Combine answers" or add it under Extra questions.`);
    const q = cur().questions[i];
    const parts = [h('div', { class: 'becomes' }, '→ Visitors will be asked:')];
    if (p.type === 'number' && Number.isFinite(p.min) && Number.isFinite(p.max)) {
      const slider = q.type === 'slider';
      parts.push(h('span', { class: 'seg' }, [['slider', 'A slider'], ['single', 'A few choices']].map(([t, text]) =>
        h('button', { type: 'button', class: (slider ? 'slider' : 'single') === t ? 'on' : '', onclick: () => {
          if (q.type === t) return;
          const base = t === 'slider' ? questionFromParam(p) : { type: 'single', options: [{ label: 'Option 1' }, { label: 'Option 2' }] };
          state.update((s) => ({ ...s, config: setIn(s.config, ['questions', i], { ...base, id: q.id, label: q.label, ...(q.required ? { required: true } : {}) }) }), 'structure');
        } }, text))));
      parts.push(h('p', { class: 'hint' }, paramHint(p)));
    }
    if (p.type === 'enum' && p.values?.length && q.type === 'single') parts.push(allowChips(p, i, q));
    parts.push(questionEditor(state, ctx, i, { param: p, inline: true }));
    return h('div', { class: 'sub-form' }, ...parts);
  }
  /** Which of the setting's own values the visitor may pick. @param {any} p @param {number} i @param {any} q */
  function allowChips(p, i, q) {
    const have = new Set((q.options ?? []).map((/** @type {any} */ o) => String(o.maps_to ?? o.label)));
    const toggle = (/** @type {{value: string, label: string}} */ v) => state.update((s) => {
      const list = structuredClone(s.config.questions[i].options ?? []);
      const at = list.findIndex((/** @type {any} */ o) => String(o.maps_to ?? o.label) === v.value);
      if (at >= 0) { if (list.length > 1) list.splice(at, 1); } else list.push({ label: v.label, maps_to: v.value });
      return { ...s, config: updateQuestion(s.config, i, { options: list }) };
    }, 'structure');
    return h('div', { class: 'allow' }, h('span', { class: 'fine' }, `Which choices will you allow? (${p.values.length} to choose from)`),
      h('div', { class: 'chips' }, p.values.map((/** @type {any} */ v) =>
        h('button', { type: 'button', class: `chip${have.has(v.value) ? ' on' : ''}`, 'aria-pressed': String(have.has(v.value)), 'data-value': v.value, onclick: () => toggle(v) }, v.label))));
  }
  /** @param {any} p @param {() => void} sync */
  function mixPart(p, sync) {
    const input = /** @type {HTMLInputElement} */ (h('input', { type: 'text', id: `param-${p.name}`, autocomplete: 'off', value: String(value(p.name) ?? ''), placeholder: paramPlaceholder(p, cur()) }));
    const hint = h('p', { class: 'hint' }, 'Your own words and answers together, like "{{energy}} {{goal}} workout". Click an answer below to put it in.');
    input.addEventListener('input', () => {
      setValue(p.name, toValue(input.value));
      sync();
      hint.classList.toggle('bad', runsTogether(input.value));
    });
    const chips = cur().questions.map((/** @type {any} */ q) => h('button', { type: 'button', class: 'chip', 'aria-label': `Insert answer ${q.id}`, onclick: () => {
      const at = input.selectionStart ?? input.value.length;
      const done = insertPlaceholder(input.value, at, input.selectionEnd ?? at, q.id);
      input.value = done.text;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.focus();
      input.setSelectionRange(done.cursor, done.cursor);
    } }, `{{${q.id}}}`));
    return h('div', { class: 'sub-form' }, h('label', { for: `param-${p.name}` }, 'The text'), input, h('div', { class: 'chips' }, chips.length ? chips : h('span', { class: 'muted' }, 'Add a question under Extra questions to combine its answer in.')), hint);
  }
  /** @param {any} p @param {() => void} sync */
  function decidePart(p, sync) {
    const now = value(p.name);
    let control;
    if (p.type === 'enum' && p.values?.length) {
      const known = p.values.some((/** @type {any} */ v) => v.value === now);
      control = h('select', { id: `param-${p.name}` },
        h('option', { value: '' }, 'Choose…'),
        !known && isBound(now) ? h('option', { value: String(now), selected: true }, `${now} (your own)`) : null,
        p.values.map((/** @type {any} */ v) => h('option', { value: v.value, selected: v.value === now }, `${v.label} · ${v.value}`)));
      control.addEventListener('change', () => { setValue(p.name, control.value); sync(); });
    } else {
      control = h('input', { id: `param-${p.name}`, type: p.type === 'number' ? 'number' : 'text', autocomplete: 'off', value: String(now ?? ''), placeholder: p.type === 'number' ? paramPlaceholder(p, cur()) : 'Type the fixed value' });
      control.addEventListener('input', () => { setValue(p.name, toValue(control.value)); sync(); });
    }
    return h('div', { class: 'sub-form' }, control, h('span', { class: 'fine' }, `Every visitor gets this. They will not be asked.${p.type === 'number' ? ` ${paramHint(p)}` : ''}`));
  }
  function draw() {
    const g = kit ? groupParams(kit) : { required: [], groups: [], optional: [] };
    const shown = (/** @type {any} */ p) => p.required || bound(p.name) || added.has(p.name) || modeOf(p.name) !== '';
    const parts = [];
    if (!kit) parts.push(...(ctx.providers[ds.provider] ?? []).map((/** @type {string} */ name) => row({ name, type: 'text', required: false, help: '' })));
    else {
      parts.push(...g.required.map(row));
      if (g.groups.length) {
        parts.push(h('p', { class: 'group-title' }, 'Give one of these:'));
        g.groups.forEach((grp, n) => parts.push(h('div', { class: 'param-group' }, h('p', { class: 'group-title' }, `Option ${n + 1}: ${grp.map((p) => p.name).join(' + ')}`), ...grp.map(row))));
      }
      parts.push(...g.optional.filter(shown).map(row));
      const rest = g.optional.filter((p) => !shown(p));
      if (rest.length) {
        const pick = /** @type {HTMLSelectElement} */ (h('select', { id: 'add-setting' }, h('option', { value: '' }, 'Add an optional setting…'), rest.map((p) => h('option', { value: p.name }, `${p.label ?? p.name}: ${p.help ?? ''}`))));
        pick.addEventListener('change', () => { if (!pick.value) return; added.add(pick.value); setMode(cur(), pick.value, 'decide'); draw(); });
        parts.push(h('div', { class: 'field' }, h('label', { for: 'add-setting' }, "Anything else you'd like to control?"), pick));
      }
    }
    box.replaceChildren(...parts);
  }
  draw();
  return section;
}
