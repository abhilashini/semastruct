// @ts-check
// Browser entry. boot() loads a config; mount() renders one (the admin preview calls mount directly).
import './builtins.js';
import { h } from './dom.js';
import { decodeAnswers, decodeSeed, describeAnswers, encodeAnswers } from './answers.js';
import { safeUrl } from './fields.js';
import { get, register } from './registry.js';
import { icon } from './icons.js';
import { runApp } from './run.js';
import { sortNote } from './sort-note.js';
import { applyCompact } from './compact.js';
import { buildSentence } from './sentence.js';
import { DEFAULT_LOOK, DOODLES, applyTheme } from './themes.js';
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
    mount(root, config, { configUrl, themeTarget: document.documentElement, share: true, source: providers[config.data_source?.provider]?.attribution });
  } catch (err) {
    showProblem(root, err instanceof Error ? err.message : 'Something went wrong.');
  }
}

/**
 * @param {HTMLElement} root
 * @param {any} config a validated config
 * @param {{source?: {text: string, url: string}, configUrl?: string, matrix?: any, themeTarget?: HTMLElement, sample?: {items: any[], note: string}, submitLabel?: string, live?: {initial?: Record<string, any>, onAnswers?: (answers: Record<string, any>) => void}}} [opts]
 *   `source` is who the data comes from, shown under the results. `matrix` replaces the matrix file. `themeTarget` is where the theme attributes go
 *   (the whole page for a standalone app; the root itself for a preview). `sample` shows labelled example
 *   results before anything is searched (the admin preview). `submitLabel` renames the button. `live` (the admin preview of a
 *   matrix app) shows results as soon as every required question is answered, starts from `initial`, and reports answers.
 */
