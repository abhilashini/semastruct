// @ts-check
// Config validator. Runs in the browser, in Node, and from the save hook.
// Question types, layouts, and operators come from the registry; providers are passed in.
import './operators.js';
import { SENTENCE_TYPES, THEME_KEYS, lookKind } from './themes.js';
import { get, has, names } from './registry.js';
import { tokens } from './template.js';

/** @typedef {{path: string, message: string}} Issue */

const ID = /^[a-z][a-z0-9_]*$/;
const APP_ID = /^[a-z0-9][a-z0-9-]*$/;
const FILE = /^[\w-]+(\.[\w-]+)*\.json$/;
const FIELDS = ['title', 'subtitle', 'image', 'link', 'body', 'when'];

/** @param {any} v */
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** A provider's rules, from either the old list of param names or the new `{params, required, oneOf}`. */
const rulesOf = (/** @type {any} */ entry) =>
  Array.isArray(entry) ? { params: entry, required: [], oneOf: [] } : { params: entry?.params ?? [], required: entry?.required ?? [], oneOf: entry?.oneOf ?? [] };

/**
 * Provider id -> allowed param names, from either form. For the parts of the admin that only need names.
 * @param {Record<string, any>} providers
 * @returns {Record<string, string[]>}
 */
export function providerNames(providers) {
  return Object.fromEntries(Object.entries(providers ?? {}).map(([id, entry]) => [id, rulesOf(entry).params]));
}

/** A param has a value when it is set and not blank. A template like {{q}} counts: it will be filled at run time. */
export const isBound = (/** @type {any} */ v) => v !== undefined && v !== null && String(v).trim() !== '';

/**
 * @param {any} config
 * @param {{providers?: Record<string, any>}} [options] provider id -> allowed param names, or {params, required, oneOf}
 * @returns {Issue[]} empty when the config is valid
 */
