// @ts-check
// Small in-memory cache and rate limiter. State is per server instance, which is
// fine for a demo: on Vercel it resets when an instance recycles.

/**
 * @param {{ttlMs: number, max?: number, now?: () => number}} opts
 */
export function createCache({ ttlMs, max = 200, now = Date.now }) {
  /** @type {Map<string, {at: number, value: any}>} */
  const store = new Map();
  return {
    /** @param {string} key */
    get(key) {
      const hit = store.get(key);
      if (!hit) return undefined;
      if (now() - hit.at > ttlMs) {
        store.delete(key);
        return undefined;
      }
      return hit.value;
    },
    /** @param {string} key @param {any} value */
    set(key, value) {
      if (store.size >= max) store.delete(/** @type {string} */ (store.keys().next().value));
      store.set(key, { at: now(), value });
    },
  };
}

/**
 * Fixed-window limiter. hit() returns false once a key exceeds `limit` in the window.
 * @param {{limit: number, windowMs: number, max?: number, now?: () => number}} opts
 */
export function createLimiter({ limit, windowMs, max = 5000, now = Date.now }) {
  /** @type {Map<string, {start: number, count: number}>} */
  const hits = new Map();
  return {
    /** @param {string} key */
    hit(key) {
      const t = now();
      const entry = hits.get(key);
      if (!entry || t - entry.start >= windowMs) {
        if (hits.size >= max) hits.clear();
        hits.set(key, { start: t, count: 1 });
        return true;
      }
      entry.count += 1;
      return entry.count <= limit;
    },
  };
}
