# Implementation Plan: Skeleton core

## Overview
- Builds the runtime described in `requirements.md` and `design.md`.
- Order: pure logic, then server, then browser, then the workout app as proof.
- Each task ends with a passing `npm test`.

## Tasks

### Logic (pure, no DOM)
- [x] 1. `core/template.js`: `get(obj, path)`, `fill(template, ctx)` with type keeping, `fillDeep`. Req 3.
- [x] 2. `core/registry.js` and `core/operators.js` (`< > == in`). Req 8.
- [x] 3. `core/transform.js`: filter, sort, limit; unknown operator throws. Req 5.
- [x] 4. `core/validate.js`: path-based errors, registry-aware, provider params checked. Req 1.

### Server
- [x] 5. `api/proxy.js`: param allowlist, cache, rate limit, `{items, meta}`. Req 7.
- [x] 6. `api/_providers/`: `youtube`, `openweather`, `places` (Overpass, Nominatim fallback), plus `/api/providers`.
- [x] 7. Tests use saved samples in `test/fixtures/`; no live calls.

### Browser
- [x] 8. `core/questions/`: single, multi, slider, text; required check; accessible markup. Req 2.
- [x] 9. `core/layouts/`: grid, list, highlight; text only, http(s) links only; loading, empty, error. Req 6.
- [x] 10. `core/boot.js` and `local_matrix` loader (STAR). Req 4.

### Prove it
- [x] 11. `apps/workout/` runs end to end on the core with no core edits. Req 1 to 8.
- [ ] 12. Hook: validate `apps/**/config.json` on save. Steering `schema.md` for config files.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1", "2", "5"] },
    { "id": 1, "tasks": ["3", "4", "6", "8", "9"] },
    { "id": 2, "tasks": ["7", "10", "12"] },
    { "id": 3, "tasks": ["11"] }
  ]
}
```

## Notes
- Providers live in `api/_providers/` because Vercel exposes every other file under `api/`.
- Tasks 3, 4, 8, and 9 need the registry (2). Task 10 needs 3, 4, 6, 8, and 9.
- Public Overpass is often at capacity, so `places` falls back to Nominatim.
- Keys come from `.env.local` or Vercel env vars. Never read or print them.
