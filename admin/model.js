// @ts-check
// Pure, immutable edits to a config object. The admin UI calls these and never mutates state.

const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);
const ID = /^[a-z][a-z0-9_]*$/;

/** A small valid starting point: one text question, a YouTube search, a grid of results. */
export function blankConfig() {
  return {
    id: 'my-app',
    title: 'My app',
    description: '',
    questions: [{ id: 'topic', type: 'text', label: 'What are you looking for?', required: true }],
    data_source: { type: 'api', provider: 'youtube', params: { q: '{{topic}}', maxResults: 6 } },
    results: {
      layout: 'grid',
      fields: {
        title: 'snippet.title',
        subtitle: 'snippet.channelTitle',
        image: 'snippet.thumbnails.medium.url',
        link: 'https://www.youtube.com/watch?v={{id.videoId}}',
      },
    },
  };
}

/**
 * Set or remove a value by path, returning a new object. `undefined` and '' remove object keys.
 * @param {any} obj
 * @param {(string|number)[]} path
 * @param {any} value
 * @returns {any}
 */
export function setIn(obj, path, value) {
  if (path.length === 0) return value;
  const [key, ...rest] = path;
  if (FORBIDDEN.has(String(key))) throw new Error(`Refusing to set "${key}"`);
  const copy = Array.isArray(obj) ? [...obj] : { ...(obj ?? {}) };
  const next = setIn(/** @type {any} */ (copy)[key], rest, value);
  if (!Array.isArray(copy) && (next === undefined || next === '') && rest.length === 0) delete (/** @type {any} */ (copy)[key]);
  else /** @type {any} */ (copy)[key] = next;
  return copy;
}

/** An id that is not used by another question, built from `base`. */
export function uniqueId(/** @type {any} */ config, base = 'q') {
  const used = new Set((config.questions ?? []).map((/** @type {any} */ q) => q.id));
  let stem = String(base).toLowerCase().replace(/[^a-z0-9_]/g, '_');
  if (!/^[a-z]/.test(stem)) stem = `q${stem}`;
  if (!used.has(stem)) return stem;
  for (let i = 2; ; i++) if (!used.has(`${stem}${i}`)) return `${stem}${i}`;
}

/** Append a question. Its id (or type, if it has none) becomes a unique id. */
export function addQuestion(/** @type {any} */ config, /** @type {any} */ question) {
  const q = structuredClone(question);
  q.id = uniqueId(config, q.id ?? q.type);
  return { ...config, questions: [...config.questions, q] };
}

export function removeQuestion(/** @type {any} */ config, /** @type {number} */ index) {
  return { ...config, questions: config.questions.filter((/** @type {any} */ _, /** @type {number} */ i) => i !== index) };
}

export function moveQuestion(/** @type {any} */ config, /** @type {number} */ from, /** @type {number} */ to) {
  const n = config.questions.length;
  if (from === to || from < 0 || to < 0 || from >= n || to >= n) return config;
  const list = [...config.questions];
  list.splice(to, 0, ...list.splice(from, 1));
  return { ...config, questions: list };
}

/** Merge `patch` into a question. Keys set to `undefined` or '' are removed. */
export function updateQuestion(/** @type {any} */ config, /** @type {number} */ index, /** @type {Record<string, any>} */ patch) {
  const merged = { ...config.questions[index], ...patch };
  for (const [k, v] of Object.entries(merged)) if (v === undefined || v === '') delete merged[k];
  return { ...config, questions: config.questions.map((/** @type {any} */ q, /** @type {number} */ i) => (i === index ? merged : q)) };
}

/** @param {any} value */
function renameTokens(value, /** @type {string} */ from, /** @type {string} */ to) {
  if (typeof value === 'string') return value.replace(new RegExp(`\\{\\{\\s*${from}\\s*\\}\\}`, 'g'), `{{${to}}}`);
  if (Array.isArray(value)) return value.map((v) => renameTokens(v, from, to));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, renameTokens(v, from, to)]));
  return value;
}

/**
 * Change a question's id. When the new id is well formed and free, `{{old}}` placeholders in the
 * params and filter values follow it. Otherwise only the id changes and the validator reports it.
 */
export function renameQuestion(/** @type {any} */ config, /** @type {number} */ index, /** @type {string} */ newId) {
  const old = config.questions[index].id;
  let next = updateQuestion(config, index, { id: newId });
  const clean = ID.test(newId) && newId !== old && !config.questions.some((/** @type {any} */ q) => q.id === newId);
  if (!clean) return next;
  const ds = next.data_source;
  if (ds?.params) next = { ...next, data_source: { ...ds, params: renameTokens(ds.params, old, newId) } };
  if (next.transform?.filter) {
    next = { ...next, transform: { ...next.transform, filter: next.transform.filter.map((/** @type {any} */ r) => ({ ...r, value: renameTokens(r.value, old, newId) })) } };
  }
  return next;
}

/** Switch to an API provider. Params the new provider does not allow are dropped. */
export function setProvider(/** @type {any} */ config, /** @type {string} */ provider, /** @type {string[]} */ allowedParams) {
  const old = config.data_source?.type === 'api' ? config.data_source.params ?? {} : {};
  const params = Object.fromEntries(Object.entries(old).filter(([k]) => allowedParams.includes(k)));
  return { ...config, data_source: { type: 'api', provider, params } };
}

/** Switch to a local matrix file. */
export function useMatrix(/** @type {any} */ config, file = 'matrix.json') {
  return { ...config, data_source: { type: 'local_matrix', file } };
}

/**
 * A copy with a free id and a "(copy)" title.
 * @param {any} config
 * @param {Iterable<string>} takenIds ids already used in the library or the repo
 */
export function duplicateConfig(config, takenIds) {
  const taken = new Set(takenIds);
  const base = `${config.id}-copy`;
  let id = base;
  for (let i = 2; taken.has(id); i++) id = `${base}-${i}`;
  return { ...structuredClone(config), id, title: `${config.title} (copy)` };
}
