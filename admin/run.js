// @ts-check
// Runner page: launch an app saved in this browser's localStorage, no folder needed.
import '../core/builtins.js';
import { mount } from '../core/boot.js';
import { h } from '../core/dom.js';
import { makeBundle } from './bundle.js';
import { download } from './download.js';
import { openSaved } from './runner.js';
import { createStore } from './store.js';

const banner = /** @type {HTMLElement} */ (document.getElementById('banner'));
const root = /** @type {HTMLElement} */ (document.getElementById('app'));

/** @param {string} message */
function problem(message) {
  root.replaceChildren(h('div', { class: 'status error', role: 'alert' }, h('p', {}, message), h('a', { href: './' }, 'Back to the admin')));
}

try {
  const providers = await (await fetch('/api/providers')).json();
  const id = new URLSearchParams(location.search).get('app');
  const found = openSaved(createStore(localStorage), id, providers);
  if (!found.ok) problem(found.message);
  else {
    const { config, matrix } = found;
    banner.replaceChildren(
      h('span', {}, 'Saved in this browser only. '),
      h('button', { type: 'button', class: 'link', onclick: () => {
        const made = makeBundle(config, matrix, { providers });
        if (made.ok) download(`${config.id}.app.json`, made.text);
      } }, 'Export a copy'),
      h('span', {}, ' · '),
      h('a', { href: './' }, 'Back to the admin'),
    );
    banner.hidden = false;
    document.title = config.title;
    mount(root, config, { configUrl: location.href, matrix, themeTarget: document.documentElement });
  }
} catch {
  // Storage can throw when blocked; the fetch can fail offline.
  problem('Could not open the saved app. Check that browser storage is allowed and the server is running.');
}
