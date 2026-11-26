// @ts-check
// Rules for the raw-JSON editors. DOM-free so they can be tested. The goal: a typo never wipes the
// form, and a config the form cannot draw is refused with a reason instead of crashing it.
import { setIn } from './model.js';

/** @param {any} v */
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * @param {string} text
 * @returns {{ok: true, value: any} | {ok: false, message: string}}
 */
export function parseJson(text) {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (err) {
    return { ok: false, message: /** @type {Error} */ (err).message };
  }
}

/**
 * Can the form draw this config? (Validity is a separate question: the validator reports that.)
 * @param {any} config
 * @returns {string | null} the reason it cannot, or null
 */
export function notDrawable(config) {
  if (!isObj(config)) return 'The config must be an object.';
  if (!Array.isArray(config.questions)) return '"questions" must be a list.';
  if (!config.questions.every((/** @type {any} */ q) => isObj(q) && typeof q.type === 'string')) return 'Every question must be an object with a "type".';
  if (!isObj(config.data_source)) return '"data_source" must be an object.';
  if (!isObj(config.results)) return '"results" must be an object.';
  if (config.results.fields !== undefined && !isObj(config.results.fields)) return '"results.fields" must be an object.';
  if (config.theme !== undefined && !isObj(config.theme)) return '"theme" must be an object.';
  if (config.data_source.params !== undefined && !isObj(config.data_source.params)) return '"data_source.params" must be an object.';
  const t = config.transform;
  if (t !== undefined) {
    if (!isObj(t)) return '"transform" must be an object.';
    if (t.filter !== undefined && !(Array.isArray(t.filter) && t.filter.every(isObj))) return '"transform.filter" must be a list of objects.';
    if (t.sort !== undefined && !isObj(t.sort)) return '"transform.sort" must be an object.';
  }
  return null;
}

/**
 * Text from the whole-config box.
 * @param {string} text
 * @returns {{ok: true, config: any} | {ok: false, message: string}}
 */
export function applyConfigText(text) {
  const parsed = parseJson(text);
  if (!parsed.ok) return parsed;
  const reason = notDrawable(parsed.value);
  return reason ? { ok: false, message: reason } : { ok: true, config: parsed.value };
}

/**
 * Text from the transform box. Empty text, null, and {} all mean "no transform".
 * @param {any} config
 * @param {string} text
 * @returns {{ok: true, config: any} | {ok: false, message: string}}
 */
export function applyTransformText(config, text) {
  if (text.trim() === '') return { ok: true, config: withoutTransform(config) };
  const parsed = parseJson(text);
  if (!parsed.ok) return parsed;
  if (parsed.value === null) return { ok: true, config: withoutTransform(config) };
  if (!isObj(parsed.value)) return { ok: false, message: 'The transform must be an object, such as { "limit": 3 }.' };
  if (Object.keys(parsed.value).length === 0) return { ok: true, config: withoutTransform(config) };
  const next = setIn(config, ['transform'], parsed.value);
  const reason = notDrawable(next);
  return reason ? { ok: false, message: reason } : { ok: true, config: next };
}

/** @param {any} config */
function withoutTransform(config) {
  const { transform: _t, ...rest } = config;
  return rest;
}

/** The text a box shows for a value. @param {any} value */
export const toText = (value) => (value === undefined ? '' : JSON.stringify(value, null, 2));