export function validateConfig(config, { providers = {} } = {}) {
  /** @type {Issue[]} */
  const issues = [];
  /** @param {string} path @param {string} message */
  const bad = (path, message) => issues.push({ path, message });
  /** @param {any} obj @param {string[]} allowed @param {string} path */
  const onlyKeys = (obj, allowed, path) => {
    for (const k of Object.keys(obj)) if (!allowed.includes(k)) bad(`${path}.${k}`, `Unknown key "${k}"`);
  };

  if (!isObj(config)) return [{ path: '$', message: 'Config must be an object' }];
  onlyKeys(config, ['id', 'title', 'description', 'theme', 'quote', 'questions', 'data_source', 'transform', 'results'], '$');

  if (typeof config.id !== 'string' || !APP_ID.test(config.id)) bad('$.id', 'Use lowercase letters, digits, and dashes');
  if (typeof config.title !== 'string' || !config.title.trim()) bad('$.title', 'Title is required');

  // theme: named presets only
  if (config.theme !== undefined) {
    if (!isObj(config.theme)) bad('$.theme', 'theme must be an object');
    else {
      onlyKeys(config.theme, THEME_KEYS, '$.theme');
      for (const key of THEME_KEYS) {
        const value = config.theme[key];
        if (value !== undefined && !has(lookKind(key), value)) bad(`$.theme.${key}`, `Unknown ${key} "${value}" (known: ${names(lookKind(key)).join(', ')})`);
      }
    }
  }

  // quote: the words shown beside the questions when the cover is "quote". Content, not look, so it lives next to the title.
  if (config.quote !== undefined) {
    if (!isObj(config.quote)) bad('$.quote', 'quote must be an object with text, by and role');
    else {
      onlyKeys(config.quote, ['text', 'by', 'role'], '$.quote');
      const q = config.quote;
      if (typeof q.text !== 'string' || !q.text.trim()) bad('$.quote.text', 'The quote needs some words');
      else if (q.text.length > 280) bad('$.quote.text', 'Keep the quote under 280 characters');
      for (const key of ['by', 'role']) if (q[key] !== undefined && (typeof q[key] !== 'string' || q[key].length > 60)) bad(`$.quote.${key}`, `${key} must be text, at most 60 characters`);
    }
  }
  // questions
  const ids = new Set();
  if (!Array.isArray(config.questions) || config.questions.length === 0) {
    bad('$.questions', 'At least one question is required');
  } else {
    config.questions.forEach((/** @type {any} */ q, /** @type {number} */ i) => {
      const p = `$.questions[${i}]`;
      if (!isObj(q)) return bad(p, 'Question must be an object');
      if (typeof q.id !== 'string' || !ID.test(q.id)) bad(`${p}.id`, 'Use lowercase letters, digits, and underscores');
      else if (ids.has(q.id)) bad(`${p}.id`, `Duplicate question id "${q.id}"`);
      else ids.add(q.id);
      if (typeof q.label !== 'string' || !q.label.trim()) bad(`${p}.label`, 'Label is required');
      // The words before an answer when the questions are asked as a sentence ("I'm feeling ..."). Multiple choice stays outside the sentence.
      if (q.phrase !== undefined && (typeof q.phrase !== 'string' || q.phrase.length > 60)) bad(`${p}.phrase`, 'phrase must be text, at most 60 characters');
      else if (config.theme?.structure === 'sentence' && SENTENCE_TYPES.includes(q.type) && !(typeof q.phrase === 'string' && q.phrase.trim())) {
        bad(`${p}.phrase`, 'Write the words that come before this answer, for example "I am feeling"');
      }
      if (!has('question', q.type)) {
        bad(`${p}.type`, `Unknown question type "${q.type}" (known: ${names('question').join(', ') || 'none'})`);
      } else {
        get('question', q.type)?.validate?.(q, (/** @type {string} */ m) => bad(p, m));
      }
    });
  }

  // placeholders must name a question
  /** @param {any} value @param {string} path */
  const checkTokens = (value, path) => {
    if (typeof value === 'string') {
      for (const t of tokens(value)) if (!ids.has(t)) bad(path, `Placeholder "{{${t}}}" is not a question id`);
    } else if (Array.isArray(value)) value.forEach((v, i) => checkTokens(v, `${path}[${i}]`));
    else if (isObj(value)) for (const [k, v] of Object.entries(value)) checkTokens(v, `${path}.${k}`);
  };

  // data_source
  const ds = config.data_source;
  if (!isObj(ds)) bad('$.data_source', 'data_source is required');
  else if (ds.type === 'api') {
    onlyKeys(ds, ['type', 'provider', 'params'], '$.data_source');
    const rule = Object.hasOwn(providers, ds.provider) ? rulesOf(providers[ds.provider]) : undefined;
    const allowed = rule?.params;
    if (!allowed) bad('$.data_source.provider', `Unknown provider "${ds.provider}" (known: ${Object.keys(providers).join(', ') || 'none'})`);
    if (!isObj(ds.params)) bad('$.data_source.params', 'params must be an object');
    else {
      for (const k of Object.keys(ds.params)) {
        if (allowed && !allowed.includes(k)) bad(`$.data_source.params.${k}`, `Param "${k}" is not allowed for ${ds.provider}`);
      }
      checkTokens(ds.params, '$.data_source.params');
      // What the provider needs: each required param, and at least one whole either-or group.
      for (const name of rule?.required ?? []) {
        if (!isBound(ds.params[name])) bad(`$.data_source.params.${name}`, `"${name}" is required by ${ds.provider}. Connect it to a question or give it a fixed value.`);
      }
      const groups = rule?.oneOf ?? [];
      if (groups.length && !groups.some((/** @type {string[]} */ g) => g.every((n) => isBound(ds.params[n])))) {
        const choices = groups.map((/** @type {string[]} */ g) => g.map((n) => `"${n}"`).join(' and ')).join(', or ');
        bad('$.data_source.params', `${ds.provider} needs ${choices}.`);
      }
    }
  } else if (ds.type === 'local_matrix') {
    onlyKeys(ds, ['type', 'file'], '$.data_source');
    if (typeof ds.file !== 'string' || !FILE.test(ds.file)) bad('$.data_source.file', 'file must be a plain .json filename in the app folder');
  } else bad('$.data_source.type', 'type must be "api" or "local_matrix"');

  // transform
  const t = config.transform;
  if (t !== undefined) {
    if (!isObj(t)) bad('$.transform', 'transform must be an object');
    else {
      onlyKeys(t, ['filter', 'sort', 'limit'], '$.transform');
      if (t.filter !== undefined && !Array.isArray(t.filter)) bad('$.transform.filter', 'filter must be a list');
      (Array.isArray(t.filter) ? t.filter : []).forEach((/** @type {any} */ r, /** @type {number} */ i) => {
        const p = `$.transform.filter[${i}]`;
        if (!isObj(r)) return bad(p, 'Rule must be an object');
        onlyKeys(r, ['path', 'op', 'value'], p);
        if (typeof r.path !== 'string' || !r.path) bad(`${p}.path`, 'path is required');
        if (!has('operator', r.op)) bad(`${p}.op`, `Unknown operator "${r.op}" (known: ${names('operator').join(' ')})`);
        checkTokens(r.value, `${p}.value`);
      });
      if (t.sort !== undefined) {
        if (!isObj(t.sort) || typeof t.sort.path !== 'string') bad('$.transform.sort', 'sort needs a path');
        else if (t.sort.dir !== undefined && !['asc', 'desc'].includes(t.sort.dir)) bad('$.transform.sort.dir', 'dir must be "asc" or "desc"');
        else if (t.sort.label !== undefined && (typeof t.sort.label !== 'string' || t.sort.label.length > 60)) bad('$.transform.sort.label', 'label must be text of at most 60 characters');
      }
      if (t.limit !== undefined && !(Number.isInteger(t.limit) && t.limit > 0)) bad('$.transform.limit', 'limit must be a positive integer');
    }
  }

  // results
  const r = config.results;
  if (!isObj(r)) bad('$.results', 'results is required');
  else {
    onlyKeys(r, ['layout', 'fields'], '$.results');
    if (!has('layout', r.layout)) bad('$.results.layout', `Unknown layout "${r.layout}" (known: ${names('layout').join(', ') || 'none'})`);
    if (r.layout === 'response' && config.data_source?.type !== 'local_matrix') bad('$.results.layout', 'The response layout is for apps that use a matrix');
    if (!isObj(r.fields)) bad('$.results.fields', 'fields must be an object');
    else {
      onlyKeys(r.fields, FIELDS, '$.results.fields');
      for (const [k, v] of Object.entries(r.fields)) if (typeof v !== 'string') bad(`$.results.fields.${k}`, 'Field must be a string');
    }
  }

  return issues;
}
