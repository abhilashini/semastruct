// @ts-check
// Small in-memory cache, rate limiter and daily budget. State is per server instance, which is
// fine for a demo: on Vercel it resets when an instance recycles, and each instance counts for itself.

/**
 * An answer is fresh for `ttlMs`. After that `get` finds nothing, but `peek` still returns it, so a server that cannot ask
 * the source again (a spent daily budget, or the source failing) can show the last answer. The oldest entry goes at `max`.
 * @param {{ttlMs: number, max?: number, now?: () => number}} opts
 */
export function createCache({ ttlMs, max = 200, now = Date.now }) {
  /** @type {Map<string, {at: number, value: any}>} */
  const store = new Map();
  return {
    /** The answer, if it is still fresh. @param {string} key */
    get(key) {
      const hit = store.get(key);
      return hit && now() - hit.at <= ttlMs ? hit.value : undefined;
    },
    /** The newest answer for a key, however old. @param {string} key */
    peek(key) {
      return store.get(key)?.value;
    },
    /** @param {string} key @param {any} value */
    set(key, value) {
      store.delete(key);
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
/**
 * How many times a source may really be asked per UTC day, by this server instance. spend() says whether one more is allowed.
 * @param {{perDay: number, now?: () => number}} opts
 */
export function createBudget({ perDay, now = Date.now }) {
  let day = -1;
  let spent = 0;
  return {
    spend() {
      const today = Math.floor(now() / 86400000);
      if (today !== day) { day = today; spent = 0; }
      if (spent >= perDay) return false;
      spent += 1;
      return true;
    },
  };
}
