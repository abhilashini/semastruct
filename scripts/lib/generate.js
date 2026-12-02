// @ts-check
// Write a runnable apps/<id>/ folder from a validated app. Used by `npm run create-app`
// and the dev-only admin endpoint.
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { checkApp } from '../../core/admin/bundle.js';
import '../../core/builtins.js'; // validation needs the built-in question types and layouts registered
import { DOODLES } from '../../core/themes.js';
import { upsertApp } from './manifest.js';

export class GenerateError extends Error {
  /** @param {'invalid' | 'exists' | 'unsafe'} code @param {string} message @param {{path: string, message: string}[]} [issues] */
  constructor(code, message, issues = []) {
    super(message);
    this.code = code;
    this.issues = issues;
  }
}

/** @param {string} text */
const escapeHtml = (text) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

/** @param {string} title */
const indexHtml = (title) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <link rel="icon" href="data:," />
    <link rel="stylesheet" href="../../core/style.css" />
  </head>
  <body>
    <main id="app"></main>
    <noscript>This app needs JavaScript.</noscript>
    <script type="module" src="./app.js"></script>
  </body>
</html>
`;

const appJs = `import { boot } from '../../core/boot.js';

boot(document.getElementById('app'), { config: './config.json' });
`;

/**
 * @param {string} appsDir the apps/ folder
 * @param {{config: any, matrix?: any}} app
 * @param {{force?: boolean, providers?: Record<string, string[]>}} [opts]
 * @returns {{dir: string, files: string[]}} paths relative to appsDir
 */
export function generateApp(appsDir, { config, matrix }, { force = false, providers = {} } = {}) {
  const issues = checkApp(config, matrix, { providers });
  if (issues.length) throw new GenerateError('invalid', 'The app is not valid.', issues);

  // The id is validated above; this second check keeps writes inside appsDir whatever happens.
  const root = resolve(appsDir);
  const dir = resolve(root, config.id);
  if (!dir.startsWith(root + sep) || dir === root) throw new GenerateError('unsafe', 'The app id is not a safe folder name.');
  if (existsSync(dir) && !force) throw new GenerateError('exists', `apps/${config.id}/ already exists. Use --force to overwrite its generated files.`);

  mkdirSync(dir, { recursive: true });
  const files = { 'index.html': indexHtml(config.title), 'app.js': appJs, 'config.json': JSON.stringify(config, null, 2) + '\n' };
  const matrixFile = config.data_source.type === 'local_matrix' ? config.data_source.file : undefined;
  if (matrixFile) files[matrixFile] = JSON.stringify(matrix, null, 2) + '\n';
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
  // An overwritten app that no longer uses a matrix should not keep a stale one.
  if (!matrixFile) rmSync(join(dir, 'matrix.json'), { force: true });

  // An app that uses one of the drawings as its cover gets that drawing as its thumbnail. Any other app simply has a blank one.
  const image = DOODLES.includes(config.theme?.cover) ? `/core/covers/${config.theme.cover}.svg` : undefined;
  upsertApp(root, { id: config.id, title: config.title, description: config.description, image });
  return { dir, files: Object.keys(files).map((f) => `${config.id}/${f}`) };
}
