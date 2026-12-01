// @ts-check
// The steps around the editor: a nav with problem counts, Back/Next, a Publish checklist, and "Show all".
// It only hides and shows the section slots; it never changes the config.
import { h } from '../../dom.js';
import { checkApp } from '../bundle.js';
import { neighbour, problemsByStep, STEP_OF_SECTION, stepsFor, stepOfPath } from '../steps.js';
const KEY = 'semastruct.steps';
/**
 * @param {{editor: HTMLElement, state: ReturnType<typeof import('../state.js').createState>, providers: any, storage: Pick<Storage, 'getItem' | 'setItem'>, jsonEl: HTMLElement, actions?: {save: () => void, exportApp: () => void, generate?: () => void}}} o
 */
export function createStepper({ editor, state, providers, storage, jsonEl, actions }) {
  let showAll = storage.getItem(KEY) === 'all';
  let current = 'idea';
  for (const slot of editor.querySelectorAll('.section-slot')) {
    const step = STEP_OF_SECTION[/** @type {HTMLElement} */ (slot).dataset.section ?? ''];
    if (step) /** @type {HTMLElement} */ (slot).dataset.step = step;
  }
  jsonEl.dataset.step = 'publish';
  const checklist = h('section', { class: 'panel step-panel checklist', 'data-step': 'publish', 'data-section': 'publish' });
  jsonEl.before(checklist);
  const nav = h('nav', { class: 'stepper', 'aria-label': 'Steps' });
  const toggle = h('button', { type: 'button', class: 'mini', onclick: () => setAll(!showAll) });
  const back = h('button', { type: 'button', class: 'secondary', onclick: () => go(neighbour(current, -1, stepsFor(state.get().config))) }, 'Back');
  const next = h('button', { type: 'button', class: 'primary', onclick: () => go(neighbour(current, 1, stepsFor(state.get().config))) }, 'Next');
  const footer = h('div', { class: 'step-footer' }, back, next);
  const lead = h('p', { class: 'hint step-hint' });
  editor.prepend(h('div', { class: 'stepbar' }, nav, lead));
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
    draw();
    editor.scrollTo?.({ top: 0 });
  }
  function draw() {
    const { config, matrix } = state.get();
    const list = stepsFor(config);
    if (!list.some((s) => s.id === current)) current = list[0].id;
    const issues = checkApp(config, matrix, { providers });
    const counts = problemsByStep(issues);
    for (const el of editor.querySelectorAll('[data-step]')) /** @type {HTMLElement} */ (el).hidden = !showAll && /** @type {HTMLElement} */ (el).dataset.step !== current;
    nav.replaceChildren(
      ...list.map((s, i) =>
        h('button', { type: 'button', class: 'step', 'aria-current': s.id === current && !showAll ? 'step' : null, 'data-step-id': s.id, onclick: () => go(s.id) },
          h('span', { class: 'step-n' }, String(i + 1)), s.label, counts[s.id] ? h('span', { class: 'badge bad', title: `${counts[s.id]} to fix` }, String(counts[s.id])) : null)),
      toggle,
    );
    toggle.textContent = showAll ? 'Show one step' : 'Show all';
    toggle.setAttribute('aria-pressed', String(showAll));
    lead.textContent = showAll ? '' : (list.find((s) => s.id === current)?.hint ?? '');
    footer.hidden = showAll;
    back.disabled = !neighbour(current, -1, list);
    next.hidden = !neighbour(current, 1, list);
    drawChecklist(issues, counts, list);
  }
  /** @param {{path: string, message: string}[]} issues @param {Record<string, number>} counts @param {{id: string, label: string}[]} list */
  function drawChecklist(issues, counts, list) {
    const rows = list.filter((s) => s.id !== 'publish').map((s) =>
      h('li', { class: counts[s.id] ? 'bad' : 'ok' },
        h('strong', {}, s.label), counts[s.id] ? ` needs ${counts[s.id]} fix${counts[s.id] === 1 ? '' : 'es'}: ` : ' is ready. ',
        ...issues.filter((i) => stepOfPath(i.path) === s.id).map((i) => h('span', { class: 'issue' }, `${i.message} `)),
        counts[s.id] ? h('button', { type: 'button', class: 'mini', onclick: () => go(s.id) }, `Go to ${s.label}`) : null));
    const total = issues.length;
    const buttons = actions ? h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'primary', onclick: actions.save }, 'Save'),
      h('button', { type: 'button', class: 'secondary', onclick: actions.exportApp }, 'Export'),
      actions.generate ? h('button', { type: 'button', class: 'secondary', onclick: actions.generate, title: 'Write apps/<id>/ on this machine' }, 'Create the app folder') : null) : null;
    checklist.replaceChildren(h('h2', {}, 'Ready to share?'),
      h('p', { class: total ? 'error-text' : 'sub' }, total ? `${total} thing${total === 1 ? '' : 's'} to fix before this app can be saved.` : 'Everything checks out.'),
      h('ul', { class: 'checklist-rows' }, rows), buttons,
      h('p', { class: 'hint' }, `Saving keeps it in this browser. Creating the app folder writes apps/${state.get().config.id}/. Exporting gives you one file.`));
  }
  state.subscribe((_s, kind) => {
    if (kind === 'load') current = 'idea';
    draw();
  });
  draw();
  return { go, setAll, get current() { return current; } };
}
