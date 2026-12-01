// @ts-check
// A tiny store. A change is either 'text' (typing: only the preview and counts need to follow) or 'structure'
// (something was added, removed or picked: the tables and editors are redrawn). It mirrors core/admin/state.js,
// so a view written against this one works against the real state unchanged.
/** @template T @param {T} initial */
export function createStore(initial) {
  let state = initial;
  /** @type {Set<(s: T, kind: string) => void>} */
  const listeners = new Set();
  return {
    get: () => state,
    /** @param {T} next @param {'text' | 'structure'} [kind] */
    set(next, kind = 'structure') {
      state = next;
      for (const fn of listeners) fn(state, kind);
    },
    /** @param {(s: T, kind: string) => void} fn */
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
