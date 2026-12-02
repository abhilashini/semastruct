# Design Document
## Overview
- The admin turns intent into a config: Idea, Questions, Replies, Results, Look, Share.
- It reads provider kits and the app's own questions, and writes the same small config as before. The core runtime and the config format stay simple.
- The look is a few names with CSS in `core/looks.css`. The matrix gains a second file shape with content blocks.
## Architecture
```mermaid
flowchart LR
  Kit["Provider kit<br/>settings, values, sample"] -->|/api/provider-info| Admin[core/admin]
  Admin -->|config.json, matrix.json| App[apps/name]
  App --> Core[core runtime]
  Core -->|/api/proxy| Provider --> API[(API)]
  Core -->|entries| Matrix[(matrix file)]
```
- A provider is a file in `api/_providers/`. A new one needs no change in `core/` or `core/admin/`.
- The admin keeps no extra state in the config. Who fills a setting is read from its template.
- The one thing kept in memory is the choice to mix answers into a setting (`ui/modes.js`), since typing one answer looks like asking.
## Components and Interfaces
### Admin (`core/admin/`)
- `steps.js`, `ui/stepper.js`: the steps, problem counts, Back and Next, and the Share checklist with Save, Export and Create the app folder.
- `ui/idea.js`: name, promise, and the source list. Switching source removes the questions made for the old one and resets result fields.
- `ui/settings.js`, `ui/questions.js`: one card per API setting (ask, mix, decide) and the question editor shown inside it. `maps.js`, `bindings.js`, `search.js`, `ui/combobox.js` do the work.
- `ui/results.js`, `ui/transform.js`: click-to-assign spots, order and amount. `fields.js` lists real values from the sample.
- `ui/look.js`, `looks.js`: presets and details. `ui/notes.js` has two tabs: `ui/replies.js` (a table: a dropdown per question, then what to show, Done freezes the row) and `ui/matrix-json.js`. `ui/words.js` and `ui/combinations.js` are written but not shown. A reply the table cannot show is edited in Paste JSON.
### Core (`core/`)
- `themes.js` lists the look names. `looks.css` styles each. `boot.js` shows one question at a time when `flow` is `one`.
- `answers.js`: says answers in words, and reads and writes the share link, keeping only values a question could produce.
- `matrix.js`, `blocks/`, `layouts/response.js`: matching, validation, and the blocks. A new block registers itself.
## Data Models
### Theme and matrix
```json
{ "theme": { "accent": "teal", "style": "fieldguide", "fields": "list", "density": "spacious", "surface": "flat", "flow": "one" } }
{ "entries": [ { "match": { "mood": ["Anxious", "Tired"], "time": 5 }, "content": [ { "type": "steps", "items": ["Sit down."] } ] } ] }
```
- A theme value equal to its default is left out. A match key is a question id; a value is an answer, a list of answers, or `{min, max}`; `{}` always applies.
- `text` may be a list (ways to say it). `words` tables pick by up to two answers; the pick is `hash(seed|key)`, so a link with `&seed=` reads the same. Unknown `{{names}}` are errors.
- Items made from a matrix carry `type`, the block's fields, `entry` (its index), and `because` (the answers, in words).
## Correctness Properties
### Property 1: Bindings round trip
Reading bindings from any config's templates and writing them back gives the same templates.
**Validates: Requirements 2.5**
### Property 2: Kit and validator agree, and required settings are never missing
Every setting a kit lists is accepted by the validator. A config that validates has every required setting filled, or one whole either-or group.
**Validates: Requirements 2.1, 2.5**
### Property 3: No secrets in kit output
`/api/provider-info` never contains a key value, whatever the environment holds.
**Validates: Requirements 1.5**
### Property 4: Every look validates and has CSS
Every combination of look choices validates, and every look name has a rule in `looks.css`.
**Validates: Requirements 4.3**
### Property 5: A link cannot produce an answer the question could not
Whatever a share link holds, reading it returns only values the question could produce, and never throws.
**Validates: Requirements 4.5**
### Property 6: A matrix cannot silently miss
With the app's questions, a match naming a missing question or answer is an error. Random junk never throws.
**Validates: Requirements 5.3**
## Error Handling
- No kit for a provider: settings fall back to plain boxes. No sample: the preview says so and offers "Run live".
- An invalid app shows its problems, and the Share checklist names the step to fix.
- A matrix in the older format opens as JSON only. A link with bad values is read as far as it is valid.
## Testing Strategy
- Properties 1, 5 and 6 are seeded random tests that print their seed. The rest are tests over the real kits, looks and files.
- Each e2e script can fail: layout, library, adventure, questions, results, matrix, star, looks, share, and the workout build.
- The adventure and workout apps are rebuilt from a blank app through the admin and compared with the committed ones. The STAR app is generated by the admin.
- Adding a provider must pass `npm test` with no test edited (see `docs/add-a-source.md`).
