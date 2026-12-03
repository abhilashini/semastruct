// @ts-check
// The steps around the editor: a rail with problem counts, Back and Next, the Share checklist, and "Show everything".
// It only hides and shows the section slots; it never changes the config.
import { h } from '../../dom.js';
import { checkApp } from '../bundle.js';
import { describe } from '../problems.js';
import { neighbour, problemsByStep, STEP_OF_SECTION, stepsFor } from '../steps.js';
import { createMarks } from './marks.js';
const KEY = 'semastruct.steps';
/**
 * @param {{editor: HTMLElement, rail: HTMLElement, state: ReturnType<typeof import('../state.js').createState>, providers: any, storage: Pick<Storage, 'getItem' | 'setItem'>, jsonEl: HTMLElement,
 *   actions?: {save: () => void, exportApp: () => void, generate?: () => void}, startOver?: () => void, importFile?: () => void, onStep?: (step: string, all: boolean) => void}} o
 */
export function createStepper({ editor, rail, state, providers, storage, jsonEl, actions, startOver, importFile, onStep }) {
  let showAll = storage.getItem(KEY) === 'all';
  let current = 'idea';
  for (const slot of editor.querySelectorAll('.section-slot')) {
    const step = STEP_OF_SECTION[/** @type {HTMLElement} */ (slot).dataset.section ?? ''];
    if (step) /** @type {HTMLElement} */ (slot).dataset.step = step;
  }
  // The JSON editor is an advanced extra of Results (Replies for a matrix app). Share only shares.
  const resultsSlot = editor.querySelector('[data-section="transform"]') ?? editor.querySelector('[data-section="results"]'); // the last part of Results
  if (resultsSlot) resultsSlot.after(jsonEl); else editor.append(jsonEl);
  const marks = createMarks({ editor });
  /** @type {import('../problems.js').Problem[]} */
  let problems = [];
  const checklist = h('section', { class: 'panel step-panel checklist', 'data-step': 'publish', 'data-section': 'publish' });
  (editor.querySelector('[data-section="look"]') ?? jsonEl).after(checklist);
  const back = h('button', { type: 'button', class: 'secondary', onclick: () => go(neighbour(current, -1, stepsFor(state.get().config))) }, '\u2190 Back');
  const next = h('button', { type: 'button', class: 'primary', onclick: () => go(neighbour(current, 1, stepsFor(state.get().config))) }, 'Next');
  const footer = h('div', { class: 'pager step-footer' }, back, next);
  const toggle = h('button', { type: 'button', class: 'link', onclick: () => setAll(!showAll) });
  const over = h('button', { type: 'button', class: 'link start-over', 'data-action': 'start-over', onclick: () => startOver?.() }, 'Start over from scratch');
  const bring = h('button', { type: 'button', class: 'link bring-in', 'data-action': 'import', onclick: () => importFile?.() }, 'Import a file');
  editor.append(footer);
  /** @param {boolean} on */
  function setAll(on) {
    showAll = on;
    storage.setItem(KEY, on ? 'all' : 'steps');
    draw();
  }
  /** @param {string | null} id */
  function go(id) {
    if (!id) return;
    current = id;
    // Arriving at a step that has problems shows them all; arriving at one that has none shows nothing.
    marks.arm(problems.some((p) => p.step === id) ? id : null);
    draw();
    editor.scrollTo?.({ top: 0 });
  }
  function draw() {
    const { config, matrix } = state.get();
    const list = stepsFor(config);
    if (!list.some((s) => s.id === current)) current = list[0].id;
    const issues = checkApp(config, matrix, { providers });
    const matrixApp = config?.data_source?.type === 'local_matrix';
    const counts = problemsByStep(issues, matrixApp);
    problems = describe(issues, matrixApp);
    jsonEl.dataset.step = matrixApp ? 'notes' : 'results';
    const at = list.findIndex((s) => s.id === current);
    for (const el of editor.querySelectorAll('[data-step]')) /** @type {HTMLElement} */ (el).hidden = !showAll && /** @type {HTMLElement} */ (el).dataset.step !== current;
    rail.replaceChildren(
      h('div', { class: 'label' }, 'Build'),
      ...list.map((s, i) => {
        const done = !counts[s.id] && i < at;
        return h('button', { type: 'button', class: `step${done ? ' done' : ''}`, 'aria-current': s.id === current && !showAll ? 'step' : null, 'data-step-id': s.id, onclick: () => go(s.id) },
          h('span', { class: 'n' }, done ? '\u2713' : String(i + 1)), h('span', { class: 'step-label' }, s.label), counts[s.id] ? h('span', { class: 'badge bad', title: `${counts[s.id]} to fix` }, String(counts[s.id])) : null);
      }),
      h('p', { class: 'note' }, 'Your work is saved in this browser as you go.'),
      toggle,
      startOver ? over : null,
      importFile ? bring : null,
    );
    toggle.textContent = showAll ? 'Show one step at a time' : 'Show everything on one page';
    toggle.setAttribute('aria-pressed', String(showAll));
    footer.hidden = showAll;
    back.hidden = !neighbour(current, -1, list);
    const after = neighbour(current, 1, list);
    next.hidden = !after;
    if (after) next.textContent = `Next: ${list.find((s) => s.id === after)?.label} \u2192`;
    drawChecklist(problems, counts, list);
    marks.apply(problems, { step: current, all: showAll });
    onStep?.(current, showAll);
  }
  /** @param {import('../problems.js').Problem[]} problems @param {Record<string, number>} counts @param {{id: string, label: string}[]} list */
  function drawChecklist(problems, counts, list) {
    const rows = list.filter((s) => s.id !== 'publish').map((s) =>
      h('li', { class: counts[s.id] ? 'bad' : 'ok' },
        h('span', { class: `tick ${counts[s.id] ? 'bad' : 'ok'}`, 'aria-hidden': 'true' }, counts[s.id] ? '!' : '\u2713'),
        h('span', {}, h('strong', {}, s.label), counts[s.id] ? ` needs ${counts[s.id]} fix${counts[s.id] === 1 ? '' : 'es'}: ` : ' is ready. ',
          ...problems.filter((p) => p.step === s.id).map((p) => h('span', { class: 'issue' }, `${p.message} `)),
          counts[s.id] ? h('button', { type: 'button', class: 'link', onclick: () => go(s.id) }, `Go to ${s.label}`) : null)));
    const total = problems.length;
    const card = (/** @type {string} */ title, /** @type {string} */ text, /** @type {any} */ button) => h('div', { class: 'share-card' }, h('div', { class: 't' }, h('b', {}, title), h('span', { class: 'muted' }, text)), button);
    const buttons = actions ? h('div', { class: 'actions' },
      card('Save in this browser', 'Keeps it in My apps on this device.', h('button', { type: 'button', class: 'primary', onclick: actions.save }, 'Save')),
      card('Export a file', 'One file you can keep, send, or import later.', h('button', { type: 'button', class: 'secondary', onclick: actions.exportApp }, 'Export')),
      actions.generate ? card('Create the app folder', `Writes apps/${state.get().config.id}/ on this computer, ready to deploy.`, h('button', { type: 'button', class: 'secondary', onclick: actions.generate }, 'Create the app folder')) : null) : null;
    checklist.replaceChildren(h('h2', {}, 'Ready to share?'),
      h('p', { class: total ? 'error-text' : 'sub' }, total ? `${total} thing${total === 1 ? '' : 's'} to fix before this app can be saved.` : 'Everything checks out.'),
      h('ul', { class: 'checklist-rows' }, rows), buttons);
  }
  state.subscribe((_s, kind) => {
    if (kind === 'load') current = 'idea';
    draw();
  });
  draw();
  /** The chip at the top: go to the first step with a problem, and put the cursor in its first problem. */
  function goToProblem() {
    const first = stepsFor(state.get().config).find((s) => problems.some((p) => p.step === s.id));
    if (!first) return;
    go(first.id);
    setTimeout(() => marks.showFirst(problems, first.id), 0);
  }
  return { go, goToProblem, setAll, get current() { return current; }, get all() { return showAll; } };
}
