// @ts-check
// Browser entry. boot() loads a config; mount() renders one (the admin preview calls mount directly).
import './builtins.js';
import { h } from './dom.js';
import { get, register } from './registry.js';
import { runApp } from './run.js';
import { applyTheme } from './themes.js';
import { validateConfig } from './validate.js';

/** @param {string} url */
async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
  return res.json();
}

/** @param {HTMLElement} root @param {string} message @param {string[]} [details] */
function showProblem(root, message, details = []) {
  root.replaceChildren(
    h('div', { class: 'status error', role: 'alert' }, h('strong', {}, message), details.length ? h('ul', {}, details.map((d) => h('li', {}, d))) : null),
  );
}

/**
 * @param {HTMLElement} root
 * @param {{config: string, extend?: () => Promise<{default?: (core: {register: typeof register}) => void}>}} opts
 */
export async function boot(root, { config: configPath, extend }) {
  root.replaceChildren(h('p', { class: 'status' }, 'Loading…'));
  try {
    const configUrl = new URL(configPath, location.href).href;
    const [config, providers] = await Promise.all([getJson(configUrl), getJson('/api/providers')]);
    if (extend) (await extend()).default?.({ register });
    const issues = validateConfig(config, { providers });
    if (issues.length) return showProblem(root, 'This app has a configuration problem.', issues.map((i) => `${i.path}: ${i.message}`));
    mount(root, config, { configUrl, themeTarget: document.documentElement });
  } catch (err) {
    showProblem(root, err instanceof Error ? err.message : 'Something went wrong.');
  }
}

/**
 * @param {HTMLElement} root
 * @param {any} config a validated config
 * @param {{configUrl?: string, matrix?: any, themeTarget?: HTMLElement, sample?: {items: any[], note: string}, submitLabel?: string}} [opts]
 *   `matrix` replaces the matrix file. `themeTarget` is where the theme attributes go
 *   (the whole page for a standalone app; the root itself for a preview). `sample` shows labelled example
 *   results before anything is searched (the admin preview). `submitLabel` renames the button.
 */
export function mount(root, config, { configUrl = location.href, matrix, themeTarget = root, sample, submitLabel = 'Show results' } = {}) {
  applyTheme(themeTarget, config.theme);
  const controls = config.questions.map((/** @type {any} */ q) => ({ q, ui: get('question', q.type).render(q) }));
  const layout = get('layout', config.results.layout);
  const results = h('section', { class: 'results', 'aria-live': 'polite' });
  const submit = /** @type {HTMLButtonElement} */ (h('button', { type: 'submit', class: 'primary' }, submitLabel));
  // flow "one": show one question at a time, with a bar, Back and Next. The last step shows the submit button.
  const stepwise = config.theme?.flow === 'one' && controls.length > 1;
  const last = controls.length - 1;
  let step = 0;
  const bar = h('div', { class: 'flow-bar', 'aria-hidden': 'true' }, controls.map(() => h('i')));
  const back = h('button', { type: 'button', class: 'secondary', onclick: () => show(step - 1, true) }, 'Back');
  const next = h('button', { type: 'button', class: 'primary', onclick: () => advance() }, 'Next');
  /** @param {number} i @param {boolean} [focus] */
  function show(i, focus = false) {
    step = i;
    controls.forEach((/** @type {any} */ c, /** @type {number} */ k) => {
      c.ui.el.hidden = k !== i;
      /** @type {any} */ (bar.children[k]).classList.toggle('on', k <= i);
    });
    /** @type {any} */ (back).hidden = i === 0;
    /** @type {any} */ (next).hidden = i === last;
    /** @type {any} */ (submit).hidden = i !== last;
    if (focus) controls[i].ui.focus();
  }
  /** Move on when this question is answered, or say what is missing. */
  function advance() {
    const { q, ui } = controls[step];
    const value = ui.read();
    const empty = value === '' || (Array.isArray(value) && value.length === 0);
    ui.setError(q.required && empty ? 'Please answer this question.' : '');
    if (q.required && empty) return ui.focus();
    show(step + 1, true);
  }
  const form = h('form', { class: 'form', novalidate: true },
    stepwise ? [bar, ...controls.map((/** @type {any} */ c) => c.ui.el), h('div', { class: 'flow-actions' }, back, next, submit)] : [...controls.map((/** @type {any} */ c) => c.ui.el), submit]);
  if (stepwise) show(0);
  let latest = 0;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (stepwise && step < last) return advance(); // Enter in a text box means Next
    /** @type {Record<string, any>} */
    const answers = {};
    let firstMissing = null;
    for (const { q, ui } of controls) {
      const value = ui.read();
      const empty = value === '' || (Array.isArray(value) && value.length === 0);
      ui.setError(q.required && empty ? 'Please answer this question.' : '');
      if (q.required && empty && !firstMissing) firstMissing = ui;
      answers[q.id] = value;
    }
    if (firstMissing) return firstMissing.focus();

    const mine = ++latest;
    submit.disabled = true;
    results.setAttribute('aria-busy', 'true');
    results.replaceChildren(h('p', { class: 'status' }, 'Searching…'));
    try {
      const items = await runApp(config, answers, { configUrl, matrix });
      if (mine !== latest) return;
      results.replaceChildren(items.length ? layout.render(items, config.results.fields) : h('p', { class: 'status' }, 'No results. Try different answers.'));
    } catch (err) {
      if (mine !== latest) return;
      results.replaceChildren(h('p', { class: 'status error', role: 'alert' }, err instanceof Error ? err.message : 'Something went wrong.'));
    } finally {
      if (mine === latest) {
        submit.disabled = false;
        results.removeAttribute('aria-busy');
      }
    }
  });

  if (sample) {
    results.replaceChildren(
      h('div', { class: 'sample' }, h('p', { class: 'sample-note' }, sample.note), sample.items.length ? layout.render(sample.items, config.results.fields) : null),
    );
  }

  root.replaceChildren(h('header', {}, h('h1', {}, config.title), config.description ? h('p', { class: 'lead' }, config.description) : null), form, results);
}
