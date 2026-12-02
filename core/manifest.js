// @ts-check
// Read apps/index.json: the list of apps shown on the home page and in the admin library.
// Written by scripts/lib/manifest.js whenever an app is generated.

const ID = /^[a-z0-9][a-z0-9-]*$/;

/** A picture for an app's card: a plain file path on this site. Anything else (a web address, a script, a path that climbs out) gives none, and the card keeps a blank thumbnail. @param {any} image */
export const safeImage = (image) => (typeof image === 'string' && /^[\w./-]+\.(svg|png|jpe?g|webp)$/i.test(image) && !image.includes('..') && !image.startsWith('//') ? image : '');
/**
 * Entries with a safe id and a title, and a picture only when it is a safe one. A missing or broken file is an empty list, never an error.
 * @param {typeof fetch} fetchFn
 * @returns {Promise<{id: string, title: string, description?: string, image?: string}[]>}
 */
export async function loadApps(fetchFn) {
  try {
    const res = await fetchFn('/apps/index.json');
    if (!res.ok) return [];
    const data = await res.json();
    return (Array.isArray(data.apps) ? data.apps : [])
      .filter((/** @type {any} */ a) => a && ID.test(String(a.id)) && typeof a.title === 'string')
      .map((/** @type {any} */ a) => { const { image, ...rest } = a; return safeImage(image) ? { ...rest, image } : rest; });
  } catch {
    return [];
  }
}
