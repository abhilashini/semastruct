// @ts-check
// The picture an app's card shows when it has no drawing: a quiet pattern in one of the apps' own accent tints. DOM-free.
// The home page and the admin library both ask here, so an app looks the same in both.
/** Named for the accents the apps themselves use. Each has a rule in tile.css. */
export const TINTS = ['lagoon', 'tangerine', 'blush', 'mist', 'matcha'];
/** Quiet patterns, drawn in CSS: dots, zigzag and checker are new; rings and stripes are the cover art's own. Each has a rule in tile.css. */
export const PATTERNS = ['dots', 'zigzag', 'checker', 'rings', 'stripes'];
/** A small stable number from text. @param {string} text */
const hash = (text) => { let n = 0; for (const ch of String(text ?? '')) n = (n * 31 + /** @type {number} */ (ch.codePointAt(0))) >>> 0; return n; };
/**
 * The look of one app. An app in the project's list takes its place in that list, in the order apps/index.json gives it, which the home page
 * and the admin library both read and both show: the pattern steps with each app, and the tint steps with it, so neighbouring cards differ
 * and the first 25 apps each look different. An app not in the list (a copy saved in a browser) gets a look from its id alone.
 * @param {string} id @param {string[]} [projectIds] the ids of the apps in the project, in the order the project lists them
 * @returns {{pattern: string, tint: string}}
 */
export function tileLook(id, projectIds = []) {
  const at = projectIds.indexOf(id);
  const n = at >= 0 ? at : hash(id);
  return { pattern: PATTERNS[n % 5], tint: TINTS[(2 * n + Math.floor(n / 5)) % 5] };
}
