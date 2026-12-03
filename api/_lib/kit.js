// @ts-check
// A provider describes its own API so the admin can guide the author (see provider-types.js for every field).
// defineProvider() checks the description when the module loads, so a broken one fails at once, and it
// derives allowedInputs and help from the inputs so nothing is written twice. A provider with one GET request
// and an itemsPath needs no `run`: it is made here, and so is the checking of every input.
import { placeholders, renderCall } from '../../core/admin/call.js';
import { get } from '../../core/template.js';
import { ProviderError, getJson, needKey } from './provider.js';
/** @typedef {import('./provider-types.js').ProviderDefinition} ProviderDefinition */
const NAME = /^[A-Za-z][A-Za-z0-9_]*$/;
const TYPES = ['text', 'number', 'enum'];
const KINDS = ['text', 'number', 'image', 'link'];
/** The most each `limits` setting may ask for, so a typo cannot switch protection off or cache for a year. */
const LIMIT_CAPS = { cacheMs: 7 * 24 * 60 * 60 * 1000, perMinute: 600, perDay: 100000 };
const isObj = (/** @type {any} */ v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const filled = (/** @type {any} */ v) => typeof v === 'string' && v.trim() !== '';
/**
 * @param {any} def
 * @returns {string[]} what is wrong with it, empty when the description is sound
 */
export function kitProblems(def) {
  /** @type {string[]} */
  const bad = [];
  if (!isObj(def)) return ['the provider must be an object'];
  if (!filled(def.id)) bad.push('id is required');
  if (!filled(def.label)) bad.push('label is required');
  if (!filled(def.quota)) bad.push('quota is required');
  if (def.attribution !== undefined) {
    const a = def.attribution;
    if (!isObj(a) || !filled(a.text) || a.text.length > 80) bad.push('attribution needs text of at most 80 characters');
    else if (typeof a.url !== 'string' || !/^https:\/\/[^\s]+$/.test(a.url)) bad.push('attribution needs an https url');
  }
  if (def.limits !== undefined) {
    if (!isObj(def.limits)) bad.push('limits must be an object');
    else for (const [k, v] of Object.entries(def.limits)) {
      const cap = /** @type {Record<string, number>} */ (LIMIT_CAPS)[k];
      if (!cap) bad.push(`limits: "${k}" is not known (use cacheMs, perMinute or perDay)`);
      else if (!Number.isInteger(v) || v < 1 || v > cap) bad.push(`limits.${k} must be a whole number from 1 to ${cap}`);
    }
  }
  if (def.keyEnv !== null && !/^[A-Z][A-Z0-9_]+$/.test(String(def.keyEnv))) bad.push('keyEnv must be an UPPER_CASE name, or null');
  // inputs
  const names = new Set();
  if (!Array.isArray(def.inputs) || def.inputs.length === 0) bad.push('inputs must be a non-empty list');
  for (const p of Array.isArray(def.inputs) ? def.inputs : []) {
    const at = `input "${p?.name}"`;
    if (!isObj(p) || !NAME.test(String(p.name))) { bad.push(`${at}: name must be a plain identifier`); continue; }
    if (names.has(p.name)) bad.push(`${at}: duplicate name`);
    names.add(p.name);
    if (!filled(p.label)) bad.push(`${at}: label is required (what a person calls it)`);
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
  // either-or groups: at least one whole group must be given
  for (const group of def.oneOf ?? []) {
    if (!Array.isArray(group) || group.length === 0) bad.push('oneOf groups must be non-empty lists');
    else for (const n of group) {
      if (!names.has(n)) bad.push(`oneOf names "${n}", which is not an input`);
      else if (def.inputs.find((/** @type {any} */ p) => p.name === n).required) bad.push(`oneOf names "${n}", which is already required`);
    }
  }
  // the requests made to the API
  if (!Array.isArray(def.apiRequests) || def.apiRequests.length === 0) bad.push('apiRequests must be a non-empty list');
  (Array.isArray(def.apiRequests) ? def.apiRequests : []).forEach((/** @type {any} */ c, /** @type {number} */ i) => {
    const at = `request ${i + 1}`;
    if (!isObj(c) || !filled(c.label)) return bad.push(`${at}: label is required`);
    if (!['GET', 'POST'].includes(c.method)) bad.push(`${at}: method must be GET or POST`);
    if (!/^https:\/\/[a-z0-9.-]+\//i.test(String(c.url))) bad.push(`${at}: url must be an https address with a path`);
    for (const group of [c.query ?? {}, c.form ?? {}]) {
      for (const [k, template] of Object.entries(group)) {
        if (typeof template !== 'string') { bad.push(`${at}: "${k}" must be a string`); continue; }
        for (const n of placeholders(template)) {
          const ok = n === 'key' || (n.startsWith('prev.') && i > 0) || names.has(n);
          if (!ok) bad.push(`${at}: "${k}" uses {{${n}}}, which is not an input${n.startsWith('prev.') ? ' (and the first request has no previous request)' : ''}`);
          if (n === 'key' && def.keyEnv === null) bad.push(`${at}: "${k}" uses {{key}} but the provider has no keyEnv`);
        }
      }
    }
  });
  // run: written by hand, or made from one GET request and an itemsPath
  if (def.run === undefined) {
    const one = Array.isArray(def.apiRequests) && def.apiRequests.length === 1 ? def.apiRequests[0] : null;
    if (!filled(def.itemsPath)) bad.push('give run, or give itemsPath (where the list of results sits in the answer) so run can be made for you');
    if (!one || one.method !== 'GET' || one.form || JSON.stringify(one.query ?? {}).includes('{{prev.')) bad.push('without run, apiRequests must be one GET request with no form and no {{prev.x}}');
  } else if (typeof def.run !== 'function') bad.push('run must be a function');
  // parts of a result
  if (!Array.isArray(def.displayFields) || def.displayFields.length === 0) bad.push('displayFields must be a non-empty list');
  for (const f of Array.isArray(def.displayFields) ? def.displayFields : []) {
    if (!isObj(f) || !filled(f.label)) bad.push('every display field needs a label');
    else if (!KINDS.includes(f.kind)) bad.push(`display field "${f.label}": kind must be ${KINDS.join(', ')}`);
    else if (filled(f.path) === filled(f.template)) bad.push(`display field "${f.label}": give exactly one of path or template`);
  }
  // sample answer (it must hold something; a test checks the display fields resolve in it)
  if (!isObj(def.sample) || !Array.isArray(def.sample.items) || (def.sample.meta !== undefined && !isObj(def.sample.meta))) bad.push('sample must be { items: [...] }');
  return bad;
}
/** The default of each input that has one. @param {any[]} inputs */
const defaultsOf = (inputs) => Object.fromEntries(inputs.filter((p) => p.default !== undefined).map((p) => [p.name, p.default]));
/**
 * Check what a visitor sent against what the provider declared, so no provider has to. Throws a 400 with a plain
 * message. Numbers outside min and max are moved to the nearest. Returns the values to use.
 * @param {{inputs: any[], oneOf?: string[][]}} def
 * @param {Record<string, string>} raw
 * @returns {Record<string, string>}
 */
export function checkInputs(def, raw) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const p of def.inputs ?? []) {
    const v = raw[p.name];
    if (v === undefined || v === '') {
      if (p.required) throw new ProviderError(400, `"${p.label}" is required`);
      continue;
    }
    if (p.type === 'enum') {
      const listed = (p.values ?? []).some((/** @type {any} */ x) => x.value === v);
      if (!listed && !(p.allowCustom && new RegExp(p.pattern).test(v))) throw new ProviderError(400, `"${p.label}" must be one of the listed values`);
      out[p.name] = v;
    } else if (p.type === 'number') {
      const n = Number(v);
      if (!Number.isFinite(n)) throw new ProviderError(400, `"${p.label}" must be a number`);
      out[p.name] = String(Math.min(p.max ?? Infinity, Math.max(p.min ?? -Infinity, n)));
    } else out[p.name] = v;
  }
  if (def.oneOf?.length && !def.oneOf.some((g) => g.every((n) => out[n] !== undefined))) throw new ProviderError(400, 'Not enough was given to search with');
  return out;
}
/**
 * Check a provider and return the one the proxy and the admin use.
 * @param {ProviderDefinition} def
 */
export function defineProvider(def) {
  const problems = kitProblems(def);
  if (problems.length) throw new Error(`Provider "${def?.id}" is not valid:\n  - ${problems.join('\n  - ')}`);
  const defaults = defaultsOf(def.inputs);
  /** @type {NonNullable<ProviderDefinition['run']>} */
  const run = def.run ?? (async (inputs, { env, fetch }) => {
    const request = def.apiRequests[0];
    const sent = renderCall(request, inputs, { defaults, key: def.keyEnv ? needKey(env, def.keyEnv) : '' });
    const url = new URL(sent.url);
    for (const [k, v] of Object.entries(sent.query)) url.searchParams.set(k, v);
    const list = get(await getJson(fetch, def.label, url.href), /** @type {string} */ (def.itemsPath));
    return { items: Array.isArray(list) ? list : [] };
  });
  return Object.freeze({
    ...def,
    run,
    allowedInputs: def.inputs.map((p) => p.name),
    help: Object.fromEntries(def.inputs.map((p) => [p.name, p.help])),
  });
}
