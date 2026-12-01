// @ts-check
// "Maps to": what a question option may be, given the API param its question feeds. DOM-free.
import { bindingOf } from './bindings.js';
/** @typedef {{name: string, label?: string, type: string, required?: boolean, min?: number, max?: number, default?: any, values?: {value: string, label: string}[], allowCustom?: boolean, pattern?: string, help?: string}} KitParam */
/**
 * The param each question feeds on its own (a param set to exactly `{{id}}`), by question id.
 * A question mixed into longer text feeds no single param, so it is left out.
 * @param {any} config @param {{inputs?: KitParam[]} | undefined} kit @returns {Record<string, KitParam>}
 */
export function paramsByQuestion(config, kit) {
  /** @type {Record<string, KitParam>} */
  const out = {};
  if (config?.data_source?.type !== 'api') return out;
  for (const p of kit?.inputs ?? []) {
    const b = bindingOf(p.name, config.data_source.params?.[p.name]);
    if (b.kind === 'question' && !out[b.question]) out[b.question] = p;
  }
  return out;
}
/** What is wrong with a "maps to" value for this param, or '' when it is fine. @param {KitParam} param @param {any} value */
export function checkMapsTo(param, value) {
  const text = String(value ?? '').trim();
  if (text === '') return '';
  if (param.type === 'enum') {
    if ((param.values ?? []).some((v) => v.value === text)) return '';
    if (!param.allowCustom) return `${param.name} only accepts the listed values.`;
    return param.pattern && !new RegExp(param.pattern).test(text) ? `Not a valid ${param.name}. It must look like ${param.values?.[0]?.value ?? 'the listed values'}.` : '';
  }
  if (param.type === 'number') {
    const n = Number(text);
    if (!Number.isFinite(n)) return `${param.name} must be a number.`;
    if (Number.isFinite(param.min) && n < /** @type {number} */ (param.min)) return `${param.name} must be at least ${param.min}.`;
    if (Number.isFinite(param.max) && n > /** @type {number} */ (param.max)) return `${param.name} must be at most ${param.max}.`;
  }
  return '';
}
/** Values the other options of a question already use. @param {any[]} options @param {number} except */
export const usedValues = (options, except) =>
  new Set(options.flatMap((o, i) => (i === except ? [] : [String(o?.maps_to ?? o?.label ?? '')])));
/** The list a dropdown offers: the kit's values, plus the current one when it is custom. @param {KitParam} param @param {string} current */
export function choicesFor(param, current) {
  const list = [...(param.values ?? [])];
  return current && !list.some((v) => v.value === current) ? [{ value: current, label: current }, ...list] : list;
}
/**
 * A new question for a param, pre-filled from the kit. Returns the question without an id.
 * Values become single-choice options (at most `max`), a bounded number a slider, anything else a text box.
 * @param {KitParam} param @param {number} [max]
 */
export function questionFromParam(param, max = 8) {
  const label = param.label ?? param.name.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
  if (param.type === 'enum' && param.values?.length) {
    return { type: 'single', label, required: true, options: param.values.slice(0, max).map((v) => ({ label: v.label, maps_to: v.value })) };
  }
  if (param.type === 'number' && Number.isFinite(param.min) && Number.isFinite(param.max)) {
    const min = /** @type {number} */ (param.min), top = /** @type {number} */ (param.max);
    const start = Number.isFinite(param.default) && /** @type {number} */ (param.default) >= min && /** @type {number} */ (param.default) <= top ? param.default : min;
    return { type: 'slider', label, min, max: top, step: 1, default: start };
  }
  return { type: 'text', label, ...(param.required ? { required: true } : {}) };
}
