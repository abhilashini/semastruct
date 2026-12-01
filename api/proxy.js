// @ts-check
// GET /api/proxy?provider=<id>&<params>  ->  { items, meta }
// Only registered providers are reachable, only their allowed params are forwarded,
// and keys are added server-side. Configs never carry URLs or keys.
import { createCache, createLimiter } from './_lib/guard.js';
import { checkInputs } from './_lib/kit.js';
import { ProviderError } from './_lib/provider.js';
import { providers as defaultProviders } from './_providers/index.js';

/** @param {import('node:http').ServerResponse} res @param {number} status @param {any} body */
function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(body));
}

/**
 * Build the handler. Dependencies are injectable so tests run offline.
 * @param {{providers?: typeof defaultProviders, fetch?: typeof fetch, env?: any, limit?: number, ttlMs?: number, now?: () => number}} [deps]
 */
export function createProxy({ providers = defaultProviders, fetch: fetchFn = fetch, env = process.env, limit = 30, ttlMs = 5 * 60 * 1000, now = Date.now } = {}) {
  const cache = createCache({ ttlMs, now });
  const limiter = createLimiter({ limit, windowMs: 60 * 1000, now });

  return async function handler(/** @type {any} */ req, /** @type {any} */ res) {
    if (req.method !== 'GET') return send(res, 405, { error: 'Use GET' });
    const url = new URL(req.url, 'http://localhost');
    const id = url.searchParams.get('provider') ?? '';
    const provider = Object.hasOwn(providers, id) ? providers[id] : undefined;
    if (!provider) return send(res, 400, { error: 'Unknown provider' });

    const ip = String(req.headers['x-forwarded-for'] ?? req.socket?.remoteAddress ?? 'unknown').split(',')[0].trim();
    if (!limiter.hit(ip)) return send(res, 429, { error: 'Too many requests, try again in a minute' });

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
    const cached = cache.get(cacheKey);
    if (cached) return send(res, 200, cached);

    try {
      const result = await provider.run(checked, { env, fetch: fetchFn });
      cache.set(cacheKey, result);
      return send(res, 200, result);
    } catch (err) {
      if (err instanceof ProviderError) return send(res, err.status, { error: err.message });
      console.error('proxy error:', id, err instanceof Error ? err.message : err);
      return send(res, 502, { error: 'Upstream request failed' });
    }
  };
}

export default createProxy();
