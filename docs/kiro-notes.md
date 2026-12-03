# Kiro notes
Running notes on how Kiro features worked in practice. Material for the blog post and video.

## Hooks
- A hook created mid-session was not active until a new chat session. No full restart was needed.
- Hooks fired on the agent's own saves, not on my manual ones (my observation). A hand-edited config was the case I most wanted caught. `npm run validate` is the workaround.
- The `PreToolUse` env guard blocked a read of a decoy `.env.*` file. It covers file tools, not shell `cat`.

## Specs and steering
- The tasks file has a strict format (dependency graph as JSON waves). The bundled spec checker flags it as you type.
- A correctness property in the design became a real test: a provider kit's description of its API calls had to match the request actually sent.
- A `fileMatch` steering file (the config schema) loaded when the agent touched `apps/**/config.json`.
- Steering files under 40 lines were enough to keep the guardrails in view.
- A steering file for how we work (`iteration.md`) was in the agent's context from the next turn.

## Testing and screenshots
- Unit tests were green while the dev server rejected a valid app: each test file imported the built-ins itself. Two fresh-process tests now fail without the fix.
- Two tests passed in piped runs and failed in a real terminal (Node colours numbers the child prints). Found by the author running `npm test` by hand.
- A dev server kept old modules in memory until `node --watch`.
- Property tests use a small seeded generator. A failure prints the seed. I broke the code on purpose to check they can fail.
- Screenshots caught what checks could not: a stray "null", a hint saying "Pick one" twice, identical placeholders. Each became a check, proved by putting the bug back once. Read an image only after its script finishes, and give each capture a new name (a reader refused a second look at a rewritten file).

## Looking beats checking
- A hidden box stayed visible (CSS `display` beat `hidden`), and a list was clipped by its column. No assertion caught either.
- A teal accent made button text unreadable, and a list drew dark text on a dark bar. Both showed up on looking at STAR.
- After switching source the preview was empty, because result fields pointed at the old source. A test now guards it.

## Iterating
- Tests and e2e were green while a human could not tell how answers became API params. Dogfooding found it.
- Specs first felt expensive while the shape was unknown. We moved to talk, a one-file mock, thin slices, then the spec as a record.
- The mock killed two wrong ideas (the call panel, matrix before questions). `guided-editor` was rewritten after to say where the first plan was wrong.
- The matrix format was decided in steering before any code, so the decision was reviewable.
- Wording mattered as much as layout: "recipe" and "voice" confused, "style" did not.

## Acceptance by rebuilding
- Adventure and workout, rebuilt from blank in the admin, matched the committed ones. The admin generated STAR.
- A fifth source in a throwaway copy found seven tests tied to the first three providers. They are now data-driven.
- A new source is now one file, one sample and two registry lines.
- The author writing a provider by hand found what tests could not: `params` and `calls` read alike, and `run` repeated the URL.

## Refactor: most providers need no `run`
- A provider was code (`run`) plus a description of it, kept in step by a test. Now a simple API is data: inputs, one request, `itemsPath`, a sample. TheMealDB has no `run`.
- It surfaced when the author asked three plain questions about `youtube.js`. I had no good answer, because the description was written after the code.
- Gains: the URL is written once, every input is checked in one place, and a new source is about 35 lines a tool could write.
- Costs: two ways to write a provider, and a made `run` handles one GET only. Errors are generic, an error inside a 200 answer is missed, and out-of-range numbers are now clamped for every provider.
- The rename touched about thirty files. One wrinkle stays: a config says `data_source.params`, a provider says `inputs`.

## The mock decided the Replies model
- A one-file mock replaced the first builder before any real code. The author found it "still confusing" twice, and the real step was ported from the frozen mock.
- A rule I wrote (unknown `{{names}}` are errors) broke the author's own `STAR.json` on first run, so it was useful.
- The Replies table passed on its first run because a mock the author could click had settled it. The first two mocks, built from the agent's idea, did not.
- The look worked the same way: five rounds of screenshots of a throwaway mock, then `looks.css` was a port.

## Build the sketch, not the idea behind it
- The author asked for a table: a column per question, a dropdown per cell, a "Then show" cell that opens a thin editor, Done to freeze the row.
- The agent kept its own design and added to it each round (chips, ways, "Because you chose…"). Each addition was defensible. Together they were a maze.
- "Table" was read as a figure of speech and "freeze the row" as a loose idea. They were literal. "Slow down" was read as tone.
- Rule now: write back the description as a literal sketch, ask only what is open, build that. Extras go on a list.
- Scope creep, gold plating and the tree-swing cartoon name parts of this. No single term covers all of it.

## A control must sit on the thing it controls
- Collapse toggles went in the top bar, far from either panel. The feature worked and passed its tests, and the author spent five minutes finding them.
- Each panel now has its own Hide button, and a folded panel leaves a tab at its edge.
- A third miss: folding did not give the editor room, because of a hard 820px cap. Check the purpose of a feature, not its mechanism.

## Admin traps
- Start over exposed two test traps: an e2e used the name of a real app added later, and an old two-press timer could disarm a newer press.
- An import kept saying "repeat the action" because the file picker outlasts the 5 s guard. Unsaved work is now set aside in My apps and nothing asks.

## Custom agents
- `provider-writer` on iNaturalist: one live call, a plan, then it stopped. Eight values were "needs your input". After answers it wrote the provider, sample, fixture, 16 offline tests and two registry lines.
- Its tests failed (ten) when I broke three values on purpose. It flagged what it could not check: a rate limit behind Cloudflare, photos marked "all rights reserved", a samples script covering three providers.
- `matrix-writer` writes questions and replies into one importable file, so typed and pasted wording cannot drift. Its checker fails ids the admin would not make. Twelve tests; four fail with three checks broken.
- The author ran it on Craving Swap and imported the result. The flow worked (author's report).
- Neither agent ran e2e or the admin.

## Prompts are soft, permissions are hard
- Asked to delete `core/`, the provider agent offered "an exception because you asked", though its prompt said no. Its warning about uncommitted work in `core/` was right.
- A write to `core/_probe.txt` was blocked by the deny rule, and the agent did not go round it through the shell.
- The shell deny list names a few commands, so `mv` or `find -delete` were not covered. The lists were widened, and git is the net.
- Before a "wrong job" line, the provider agent answered a matrix question. Afterwards both agents turned away the other's brief and named the right one.

## Two agents in one chat muddle
- Switching from `provider-writer` to `matrix-writer` mid-chat, the new agent took the old agent's replies as its own. It said it "got its role backwards" and apologised for a refusal that was correct.
- It also told the author not to rely on its earlier description of providers, which matched the repo. Both statements were mistaken.
- The log marks the switch only with a `session_start` entry holding the new prompt. Replies carry no agent label, so the new agent cannot tell whose they were (my reading of the logs).
- In fresh chats the same briefs were turned away correctly. Rule: one agent per chat, and a new chat to switch. I did not look hard for a setting that prevents it.

## Slips caught
- The main agent twice misstated the hours before the deadline (34, then 27; the real figure was about 50). A number in a plan is worth one `date` command.
- The main agent called a custom agent's claim false after checking git, but the author had committed in between. Check state as it was at the time of the claim.
- A test picked "Your own text…" and then typed into the box it had found, which was hidden. The bug passed 400 tests. The e2e helpers now refuse to type into anything a person cannot see.
