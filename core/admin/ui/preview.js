// @ts-check
// Live validation and the preview. After each edit (debounced) the app is validated; a valid app
// is mounted with the real core, an invalid one shows its problems instead.
import { h } from '../../dom.js';
import { decodeAnswers, encodeAnswers } from '../../answers.js';
import { mount } from '../../boot.js';
import { checkApp } from '../bundle.js';
import { appKey, describeIssues } from '../live.js';
import { sampleResults } from '../sample-results.js';

/**
 * @param {{
 *   state: ReturnType<typeof import('../state.js').createState>,
 *   providers: Record<string, string[]>,
 *   previewRoot: HTMLElement, validityEl: HTMLElement, issuesEl: HTMLElement, noteEl?: HTMLElement,
 *   info?: Record<string, {quota?: string, sample?: {items?: any[]}}>, delay?: number,
 * }} o
 */
export function createPreview({ state, providers, previewRoot, validityEl, issuesEl, noteEl, info = {}, delay = 250 }) {
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  let mountedKey = '';
  /** The visitor's last answers, so editing a reply does not reset them. @type {Record<string, any>} */
  let lastAnswers = {};

  /** @param {{path: string, message: string}[]} issues */
  function showIssues(issues) {
    const view = describeIssues(issues);
    validityEl.textContent = view.valid ? '✔ Valid' : view.label;
    validityEl.className = `validity ${view.valid ? 'ok' : 'bad'}`;
    issuesEl.replaceChildren(
      ...view.shown.map((i) => h('li', {}, h('code', {}, i.path), ` ${i.message}`)),
      ...(view.more ? [h('li', {}, `…and ${view.more} more`)] : []),
    );
    issuesEl.hidden = view.valid;
  }

  /** Be upfront: preview searches are real. Say which service and what it costs. @param {any} config */
  function showNote(config) {
    if (!noteEl) return;
    const source = config?.data_source;
    if (source?.type !== 'api') {
      noteEl.hidden = true;
      return;
    }
    const quota = info[source.provider]?.quota ?? 'Each search calls the real API and may use quota.';
    noteEl.textContent = `Results below are saved samples. "Run live" makes a real search. ${quota}`;
    noteEl.hidden = false;
  }

  function run() {
    const { config, matrix } = state.get();
    showNote(config);
    const issues = checkApp(config, matrix, { providers });
    showIssues(issues);
    if (issues.length) {
      mountedKey = '';
      previewRoot.removeAttribute('data-accent');
      previewRoot.removeAttribute('data-mode');
      previewRoot.replaceChildren(h('p', { class: 'status' }, 'Fix the problems above to see the preview.'));
      return;
    }
    const key = appKey(config, matrix);
    if (key === mountedKey) return; // nothing that matters changed, so keep the visitor's answers
    mountedKey = key;
    try {
      mount(previewRoot, structuredClone(config), {
        configUrl: location.href,
        matrix: matrix === undefined ? undefined : structuredClone(matrix),
        sample: sampleResults(config, matrix, info) ?? undefined,
        submitLabel: config.data_source?.type === 'api' ? 'Run live' : undefined,
        live: config.data_source?.type === 'local_matrix' ? { initial: decodeAnswers(`#${encodeAnswers(lastAnswers)}`, config.questions ?? []), onAnswers: (a) => { lastAnswers = a; } } : undefined,
      });
    } catch (err) {
      previewRoot.replaceChildren(h('p', { class: 'status error', role: 'alert' }, `The preview could not start: ${err instanceof Error ? err.message : 'unknown error'}`));
    }
  }

  state.subscribe(() => {
    clearTimeout(timer);
    timer = setTimeout(run, delay);
  });

  return { run, showIssues };
}
