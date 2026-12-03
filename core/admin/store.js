// @ts-check
// Library and draft over a localStorage-like object (injected, so tests need no browser).
import { checkApp } from './bundle.js';

const LIBRARY = 'semastruct.library';
const DRAFT = 'semastruct.draft';
const STASH = 'semastruct.stash';
const STORAGE_PROBLEM = 'Browser storage is full or blocked. Your work is kept on this page only. Export it to keep a copy.';

/**
 * @param {{getItem(k: string): string | null, setItem(k: string, v: string): void, removeItem(k: string): void}} storage
 * @param {{now?: () => string}} [opts]
 */
export function createStore(storage, { now = () => new Date().toISOString() } = {}) {
  /** @param {string} key */
  function read(key) {
    try {
      const value = JSON.parse(storage.getItem(key) ?? 'null');
      return value && typeof value === 'object' && !Array.isArray(value) ? value : undefined;
    } catch {
      return undefined; // missing, blocked, or corrupted: treat as empty
    }
  }

  /** @param {string} key @param {any} value @returns {{ok: true} | {ok: false, error: string}} */
  function write(key, value) {
    try {
      storage.setItem(key, JSON.stringify(value));
      return { ok: true };
    } catch {
      return { ok: false, error: STORAGE_PROBLEM };
    }
  }

  const library = () => read(LIBRARY) ?? {};
  /** @param {string} id */
  const has = (id) => Object.hasOwn(library(), id);

  return {
    /** @returns {{id: string, title: string, updatedAt: string}[]} newest first */
    list() {
      return Object.entries(library())
        .filter(([, rec]) => rec && typeof rec === 'object' && rec.config)
        .map(([id, rec]) => ({ id, title: String(rec.config.title ?? id), updatedAt: String(rec.updatedAt ?? '') }))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    /** @param {string} id */
    get(id) {
      return has(id) ? library()[id] : undefined;
    },
    /**
     * Save only a valid app.
     * @param {any} config
     * @param {any} [matrix]
     * @param {{providers?: Record<string, string[]>, replaces?: string}} [opts] `replaces`: the id this app was saved under before it was renamed; that entry goes in the same write
     */
    save(config, matrix, opts) {
      const issues = checkApp(config, matrix, opts);
      if (issues.length) return { ok: /** @type {const} */ (false), issues };
      const lib = library();
      // Keep ids as own keys even for names like "constructor".
      const next = Object.assign(Object.create(null), lib, { [config.id]: { config, ...(matrix === undefined ? {} : { matrix }), updatedAt: now() } });
      if (opts?.replaces && opts.replaces !== config.id) delete next[opts.replaces];
      return write(LIBRARY, next);
    },
    /** @param {string} id */
    remove(id) {
      if (!has(id)) return { ok: /** @type {const} */ (true) };
      const next = { ...library() };
      delete next[id];
      return write(LIBRARY, next);
    },
    getDraft() {
      return read(DRAFT);
    },
    /** @param {{config: any, matrix?: any, from?: string | null}} state */
    setDraft(state) {
      return write(DRAFT, state);
    },
    /** The one working copy that was set aside because something else replaced it. @returns {{config: any, matrix?: any, from: string | null, updatedAt: string} | undefined} */
    getStash() {
      const s = read(STASH);
      return s && typeof s.config === 'object' && s.config ? /** @type {any} */ (s) : undefined;
    },
    /** @param {{config: any, matrix?: any, from?: string | null}} state */
    setStash(state) {
      return write(STASH, { config: state.config, ...(state.matrix === undefined ? {} : { matrix: state.matrix }), from: state.from ?? null, updatedAt: now() });
    },
    clearStash() {
      try {
        storage.removeItem(STASH);
      } catch {
        /* nothing to clear */
      }
    },
    clearDraft() {
      try {
        storage.removeItem(DRAFT);
      } catch {
        /* nothing to clear */
      }
    },
  };
}
