---
inclusion: fileMatch
fileMatchPattern: "apps/**/config.json"
---

# App config schema

Source of truth: `core/validate.js`. Check with `npm run validate`. A hook runs it on save.

## Top level
- Keys: `id`, `title`, `description`, `theme`, `questions`, `data_source`, `transform`, `results`. Others are rejected.
- `id` is lowercase letters, digits, and dashes. `theme` and `transform` are optional.
- `theme`: `accent` (`violet`, `teal`, `blue`, `green`, `orange`, `rose`) and `mode` (`auto`, `light`, `dark`). Presets only.
- Placeholders `{{question_id}}` must name a question.

## Questions
- Types: `single`, `multi` (options with `label` and optional `maps_to`), `slider` (`min`, `max`, `step`), `text`.
- Common keys: `id` (lowercase, underscores), `type`, `label`, `required`, `default`.
- A choice answer is its `maps_to` if set, else its label.

## data_source
- `{"type": "api", "provider": "<id>", "params": {...}}`: params must be allowed by the provider. Ids and params come from `GET /api/providers`.
- `{"type": "local_matrix", "file": "matrix.json"}`: a plain `.json` file in the same folder.
- Required params must be bound: a question (`{{q}}`) or a fixed value. A provider may need one whole group, such as a city, or a latitude with a longitude.
- Never put a URL or a key here.

## transform and results
- `transform`: `filter` (`path`, `op`, `value`), `sort` (`path`, `dir`), `limit`. Operators: `< > == in`.
- `results.layout`: `grid`, `list`, or `highlight`.
- `results.fields`: `title`, `subtitle`, `image`, `link`, `body`. A value is a path (`snippet.title`) or a template (`{{id.videoId}}`).
