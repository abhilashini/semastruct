// @ts-check
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * True when the file at `metaUrl` is the script node was started with. Compares real paths, because a
 * symlinked folder (macOS /var -> /private/var, a linked ~/projects) makes the two spellings differ.
 * Without this, a script run through such a path would exit 0 and do nothing.
 * @param {string} metaUrl pass import.meta.url
 */
export function isMain(metaUrl) {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(metaUrl));
  } catch {
    return false;
  }
}
