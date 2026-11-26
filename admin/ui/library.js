// @ts-check
// The library panel: apps saved in this browser, plus the apps that ship in the repo.
import { h } from '../../core/dom.js';

/**
 * @param {{
 *   saved: {id: string, title: string, updatedAt: string}[],
 *   repo: {id: string, title: string}[],
 *   currentId: string | null,
 *   onOpen: (id: string) => void, onOpenRepo: (id: string) => void,
 *   onDuplicate: (id: string) => void, onDelete: (id: string) => void,
 * }} o
 */
export function renderLibrary({ saved, repo, currentId, onOpen, onOpenRepo, onDuplicate, onDelete }) {
  const row = (/** @type {string} */ title, /** @type {string} */ sub, /** @type {any[]} */ actions, current = false) =>
    h('li', { class: `app-row${current ? ' current' : ''}` }, h('div', { class: 'app-name' }, h('strong', {}, title), h('span', { class: 'muted' }, sub)), h('div', { class: 'app-actions' }, actions));
  const btn = (/** @type {string} */ text, /** @type {() => void} */ fn, /** @type {string} */ label) =>
    h('button', { type: 'button', class: 'mini', onclick: fn, 'aria-label': label }, text);

  const savedRows = saved.map((a) => {
    const del = /** @type {HTMLButtonElement} */ (h('button', { type: 'button', class: 'mini danger', 'aria-label': `Delete ${a.title}` }, 'Delete'));
    let armed = false;
    del.addEventListener('click', () => {
      if (!armed) {
        armed = true;
        del.textContent = 'Really delete?';
        setTimeout(() => { armed = false; del.textContent = 'Delete'; }, 3000);
      } else onDelete(a.id);
    });
    return row(a.title, a.id, [
      btn('Open', () => onOpen(a.id), `Open ${a.title}`),
      h('a', { class: 'mini', href: `run.html?app=${encodeURIComponent(a.id)}`, target: '_blank', rel: 'noopener' }, 'Run'),
      btn('Duplicate', () => onDuplicate(a.id), `Duplicate ${a.title}`),
      del,
    ], a.id === currentId);
  });

  return h(
    'section',
    { class: 'panel' },
    h('h2', {}, 'Saved in this browser'),
    savedRows.length ? h('ul', { class: 'app-list' }, savedRows) : h('p', { class: 'muted' }, 'Nothing saved yet. Build an app and press Save.'),
    h('h2', {}, 'Built-in apps'),
    repo.length
      ? h('ul', { class: 'app-list' }, repo.map((a) => row(a.title, a.id, [btn('Open copy', () => onOpenRepo(a.id), `Open a copy of ${a.title}`), h('a', { class: 'mini', href: `../apps/${encodeURIComponent(a.id)}/`, target: '_blank', rel: 'noopener' }, 'Run')])))
      : h('p', { class: 'muted' }, 'None found.'),
  );
}
