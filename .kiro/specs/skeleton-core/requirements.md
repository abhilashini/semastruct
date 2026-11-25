# Skeleton core: requirements

Scope: the lean runtime that any `apps/<name>/config.json` runs on. Admin and generator are a separate spec.

## 1. Config loading and validation
**Story:** As an app author, I want a bad config rejected with a clear message, so I can fix it fast.
- WHEN an app boots, the core SHALL load `config.json` and validate it against the schema.
- IF validation fails, THEN the core SHALL show each error with its JSON path and SHALL NOT render the app.
- The validator SHALL be one module usable in the browser, in Node, and by the save hook.
- The schema SHALL reject unknown provider names, unknown question types, and unknown operators.

## 2. Questions
**Story:** As a user, I want a short, quick questionnaire, so I can get results in under a minute.
- The core SHALL render single-choice, multi-choice, slider, and text questions from config.
- Each question SHALL support a label, a required flag, and a default.
- WHEN a required question is empty, the core SHALL block submit and mark the field.
- The form SHALL be keyboard accessible and responsive.

## 3. Mapping answers to a query
**Story:** As an app author, I want answers turned into a structured query without code.
- Options MAY carry a `maps_to` value; otherwise the raw answer is used.
- Every provider param MAY be a template with `{{question_id}}` placeholders filled from answers.
- IF a placeholder has no answer, THEN the core SHALL drop it and collapse extra spaces.
- Answers SHALL be URL-encoded when placed into a request.

## 4. Data sources
**Story:** As an app author, I want to choose an API or a local JSON file in config.
- `data_source.type` SHALL be `api` or `local_matrix`.
- An `api` source SHALL name a provider and params; it SHALL NOT hold a URL or key.
- A `local_matrix` source SHALL point to a JSON file in the app folder (for example `matrix.json`).
- A matrix SHALL select entries by answers and join string parts into the output text.
- The core SHALL show a friendly error when a source fails or returns nothing.

## 5. Transform
**Story:** As an app author, I want to filter, sort, and limit raw data declaratively.
- `transform` SHALL be optional and SHALL apply to both `api` and `local_matrix` results.
- It SHALL support `filter` (list of path, op, value), `sort` (path, dir), and `limit`.
- Operators SHALL be limited to `<`, `>`, `==`, and `in`. Config SHALL never carry code.
- Paths SHALL allow dots and array indexes, such as `weather[0].main`.
- Filter values MAY reference answers, such as `{{max_clouds}}`.

## 6. Result cards
**Story:** As a user, I want results that are easy to scan.
- Config SHALL choose a `layout` (`grid`, `list`, or `highlight`) and map fields by path or template.
- Fields are title, subtitle, image, link, and body.
- The core SHALL render all text as text, never as HTML.
- Links SHALL be limited to `http` and `https`.
- The core SHALL show loading, empty, and error states.

## 7. Provider proxy
**Story:** As the owner, I want keys kept server-side and the quota protected.
- `/api/proxy` SHALL accept only providers registered in `api/_providers/`.
- Each provider SHALL declare its host, key env var, and allowed params; others are dropped.
- The proxy SHALL cache identical requests briefly and SHALL rate limit per IP.
- Responses and logs SHALL NOT contain keys.
- Missing keys SHALL produce a clear server error, not a crash.

## 8. Extensibility
**Story:** As a developer, I want to add a question type, provider, operator, or card without editing the core.
- Each extension point SHALL be a registry keyed by name.
- Adding an item SHALL mean adding one module and registering it.
- Built-in items SHALL use the same registry as new ones.
- An app MAY include `extend.js` to register items for itself only.
