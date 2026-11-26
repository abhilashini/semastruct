# Semastruct: product and guardrails

## What it is
- A skeleton for guided micro-apps: a short questionnaire, a source of knowledge, and a readable result.
- The source is an API (through an allowlisted provider) or a hand-written knowledge matrix.
- One core, many apps. Each app is a small folder in `apps/<name>/`. The admin builds, previews, saves, and generates them.
- Built for Kiroween 2026, Skeleton Crew: lean enough to read, flexible enough for different uses.
- The goal is real utility: turn an API or expert knowledge into a guided tool without writing code.

## Pipeline
- Questions: from config (single, multi, slider, text).
- Mapping: answers fill API params through templates (`{{mood}} {{duration}}`). Options carry `maps_to` values.
- Source: a provider (`/api/proxy`) or a `local_matrix` file.
- Results: a layout from config. API results use field paths. Matrix results use content blocks.
- Provider kit: each provider describes its params, which are required, allowed values, a sample response, and quota. The admin reads it to guide the author.

## Guardrails
- No code in JSON. Matching is declarative only: equals, any-of, numeric range, joined by AND. No OR, no nesting, no expressions. A `transform` uses a fixed operator set.
- Configs never contain URLs or secrets. They name a provider; the provider owns host, key, and allowed params. Keys never go through the admin.
- Extend by registering a module (question type, provider kit, operator, layout, content block). Do not edit the core for a new app.
- Reuse before you build, and keep the core small. Improve what exists (provider metadata, admin sections, registries). A new feature must justify its size.
- Never commit keys, and never gitignore `.kiro/`.

## Current stage
- A working PoC: admin, runtime, proxy, three providers, three apps, an e2e script.
- Changes are improvements to it, not a new design. Keep every app and test passing. See `iteration.md`.
