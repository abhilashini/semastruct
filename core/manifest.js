// @ts-check
// Read apps/index.json: the list of apps shown on the home page and in the admin library.
// Written by scripts/lib/manifest.js whenever an app is generated.

const ID = /^[a-z0-9][a-z0-9-]*$/;

/**
 * Entries with a safe id and a title. A missing or broken file is an empty list, never an error.
 * @param {typeof fetch} fetchFn
 * @returns {Promise<{id: string, title: string, description?: string}[]>}
 */
export async function loadApps(fetchFn) {
  try {
    const res = await fetchFn('/apps/index.json');
    if (!res.ok) return [];
    const data = await res.json();
    return (Array.isArray(data.apps) ? data.apps : []).filter((/** @type {any} */ a) => a && ID.test(String(a.id)) && typeof a.title === 'string');
  } catch {
    return [];
  }
}
