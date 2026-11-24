# Semastruct: product and guardrails

## What it is
- A lean skeleton that turns a short questionnaire (subjective answers) into a structured query, then renders results.
- One core, many apps. Each app lives in `apps/<name>/` as a small runnable folder: `index.html`, `app.js`, `config.json`, optional `extend.js`.
- An admin UI builds a config, previews it, saves it to localStorage, and exports or generates an `apps/<name>/` folder.
- Built for the Kiroween 2026 "Skeleton Crew" category: clear, lean, and flexible.

## Pipeline (the four parts)
- Questions: rendered from config (single-choice, multi-choice, slider, text).
- Mapping: answers fill a query template (`{{mood}} {{duration}} workout`); options carry `maps_to` values.
- Provider: an allowlisted API (via `/api/proxy`) or a `local_matrix` JSON file.
- Results: card layout from config, with field paths into the response.

## Guardrails
- No code in JSON. No branching or conditional logic in v1. A `transform` only uses a fixed operator set (`< > == in`).
- Configs never contain URLs or secrets. They name a provider; the provider registry owns host, key, and allowed params.
- Extend by registering a module (question type, provider, operator, card renderer). Do not edit the core for a new app.
- Keep the core small and readable. A new feature must justify its size.
- Never commit keys, and never gitignore `.kiro/`.
