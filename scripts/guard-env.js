// @ts-check
// PreToolUse hook: stop file tools from reading or writing .env files (keys live there).
// Reads the hook's JSON from stdin. Exit 2 blocks the tool call. Anything unclear exits 0.
import { fileURLToPath } from 'node:url';
import { isMain } from './lib/is-main.js';

/** True for .env, .env.local, .env.production, ... but not .env.example. */
export const isSecretFile = (/** @type {string} */ path) => /(^|[\\/])\.env(\.[\w.-]+)?$/.test(path) && !/\.example$/.test(path);

/**
 * @param {any} input the hook payload
 * @returns {string | undefined} the offending path, if any
 */
export function blockedPath(input) {
  const args = input?.tool_input ?? input?.toolInput ?? input?.input ?? {};
  const paths = [args.path, args.file_path, args.filePath, args.target, ...(Array.isArray(args.paths) ? args.paths : [])];
  return paths.find((p) => typeof p === 'string' && isSecretFile(p));
}

if (isMain(import.meta.url)) {
  let raw = '';
  if (!process.stdin.isTTY) for await (const chunk of process.stdin) raw += chunk;
  let found;
  try {
    found = blockedPath(JSON.parse(raw));
  } catch {
    process.exit(0); // unreadable input: never block on a guess
  }
  if (found) {
    console.error(`Blocked: ${found} holds secrets. Use .env.example for names, and never print key values.`);
    process.exit(2);
  }
}
