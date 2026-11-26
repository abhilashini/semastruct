# How we work: iterative, not up front

## Working agreement
- Work in thin slices. Each slice is usable alone and ends with green tests, an updated e2e check, and a commit.
- One short spec per group of slices, five requirements or fewer. Do not spec work we have not reached.
- After each slice, build a real app with it. What confuses the builder decides the next slice.
- Prefer improving what exists to adding subsystems. If a change needs a rewrite, stop and say so.
- Say what could not be verified. Never claim a Kiro feature we did not use.

## Now
- Spec `guided-editor`: steady layout, provider kits, the live call, the connect view, sample results.
- Acceptance: rebuild the adventure app from scratch in the new editor, using only the form.

## Next (write a short spec when we start each)
- Matrix v2 and the STAR app (see below), then the stargazing app (forecast, refined to the clearest night).
- A demo API app with TheMealDB recipes. Its free test key is for development and educational use; note that in the submission.
- App covers: a generated title cover first, optional upload after.
- Style dimensions (density, surface, field style, progression, visual language), checked by a property-based test.

## Later, or not at all
- Later: image upload (resized, stored as a file, never inside the config).
- Later: a "provider kit writer" custom agent that drafts a kit, a sample, and tests from an API's docs.
- Not planned: web image search, navigation variants, one variant per row of the 500-style sheet, APIs by arbitrary URL.

## Matrix v2 (decided, not built)
- A matrix is a list of `entries`. Each has a `match` and a list of content `blocks`. Every matching entry contributes, in file order.
- Match: `"k": "v"` exact; `"k": ["a","b"]` any of; several keys must all match; `{"min","max"}` a numeric range; `{}` always applies.
- Blocks: text, recommendation (title, description), steps (items), warning. New block types register like layouts.
- The editor shows a knowledge entry: Applies when (question, is, value, AND ...) and Contributes to the response (blocks). Values come from a dropdown, so a key cannot silently miss.
- The old `parts` matrix keeps working.

## Done means
- `npm test` and `npm run validate` pass, and the e2e script covers the slice.
- Tasks are ticked in the spec, and the slice is committed.
- `docs/kiro-notes.md` gets a line when Kiro behaved in a way worth telling.
