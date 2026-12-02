# How we work: talk, see it, then build
## Working agreement
- Talk the idea through first. Then make a throwaway mock (one HTML file, no wiring) so we can see it before any real code.
- Build in thin slices on what exists. Each slice ends with green tests, an e2e check that can fail, and a commit.
- Write the spec after a slice, as a record of what we learned. Do not spec work we have not reached.
- After each slice, build a real app with it. What confuses the builder decides the next slice.
- Say what could not be verified. Never claim a Kiro feature we did not use.
## Done so far
- The admin follows intent: Idea, Questions, Replies, Results, Look, Share. Spec: `guided-editor`. It has two screens (My apps, the editor), its own plain look, and a preview that is a window of its own (an iframe), so the app's look never touches the admin's.
- Looks are names (structure, layout, voice, backdrop, cover), with CSS in `core/looks.css`. Five ways to ask (one is a dropdown), five layouts, five voices, four accents.
- Visitors see what they chose, can change an answer, and can share a link. The front door and My apps show each app as a card; an app with no picture has a blank thumbnail.
- Matrix v2: entries, content blocks, a builder with a coverage check. The STAR coach was built in the admin.
## Next
- Fifth source: the author adds one by hand, following `docs/add-a-source.md`, to prove no core file changes.
- A recipes app on TheMealDB. Its free test key is for development and education; say so in the submission.
- README, a demo video under three minutes, a blog post, and the submission.
- Stargazing app (forecast, refined to the clearest night), if time allows.
## Later, or not at all
- Later: paste an example request to set up a new source from the admin. Image upload and covers (resized, stored as a file, never in the config).
- Later: a "provider kit writer" agent that drafts a kit, a sample, and tests from an API's docs.
- Not planned: web image search, navigation variants, one variant per row of the 500-style sheet, APIs by arbitrary URL.
## Done means
- `npm test`, `npm run validate`, and `npm run e2e` pass.
- The slice is committed, and docs that describe it are updated.
- `docs/kiro-notes.md` gets a line when Kiro behaved in a way worth telling.
