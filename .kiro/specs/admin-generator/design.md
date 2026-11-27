# Design Document

## Overview
- The admin edits one plain config object. A form, a JSON editor, and a preview all read and write it.
- Everything that decides behavior is a DOM-free module with tests. The UI is thin glue over those.
- The core stays as it is, apart from `mount()` accepting an inline matrix.
- Local generation and hosted export share one bundle format.
- Paths in this spec say `admin/`. The folder is now `core/admin/`, and the screens follow `guided-editor`.

## Architecture
- `admin/index.html` and `admin/admin.js`: library, builder, preview. `admin/run.html`: the runner.
- Builder state is `{config, matrix}`. Every edit goes through pure functions in `admin/model.js`.
- Each edit re-validates, then redraws the issues list and the preview (debounced 250 ms).
- `scripts/lib/generate.js` writes app folders. Both `npm run create-app` and the dev endpoint call it.
- The dev endpoint lives only in `server.js`, never in `api/`, so it cannot ship to Vercel.

## Components and Interfaces

### Logic modules (DOM-free)
- `admin/model.js`: `blankConfig()`, `addQuestion`, `moveQuestion`, `removeQuestion`, `setProvider`. Pure and immutable.
- `admin/store.js`: `createStore(storage)` with `list`, `get`, `save`, `remove`, `draft`. Storage is injected.
- `admin/bundle.js`: `makeBundle(config, matrix)` and `parseBundle(text)`. Both validate and return `{ok, issues}`.
- `scripts/lib/generate.js`: `generateApp(appsDir, bundle, {force})` returns the files written.
- `scripts/lib/manifest.js`: `upsertApp(appsDir, {id, title, description})` keeps `apps/index.json` sorted.

### UI modules
- `admin/ui/`: `questions.js`, `source.js`, `transform.js`, `results.js`, `look.js`, `json-editor.js`, `library.js`.
- `look.js` draws three layout tiles, six accent swatches, and an auto, light, dark switch.
- Each takes the state and an `onChange(next)` callback, and draws with `h()`.
- A question type may export `editor`: `{fields: [{key, label, kind}], options: boolean, blank()}`. Built-ins do.
- Without `editor`, the question is shown as a JSON box.

### Script and server
- `scripts/create-app.js <file> [--force]` reads a bundle, calls `generateApp`, and prints the new paths.
- `server.js` adds `POST /__dev/generate`. It is absent when `process.env.VERCEL` is set.
- The endpoint requires a loopback address, a matching `Origin`, and the header `x-semastruct-dev: 1`.
- The admin finds out whether it exists with `GET /__dev/ping` (404 hosted), then shows Generate or not.

### Core changes
- `mount(root, config, {configUrl, matrix})` passes `matrix` on to `runApp`.
- `runApp` uses an inline `matrix` instead of fetching the file when one is given.
- Home page reads `apps/index.json` for its list.
- `core/themes.js` lists the accent and mode presets. `validate.js` accepts `theme` and checks it against them.
- `mount()` sets `data-accent` and `data-mode` on its root. `core/style.css` scopes its variables to those attributes.

## Data Models

### Library and draft
```json
{ "semastruct.library": { "<id>": { "config": {}, "matrix": {}, "updatedAt": "ISO date" } },
  "semastruct.draft": { "config": {}, "matrix": {}, "from": "<id or null>" } }
```
- `matrix` is present only for `local_matrix` apps. The draft is overwritten on every change.

### Bundle and manifest
```json
{ "semastruct": 1, "config": {}, "matrix": {} }
{ "apps": [ { "id": "workout", "title": "Workout picker", "description": "..." } ] }
```
- The bundle is the export file. Unknown `semastruct` versions are refused.
- `theme` is `{"accent": "teal", "mode": "auto"}`, both optional. Layout stays in `results.layout`.
- Generated `index.html` escapes the title. `app.js` and `config.json` follow the workout app.

## Correctness Properties

### Property 1: Round trip
Every repo config, loaded as state, bundled, and parsed, equals the original.
**Validates: Requirements 7.3**

### Property 2: Invalid configs are never persisted
Save, bundle, import, and generate all refuse a config that has validation issues.
**Validates: Requirements 3.4, 4.1, 7.1**

### Property 3: Generated apps are valid and faithful
A generated folder passes `validateApps`, and its `config.json` equals the bundle's config.
**Validates: Requirements 4.2**

### Property 4: No silent overwrite
A second generate for the same id fails and leaves every file unchanged unless `force` is set.
**Validates: Requirements 4.3**

### Property 5: Writes stay inside `apps/`
No id or file name, however crafted, writes outside `apps/<id>/`.
**Validates: Requirements 4.2, 7.1**

## Error Handling
- Storage full or blocked: show a banner and keep the state in memory.
- Bad JSON or an oversized or invalid import: refuse, list the issues, change nothing.
- Generate errors (exists, invalid) come back as readable messages in the admin.
- Hosted, the dev endpoints return 404 and the Generate button is not drawn.

## Testing Strategy
- `node:test` covers model, store (fake storage), bundle, generator (temp folder), and manifest.
- The five properties are tests, using the real repo configs as inputs.
- The endpoint is tested for the loopback, `Origin`, and header checks.
- UI is checked in headless Chrome as before: build an app, preview, save, run, export.
