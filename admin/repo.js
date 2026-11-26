// @ts-check
// Read the apps that ship in the repo (apps/index.json) so they can be opened as editable copies.
// `fetchFn` is injected so this runs in Node tests. Paths are absolute from the site root.

const ID = /^[a-z0-9][a-z0-9-]*$/;

export { loadApps as loadRepoApps } from '../core/manifest.js';

/**
 * @param {typeof fetch} fetchFn
 * @param {string} id
 * @returns {Promise<{config: any, matrix?: any}>}
 */
export async function loadRepoApp(fetchFn, id) {
  if (!ID.test(id)) throw new Error('Not a valid app id.');
  const res = await fetchFn(`/apps/${id}/config.json`);
  if (!res.ok) throw new Error(`Could not load apps/${id}/config.json.`);
  const config = await res.json();
  if (config?.data_source?.type !== 'local_matrix') return { config };
  const file = String(config.data_source.file ?? '');
  if (!/^[\w-]+(\.[\w-]+)*\.json$/.test(file)) throw new Error('The app names an unsafe data file.');
  const m = await fetchFn(`/apps/${id}/${file}`);
  if (!m.ok) throw new Error(`Could not load apps/${id}/${file}.`);
  return { config, matrix: await m.json() };
}
