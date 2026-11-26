# Implementation Plan: Guided editor

## Overview
- Turns the working admin into a guided editor, one usable slice at a time.
- Each wave below leaves the editor working. Stop after any wave and the product still ships.
- Every task ends with `npm test` and `npm run validate` passing.

## Tasks

### Steady layout
- [x] 1. Fixed toolbar. Library, editor, and preview scroll on their own. Narrow screens use tabs. Req 1.1, 1.2.
- [x] 2. Clicking a tile opens it. Duplicate and Delete move to a tile menu. Run lives on the tile only. Req 1.3, 1.5.

### Provider kits
- [x] 3. Kit shape and tests. Convert youtube, openweather, and places: required flags, values, either-or groups, calls, samples, result fields. Derive allowed params from the kit. A test checks each kit's described calls against the real requests. Req 2.
- [x] 4. Serve kits from `/api/provider-info`. The validator rejects an unbound required param. Req 2.4, 3.3.

### See the call
- [x] 5. Param list (required first, optional drawer) and the live call panel with sample answers. Req 3.1, 3.2, 3.4.
- [x] 6. Steps (Source, Connect, Results, Look, Publish) around the existing sections. Req 1.4.

### Connect
- [x] 7. `admin/bindings.js`: read bindings from templates and write them back. Property-based round-trip test. Req 4.5.
- [x] 8. Connect view: choose how each param is filled, create a question from a param, searchable "maps to" dropdowns and typed inputs. Req 4.1 to 4.4.
- [x] 9. Replace fixed example text with hints from the provider and the questions. Req 3.5.

### Results
- [x] 10. Sample results in the preview with "Run live". One saved sample per provider. Req 5.1, 5.5.
- [x] 11. Field picker and "Refine results" in plain words. The transform JSON box moves under advanced. Req 5.2 to 5.4.

### Prove it
- [ ] 12. Rebuild the adventure app from scratch in the new editor, diff it with `apps/adventure`, and update the e2e script.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1", "3"] },
    { "id": 1, "tasks": ["2", "4", "7", "10"] },
    { "id": 2, "tasks": ["5", "9"] },
    { "id": 3, "tasks": ["6", "11"] },
    { "id": 4, "tasks": ["8"] },
    { "id": 5, "tasks": ["12"] }
  ]
}
```

## Notes
- Wave 0 fixes the layout and gives providers their kits. Wave 1 simplifies tiles, serves the kits, and makes bindings testable. Wave 2 shows the call. Wave 3 adds the steps and refine. Wave 4 connects. Wave 5 proves it.
- Waves 0 to 2 already fix the "blind API call" problem. Stop there and the product still ships.
- If time runs short, cut task 11, then task 6. The connect view (8) can then live as a section in the existing editor.
- Keys come from `.env.local`. Never read or print them.
