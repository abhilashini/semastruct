# Semastruct: product and guardrails
## What it is
- A skeleton for guided micro-apps: a few questions, a source of knowledge, and a readable result.
- The source is an API (through an allowlisted provider) or a hand-written matrix of responses.
- One core, many apps. An app is a small folder in `apps/<name>/`. The admin (`core/admin/`) is the UI for the core and nothing more: it builds, previews, saves, and generates apps.
- Built for Kiroween 2026, Skeleton Crew. The point: a few small parts (question types, providers, layouts, styles, content blocks) combine into many different apps.
- The goal is real utility: turn an API or expert knowledge into a guided tool without writing code.
## Pipeline
- Questions: from config (single, multi, slider, text). Options carry `maps_to` values.
- Mapping: answers fill API params through templates (`{{mood}} {{duration}}`), or match entries in a matrix.
- Source: a provider (`/api/proxy`) or a `local_matrix` file.
- Results: a layout from config. API results use field paths. Matrix results are content blocks, each saying which answers it came from.
- Provider: one file describes an API: its inputs (what an author can set, with allowed values), the real requests, how a result looks, a sample, and quota. The admin reads it to guide the author, and inputs are checked once for every provider.
## Guardrails
- No code in JSON. Matching is declarative only: equals, any-of, numeric range, joined by AND. No OR, no nesting, no expressions. A `transform` uses a fixed operator set.
- Configs never contain URLs or secrets. They name a provider; the provider owns host, key, and allowed params. Keys never go through the admin.
- Extend by registering a module (question type, provider, operator, layout, content block, look name). A new source, app, or look never edits `core/` or `core/admin/`.
- The look is names only (`structure`, `layout`, `voice`, `backdrop`, `cover`, plus accent and mode). Never free colours or CSS. The admin's own look does not change with the app's: the preview is a separate window.
- Never commit keys, and never gitignore `.kiro/`. Keep the core small; a new feature must justify its size.
## The admin
- It follows the author's intent, not the API: Idea, Questions, Replies (matrix only), Results, Look, Share.
- Words are plain: say "style", "answers", "reply", not internal names. Implementation details (the API call, the query) stay out of the main flow.
- Each API setting is filled one of three ways: ask the visitor, mix answers into text, or decide it.
- Visitors see what they chose, can change one answer, and can share a link that carries the answers.
## Current stage
- Four apps: workout (YouTube), adventure (places), STAR coach (matrix), and a copy of workout built in the admin.
- Next: prove a fifth source needs no core edits, then a recipes app on TheMealDB. See `iteration.md`.
