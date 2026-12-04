// @ts-check
// My apps. The apps you saved in this browser, and the examples that ship with the project, as cards. Click one to open it.
// Run is on the card; Duplicate and Delete are in its menu. An example may have a picture; without one the card shows the same quiet pattern as the home page.
import { h } from '../../dom.js';
import { safeImage } from '../../manifest.js';
import { tileLook } from '../../tile.js';
/** Close every open card menu. Called on any click elsewhere, and on Escape. */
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
 *   repo: {id: string, title: string, description?: string, image?: string}[],
 *   currentId: string | null,
 *   onOpen: (id: string) => void, onOpenRepo: (id: string) => void,
 *   onDuplicate: (id: string) => void, onDelete: (id: string) => void,
 *   onDeleteRepo?: (id: string) => void,
 *   stash?: {config: any} | undefined, onOpenStash?: () => void, onDropStash?: () => void,
 * }} o
 */
export function renderLibrary({ saved, repo, currentId, onOpen, onOpenRepo, onDuplicate, onDelete, onDeleteRepo, stash, onOpenStash, onDropStash }) {
  const projectIds = repo.map((a) => a.id);
  /** The attributes core/tile.css draws a pattern from, the same as on the home page. @param {string} id */
  const look = (id) => { const { pattern, tint } = tileLook(id, projectIds); return { 'data-pat': pattern, 'data-tint': tint }; };
  /** One card. `menu` is a list of [label, action, danger?]. */
  const card = (/** @type {{title: string, id: string, note?: string, tag: string, image?: string}} */ app, /** @type {string} */ runHref, /** @type {() => void} */ open, /** @type {[string, () => void, boolean?][]} */ menu, current = false, hint = '') => {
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
    const kebab = h('button', { type: 'button', class: 'mini kebab', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': `More actions for ${app.title}` }, '\u22ef');
    kebab.addEventListener('click', () => {
      const opening = /** @type {any} */ (menuBox).hidden;
      closeMenus(menuBox);
      /** @type {any} */ (menuBox).hidden = !opening;
      kebab.setAttribute('aria-expanded', String(opening));
    });
    const picture = safeImage(app.image);
    return h('li', { class: `app-row${current ? ' current' : ''}` },
      h('button', { type: 'button', class: 'app-main', 'aria-label': `Open ${app.title}${hint}`, onclick: open },
        h('span', { class: 'art', 'aria-hidden': 'true', ...(picture ? {} : look(app.id)) }, picture ? h('img', { src: picture, alt: '', loading: 'lazy' }) : null),
        h('span', { class: 'tag' }, app.tag), h('strong', {}, app.title), h('span', { class: 'muted' }, app.note ?? app.id)),
      h('div', { class: 'app-side' },
        runHref ? h('a', { class: 'mini', href: runHref, target: '_blank', rel: 'noopener', 'aria-label': `Run ${app.title}` }, 'Run') : null,
        menu.length ? h('div', { class: 'menu-wrap' }, kebab, menuBox) : null),
    );
  };
  // Work that something else replaced (a new app, an import) waits here, one copy, until it is opened or removed.
  const stashCard = stash && onOpenStash ? [card({ title: String(stash.config.title ?? 'Untitled'), id: 'unsaved', tag: 'Unsaved work', note: 'Set aside before you started something else' }, '', onOpenStash, [['Remove', () => onDropStash?.(), true]])] : [];
  const savedCards = stashCard.concat(saved.map((a) =>
    card({ title: a.title, id: a.id, tag: 'Saved here', note: a.id }, `run.html?app=${encodeURIComponent(a.id)}`, () => onOpen(a.id), [['Duplicate', () => onDuplicate(a.id)], ['Delete', () => onDelete(a.id), true]], a.id === currentId),
  ));
  const repoCards = repo.map((a) => card({ title: a.title, id: a.id, tag: 'Example', note: a.description || a.id, image: a.image }, `../../apps/${encodeURIComponent(a.id)}/`, () => onOpenRepo(a.id), onDeleteRepo ? [['Delete from the project', () => onDeleteRepo(a.id), true]] : [], false, ' as an editable copy'));
  return h('div', { class: 'library' },
    h('h2', {}, 'Saved in this browser'),
    h('p', { class: 'sub' }, 'Apps you save show up here. They stay on this device.'),
    savedCards.length ? h('ul', { class: 'app-list cards' }, savedCards)
      : h('div', { class: 'empty' }, h('div', {}, h('h3', {}, 'Nothing saved yet'), h('p', { class: 'muted' }, 'Build an app, then save it in the Share step. It will wait for you here.'))),
    h('h2', {}, 'Start from an example'),
    h('p', { class: 'sub' }, 'Opening one makes your own copy. The original is never changed.'),
    repoCards.length ? h('ul', { class: 'app-list cards' }, repoCards) : h('p', { class: 'muted' }, 'None found.'),
  );
}
