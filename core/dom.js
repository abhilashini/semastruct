// @ts-check
// Tiny element builder. Strings become text nodes, so nothing here can inject HTML.

/**
 * @param {string} tag
 * @param {Record<string, any>} [attrs] `class`, `on<event>` handlers, and plain attributes
 * @param {...any} children strings, nodes, or arrays of them (null and false are skipped)
 * @returns {HTMLElement}
 */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  el.append(...children.flat().filter((c) => c !== undefined && c !== null && c !== false));
  return el;
}
