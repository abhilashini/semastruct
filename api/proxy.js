// @ts-check
// GET /api/proxy?provider=<id>&<params>  ->  { items, meta }
// Only registered providers are reachable, only their allowed params are forwarded,
// and keys are added server-side. Configs never carry URLs or keys.
import { createBudget, createCache, createLimiter } from './_lib/guard.js';
import { checkInputs } from './_lib/kit.js';
import { ProviderError } from './_lib/provider.js';
import { providers as defaultProviders } from './_providers/index.js';
/** @param {import('node:http').ServerResponse} res @param {number} status @param {any} body @param {boolean} [stale] true when this is an older answer, sent because the source could not be asked */
function send(res, status, body, stale = false) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json');
  if (stale) res.setHeader('x-semastruct-stale', '1');
  res.end(JSON.stringify(body));
}
/** @template T @param {Map<string, T>} map @param {string} id @param {() => T} make */
function lazy(map, id, make) {
  let value = map.get(id);
  if (!value) { value = make(); map.set(id, value); }
  return value;
}
/**
 * Build the handler. Dependencies are injectable so tests run offline.
 * Every source gets the same cache time and per-IP limit. A provider may set its own `limits` (see provider-types.js):
 * how long an answer is reused, how often one IP may ask per minute, and how many real requests this instance makes per day.
 * @param {{providers?: typeof defaultProviders, fetch?: typeof fetch, env?: any, limit?: number, ttlMs?: number, now?: () => number}} [deps]
 */
export function createProxy({ providers = defaultProviders, fetch: fetchFn = fetch, env = process.env, limit = 30, ttlMs = 5 * 60 * 1000, now = Date.now } = {}) {
  const limiter = createLimiter({ limit, windowMs: 60 * 1000, now });
  /** @type {Map<string, ReturnType<typeof createCache>>} */
  const caches = new Map();
  /** @type {Map<string, ReturnType<typeof createLimiter>>} */
  const ownLimiters = new Map();
  /** @type {Map<string, ReturnType<typeof createBudget>>} */
  const budgets = new Map();
  return async function handler(/** @type {any} */ req, /** @type {any} */ res) {
    if (req.method !== 'GET') return send(res, 405, { error: 'Use GET' });
    const url = new URL(req.url, 'http://localhost');
    const id = url.searchParams.get('provider') ?? '';
    const provider = Object.hasOwn(providers, id) ? providers[id] : undefined;
    if (!provider) return send(res, 400, { error: 'Unknown provider' });
    const ip = String(req.headers['x-forwarded-for'] ?? req.socket?.remoteAddress ?? 'unknown').split(',')[0].trim();
    if (!limiter.hit(ip)) return send(res, 429, { error: 'Too many requests, try again in a minute' });
    /** @type {{cacheMs?: number, perMinute?: number, perDay?: number}} */
    const limits = provider.limits ?? {};
    if (limits.perMinute !== undefined) {
      const perMinute = limits.perMinute;
      if (!lazy(ownLimiters, id, () => createLimiter({ limit: perMinute, windowMs: 60 * 1000, now })).hit(ip)) {
        return send(res, 429, { error: 'Too many requests for this source, try again in a minute' });
      }
    }
    /** @type {Record<string, string>} */
    const params = {};
    for (const name of provider.allowedInputs) {
      const value = url.searchParams.get(name);
      if (value !== null && value.length <= 200) params[name] = value;
    }
    // What was sent is checked against what the provider declared, so a provider never has to.
    /** @type {Record<string, string>} */
    let checked;
    try {
      checked = checkInputs(provider, params);
    } catch (err) {
      if (err instanceof ProviderError) return send(res, err.status, { error: err.message });
      throw err;
    }
    const cacheKey = `${id}?${new URLSearchParams(Object.entries(checked).sort())}`;
    const cache = lazy(caches, id, () => createCache({ ttlMs: limits.cacheMs ?? ttlMs, now }));
    const cached = cache.get(cacheKey);
    if (cached) return send(res, 200, cached);
    const older = cache.peek(cacheKey); // an expired answer, kept for when the source cannot be asked
    if (limits.perDay !== undefined) {
      const perDay = limits.perDay;
      if (!lazy(budgets, id, () => createBudget({ perDay, now })).spend()) {
        return older ? send(res, 200, older, true) : send(res, 429, { error: 'This source has reached its limit for today. Try again tomorrow.' });
      }
    }
    try {
      const result = await provider.run(checked, { env, fetch: fetchFn });
      cache.set(cacheKey, result);
      return send(res, 200, result);
    } catch (err) {
      if (older) return send(res, 200, older, true);
      if (err instanceof ProviderError) return send(res, err.status, { error: err.message });
      console.error('proxy error:', id, err instanceof Error ? err.message : err);
      return send(res, 502, { error: 'Upstream request failed' });
    }
  };
}
export default createProxy();
