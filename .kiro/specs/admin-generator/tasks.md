# Implementation Plan: Admin and generator

## Overview
- Builds the admin and generator described in `requirements.md` and `design.md`.
- Order: core changes and DOM-free logic first, then the generator, then the UI, then an end-to-end check.
- Each task ends with a passing `npm test` and `npm run validate`.

## Tasks

### Core changes
- [x] 1. `mount()` and `runApp()` accept an inline `matrix`. Test with a matrix and no file. Req 5.3.
- [x] 2. `core/themes.js` presets, `theme` in the validator and `schema.md`, `data-accent` and `data-mode` in `mount()` and `style.css`. Req 8.1 to 8.3, 8.5.

### Logic (DOM-free)
- [x] 3. `admin/model.js`: blank config, add, move, and remove questions, set provider and theme. Pure, immutable. Req 1.
- [x] 4. `editor` descriptors on the four built-in question types. Req 1.2, 7.4.
- [x] 5. `admin/bundle.js`: make and parse bundles, 200 KB limit, validation. Round-trip test on repo configs. Req 4.1, 7.1, 7.3.
- [x] 6. `admin/store.js`: library and draft over injected storage, with full-storage handling. Req 2.5, 3.

### Generator
- [x] 7. `scripts/lib/generate.js` and `scripts/lib/manifest.js`, plus `apps/index.json`. Tests for properties 3 to 5. Req 4.2 to 4.4.
- [x] 8. `scripts/create-app.js` and `npm run create-app`. Home page lists apps from the manifest. Req 4.2 to 4.4.
- [x] 9. `server.js` dev endpoints (`/__dev/ping`, `/__dev/generate`) with loopback, origin, and header checks. Req 4.5.

### Admin UI
- [x] 10. `admin/index.html` shell: library (open, duplicate, delete), autosaved draft, import and export. Req 2.5, 3, 4.1.
- [x] 11. Builder sections: questions, data source, transform, results. Provider list from `/api/providers`. Req 1.
- [x] 12. Look section: layout tiles, accent swatches, mode switch. Req 1.5, 8.4.
- [x] 13. Live validation list and debounced preview with `mount()`. Req 2.
- [x] 14. JSON editors for the whole config and the transform, kept in sync with the form. The matrix box is already in the data source section. Req 6.

### Runner and proof
- [x] 15. `admin/run.html` runner for saved apps. Req 5.
- [x] 16. Headless Chrome run: rebuild the workout app in the admin, preview, save, run, export, generate, then diff against the repo config. Req 1 to 8.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1", "2", "3", "4", "5", "6"] },
    { "id": 1, "tasks": ["7", "10", "11", "12", "15"] },
    { "id": 2, "tasks": ["8", "9", "13", "14"] },
    { "id": 3, "tasks": ["16"] }
  ]
}
```

## Notes
- Dev endpoints exist only in `server.js` and are absent when `VERCEL` is set.
- The admin now lives in `core/admin/`, and its screens were reworked by the `guided-editor` spec. The save, export, bundle, and Generate logic here still stands.
- Adventure and the STAR coach were built in the admin after this spec. Stargazing is still to do.
- The admin never edits `apps/` from the hosted site. Only `npm run create-app` or local Generate writes there.
- Keys come from `.env.local`. Never read or print them.
