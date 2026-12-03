// @ts-check
// Problems, shown where they are. A part of the editor says what it is with data-path (such as $.questions[0].label); this finds the part each
// problem belongs to, outlines it and says what is wrong right under it. Nothing is outlined before the author has been there: a part is marked once it
// has been edited, or when the author arrives at its step while the step has problems (from the rail, Next, the chip, or "Show me").
import { h } from '../../dom.js';
import { targetFor } from '../problems.js';
/** @typedef {import('../problems.js').Problem} Problem */
const escapeAttr = (/** @type {string} */ path) => path.replace(/["\\]/g, '\\$&');
/** @param {{editor: HTMLElement}} o */
export function createMarks({ editor }) {
  /** The parts the author has changed. @type {Set<string>} */
  const touched = new Set();
  /** The step the author arrived at while it had problems. @type {string | null} */
  let armed = null;
  const panel = h('section', { class: 'step-problems', role: 'region', 'aria-label': 'Things to fix in this step', hidden: true });
  editor.prepend(panel);
  /** Edits mark the part, and every part around it, as visited. */
  const visit = (/** @type {Event} */ e) => {
    for (let el = e.target instanceof Element ? e.target.closest('[data-path]') : null; el; el = el.parentElement?.closest('[data-path]') ?? null) touched.add(/** @type {HTMLElement} */ (el).dataset.path ?? '');
  };
  editor.addEventListener('input', visit, true); // before the box's own handler, so the mark is up to date for this very change
  editor.addEventListener('change', visit, true);
  /** Problems in the order their parts sit on the page, so the first one is the one nearest the top. Ones with no part come last. @param {Problem[]} list @param {Set<string>} marked */
  const inPageOrder = (list, marked) => {
    const part = (/** @type {Problem} */ p) => { const t = targetFor(p.path, marked); return t ? partOf(t) : null; };
    return [...list].sort((a, b) => { const x = part(a), y = part(b); if (x === y) return 0; if (!x) return 1; if (!y) return -1; return x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1; });
  };
  /** @param {string} path @returns {HTMLElement | null} */
  const partOf = (path) => editor.querySelector(`[data-path="${escapeAttr(path)}"]`);
  /** Bring a part into view and put the cursor in it. @param {string} path */
  function show(path) {
    const part = partOf(path);
    if (!part) return;
    part.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const control = part.matches('input, select, textarea, button') ? part : part.querySelector('input:not([type=hidden]), select, textarea, button');
    /** @type {HTMLElement | null} */ (control)?.focus({ preventScroll: true });
  }
  /**
   * Draw the marks for the problems there are now.
   * @param {Problem[]} problems @param {{step: string, all: boolean}} where the step on show, and whether every step is
   */
  function apply(problems, { step, all }) {
    for (const old of editor.querySelectorAll('.problem')) old.remove();
    for (const el of editor.querySelectorAll('.has-problem')) el.classList.remove('has-problem');
    const marked = new Set([...editor.querySelectorAll('[data-path]')].map((el) => /** @type {HTMLElement} */ (el).dataset.path ?? ''));
    const lines = [];
    for (const p of inPageOrder(problems, marked)) {
      const target = targetFor(p.path, marked);
      // Edited: the problem's own part, or the part it is shown on, or a part around that one (editing inside a question card counts for the card).
      const at = target ? partOf(target) : null;
      const around = [];
      for (let el = at; el; el = el.parentElement?.closest('[data-path]') ?? null) around.push(/** @type {HTMLElement} */ (el).dataset.path ?? '');
      const seen = touched.has(p.path) || around.some((t) => touched.has(t));
      const revealed = seen || armed === p.step;
      if (!revealed) continue;
      // A setting is named the way the author sees it ("Search text"), not by the name the source gives it ("q").
      const named = target ? partOf(target)?.querySelector('.setting-name')?.textContent : null;
      if (p.step === step || all) lines.push({ ...p, target, message: named ? p.message.replace(/^(Choose who fills in )"[^"]+"/, `$1"${named}"`) : p.message });
      const part = target ? partOf(target) : null;
      if (!part) continue;
      part.classList.add('has-problem');
      // A setting row already says it needs someone to fill it in, right under its buttons, so it is only outlined.
      if (!part.matches('.row-card') || !part.querySelector('.flag:not([hidden])')) part.append(h('p', { class: 'problem', role: 'alert' }, p.message));
    }
    // The list at the top of the step: the same words, each with a way to the part.
    const here = all ? [] : lines.filter((l) => l.step === step);
    panel.replaceChildren(...(here.length ? [
      h('b', {}, here.length === 1 ? '1 thing to fix in this step' : `${here.length} things to fix in this step`),
      h('ul', {}, here.map((l) => h('li', {}, h('span', {}, l.message), l.target ? h('button', { type: 'button', class: 'link', onclick: () => { armed = step; show(/** @type {string} */ (l.target)); } }, 'Show me') : null))),
    ] : []));
    panel.hidden = here.length === 0;
  }
  return {
    apply,
    show,
    /** Arrive at a step: from now until the author leaves, its problems are shown. @param {string | null} step */
    arm(step) { armed = step; },
    /** The first problem of a step, shown. @param {Problem[]} problems @param {string} step */
    showFirst(problems, step) {
      const marked = new Set([...editor.querySelectorAll('[data-path]')].map((el) => /** @type {HTMLElement} */ (el).dataset.path ?? ''));
      for (const p of inPageOrder(problems.filter((x) => x.step === step), marked)) {
        const target = targetFor(p.path, marked);
        if (target) return void show(target);
      }
    },
  };
}
