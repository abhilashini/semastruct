// @ts-check
// Turn a list of validation issues into what the admin shows. DOM-free.

/** @typedef {{path: string, message: string}} Issue */

/**
 * @param {Issue[]} issues
 * @param {number} [max] how many to list before "and N more"
 * @returns {{valid: boolean, label: string, shown: Issue[], more: number}}
 */
export function describeIssues(issues, max = 8) {
  const n = issues.length;
  return {
    valid: n === 0,
    label: n === 0 ? 'Valid' : `${n} ${n === 1 ? 'problem' : 'problems'}`,
    shown: issues.slice(0, max),
    more: Math.max(0, n - max),
  };
}

/** A stable key for "did the app change?", so an unchanged app does not reset the preview. */
export const appKey = (/** @type {any} */ config, /** @type {any} */ matrix) => JSON.stringify([config, matrix ?? null]);
