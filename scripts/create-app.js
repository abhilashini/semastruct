// @ts-check
// Turn an exported app file into a runnable apps/<id>/ folder.
// Usage: npm run create-app -- <file.app.json> [--force] [--dir <apps folder>]
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseBundle } from '../core/admin/bundle.js';
import { providerSchema } from '../api/_providers/index.js';
import '../core/builtins.js';
import { GenerateError, generateApp } from './lib/generate.js';
import { isMain } from './lib/is-main.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const USAGE = 'Usage: npm run create-app -- <file.app.json> [--force]';

/**
 * @param {string[]} args
 * @param {{appsDir?: string, out?: (line: string) => void, err?: (line: string) => void}} [io]
 * @returns {number} the exit code
 */
export function run(args, { appsDir = join(ROOT, 'apps'), out = console.log, err = console.error } = {}) {
  const rest = [...args];
  const force = rest.includes('--force');
  const dirAt = rest.indexOf('--dir');
  const dir = dirAt === -1 ? appsDir : resolve(rest.splice(dirAt, 2)[1] ?? '');
  const files = rest.filter((a) => !a.startsWith('--'));
  if (files.length !== 1) {
    err(USAGE);
    return 2;
  }

  let text;
  try {
    text = readFileSync(files[0], 'utf8');
  } catch {
    err(`Cannot read ${files[0]}.`);
    return 1;
  }
  const providers = providerSchema();
  const parsed = parseBundle(text, { providers });
  if (!parsed.ok) {
    err(`${files[0]} is not a valid app file:`);
    for (const i of parsed.issues) err(`    ${i.path}: ${i.message}`);
    return 1;
  }

  try {
    const { files: written } = generateApp(dir, { config: parsed.config, matrix: parsed.matrix }, { force, providers });
    out(`Created apps/${parsed.config.id}/`);
    for (const f of written) out(`    apps/${f}`);
    out(`Open http://localhost:3000/apps/${parsed.config.id}/ (run npm run dev first). The home page lists it too.`);
    return 0;
  } catch (e) {
    if (e instanceof GenerateError) {
      err(e.message);
      for (const i of e.issues) err(`    ${i.path}: ${i.message}`);
      return 1;
    }
    throw e;
  }
}

if (isMain(import.meta.url)) process.exitCode = run(process.argv.slice(2));
