// @ts-check
// Front door: list the apps from apps/index.json as cards, and say if a provider key is missing.
// An app with a picture shows it; one without shows a tile with its first letters, so no card is left blank.
import { h } from './dom.js';
import { loadApps } from './manifest.js';
import { monogram, tintOf } from './monogram.js';
const list = /** @type {HTMLElement} */ (document.getElementById('apps'));
const status = /** @type {HTMLElement} */ (document.getElementById('status'));
const apps = await loadApps(fetch.bind(window));
list.replaceChildren(
  ...(apps.length
    ? apps.map((a) => h('li', {},
      h('a', { href: `apps/${encodeURIComponent(a.id)}/` },
        h('span', { class: 'art', 'aria-hidden': 'true' }, a.image ? h('img', { src: a.image, alt: '', loading: 'lazy' }) : h('span', { class: 'mono', 'data-tint': tintOf(a.id) }, monogram(a.title))),
        h('span', { class: 'body' }, h('strong', {}, a.title), a.description ? h('span', { class: 'muted' }, a.description) : null))))
    : [h('li', { class: 'muted' }, 'No apps yet. Build one in the admin.')]),
);
// Setup check: which provider keys does the server see (names and true/false only)?
try {
  const { keys } = await (await fetch('/api/health')).json();
  const missing = Object.keys(keys).filter((k) => !keys[k]);
  status.textContent = missing.length ? `Missing keys: ${missing.join(', ')}` : '';
} catch {
  status.textContent = 'API unreachable';
}
