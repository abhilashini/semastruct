// @ts-check
// apps/index.json: the list of apps for the home page and the admin library.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** @typedef {{id: string, title: string, description?: string, image?: string}} AppEntry */

/** @param {string} appsDir @returns {{apps: AppEntry[]}} */
export function readManifest(appsDir) {
  const file = join(appsDir, 'index.json');
  if (!existsSync(file)) return { apps: [] };
  let data;
  try {
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    throw new Error(`${file} is not valid JSON. Fix or delete it, then try again.`);
  }
  if (!data || !Array.isArray(data.apps)) throw new Error(`${file} needs an "apps" list.`);
  return { apps: data.apps };
}

/**
 * Add an app, or replace the entry with the same id. Entries stay sorted by title.
 * @param {string} appsDir
 * @param {AppEntry} entry
 */
export function upsertApp(appsDir, { id, title, description, image }) {
  const { apps } = readManifest(appsDir);
  const entry = { id, title, ...(description ? { description } : {}), ...(image ? { image } : {}) };
  const next = [...apps.filter((a) => a.id !== id), entry].sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  const file = join(appsDir, 'index.json');
  const temp = `${file}.tmp`;
  writeFileSync(temp, JSON.stringify({ apps: next }, null, 2) + '\n');
  renameSync(temp, file); // replace in one step so a crash cannot leave half a file
  return next;
}
/**
 * Take an app out of the list. Returns false when it was not listed.
 * @param {string} appsDir @param {string} id
 */
export function removeFromManifest(appsDir, id) {
  const { apps } = readManifest(appsDir);
  const next = apps.filter((a) => a.id !== id);
  if (next.length === apps.length) return false;
  const file = join(appsDir, 'index.json');
  const temp = `${file}.tmp`;
  writeFileSync(temp, JSON.stringify({ apps: next }, null, 2) + '\n');
  renameSync(temp, file);
  return true;
}
