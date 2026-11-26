// @ts-check
// A plausible answer for every question, so the admin can show what a request would look like.

/**
 * @param {any} config
 * @returns {Record<string, any>}
 */
export function sampleAnswers(config) {
  /** @type {Record<string, any>} */
  const out = {};
  for (const q of config.questions ?? []) {
    if (Array.isArray(q.options) && q.options.length) {
      const pick = q.options.find((/** @type {any} */ o) => o?.label === q.default) ?? q.options[0];
      const value = pick?.maps_to ?? pick?.label ?? '';
      out[q.id] = q.type === 'multi' ? [value] : value;
    } else if (typeof q.min === 'number') out[q.id] = q.default ?? q.min;
    else out[q.id] = q.default ?? `<${q.id}>`;
  }
  return out;
}

/** True when two placeholders touch, like {{a}}{{b}}, which runs the answers together. @param {string} text */
export const runsTogether = (text) => /\}\}\{\{/.test(text);

/**
 * Insert `{{id}}` into text at a cursor range, adding a space on a side that touches a word.
 * @param {string} text @param {number} start @param {number} end @param {string} id
 * @returns {{text: string, cursor: number}}
 */
export function insertPlaceholder(text, start, end, id) {
  const before = text.slice(0, start);
  const after = text.slice(end);
  const lead = before && !/\s$/.test(before) ? ' ' : '';
  const trail = after && !/^\s/.test(after) ? ' ' : '';
  const token = `${lead}{{${id}}}${trail}`;
  return { text: before + token + after, cursor: before.length + token.length };
}