export function mount(root, config, { source, configUrl = location.href, matrix, themeTarget = root, sample, submitLabel = 'Show results', share = false, live } = {}) {
  applyTheme(themeTarget, config.theme);
  const look = { ...DEFAULT_LOOK, ...(config.theme ?? {}) };
  const controls = config.questions.map((/** @type {any} */ q) => ({ q, ui: get('question', q.type).render(q) }));
  const layout = get('layout', config.results.layout);
  /** How the results are ordered, when they are, and how a layout should take that. @param {any[]} items */
  const ordering = (items) => {
    const note = sortNote(config, items);
    if (!note) return { lines: [], context: {} };
    const timeline = config.results.layout === 'timeline' && !note.byTime;
    return { lines: [h('p', { class: 'sort-note' }, icon('sort'), `${note.text}${timeline ? ' The dates are not in date order.' : ''}`)], context: { ranked: timeline } };
  };
  /** Who the data comes from, as a link, or nothing for an app with no outside source. */
  const sourceNote = () => (source && safeUrl(source.url) ? [h('p', { class: 'source-note' }, h('a', { href: safeUrl(source.url), target: '_blank', rel: 'noopener noreferrer' }, source.text))] : []);
  const results = h('section', { class: 'results', 'aria-live': 'polite' });
  const submit = /** @type {HTMLButtonElement} */ (h('button', { type: 'submit', class: 'primary' }, submitLabel));
  const matrixApp = config.data_source?.type === 'local_matrix';
  // A matrix app has no search to wait for, so with the results beside the questions they follow the answers.
  const sideResults = look.layout === 'beside' || look.layout === 'duotone';
  const liveMode = live ?? (sideResults && matrixApp ? {} : undefined);
  const answersNow = () => Object.fromEntries(controls.map(({ q, ui }) => [q.id, ui.read()]));
  const isEmpty = (/** @type {any} */ v) => v === '' || (Array.isArray(v) && v.length === 0);

  // structure "stepper": one question fills the page. A count, a bar, what you chose so far, then the question.
  const stepwise = look.structure === 'stepper' && controls.length > 1;
  const last = controls.length - 1;
  let step = 0;
  const count = h('span', { 'aria-live': 'polite' });
  const backLink = h('button', { type: 'button', class: 'link', onclick: () => show(step - 1, true) }, '\u2190 back');
  const bar = h('div', { class: 'bit', 'aria-hidden': 'true' }, h('i'));
  const trail = h('div', { class: 'trail' });
  const hint = h('p', { class: 'step-hint' });
  const skip = h('button', { type: 'button', class: 'link', onclick: () => show(step + 1, true) }, 'Skip');
  const next = h('button', { type: 'button', class: 'primary', onclick: () => advance() }, 'Next');
  /** @param {number} i @param {boolean} [focus] */
  function show(i, focus = false) {
    step = i;
    controls.forEach((/** @type {any} */ c, /** @type {number} */ k) => { c.ui.el.hidden = k !== i; });
    count.textContent = `${i + 1} / ${controls.length}`;
    /** @type {any} */ (bar.firstChild).style.width = `${(i / controls.length) * 100}%`;
    /** @type {any} */ (backLink).hidden = i === 0;
    const q = controls[i].q;
    hint.textContent = q.type === 'single' ? `Press 1\u2013${Math.min(q.options.length, 9)} to choose` : '';
    /** @type {any} */ (skip).hidden = Boolean(q.required) || i === last;
    /** @type {any} */ (next).hidden = i === last;
    /** @type {any} */ (submit).hidden = i !== last;
    const said = describeAnswers(config.questions.slice(0, i), answersNow());
    trail.replaceChildren(...said.map((a) => h('button', { type: 'button', 'aria-label': `${a.question} ${a.text}. Change this answer`, onclick: () => show(config.questions.findIndex((/** @type {any} */ x) => x.id === a.id), true) }, a.text)));
    if (focus) controls[i].ui.focus();
  }
  /** Move on when this question is answered, or say what is missing. */
  function advance() {
    const { q, ui } = controls[step];
    const value = ui.read();
    ui.setError(q.required && isEmpty(value) ? 'Please answer this question.' : '');
    if (q.required && isEmpty(value)) return ui.focus();
    show(step + 1, true);
  }
  // A click or a tap on a choice moves on by itself. The arrow keys only move the selection, so they never skip ahead.
  let byKey = false;
  const sentence = look.structure === 'sentence' ? buildSentence(controls, { onChange: () => form.dispatchEvent(new Event('change', { bubbles: true })) }) : null;
  if (look.structure === 'compact') applyCompact(controls);
  const form = h('form', { class: 'form', novalidate: true },
    stepwise ? [h('div', { class: 'step-top' }, count, backLink), bar, trail, ...controls.map((/** @type {any} */ c) => c.ui.el), hint, h('div', { class: 'step-actions' }, skip, next, submit)]
      : sentence ? [sentence.el, sentence.error, ...sentence.rest, h('div', { hidden: true }, controls.map((/** @type {any} */ c) => c.ui.el).filter((/** @type {any} */ el) => !sentence.rest.includes(el))), submit]
        : [...controls.map((/** @type {any} */ c) => c.ui.el), submit]);
  if (stepwise) {
    show(0);
    form.addEventListener('keydown', (e) => {
      byKey = true;
      if (e.target instanceof HTMLInputElement && e.target.type === 'text') return;
      const n = Number(e.key);
      const { q, ui } = controls[step];
      if (q.type === 'single' && n >= 1 && n <= Math.min(q.options.length, 9) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const at = step;
        /** @type {HTMLInputElement | undefined} */ (ui.el.querySelectorAll('input[type="radio"]')[n - 1])?.click();
        if (at < last) setTimeout(() => { if (step === at) show(at + 1, true); }, 220);
      }
    });
    form.addEventListener('pointerdown', () => { byKey = false; });
    form.addEventListener('change', (e) => {
      const input = e.target;
      if (byKey || !(input instanceof HTMLInputElement) || input.type !== 'radio' || step >= last) return;
      const at = step;
      setTimeout(() => { if (step === at) show(at + 1, true); }, 220);
    });
  }
  let latest = 0;
  const usesSeed = matrixApp;
  /** @type {string | null} */
  let pendingSeed = null;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (stepwise && step < last) return advance(); // Enter in a text box means Next
    /** @type {Record<string, any>} */
    const answers = {};
    let firstMissing = null;
    for (const { q, ui } of controls) {
      const value = ui.read();
      ui.setError(q.required && isEmpty(value) ? 'Please answer this question.' : '');
      if (q.required && isEmpty(value) && !firstMissing) firstMissing = ui;
      answers[q.id] = value;
    }
    if (firstMissing) return firstMissing.focus();
    const mine = ++latest;
    submit.disabled = true;
    results.setAttribute('aria-busy', 'true');
    results.replaceChildren(h('p', { class: 'status' }, 'Searching\u2026'));
    try {
      // A matrix chooses between wordings by a seed. A new search gets a new one; a link brings back the one it was made with.
      const seed = pendingSeed ?? String(Math.floor(Math.random() * 1e9));
      pendingSeed = null;
      const items = await runApp(config, answers, { configUrl, matrix, seed });
      if (mine !== latest) return;
      results.replaceChildren(
        chosenBar(answers, seed),
        ...(items.length ? ((order) => [...order.lines, layout.render(items, config.results.fields, order.context), ...sourceNote()])(ordering(items)) : [h('p', { class: 'status' }, 'No results. Try different answers.')]),
      );
      if (share) history.replaceState(null, '', `#${encodeAnswers(answers, usesSeed ? seed : undefined)}`);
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
  /** Move to a question, so a visitor can change one answer. @param {number} i */
  function goTo(i) {
    if (stepwise) show(i, true);
    else if (sentence && !sentence.rest.includes(controls[i].ui.el)) {
      sentence.el.scrollIntoView?.({ block: 'center' });
      controls[i].ui.focus();
    } else {
      controls[i].ui.el.scrollIntoView?.({ block: 'center' });
      controls[i].ui.focus();
    }
  }
  /** "What you chose": each answer as a button that jumps back to its question, plus a Copy link button. @param {Record<string, any>} answers */
  function chosenBar(answers, seed) {
    const said = describeAnswers(config.questions, answers);
    if (!said.length) return h('span', {});
    const chips = said.map((a) => h('button', { type: 'button', class: 'pick', 'aria-label': `${a.question} ${a.text}. Change this answer`, onclick: () => goTo(config.questions.findIndex((/** @type {any} */ q) => q.id === a.id)) }, a.text));
    const copy = share ? h('button', { type: 'button', class: 'link', onclick: () => copyLink(copy, answers, seed) }, 'Copy a link to these results') : null;
    return h('div', { class: 'chosen' }, h('span', { class: 'muted' }, 'What you chose:'), chips, copy);
  }
  /** @param {HTMLElement} button @param {Record<string, any>} answers */
  async function copyLink(button, answers, seed) {
    const url = `${location.origin}${location.pathname}${location.search}#${encodeAnswers(answers, usesSeed ? seed : undefined)}`;
    try {
      await navigator.clipboard.writeText(url);
      button.textContent = 'Link copied';
    } catch {
      const box = /** @type {HTMLInputElement} */ (h('input', { type: 'text', readonly: true, value: url, 'aria-label': 'Link to these results' }));
      button.replaceWith(box);
      box.select();
    }
  }
  // Before anything is searched, the results pane beside the questions shows the cover drawing, or a few quiet rows.
  const coverUrl = (/** @type {string} */ name) => new URL(`./covers/${name}.svg`, import.meta.url).href;
  const emptyState = () => (DOODLES.includes(look.cover)
    ? h('div', { class: 'empty-art' }, h('img', { src: coverUrl(look.cover), alt: '' }), h('p', {}, 'Answer the questions and your results show up here.'))
    : h('div', { class: 'skeleton', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')));
  if (sample) {
    results.replaceChildren(
      h('div', { class: 'sample' }, h('p', { class: 'sample-note' }, sample.note), ...(sample.items.length ? ((order) => [...order.lines, layout.render(sample.items, config.results.fields, order.context)])(ordering(sample.items)) : [])),
    );
  } else if (sideResults) results.replaceChildren(emptyState());

  // ---------- the page: a layout around the header, the questions and the results ----------
  const header = h('header', {}, h('h1', {}, h('span', { class: 'hl' }, config.title)), config.description ? h('p', { class: 'lead' }, config.description) : null);
  const heading = () => h('h2', { class: 'rh' }, h('span', { class: 'hl' }, 'Your results'));
  /** The picture beside the questions: a pattern drawn in CSS, a drawing from core/covers/, or the app's quote. */
  function coverPanel() {
    const art = look.cover;
    if (art === 'quote') {
      const q = config.quote ?? { text: config.description || config.title };
      return h('div', { class: 'cover', 'data-art': 'quote' }, h('div', { class: 'quote' },
        h('div', { class: 'qm', 'aria-hidden': 'true' }, '\u201c'), h('p', {}, q.text), h('div', { class: 'qm', 'aria-hidden': 'true' }, '\u201d'), q.by ? h('b', {}, q.by) : null, q.role ? h('span', {}, q.role) : null));
    }
    return h('div', { class: 'cover', 'data-art': art, 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'), DOODLES.includes(art) ? h('img', { class: 'doodle', src: coverUrl(art), alt: '' }) : null);
  }
  /** @type {any[]} */
  let page;
  if (look.layout === 'beside') page = [h('div', { class: 'l-beside' }, h('div', { class: 'col' }, header, form), h('aside', { class: 'aside', 'aria-label': 'Results' }, heading(), results))];
  else if (look.layout === 'cover-left' || look.layout === 'cover-right') page = [h('div', { class: `l-frame ${look.layout === 'cover-right' ? 'right' : 'left'}` }, coverPanel(), h('div', { class: 'pane' }, header, form, results))];
  else if (look.layout === 'duotone') page = [h('div', { class: 'l-duo' }, h('div', { class: 'duo-form' }, header, form), h('div', { class: 'duo-res' }, heading(), results))];
  else page = [header, form, results];
  root.classList.add('app');
  root.replaceChildren(...page);
  // The backdrop sits behind the whole page: on the page itself for an app, inside the root for a preview.
  const backdrop = h('div', { class: 'backdrop', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'));
  if (themeTarget === document.documentElement) {
    for (const old of document.body.querySelectorAll(':scope > .backdrop')) old.remove();
    document.body.prepend(backdrop);
  } else root.prepend(backdrop);
  if (liveMode) {
    const ready = () => controls.every(({ q, ui }) => !q.required || !isEmpty(ui.read()));
    for (const { q, ui } of controls) if (liveMode.initial && Object.hasOwn(liveMode.initial, q.id)) ui.write?.(liveMode.initial[q.id]);
    if (!stepwise) submit.hidden = true; // results follow the answers, so there is nothing to press
    const update = () => { if (!stepwise && ready()) form.requestSubmit(); };
    form.addEventListener('change', () => { liveMode.onAnswers?.(answersNow()); update(); });
    update();
  }
  if (share) {
    // A link carries answers. Put them in the form and search, as if the visitor had answered.
    const saved = decodeAnswers(location.hash, config.questions);
    pendingSeed = decodeSeed(location.hash) ?? null;
    if (Object.keys(saved).length) {
      for (const { q, ui } of controls) if (Object.hasOwn(saved, q.id)) ui.write?.(saved[q.id]);
      if (stepwise) show(last);
      form.requestSubmit();
    }
  }
}
