// @ts-check
// Validate apps/*/config.json against the schema. Used by `npm run validate` and the save hook.
// Usage: node scripts/validate-config.js [--dir <apps folder>] [app-name ...]   (no names = every app)
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { providerSchema } from '../api/_providers/index.js';
import '../core/builtins.js';
import { validateMatrix } from '../core/matrix.js';
import { register } from '../core/registry.js';
import { validateConfig } from '../core/validate.js';
import { isMain } from './lib/is-main.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

/**
 * @param {string} appsDir folder that holds one subfolder per app
 * @param {string[]} [only] app folder names to check; all when empty
 * @returns {Promise<{app: string, problems: string[]}[]>}
 */
export async function validateApps(appsDir, only = []) {
  const names = readdirSync(appsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(appsDir, d.name, 'config.json')))
    .map((d) => d.name)
    .filter((n) => only.length === 0 || only.includes(n));

  const results = [];
  for (const app of names) {
    const dir = join(appsDir, app);
    /** @type {string[]} */
    const problems = [];
    let config;
    try {
      config = JSON.parse(readFileSync(join(dir, 'config.json'), 'utf8'));
    } catch (err) {
      results.push({ app, problems: [`config.json is not valid JSON: ${/** @type {Error} */ (err).message}`] });
      continue;
    }

    // An app's extend.js may register its own question types, layouts, or operators.
    if (existsSync(join(dir, 'extend.js'))) {
      try {
        const mod = await import(pathToFileURL(join(dir, 'extend.js')).href);
        mod.default?.({ register });
      } catch (err) {
        problems.push(`extend.js failed to load: ${/** @type {Error} */ (err).message}`);
      }
    }

    for (const issue of validateConfig(config, { providers: providerSchema() })) problems.push(`${issue.path}: ${issue.message}`);

    const file = config?.data_source?.type === 'local_matrix' ? config.data_source.file : undefined;
    if (typeof file === 'string' && !problems.some((p) => p.startsWith('$.data_source.file'))) {
      try {
        const matrix = JSON.parse(readFileSync(join(dir, file), 'utf8'));
        for (const message of validateMatrix(matrix, config.questions)) problems.push(`${file}: ${message}`);
      } catch (err) {
        problems.push(`${file}: cannot be read as JSON (${/** @type {Error} */ (err).message.split('\n')[0]})`);
      }
    }
    results.push({ app, problems });
  }
  return results;
}

if (isMain(import.meta.url)) {
  const args = process.argv.slice(2);
  const dirAt = args.indexOf('--dir');
  const dir = dirAt === -1 ? join(ROOT, 'apps') : resolve(args.splice(dirAt, 2)[1] ?? '');
  const results = await validateApps(dir, args);
  if (results.length === 0) console.log('No app configs found.');
  for (const { app, problems } of results) {
    if (problems.length === 0) console.log(`✔ apps/${app}/config.json`);
    else {
      console.error(`✖ apps/${app}/config.json`);
      for (const p of problems) console.error(`    ${p}`);
    }
  }
  process.exitCode = results.some((r) => r.problems.length) ? 1 : 0;
}
