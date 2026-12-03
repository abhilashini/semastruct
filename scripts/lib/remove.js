// @ts-check
// Take an app out of the project: its folder moves to apps/.trash/ (so it can be put back) and it leaves apps/index.json.
// Used by the dev-only admin endpoint. Nothing is ever deleted for good.
import { existsSync, mkdirSync, renameSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { removeFromManifest } from './manifest.js';
const APP_ID = /^[a-z0-9][a-z0-9-]*$/; // the same rule as an app id in core/validate.js
export const TRASH = '.trash';
export class RemoveError extends Error {
  /** @param {'unsafe' | 'missing'} code @param {string} message */
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}
/**
 * @param {string} appsDir the apps/ folder
 * @param {string} id
 * @returns {{trashed: string | null}} the folder it moved to, relative to appsDir (null when only a list entry was left)
 */
export function removeApp(appsDir, id) {
  if (typeof id !== 'string' || !APP_ID.test(id)) throw new RemoveError('unsafe', 'That is not a valid app id.');
  const root = resolve(appsDir);
  const dir = resolve(root, id);
  if (!dir.startsWith(root + sep) || dir === root) throw new RemoveError('unsafe', 'The app id is not a safe folder name.');
  const hadFolder = existsSync(dir);
  const listed = removeFromManifest(root, id);
  if (!hadFolder && !listed) throw new RemoveError('missing', `There is no app called "${id}".`);
  if (!hadFolder) return { trashed: null };
  const trash = join(root, TRASH);
  mkdirSync(trash, { recursive: true });
  let name = id;
  for (let i = 2; existsSync(join(trash, name)); i++) name = `${id}-${i}`; // an earlier app with this id is kept too
  renameSync(dir, join(trash, name));
  return { trashed: `${TRASH}/${name}` };
}
