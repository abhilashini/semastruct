// @ts-check
// A provider is also a "kit": it describes its own API so the admin can guide the author.
// defineProvider() checks the description when the module loads, so a broken kit fails at once,
// and it derives allowedParams and help from the params so nothing is written twice.
import { placeholders } from '../../core/admin/call.js';

const NAME = /^[A-Za-z][A-Za-z0-9_]*$/;
const TYPES = ['text', 'number', 'enum'];
const KINDS = ['text', 'number', 'image', 'link'];
const isObj = (/** @type {any} */ v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const filled = (/** @type {any} */ v) => typeof v === 'string' && v.trim() !== '';

/**
 * @param {any} def
 * @returns {string[]} what is wrong with it, empty when the kit is sound
 */
export function kitProblems(def) {
  /** @type {string[]} */
  const bad = [];
  if (!isObj(def)) return ['the kit must be an object'];
  if (!filled(def.id)) bad.push('id is required');
  if (!filled(def.label)) bad.push('label is required');
  if (!filled(def.quota)) bad.push('quota is required');
  if (def.keyEnv !== null && !/^[A-Z][A-Z0-9_]+$/.test(String(def.keyEnv))) bad.push('keyEnv must be an UPPER_CASE name, or null');
  if (typeof def.run !== 'function') bad.push('run must be a function');

  // params
  const names = new Set();
  if (!Array.isArray(def.params) || def.params.length === 0) bad.push('params must be a non-empty list');
  for (const p of Array.isArray(def.params) ? def.params : []) {
    const at = `param "${p?.name}"`;
    if (!isObj(p) || !NAME.test(String(p.name))) { bad.push(`${at}: name must be a plain identifier`); continue; }
    if (names.has(p.name)) bad.push(`${at}: duplicate name`);
    names.add(p.name);
    if (!TYPES.includes(p.type)) bad.push(`${at}: type must be ${TYPES.join(', ')}`);
    if (typeof p.required !== 'boolean') bad.push(`${at}: required must be true or false`);
    if (!filled(p.help)) bad.push(`${at}: help is required`);
    if (p.type === 'number') {
      for (const k of ['min', 'max', 'default']) if (p[k] !== undefined && !Number.isFinite(p[k])) bad.push(`${at}: ${k} must be a number`);
      if (Number.isFinite(p.min) && Number.isFinite(p.max) && p.min >= p.max) bad.push(`${at}: min must be below max`);
      if (Number.isFinite(p.default) && ((Number.isFinite(p.min) && p.default < p.min) || (Number.isFinite(p.max) && p.default > p.max))) bad.push(`${at}: default is outside min and max`);
    }
    if (p.type === 'enum') {
      const values = Array.isArray(p.values) ? p.values : [];
      if (values.length === 0) bad.push(`${at}: an enum needs values`);
      const seen = new Set();
      for (const v of values) {
        if (!isObj(v) || !filled(v.value) || !filled(v.label)) bad.push(`${at}: every value needs a value and a label`);
        else if (seen.has(v.value)) bad.push(`${at}: duplicate value "${v.value}"`);
        else seen.add(v.value);
      }
      if (p.default !== undefined && !seen.has(p.default)) bad.push(`${at}: default is not in values`);
      if (p.allowCustom !== undefined && typeof p.allowCustom !== 'boolean') bad.push(`${at}: allowCustom must be true or false`);
      if (p.allowCustom) {
        try { new RegExp(p.pattern); } catch { bad.push(`${at}: allowCustom needs a valid pattern`); }
      }
    }
  }

  // either-or groups: at least one whole group must be bound
  for (const group of def.oneOf ?? []) {
    if (!Array.isArray(group) || group.length === 0) bad.push('oneOf groups must be non-empty lists');
    else for (const n of group) {
      if (!names.has(n)) bad.push(`oneOf names "${n}", which is not a param`);
      else if (def.params.find((/** @type {any} */ p) => p.name === n).required) bad.push(`oneOf names "${n}", which is already required`);
    }
  }

  // the calls the provider makes
  if (!Array.isArray(def.calls) || def.calls.length === 0) bad.push('calls must be a non-empty list');
  (Array.isArray(def.calls) ? def.calls : []).forEach((/** @type {any} */ c, /** @type {number} */ i) => {
    const at = `call ${i + 1}`;
    if (!isObj(c) || !filled(c.label)) return bad.push(`${at}: label is required`);
    if (!['GET', 'POST'].includes(c.method)) bad.push(`${at}: method must be GET or POST`);
    if (!/^https:\/\/[a-z0-9.-]+\//i.test(String(c.url))) bad.push(`${at}: url must be an https address with a path`);
    for (const group of [c.query ?? {}, c.form ?? {}]) {
      for (const [k, template] of Object.entries(group)) {
        if (typeof template !== 'string') { bad.push(`${at}: "${k}" must be a string`); continue; }
        for (const n of placeholders(template)) {
          const ok = n === 'key' || (n.startsWith('prev.') && i > 0) || names.has(n);
          if (!ok) bad.push(`${at}: "${k}" uses {{${n}}}, which is not a param${n.startsWith('prev.') ? ' (and the first call has no previous call)' : ''}`);
          if (n === 'key' && def.keyEnv === null) bad.push(`${at}: "${k}" uses {{key}} but the provider has no keyEnv`);
        }
      }
    }
  });

  // result fields
  if (!Array.isArray(def.resultFields) || def.resultFields.length === 0) bad.push('resultFields must be a non-empty list');
  for (const f of Array.isArray(def.resultFields) ? def.resultFields : []) {
    if (!isObj(f) || !filled(f.label)) bad.push('every result field needs a label');
    else if (!KINDS.includes(f.kind)) bad.push(`result field "${f.label}": kind must be ${KINDS.join(', ')}`);
    else if (filled(f.path) === filled(f.template)) bad.push(`result field "${f.label}": give exactly one of path or template`);
  }

  // sample response (it must hold something; a test checks the fields resolve in it)
  if (!isObj(def.sample) || !Array.isArray(def.sample.items) || !isObj(def.sample.meta)) bad.push('sample must be { items: [...], meta: {...} }');
  return bad;
}

/**
 * Check a kit and return the provider the proxy and the admin use.
 * @template {Record<string, any>} T
 * @param {T} def
 */
export function defineProvider(def) {
  const problems = kitProblems(def);
  if (problems.length) throw new Error(`Provider "${def?.id}" has an invalid kit:\n  - ${problems.join('\n  - ')}`);
  /** @type {{name: string, help: string}[]} */
  const params = def.params;
  return Object.freeze({
    ...def,
    allowedParams: params.map((p) => p.name),
    help: Object.fromEntries(params.map((p) => [p.name, p.help])),
  });
}
