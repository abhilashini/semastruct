# Requirements Document

## Introduction
- A browser admin that builds, previews, saves, and exports app configs.
- A script that turns an export into a runnable `apps/<name>/` folder.
- It builds on the skeleton core and does not change its guardrails.

## Glossary
- **Config**: an app's `config.json`, validated by `core/validate.js`.
- **Bundle**: a `<id>.app.json` file holding a config and, if used, a matrix.
- **Library**: apps saved in the browser's localStorage, plus repo apps from `apps/index.json`.
- **Runner**: `admin/run.html`, which launches a saved app without a folder.
- **Theme**: optional `accent` and `mode` presets that restyle an app without code. A question type may also supply an `editor` descriptor for the builder.

## Requirements

### Requirement 1: Builder form
**User Story:** As an app author, I want to build an app by filling in a form, so that I do not write JSON by hand.
#### Acceptance Criteria
1. The builder SHALL edit title, description, questions, data source, transform, and results.
2. Questions SHALL be addable, removable, and reorderable, each type showing its own fields.
3. Provider and params SHALL come from `GET /api/providers`, so only allowed params are offered.
4. Transform rules SHALL be built from a path, an operator (`< > == in`), and a value, with optional sort and limit.
5. Layout SHALL be a picker (`grid`, `list`, `highlight`) with an input per result field.

### Requirement 2: Live preview
**User Story:** As an app author, I want to see the app as I build it, so that I catch problems early.
#### Acceptance Criteria
1. WHEN any field changes, the admin SHALL re-run `validateConfig` and list issues with JSON paths.
2. The preview SHALL render with `mount()` from the same config, so it is the real app.
3. IF the config is invalid, THEN the preview SHALL NOT render and the issues SHALL be shown.
4. The preview SHALL search only when its own form is submitted, using the real proxy.
5. The working copy SHALL be autosaved, so a reload does not lose work.

### Requirement 3: Library in the browser
**User Story:** As an app author, I want to keep several apps, so that I can return to them.
#### Acceptance Criteria
1. Saved apps SHALL live in localStorage, keyed by app id, with `config`, optional `matrix`, and `updatedAt`.
2. The library SHALL list saved apps and repo apps, with open, duplicate, and delete (confirmed).
3. Opening a repo app SHALL create an editable copy. Saving SHALL never write into `apps/`.
4. Save SHALL require a valid config.
5. IF storage is full or unavailable, THEN the admin SHALL say so and keep the work in memory.

### Requirement 4: Export, import, and generate
**User Story:** As an app author, I want to turn a saved app into a real folder, so that it ships with the repo.
#### Acceptance Criteria
1. Export SHALL download a bundle. Import SHALL accept bundles up to 200 KB and refuse invalid ones with the issue list.
2. `npm run create-app -- <file>` SHALL validate, then write `apps/<id>/` (`index.html`, `app.js`, `config.json`, `matrix.json` if used).
3. Create-app SHALL refuse to overwrite an existing app without `--force`.
4. Create-app SHALL add the app to `apps/index.json`, and the home page SHALL list apps from that file.
5. WHEN served by `npm run dev`, the admin SHALL offer Generate through a dev-only endpoint in `server.js`. Hosted, it offers Export only.

### Requirement 5: Runner for saved apps
**User Story:** As an app author, I want to launch a saved app at once, so that I can demo it without a folder.
#### Acceptance Criteria
1. `admin/run.html?app=<id>` SHALL load the app from localStorage, validate it, and mount it.
2. IF the id is unknown, THEN the runner SHALL show a plain message and a link to the library.
3. A saved matrix SHALL be handed to the core, so `local_matrix` works without a file.
4. The runner SHALL say the app is stored in this browser only, and link to export.

### Requirement 6: JSON escape hatch
**User Story:** As an app author, I want to edit what the form does not cover, so that the admin never blocks me.
#### Acceptance Criteria
1. The whole config, the transform, and the matrix SHALL also be editable as raw JSON.
2. IF the JSON has a syntax error, THEN the admin SHALL show the message and SHALL NOT overwrite the form state.
3. Switching between form and JSON SHALL keep everything the form has no field for.
4. A question type without an `editor` descriptor SHALL be edited as JSON.

### Requirement 7: Safety, fidelity, extensibility
**User Story:** As the owner, I want the admin small, safe, and open to extension, so that it can grow without rewrites.
#### Acceptance Criteria
1. The admin SHALL never store or emit URLs or keys. The validator SHALL gate save, export, import, and generate.
2. Imported and typed content SHALL be treated as untrusted and rendered as text.
3. Loading any repo config into the builder and exporting it SHALL give an equal config.
4. Question types and layouts SHALL be listed from the registries.
5. Store, bundle, generator, and round-trip logic SHALL be DOM-free modules with tests.

### Requirement 8: Look and feel
**User Story:** As an app author, I want to pick a layout and a few style presets, so that apps look different without extra work.
#### Acceptance Criteria
1. A config MAY have `theme` with `accent` (`violet`, `teal`, `blue`, `green`, `orange`, `rose`) and `mode` (`auto`, `light`, `dark`). Defaults are `violet` and `auto`.
2. Theme values SHALL be named presets only, never free colors or CSS.
3. The core SHALL apply the preset as `data-accent` and `data-mode` on the app's root, so a preview does not restyle the admin.
4. The builder SHALL have a Look section with a layout picker, accent swatches, and a mode switch, and the preview SHALL update at once.
5. Presets SHALL come from registries, so an app's `extend.js` can add one with its own CSS.
