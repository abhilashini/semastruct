---
inclusion: fileMatch
fileMatchPattern: "apps/**/config.json"
---
# App config schema
Source of truth: `core/validate.js` and `core/matrix.js`. Check with `npm run validate`. A hook runs it on save.
## Top level
- Keys: `id`, `title`, `description`, `theme`, `questions`, `data_source`, `transform`, `results`. Others are rejected.
- `id` is lowercase letters, digits, and dashes. `theme` and `transform` are optional.
- `theme` is names only: `accent` (`violet`, `teal`, `blue`, `green`, `orange`, `rose`), `mode` (`auto`, `light`, `dark`).
- `theme` also takes `style` (`plain`, `poster`, `fieldguide`, `midnight`, `terminal`, `pocket`), `fields` (`pills`, `tiles`, `list`, `chat`, `segmented`), `density` (`spacious`, `balanced`, `dense`), `surface` (`card`, `flat`, `raised`, `outlined`), `flow` (`all`, `one`). A default can be left out.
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
- `results.layout`: `grid`, `list`, `highlight`, `timeline`, or `response` (matrix apps only).
- `results.fields`: `title`, `subtitle`, `image`, `link`, `body`. A value is a path (`snippet.title`) or a template (`{{id.videoId}}`). A `response` app uses `{}`.
## The matrix file
- `{"entries": [{"match": {...}, "content": [...]}], "words": {...}}`. Every matching entry contributes its content, in file order. The older `{"parts": [...]}` still works.
- `match`: `"k": "v"` exact; `"k": ["a", "b"]` any of; `"k": {"min": 1, "max": 5}` a range; several keys must all hold; `{}` always.
- Blocks: `text` (`text`, optional `heading`), `recommendation` (`title`, `description`), `steps` (`items`), `warning` (`text`). `text` may be a list of ways to say it; one is picked each time.
- `words`: `{"verb": {"by": ["role", "gain"], "table": {"Engineering": {"Speed": ["Streamlined"]}}, "fallback": ["Improved"]}}`. Text uses `{{verb}}`. The pick is stable for a `seed` (carried in the share link as `&seed=`).
- A match must name a real question and answer, and a `{{name}}` must be a question or a word. A typo is an error. At most 500 entries and 20 blocks per entry.
