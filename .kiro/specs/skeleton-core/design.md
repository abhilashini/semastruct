# Skeleton core: design

## Flow
```
answers -> params (templates) -> /api/proxy or matrix.json -> items -> transform -> layout
```
- Answers are flat by question id. Param, filter, and field templates use `{{id}}`.
- A template that is exactly one placeholder keeps its type (a number stays a number).
- Result fields use the item as context (`{{id.videoId}}`).

## Layout
- `core/`: `boot.js`, `validate.js`, `template.js`, `transform.js`, `registry.js`, `render/`.
- `core/questions/`, `core/layouts/`, `core/operators.js`: built-ins, registered by name.
- `api/proxy.js` and `api/_providers/<name>.js` (the underscore keeps Vercel from exposing it): server only. Keys never reach the browser.
- `apps/<name>/`: `index.html`, `app.js` (calls `boot`), `config.json`, optional `matrix.json`, `extend.js`.
- Tests in `test/`, saved API samples in `test/fixtures/`.

## Config (workout)
```json
{
  "id": "workout", "title": "Workout picker",
  "questions": [
    {"id": "energy", "type": "single", "label": "Energy?", "required": true,
     "options": [{"label": "Drained", "maps_to": "gentle"}, {"label": "Fired up", "maps_to": "intense"}]},
    {"id": "minutes", "type": "slider", "label": "Minutes", "min": 10, "max": 60, "step": 5, "default": 20}
  ],
  "data_source": {"type": "api", "provider": "youtube",
    "params": {"q": "{{energy}} {{minutes}} minute workout", "maxResults": 6}},
  "results": {"layout": "grid", "fields": {"title": "snippet.title",
    "image": "snippet.thumbnails.medium.url", "link": "https://youtu.be/{{id.videoId}}"}}
}
```
- Question types: `single`, `multi`, `slider`, `text`. Layouts: `grid`, `list`, `highlight`.
- `data_source` is `api` (provider and params) or `local_matrix` (`file`).

## Config (adventure, no API key)
```json
"questions": [
  {"id": "vibe", "type": "single", "label": "Vibe?", "options": [
    {"label": "Calm", "maps_to": "leisure=park"}, {"label": "Foodie", "maps_to": "amenity=cafe"},
    {"label": "Cultural", "maps_to": "tourism=museum"}]},
  {"id": "time", "type": "single", "label": "Time to spare?", "options": [
    {"label": "1 hour", "maps_to": 1500}, {"label": "Half a day", "maps_to": 5000}]},
  {"id": "city", "type": "text", "label": "Where are you?", "required": true}],
"data_source": {"type": "api", "provider": "places",
  "params": {"city": "{{city}}", "tag": "{{vibe}}", "radius_m": "{{time}}"}},
"transform": {"sort": {"path": "distance_m", "dir": "asc"}, "limit": 8},
"results": {"layout": "list", "fields": {"title": "name", "subtitle": "{{distance_m}} m away",
  "link": "https://www.openstreetmap.org/{{osm}}"}}
```
- `places` validates `tag` as `key=value` and computes `distance_m`. OSM has no price data, so no budget question.

## Transform (stargazing, 5-day forecast)
```json
"transform": {
  "filter": [{"path": "clouds.all", "op": "<", "value": "{{max_clouds}}"},
             {"path": "weather[0].main", "op": "==", "value": "Clear"},
             {"path": "sys.pod", "op": "==", "value": "n"}],
  "sort": {"path": "clouds.all", "dir": "asc"}, "limit": 3
}
```
- Order is filter, sort, limit. Operators are `<`, `>`, `==`, `in`. No code, no branching.
- `max_clouds` comes from a question, so telescope vs binoculars changes the threshold.

## Local matrix (STAR)
```json
{"parts": [{"id": "situation", "by": "situation_type", "text": {
   "project": "On a project, {{context}}.", "incident": "During an incident, {{context}}."}},
  {"id": "result", "by": "result_type", "text": {"time": "This cut time by {{metric}}."}}]}
```
- Each part looks up its text by the answer to `by`, fills placeholders, and joins parts in order.
- The output is one item: `{text, parts: [...]}`. No conditions, only lookups.

## Providers and proxy
- A provider exports `{id, allowedParams, itemsPath, run(params, env)}`. Needed: `youtube`, `openweather`, `places`.
- `places` geocodes with Nominatim, then queries Overpass. Both are cached.
- `GET /api/proxy?provider=<id>&...params` drops unknown params and returns `{items, meta}`.
- Cache is in memory (5 min), and so is the per-IP rate limit. Both reset per Vercel instance, fine for a demo.

## Extensibility
- `registry.js` exposes `register(kind, name, impl)` for `question`, `layout`, `operator`.
- `extend.js` default-exports `(core) => core.register(...)`. Providers are added on the server.
- The validator reads the registries, so a new type or operator becomes valid on registration.
