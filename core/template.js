// @ts-check
// Path lookup and {{placeholder}} filling. Pure functions, no DOM.

const TOKEN = /\{\{\s*([^{}]+?)\s*\}\}/g;
const SINGLE = /^\{\{\s*([^{}]+?)\s*\}\}$/;

/**
 * Read a value by path, e.g. "weather[0].main". Own properties only.
 * @param {any} obj
 * @param {string} path
 * @returns {any}
 */
export function get(obj, path) {
  if (typeof path !== 'string' || path === '') return undefined;
  let cur = obj;
  for (const key of path.replace(/\[(\d+)\]/g, '.$1').split('.')) {
    if (key === '' || cur === null || typeof cur !== 'object' || !Object.hasOwn(cur, key)) return undefined;
    cur = cur[key];
  }
  return cur;
}

/** @param {any} v */
const text = (v) => (v === undefined || v === null ? '' : Array.isArray(v) ? v.join(' ') : String(v));

/**
 * Fill {{path}} placeholders from ctx. A template that is exactly one placeholder
 * keeps the value's type. Missing values become empty and extra spaces collapse.
 * @param {any} template
 * @param {any} ctx
 * @returns {any}
 */
export function fill(template, ctx) {
  if (typeof template !== 'string') return template;
  const single = SINGLE.exec(template);
  if (single) return get(ctx, single[1]) ?? '';
  if (!template.includes('{{')) return template;
  return template.replace(TOKEN, (_, path) => text(get(ctx, path))).replace(/\s+/g, ' ').trim();
}

/**
 * Fill every string inside arrays and plain objects.
 * @param {any} value
 * @param {any} ctx
 * @returns {any}
 */
export function fillDeep(value, ctx) {
  if (typeof value === 'string') return fill(value, ctx);
  if (Array.isArray(value)) return value.map((v) => fillDeep(v, ctx));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fillDeep(v, ctx)]));
  }
  return value;
}

/**
 * List the placeholder paths used in a string.
 * @param {string} template
 * @returns {string[]}
 */
export function tokens(template) {
  return [...template.matchAll(TOKEN)].map((m) => m[1]);
}
