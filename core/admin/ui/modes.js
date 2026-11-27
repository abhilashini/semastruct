// @ts-check
// Who fills in each API setting is mostly readable from the config (`{{id}}` is a question, plain text is a fixed value).
// Mixing answers is the exception: while text is being typed, "{{energy}}" alone looks like asking. So the author's
// choice of "Mix answers" is remembered here, and wins over what the text looks like. Never saved; the config is unchanged.
/** @type {Map<string, string>} */
const store = new Map();
/** @param {any} config @param {string} name */
const key = (config, name) => `${config?.id}|${config?.data_source?.provider}|${name}`;
/** @param {any} config @param {string} name */
export const getMode = (config, name) => store.get(key(config, name));
/** @param {any} config @param {string} name @param {string} mode */
export const setMode = (config, name, mode) => void store.set(key(config, name), mode);
/** True when the author chose to mix answers into this setting. @param {any} config @param {string} name */
export const isMixed = (config, name) => getMode(config, name) === 'mix';
/** The settings of this app the author chose to mix, for use in a signature. @param {any} config */
export const mixedNames = (config) => {
  const prefix = key(config, '');
  return [...store].filter(([k, v]) => v === 'mix' && k.startsWith(prefix)).map(([k]) => k.slice(prefix.length)).sort().join(',');
};
