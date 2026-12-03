// @ts-check
// Live validation and the preview. After each edit (debounced) the app is validated; a valid app is sent to the preview window
// (an iframe running preview.html, which mounts it the way a deployed app is mounted), an invalid one shows a short message instead.
import { decodeAnswers, encodeAnswers } from '../../answers.js';
import { checkApp } from '../bundle.js';
import { appKey } from '../live.js';
import { sampleResults } from '../sample-results.js';
/** How wide a desktop window is, and how tall; the preview shows it scaled down to fit. */
export const DESKTOP = { width: 1180, ratio: 0.66 };
/**
 * @param {{
 *   state: ReturnType<typeof import('../state.js').createState>,
 *   providers: Record<string, string[]>,
 *   frame: HTMLIFrameElement, wrap: HTMLElement, validityEl: HTMLElement, noteEl?: HTMLElement,
 *   info?: Record<string, {quota?: string, sample?: {items?: any[]}}>, delay?: number,
 * }} o
 */
export function createPreview({ state, providers, frame, wrap, validityEl, noteEl, info = {}, delay = 250 }) {
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  let mountedKey = '';
  // The window may have finished loading before the admin got here, so ask it instead of waiting to be told.
  let ready = frame.contentDocument?.readyState === 'complete' && frame.contentDocument.location.pathname.endsWith('preview.html');
  let device = 'desktop';
  /** What to send once the window has loaded. @type {any} */
  let waiting = null;
  /** The visitor's last answers, so editing a reply does not reset them. @type {Record<string, any>} */
  let lastAnswers = {};
  /** @param {any} message */
  const send = (message) => { if (!ready) waiting = message; else frame.contentWindow?.postMessage(message, location.origin); };
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.source !== frame.contentWindow || !e.data || typeof e.data !== 'object') return;
    if (e.data.type === 'ready') { ready = true; if (waiting) { const m = waiting; waiting = null; send(m); } }
    else if (e.data.type === 'answers' && e.data.answers && typeof e.data.answers === 'object') lastAnswers = e.data.answers;
  });
  /** @param {{path: string, message: string}[]} issues */
  function showIssues(issues) {
    validityEl.hidden = false;
    validityEl.textContent = issues.length ? `${issues.length} thing${issues.length === 1 ? '' : 's'} to fix` : '\u2713 All good';
    validityEl.className = `chip ${issues.length ? 'bad' : 'ok'}`;
    if (issues.length) { validityEl.setAttribute('tabindex', '0'); validityEl.setAttribute('role', 'button'); validityEl.title = 'Go to the first thing to fix'; }
    else { validityEl.removeAttribute('tabindex'); validityEl.setAttribute('role', 'status'); validityEl.removeAttribute('title'); }
  }
  /** Be upfront: preview searches are real. Say which service and what it costs. @param {any} config */
  function showNote(config) {
    if (!noteEl) return;
    const source = config?.data_source;
    if (source?.type !== 'api') { noteEl.hidden = true; return; }
    const quota = info[source.provider]?.quota ?? 'Each search calls the real API and may use quota.';
    noteEl.textContent = `Results below are saved samples. "Run live" makes a real search. ${quota}`;
    noteEl.hidden = false;
  }
  function run() {
    const { config, matrix } = state.get();
    showNote(config);
    const issues = checkApp(config, matrix, { providers });
    showIssues(issues);
    // Missing sentence words are still counted, but the app can be shown: a question's own text stands in for them. Seeing that is how the author learns what to write.
    const blocking = issues.filter((i) => !/^\$\.questions\[\d+\]\.phrase$/.test(i.path));
    if (blocking.length) {
      mountedKey = '';
      send({ type: 'message', text: 'Fix the problems to see the preview. They are marked in the steps, and the red chip at the top takes you to the first one.' });
      return;
    }
    const key = appKey(config, matrix);
    if (key === mountedKey) return; // nothing that matters changed, so keep the visitor's answers
    mountedKey = key;
    const isMatrix = config.data_source?.type === 'local_matrix';
    send({
      type: 'mount', config: structuredClone(config), matrix: matrix === undefined ? undefined : structuredClone(matrix),
      sample: sampleResults(config, matrix, info) ?? undefined,
      submitLabel: config.data_source?.type === 'api' ? 'Run live' : undefined,
      live: isMatrix ? { initial: decodeAnswers(`#${encodeAnswers(lastAnswers)}`, config.questions ?? []) } : undefined,
    });
  }
  /** Size the window: a phone at its own width, a desktop as a 1180px page scaled to fit and capped in height, so it reads as a window. */
  function fit() {
    const scaler = /** @type {HTMLElement} */ (wrap.firstElementChild);
    const availW = wrap.clientWidth - 40, availH = wrap.clientHeight - 40;
    if (availW <= 0 || availH <= 0) return;
    if (device === 'phone') {
      const w = Math.min(390, availW), h = Math.min(780, availH);
      scaler.style.cssText = `width:${w}px;height:${h}px`;
      frame.style.cssText = `width:${w}px;height:${h}px`;
      return;
    }
    const k = Math.min(1, availW / DESKTOP.width);
    const h = Math.min(availH, Math.round(DESKTOP.width * k * DESKTOP.ratio));
    scaler.style.cssText = `width:${Math.round(DESKTOP.width * k)}px;height:${h}px`;
    frame.style.cssText = `width:${DESKTOP.width}px;height:${Math.round(h / k)}px;transform:scale(${k});transform-origin:0 0`;
  }
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => fit()).observe(wrap);
  state.subscribe(() => {
    clearTimeout(timer);
    timer = setTimeout(run, delay);
  });
  return {
    run, showIssues, fit,
    /** @param {'desktop' | 'phone'} next */
    setDevice(next) { device = next; wrap.classList.toggle('phone', next === 'phone'); fit(); },
    /** @param {'top' | 'results'} to */
    scrollTo(to) { send({ type: 'scroll', to }); },
  };
}
