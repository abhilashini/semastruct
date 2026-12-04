// Example apps for the browser checks, made from the samples in test/fixtures/apps. A check that needs an app makes its own in a
// temporary copy of the project, so no check depends on an app in apps/ and any of those can be deleted.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import '../../core/builtins.js'; // generating an app validates it, which needs the built-ins registered
import { providerParams } from '../../api/_providers/index.js';
import { generateApp } from '../lib/generate.js';
const FIXTURES = fileURLToPath(new URL('../../test/fixtures/apps/', import.meta.url));
const read = (/** @type {string} */ kind, /** @type {string} */ file) => JSON.parse(readFileSync(join(FIXTURES, kind, file), 'utf8'));
/** The sample config: 'workout' and 'adventure' are apps on an API (adventure sorts its results, workout does not), 'star' is an app on a file of written replies. @param {'workout' | 'star' | 'adventure'} kind */
export const sampleConfig = (kind) => read(kind, 'config.json');
/** A temporary copy of the project, to run a check in. The caller removes it when done. @param {string} root */
export function tempProject(root) {
  const work = mkdtempSync(join(tmpdir(), 'semastruct-e2e-'));
  execFileSync('rsync', ['-a', '--exclude', '.git', '--exclude', 'node_modules', '--exclude', '.env*', `${root}/`, `${work}/`]);
  return work;
}
/** Write an example app into `<project>/apps/<id>/` and list it, the way the admin's Generate does. @param {string} project @param {'workout' | 'star' | 'adventure'} kind @param {{id: string, title: string}} app */
export function addExample(project, kind, { id, title }) {
  const config = { ...sampleConfig(kind), id, title };
  return generateApp(join(project, 'apps'), { config, matrix: kind === 'star' ? read('star', 'matrix.json') : undefined }, { providers: providerParams(), force: true });
}
