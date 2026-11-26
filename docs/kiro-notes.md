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

## Steering
- A `fileMatch` steering file (the config schema) loaded when the agent touched `apps/**/config.json`.
- Short steering files (under 40 lines) were enough to keep the guardrails in view.

## Testing
- Unit tests were green while the real dev server rejected a valid app. Every test file imported the built-ins itself, which hid a missing import in the code under test.
- Fix: two tests that start a fresh process with nothing pre-loaded. They fail without the fix and pass with it.
- A running `npm run dev` kept old modules in memory after I added code. `node --watch` fixes that.
