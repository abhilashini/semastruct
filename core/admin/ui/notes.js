// @ts-check
// The Responses step (matrix apps only): say what to show for which answers.
// Each response is "When these answers are given" and "Show this content". Build it here, or paste the JSON.
import { h } from '../../dom.js';
import { get, names } from '../../registry.js';
import { answerOf } from '../../questions/shared.js';
import { validateMatrix } from '../../matrix.js';
import { coverage } from '../coverage.js';
import { setIn } from '../model.js';
import { textField } from './field.js';
/** Rebuild when the source changes or the questions or their answers change, so the pickers stay right. */
export const signature = (/** @type {any} */ config) =>
  `${config.data_source?.type}|${(config.questions ?? []).map((/** @type {any} */ q) => `${q.id}:${q.type}:${(q.options ?? []).map(answerOf).join(',')}`).join('|')}`;
/** Stops the previous render's live updates. @type {(() => void) | undefined} */
let stopLive;
/** @param {ReturnType<typeof import('../state.js').createState>} state */
export function renderNotes(state) {
  stopLive?.();
  const { config } = state.get();
  const ds = config.data_source ?? {};
  if (ds.type !== 'local_matrix') return h('span', {});
  const questions = /** @type {any[]} */ (config.questions ?? []);
  const cur = () => state.get().matrix;
  let pasting = false;
  const body = h('div', { class: 'stack' });
  const live = h('div', { class: 'stack' }); // problems and coverage, kept up to date as you type
  const file = textField({ label: 'Matrix file name', value: ds.file ?? 'matrix.json', hint: 'A plain .json name. Generated apps write the matrix to this file.', onInput: (v) => state.update((s) => ({ ...s, config: setIn(s.config, ['data_source', 'file'], v) }), 'text') });
  const toggle = h('span', { class: 'seg', role: 'group', 'aria-label': 'How to write responses' });
  const section = h('section', { class: 'panel step-panel' }, h('h2', {}, 'What should it show?'),
    h('p', { class: 'sub' }, questions.length ? 'Write what to show when visitors give particular answers. Each response can apply to one answer, several, or all.' : 'Add questions first. Responses are written for the answers to them.'),
    toggle, body, live, file);
  /** Change the matrix. `redraw` rebuilds the builder (for adding, removing or moving things); typing does not. @param {(m: any) => void} fn @param {boolean} [redraw] */
  function edit(fn, redraw = false) {
    const next = structuredClone(cur() ?? { entries: [] });
    fn(next);
    state.update((s) => ({ ...s, matrix: next }), redraw ? 'structure' : 'text');
    if (redraw) draw();
  }
  function showToggle() {
    toggle.replaceChildren(...[['build', 'Build it here'], ['paste', 'Paste JSON']].map(([id, text]) =>
      h('button', { type: 'button', class: (pasting ? 'paste' : 'build') === id ? 'on' : '', 'aria-pressed': String((pasting ? 'paste' : 'build') === id), onclick: () => { pasting = id === 'paste'; draw(); } }, text)));
  }
  function showLive() {
    const m = cur();
    const problems = validateMatrix(m, questions);
    const cov = coverage(m, questions);
    live.replaceChildren(
      problems.length ? h('ul', { class: 'issues', role: 'alert' }, problems.slice(0, 6).map((p) => h('li', {}, p))) : null,
      cov.applicable
        ? h('div', { class: 'note', 'data-coverage': '' }, h('b', {}, 'Coverage: '), `${cov.covered} of ${cov.total} answer combinations have a response of their own.`,
            cov.missing.length ? h('span', { class: 'gap' }, ` Missing: ${cov.missing.slice(0, 4).join('; ')}${cov.missing.length > 4 ? `; and ${cov.missing.length - 4} more` : ''}.`) : null)
        : h('p', { class: 'hint', 'data-coverage': '' }, cov.reason));
  }
  function draw() {
    showToggle();
    const m = cur();
    if (pasting || !Array.isArray(m?.entries)) {
      const error = h('p', { class: 'error-text', role: 'alert', hidden: true });
      const box = textField({
        label: 'Matrix (JSON)', multiline: true, rows: 14, value: JSON.stringify(m ?? { entries: [] }, null, 2),
        hint: Array.isArray(m?.entries) ? 'A list of entries, each with a "match" and its "content" blocks.' : 'This file uses the older "parts" format. It still works. To use the builder, start from {"entries": []}.',
        onInput: (text) => {
          try { const parsed = JSON.parse(text); /** @type {any} */ (error).hidden = true; state.update((s) => ({ ...s, matrix: parsed }), 'text'); } catch (err) { error.textContent = `Not applied: ${/** @type {Error} */ (err).message}`; /** @type {any} */ (error).hidden = false; }
        },
      });
      body.replaceChildren(box, error);
    } else {
      body.replaceChildren(...m.entries.map((/** @type {any} */ e, /** @type {number} */ i) => entryCard(e, i, m.entries.length)),
        h('button', { type: 'button', class: 'secondary', onclick: () => edit((x) => { (x.entries ??= []).push({ match: {}, content: [{ type: 'text', text: '' }] }); }, true) }, '+ Add a response'));
    }
    showLive();
  }
  /** @param {any} e @param {number} i @param {number} total */
  function entryCard(e, i, total) {
    const keys = Object.keys(e.match ?? {});
    const free = questions.filter((q) => !keys.includes(q.id));
    const move = (/** @type {number} */ to) => edit((x) => { const [it] = x.entries.splice(i, 1); x.entries.splice(to, 0, it); }, true);
    return h('article', { class: 'qcard entry', 'data-entry': String(i) },
      h('div', { class: 'qhead' }, h('strong', {}, `Response ${i + 1}`), h('div', { class: 'app-actions' },
        h('button', { type: 'button', class: 'mini', disabled: i === 0, 'aria-label': `Move response ${i + 1} up`, onclick: () => move(i - 1) }, 'Up'),
        h('button', { type: 'button', class: 'mini', disabled: i === total - 1, 'aria-label': `Move response ${i + 1} down`, onclick: () => move(i + 1) }, 'Down'),
        h('button', { type: 'button', class: 'mini danger', 'aria-label': `Remove response ${i + 1}`, onclick: () => edit((x) => x.entries.splice(i, 1), true) }, 'Remove'))),
      h('div', { class: 'when' }, h('b', {}, 'When'),
        keys.length ? keys.map((k) => conditionRow(e, i, k)) : h('span', { class: 'fine' }, ' always, for every visitor'),
        free.length ? h('button', { type: 'button', class: 'mini', onclick: () => edit((x) => { x.entries[i].match[free[0].id] = defaultCondition(free[0]); }, true) }, keys.length ? '+ and another condition' : '+ Only when…') : null),
      h('div', { class: 'then' }, h('b', {}, 'Then show'), (e.content ?? []).map((/** @type {any} */ b, /** @type {number} */ j) => blockCard(i, b, j, e.content.length)),
        h('div', { class: 'chips' }, names('block').map((t) => h('button', { type: 'button', class: 'mini', onclick: () => edit((x) => x.entries[i].content.push(blankBlock(t)), true) }, `+ ${get('block', t).editor.name}`)))));
  }
  /** What a new condition starts as. @param {any} q */
  function defaultCondition(q) {
    if (q.type === 'slider') return { min: q.min };
    if (q.options?.length) return answerOf(q.options[0]);
    return '';
  }
  /** @param {any} e @param {number} i @param {string} key */
  function conditionRow(e, i, key) {
    const q = questions.find((x) => x.id === key);
    const cond = e.match[key];
    const others = questions.filter((x) => x.id === key || !Object.hasOwn(e.match, x.id));
    const pickQ = /** @type {HTMLSelectElement} */ (h('select', { 'aria-label': `Condition ${key}: question` }, !q ? h('option', { value: key, selected: true }, `${key} (missing)`) : null, others.map((o) => h('option', { value: o.id, selected: o.id === key }, o.label))));
    pickQ.addEventListener('change', () => edit((x) => {
      const m = {};
      for (const [k, v] of Object.entries(x.entries[i].match)) m[k === key ? pickQ.value : k] = k === key ? defaultCondition(questions.find((y) => y.id === pickQ.value)) : v;
      x.entries[i].match = m;
    }, true));
    let control;
    if (q?.options?.length) {
      const chosen = new Set((Array.isArray(cond) ? cond : [cond]).map(String));
      control = h('div', { class: 'chips' }, q.options.map((/** @type {any} */ o) => {
        const v = answerOf(o);
        const on = chosen.has(String(v));
        return h('button', { type: 'button', class: `chip${on ? ' on' : ''}`, 'aria-pressed': String(on), 'data-value': String(v), onclick: () => edit((x) => {
          const now = (Array.isArray(x.entries[i].match[key]) ? x.entries[i].match[key] : [x.entries[i].match[key]]).map(String);
          const next = now.includes(String(v)) ? now.filter((n) => n !== String(v)) : [...now, String(v)];
          if (!next.length) return; // a condition needs at least one answer
          const values = q.options.map(answerOf).filter((a) => next.includes(String(a)));
          x.entries[i].match[key] = values.length === 1 ? values[0] : values;
        }, true) }, o.label);
      }));
    } else if (q?.type === 'slider') {
      const range = typeof cond === 'object' && cond && !Array.isArray(cond) ? cond : {};
      const num = (/** @type {'min' | 'max'} */ side, /** @type {string} */ label) => textField({ label, type: 'number', value: range[side] ?? '', onInput: (v) => edit((x) => {
        const r = { ...(typeof x.entries[i].match[key] === 'object' ? x.entries[i].match[key] : {}) };
        if (v.trim() === '' || !Number.isFinite(Number(v))) delete r[side]; else r[side] = Number(v);
        x.entries[i].match[key] = r;
      }) });
      control = h('div', { class: 'opt-row' }, num('min', `${key}: from`), num('max', `${key}: up to`));
    } else {
      control = textField({ label: `${key} is exactly`, value: typeof cond === 'string' || typeof cond === 'number' ? String(cond) : '', onInput: (v) => edit((x) => { x.entries[i].match[key] = v; }) });
    }
    return h('div', { class: 'cond', 'data-key': key },
      h('div', { class: 'field' }, pickQ), h('span', { class: 'fine' }, q?.type === 'slider' ? 'is' : 'is'), control,
      h('button', { type: 'button', class: 'mini danger', 'aria-label': `Remove the condition on ${key}`, onclick: () => edit((x) => { delete x.entries[i].match[key]; }, true) }, '×'));
  }
  /** @param {string} type */
  function blankBlock(type) {
    const out = /** @type {any} */ ({ type });
    for (const f of get('block', type).editor.fields) out[f.key] = f.kind === 'lines' ? [''] : '';
    return out;
  }
  /** @param {number} i @param {any} b @param {number} j @param {number} count */
  function blockCard(i, b, j, count) {
    const kind = get('block', b.type);
    const move = (/** @type {number} */ to) => edit((x) => { const [it] = x.entries[i].content.splice(j, 1); x.entries[i].content.splice(to, 0, it); }, true);
    const fields = (kind?.editor.fields ?? []).map((/** @type {any} */ f) => {
      const value = f.kind === 'lines' ? (Array.isArray(b[f.key]) ? b[f.key].join('\n') : '') : String(b[f.key] ?? '');
      return textField({ label: `${kind.editor.name}: ${f.label}`, value, multiline: f.kind !== 'text', rows: f.kind === 'lines' ? 4 : 3,
        onInput: (v) => edit((x) => { x.entries[i].content[j][f.key] = f.kind === 'lines' ? v.split('\n').filter((/** @type {string} */ s) => s.trim() !== '') : v; }) });
    });
    const typeSelect = /** @type {HTMLSelectElement} */ (h('select', { 'aria-label': `Content ${j + 1} of response ${i + 1}: kind` }, names('block').map((t) => h('option', { value: t, selected: t === b.type }, get('block', t).editor.name))));
    typeSelect.addEventListener('change', () => edit((x) => { x.entries[i].content[j] = blankBlock(typeSelect.value); }, true));
    return h('div', { class: 'block', 'data-block': `${i}.${j}` },
      h('div', { class: 'qhead' }, typeSelect, h('div', { class: 'app-actions' },
        h('button', { type: 'button', class: 'mini', disabled: j === 0, 'aria-label': `Move content ${j + 1} of response ${i + 1} up`, onclick: () => move(j - 1) }, 'Up'),
        h('button', { type: 'button', class: 'mini', disabled: j === count - 1, 'aria-label': `Move content ${j + 1} of response ${i + 1} down`, onclick: () => move(j + 1) }, 'Down'),
        h('button', { type: 'button', class: 'mini danger', disabled: count <= 1, 'aria-label': `Remove content ${j + 1} of response ${i + 1}`, onclick: () => edit((x) => x.entries[i].content.splice(j, 1), true) }, 'Remove'))),
      ...fields);
  }
  draw();
  // Problems and coverage follow what you type, without rebuilding the form you are typing in.
  stopLive = state.subscribe(() => showLive());
  return section;
}
