// @ts-check
// The page inside the admin's preview window. It is the same kind of page an app is: the admin sends it a config and it mounts it,
// on the page itself, so the preview looks and behaves as the app will (including how it fits a phone). Only this window's own
// origin and its parent may talk to it.
import '../builtins.js';
import { mount } from '../boot.js';
import { h } from '../dom.js';
const root = /** @type {HTMLElement} */ (document.getElementById('app'));
/** @param {any} message */
const tell = (message) => parent.postMessage(message, location.origin);
addEventListener('message', (e) => {
  if (e.origin !== location.origin || e.source !== parent || !e.data || typeof e.data !== 'object') return;
  const m = e.data;
  if (m.type === 'mount' && m.config && typeof m.config === 'object') {
    try {
      mount(root, m.config, {
        configUrl: location.href,
        matrix: m.matrix,
        sample: m.sample,
        submitLabel: typeof m.submitLabel === 'string' ? m.submitLabel : undefined,
        themeTarget: document.documentElement,
        live: m.live ? { initial: m.live.initial, onAnswers: (/** @type {any} */ answers) => tell({ type: 'answers', answers }) } : undefined,
      });
    } catch (err) {
      root.replaceChildren(h('p', { class: 'status error', role: 'alert' }, `The preview could not start: ${err instanceof Error ? err.message : 'unknown error'}`));
    }
  } else if (m.type === 'message') root.replaceChildren(h('p', { class: 'status' }, String(m.text ?? '')));
  else if (m.type === 'scroll') (m.to === 'results' ? document.querySelector('.results') : document.body)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
});
tell({ type: 'ready' });
