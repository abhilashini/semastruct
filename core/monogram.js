// @ts-check
// The tile an app's card shows when it has no picture: its first letters, on a tint chosen from its id. DOM-free.
/** The tints, named for the accents the apps themselves use. Each has a rule in home.css. */
export const TINTS = ['lagoon', 'tangerine', 'blush', 'mist', 'matcha'];
/** Up to two letters: the first letters of the first two words. A version tag such as "v1" is not a word to show. @param {string} title */
export function monogram(title) {
  const words = (String(title ?? '').match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => !/^v\d+$/i.test(w));
  return words.slice(0, 2).map((w) => [...w][0].toUpperCase()).join('') || '\u2022';
}
/** The same app always gets the same tint. @param {string} id */
export function tintOf(id) {
  let n = 0;
  for (const ch of String(id ?? '')) n = (n * 31 + ch.codePointAt(0)) >>> 0;
  return TINTS[n % TINTS.length];
}
