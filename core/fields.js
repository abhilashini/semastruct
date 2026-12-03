// @ts-check
// Turn a result item plus the config's `fields` map into plain strings for a layout.
import { fill, get } from './template.js';

/** Allow only http(s) links. Anything else (javascript:, data:, ...) becomes ''. */
export function safeUrl(/** @type {any} */ value) {
  try {
    const url = new URL(String(value));
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

/**
 * A spec with {{ }} is a template; anything else is a path into the item.
 * @param {any} spec
 * @param {any} item
 */
export function resolveField(spec, item) {
  if (typeof spec !== 'string' || spec === '') return '';
  const value = spec.includes('{{') ? fill(spec, item) : get(item, spec);
  if (value === undefined || value === null) return '';
  return Array.isArray(value) ? value.join(', ') : String(value);
}

/**
 * @param {Record<string, string>} fields
 * @param {any} item
 * @returns {{title: string, subtitle: string, image: string, link: string, body: string, when: string}}
 */
export function resolveFields(fields, item) {
  return {
    title: resolveField(fields.title, item),
    subtitle: resolveField(fields.subtitle, item),
    image: safeUrl(resolveField(fields.image, item)),
    link: safeUrl(resolveField(fields.link, item)),
    body: resolveField(fields.body, item),
    when: resolveField(fields.when, item),
  };
}
