# Kiro notes

Running notes on how Kiro features worked in practice. Material for the blog post and video.

## Hooks
- A hook created mid-session was not active until I started a new chat session. No full restart was needed.
- Hooks fired on the agent's own file saves. My manual saves did not trigger them (my observation).
- That is odd for a human-in-the-loop tool. A hand-edited config is the case I most wanted caught.
- Workaround: `npm run validate` does the same check from the terminal.
- The `PreToolUse` env guard blocked a read of a decoy `.env.*` file. It only covers file tools, not shell `cat`.

## Specs
- The tasks file has a strict format (heading, dependency graph as JSON waves). The editor flags it as you type.
- The spec checker is bundled in the IDE, so it was easy to see exactly which rules apply.
- A correctness property in the design became a real test: a provider kit describes the API calls it makes, and a test fails if that description differs from the request actually sent.

## Steering
- A `fileMatch` steering file (the config schema) loaded when the agent touched `apps/**/config.json`.
- Short steering files (under 40 lines) were enough to keep the guardrails in view.
- A steering file for how we work (`iteration.md`: slices, done means, what is next) was in the agent's context from the next turn on.

## Testing
- Unit tests were green while the real dev server rejected a valid app. Every test file imported the built-ins itself, which hid a missing import in the code under test.
- Fix: two tests that start a fresh process with nothing pre-loaded. They fail without the fix and pass with it.
- A running `npm run dev` kept old modules in memory after I added code. `node --watch` fixes that.
- The property-based tests use a small seeded generator, not a library. A failure prints the seed and case to replay. I broke the code on purpose twice to check they can fail.

## Browser checks
- Screenshots caught what passing checks could not: a stray "null" in the page, a hint that said "Pick one" twice, and two identical placeholders.
- Each of those became a check. I put the bug back once to confirm the new check fails without the fix.
- An image I looked at was stale because I read it in the same step that wrote it. Now the script finishes before the image is read.

## Iterating (checkpoint after the first PoC)
- Tests and the e2e script were all green while a human still could not tell how answers became API params. Dogfooding found what the checks could not.
- A full requirements-design-tasks pass up front would have frozen the form I just learned was wrong. Smaller specs per iteration keep the cost of changing course low.
- Each iteration: one short spec, build something I can use, build a real app with it, write down what confused me, then decide the next one.
- The matrix format was decided in steering first, then to be built later. The decision is visible and reviewable before any code exists.
- The e2e screenshot of the new stepper showed what the checks missed: a hidden "your own path" box was still visible (CSS `display` beat `hidden`), and Refine sat above the fields it refines.
- A screenshot of the new "maps to" list showed it clipped by its column and flagging every half-typed word as an error. No assertion would have caught either; both were fixed after looking.
- Acceptance: the adventure app was rebuilt from a blank app through the stepper (questions made from the provider params, search-and-pick mappings, plain refine) and matched apps/adventure exactly, on the first full run after small script fixes.
