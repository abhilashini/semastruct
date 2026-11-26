// @ts-check
// Fill a kit's described API call with values, so the admin can show the request an app will make.
// DOM-free. The same function is used by the tests that check a kit tells the truth about its calls.
//
// A template value may hold {{param}}, {{key}} (the API key, never its value), or {{prev.x}} (something the
// previous call returned). {{param|key}} and {{param|value}} split "a=b". A query entry that needs a param
// with no value and no default is left out, as the provider leaves it out.

const PLACEHOLDER = /\{\{\s*([A-Za-z_][\w.]*)(?:\|(key|value))?\s*\}\}/g;

/** The names a template refers to. @param {string} template @returns {string[]} */
export function placeholders(template) {
  return [...String(template).matchAll(PLACEHOLDER)].map((m) => m[1]);
}

/**
 * @typedef {{label: string, method: string, url: string, query?: Record<string, string>, form?: Record<string, string>, note?: string}} KitCall
 * @typedef {{label: string, method: string, url: string, query: Record<string, string>, form: Record<string, string>, note?: string, omitted: string[]}} RenderedCall
 */

/**
 * @param {KitCall} call
 * @param {Record<string, any>} [values] param values, by param name
 * @param {{defaults?: Record<string, any>, key?: string, prev?: Record<string, any>}} [opts]
 * @returns {RenderedCall}
 */
export function renderCall(call, values = {}, { defaults = {}, key = '‹key›', prev = {} } = {}) {
  /** @type {Set<string>} */
  const omitted = new Set();

  /** @param {string} template @returns {string | null} null when a param has no value */
  function fill(template) {
    let missing = false;
    const text = String(template).replace(PLACEHOLDER, (_, name, filter) => {
      if (name === 'key') return key;
      if (name.startsWith('prev.')) return String(prev[name.slice(5)] ?? `‹${name.slice(5)} from the previous call›`);
      let value = values[name] ?? defaults[name];
      if (value === undefined || value === null || value === '') {
        omitted.add(name);
        missing = true;
        return '';
      }
      value = String(value);
      if (filter) {
        const at = value.indexOf('=');
        if (at < 0) {
          omitted.add(name);
          missing = true;
          return '';
        }
        value = filter === 'key' ? value.slice(0, at) : value.slice(at + 1);
      }
      return value;
    });
    return missing ? null : text;
  }

  /** @param {Record<string, string> | undefined} entries */
  function fillAll(entries = {}) {
    /** @type {Record<string, string>} */
    const out = {};
    for (const [name, template] of Object.entries(entries)) {
      const text = fill(template);
      if (text !== null) out[name] = text;
    }
    return out;
  }

  return {
    label: call.label,
    method: call.method,
    url: call.url,
    query: fillAll(call.query),
    form: fillAll(call.form),
    note: call.note,
    omitted: [...omitted],
  };
}

/** One readable line for display: `GET https://host/path?a=b&c=d`. @param {RenderedCall} call */
export function callLine(call) {
  const query = Object.entries(call.query).map(([k, v]) => `${k}=${v}`).join('&');
  return `${call.method} ${call.url}${query ? `?${query}` : ''}`;
}
