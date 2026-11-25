// @ts-check
// Helpers shared by providers. Error messages here may reach the browser, so they
// never include upstream URLs or keys.

export class ProviderError extends Error {
  /** @param {number} status HTTP status to return to the client @param {string} message */
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * Read an env var or fail with a clear server error.
 * @param {Record<string, string | undefined>} env
 * @param {string} name
 */
export function needKey(env, name) {
  const value = env[name];
  if (!value) throw new ProviderError(500, `Server is missing ${name}`);
  return value;
}

/**
 * Fetch JSON with a timeout. `label` names the upstream in errors.
 * @param {typeof fetch} fetchFn
 * @param {string} label
 * @param {string} url
 * @param {RequestInit} [init]
 * @param {number} [timeoutMs]
 */
export async function getJson(fetchFn, label, url, init = {}, timeoutMs = 15000) {
  let res;
  try {
    res = await fetchFn(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    throw new ProviderError(504, `${label} did not respond`);
  }
  if (!res.ok) {
    const busy = res.status === 403 || res.status === 429;
    throw new ProviderError(busy ? 503 : 502, `${label} request failed${busy ? ' (quota or access)' : ''}`);
  }
  return res.json();
}

/**
 * Parse an integer param, clamped to a range.
 * @param {string | undefined} raw
 * @param {{min: number, max: number, fallback: number}} o
 */
export function intParam(raw, { min, max, fallback }) {
  const n = Number.parseInt(raw ?? '', 10);
  return Number.isNaN(n) ? fallback : Math.min(max, Math.max(min, n));
}

export const USER_AGENT = 'semastruct-hackathon/0.1 (github.com/abhilashini/semastruct)';
