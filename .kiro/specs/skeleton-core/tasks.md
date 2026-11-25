# Skeleton core: tasks

Each task ends with passing `npm test`. Tick a box when done.

## Logic (pure, no DOM)
- [x] 1. `core/template.js`: `get(obj, path)`, `fill(template, ctx)` with type keeping, `fillDeep`. Req 3.
- [x] 2. `core/registry.js` and `core/operators.js` (`< > == in`). Req 8.
- [x] 3. `core/transform.js`: filter, sort, limit; unknown operator throws. Req 5.
- [x] 4. `core/validate.js`: path-based errors, registry-aware, provider params checked. Req 1.

## Server
- [x] 5. `api/proxy.js`: param allowlist, cache, rate limit, `{items, meta}`. Req 7.
- [x] 6. `api/_providers/`: `youtube`, `openweather`, `places` (Nominatim then Overpass), plus `/api/providers`.
- [x] 7. Tests use saved samples in `test/fixtures/`; no live calls.

## Browser
- [ ] 8. `core/questions/`: single, multi, slider, text; required check; accessible markup. Req 2.
- [ ] 9. `core/layouts/`: grid, list, highlight; text only, http(s) links only; loading, empty, error. Req 6.
- [ ] 10. `core/boot.js` and `local_matrix` loader (STAR). Req 4.

## Prove it
- [ ] 11. `apps/workout/` runs end to end on the core with no core edits. Req 1 to 8.
- [ ] 12. Hook: validate `apps/**/config.json` on save. Steering `schema.md` for config files.
