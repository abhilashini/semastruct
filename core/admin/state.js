// @ts-check
// One place that holds the working copy: { config, matrix, from }.
// `kind` tells listeners what changed so they only redraw what they must:
//   'text'      a value was typed (do not rebuild inputs, the cursor would jump)
//   'structure' something was added, removed, or moved (rebuild the affected section)
//   'load'      a different app was opened (rebuild everything, and go back to the first step)
//   'replace'   the whole config was swapped in place, as when JSON is pasted (rebuild everything, stay on the step)

/** @typedef {{config: any, matrix?: any, from: string | null}} AppState */
/** @typedef {'text' | 'structure' | 'load' | 'replace'} ChangeKind */

/** @param {AppState} initial */
export function createState(initial) {
  let current = initial;
  /** @type {Set<(state: AppState, kind: ChangeKind) => void>} */
  const listeners = new Set();
  return {
    get: () => current,
    /** @param {AppState} next @param {ChangeKind} [kind] */
    set(next, kind = 'structure') {
      current = next;
      for (const fn of [...listeners]) fn(current, kind);
    },
    /** @param {(s: AppState) => AppState} fn @param {ChangeKind} [kind] */
    update(fn, kind = 'structure') {
      this.set(fn(current), kind);
    },
    /** @param {(state: AppState, kind: ChangeKind) => void} fn */
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
