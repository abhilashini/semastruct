// @ts-check
// The library panel. Each app is a tile: click it to open it. Run is on the tile; Duplicate and Delete are in its menu.
import { h } from '../../dom.js';

/** Close every open tile menu. Called on any click elsewhere, and on Escape. */
function closeMenus(/** @type {Element | null} */ except = null) {
  for (const menu of document.querySelectorAll('.tile-menu:not([hidden])')) {
    if (menu === except) continue;
    /** @type {any} */ (menu).hidden = true;
    menu.parentElement?.querySelector('.kebab')?.setAttribute('aria-expanded', 'false');
  }
}
document.addEventListener('click', (e) => { if (!(e.target instanceof Element && e.target.closest('.menu-wrap'))) closeMenus(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenus(); });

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
  /** One tile. `menu` is a list of [label, action, danger?]. */
  const tile = (/** @type {string} */ title, /** @type {string} */ id, /** @type {string} */ runHref, /** @type {() => void} */ open, /** @type {[string, () => void, boolean?][]} */ menu, current = false, hint = '') => {
    const items = menu.map(([label, action, danger]) => {
      const item = /** @type {HTMLButtonElement} */ (h('button', { type: 'button', role: 'menuitem', class: danger ? 'danger' : '' }, label));
      let armed = false;
      item.addEventListener('click', () => {
        if (!danger) return action();
        if (!armed) { // deleting asks once more, so a stray click cannot remove an app
          armed = true;
          item.textContent = 'Really delete?';
          setTimeout(() => { armed = false; item.textContent = label; }, 3000);
        } else action();
      });
      return item;
    });
    const menuBox = h('div', { class: 'tile-menu', role: 'menu', hidden: true }, items);
    const kebab = h('button', { type: 'button', class: 'mini kebab', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': `More actions for ${title}` }, '⋯');
    kebab.addEventListener('click', () => {
      const opening = /** @type {any} */ (menuBox).hidden;
      closeMenus(menuBox);
      /** @type {any} */ (menuBox).hidden = !opening;
      kebab.setAttribute('aria-expanded', String(opening));
    });
    return h(
      'li',
      { class: `app-row${current ? ' current' : ''}` },
      h('button', { type: 'button', class: 'app-main', 'aria-label': `Open ${title}${hint}`, onclick: open }, h('strong', {}, title), h('span', { class: 'muted' }, id)),
      h('div', { class: 'app-side' },
        h('a', { class: 'mini', href: runHref, target: '_blank', rel: 'noopener', 'aria-label': `Run ${title}` }, 'Run'),
        menu.length ? h('div', { class: 'menu-wrap' }, kebab, menuBox) : null),
    );
  };

  const savedTiles = saved.map((a) =>
    tile(a.title, a.id, `run.html?app=${encodeURIComponent(a.id)}`, () => onOpen(a.id), [['Duplicate', () => onDuplicate(a.id)], ['Delete', () => onDelete(a.id), true]], a.id === currentId),
  );
  const repoTiles = repo.map((a) => tile(a.title, a.id, `../../apps/${encodeURIComponent(a.id)}/`, () => onOpenRepo(a.id), [], false, ' as an editable copy'));

  return h(
    'section',
    { class: 'panel' },
    h('h2', {}, 'Saved in this browser'),
    savedTiles.length ? h('ul', { class: 'app-list' }, savedTiles) : h('p', { class: 'muted' }, 'Nothing saved yet. Build an app, then save it in the Share step.'),
    h('h2', {}, 'Built-in apps'),
    repoTiles.length ? h('ul', { class: 'app-list' }, repoTiles) : h('p', { class: 'muted' }, 'None found.'),
    repoTiles.length ? h('p', { class: 'hint' }, 'Click a built-in app to edit a copy of it. The original is never changed.') : null,
  );
}
