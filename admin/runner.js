// @ts-check
// Find a saved app for the runner page and make sure it still validates. DOM-free.
import { checkApp } from './bundle.js';

/**
 * @param {{get(id: string): any}} store
 * @param {string | null | undefined} id
 * @param {Record<string, string[]>} providers
 * @returns {{ok: true, config: any, matrix: any} | {ok: false, message: string}}
 */
export function openSaved(store, id, providers) {
  if (!id) return { ok: false, message: 'No app was chosen.' };
  const record = store.get(id);
  if (!record) return { ok: false, message: `No saved app named "${id}" was found in this browser.` };
  const issues = checkApp(record.config, record.matrix, { providers });
  if (issues.length) {
    const first = issues.slice(0, 3).map((i) => `${i.path}: ${i.message}`).join('; ');
    return { ok: false, message: `This saved app no longer passes validation. ${first}` };
  }
  return { ok: true, config: record.config, matrix: record.matrix };
}
