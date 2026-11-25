// @ts-check
// One registry per extension kind: 'question', 'layout', 'operator'.
// Built-ins use the same register() call that app extensions use.

/** @type {Map<string, Map<string, any>>} */
const store = new Map();

/**
 * @param {string} kind
 * @param {string} name
 * @param {any} impl
 */
export function register(kind, name, impl) {
  if (!store.has(kind)) store.set(kind, new Map());
  /** @type {Map<string, any>} */ (store.get(kind)).set(name, impl);
}

/** @param {string} kind @param {string} name */
export const get = (kind, name) => store.get(kind)?.get(name);

/** @param {string} kind @param {string} name */
export const has = (kind, name) => store.get(kind)?.has(name) ?? false;

/** @param {string} kind */
export const names = (kind) => [...(store.get(kind)?.keys() ?? [])];
