# Design Document

## Overview
- The admin gets API knowledge from provider kits and shows how answers become a call.
- The config does not change. Bindings are read from the `{{templates}}` already saved.
- Each task leaves the editor working, so the work ships in slices.

## Architecture
```mermaid
flowchart LR
  Kit["Provider kit<br/>params, values, calls, sample"] -->|/api/provider-info| Editor[Guided editor]
  Editor -->|templates only| Config[config.json]
  Config --> Core[Core runtime]
  Core -->|/api/proxy| Provider --> API[(API)]
  Kit -.->|sample response| Preview[Sample results]
  Config --> Preview
```
- Kits live on the server beside each provider and are read-only to the admin.
- Bindings are derived from templates, so every existing app opens in the new editor unchanged.
- Sample results use saved responses. Only "Run live" calls the API.
- Layout work (fixed toolbar, tabs, tile menu) is CSS and small DOM changes with no new state.

## Components and Interfaces

### Provider kit (server)
- A kit extends today's provider module: `params[]`, `oneOf[]`, `calls[]`, `sample`, `resultFields[]`, `quota`, `keyEnv`.
- `allowedParams` and `help` are derived from `params`, so nothing is written twice.
- `/api/provider-info` returns the kit. It never holds a key value. Public endpoints are shown on purpose.

### Editor (admin)
- `admin/bindings.js`: reads a config's templates into bindings and writes bindings back. Pure.
- `admin/ui/call.js`: the param list (required first, optional drawer) and the live call panel.
- `admin/ui/connect.js`: per param, choose fixed, one question, or text from several. Creates questions from params.
- `admin/ui/combobox.js` with `admin/search.js`: type-ahead for long value lists. Ranks exact, then prefix, then word-start, then contains.

### Layout shell
- A fixed toolbar and three columns that scroll on their own. Tabs below a width breakpoint.
- The steps (Source, Connect, Results, Look, Publish) wrap the existing sections. They are not a rewrite.

## Data Models

### Kit param and binding
```json
{ "name": "tag", "type": "enum", "required": true, "help": "An OpenStreetMap tag.",
  "values": [{ "value": "leisure=park", "label": "Park" }, { "value": "amenity=cafe", "label": "Cafe" }] }
{ "param": "tag", "from": "question", "question": "vibe" }
```
- Param types: `text`, `number` (with `min`, `max`), `enum`. A param may have a `default`. An enum may allow custom values, checked by a `pattern`.
- `calls[]` holds `{label, method, url, query, form?, note?}`. Values are `{{param}}`, `{{key}}`, or `{{prev.x}}` from an earlier call, with an optional `|key` or `|value` to split `a=b`. `renderCall` in `admin/call.js` fills them. An entry whose param is unbound and has no default is left out.
- Binding kinds: `fixed`, `question`, `text` (several questions in one template). Bindings are never saved. They are derived.
- `oneOf` lists groups of params. At least one whole group must be bound.

## Correctness Properties

### Property 1: Bindings round trip
Deriving bindings from any config's templates and writing them back gives the same templates.
**Validates: Requirements 4.5**

### Property 2: Kit and validator agree
Every param a kit lists is accepted by the validator, and every param the validator accepts is in a kit.
**Validates: Requirements 2.1, 2.5**

### Property 3: Required params are never missing
A config that validates has every required param bound, or one whole `oneOf` group bound.
**Validates: Requirements 3.3**

### Property 4: No secrets in kit output
`/api/provider-info` never contains a key value, whatever the environment holds.
**Validates: Requirements 2.4**

### Property 5: Described calls match real calls
Rendering a kit's `calls` with some params gives exactly the requests the provider sends, with the key redacted.
**Validates: Requirements 2.3, 3.2**

## Error Handling
- No kit for a provider: the editor falls back to today's plain param list.
- No sample: the preview says so and offers "Run live".
- An invalid app shows the problems list, and the live call panel says which param is unbound.

## Testing Strategy
- Property 1 is a property-based test over generated configs. Properties 2 to 5 are plain tests over the real kits.
- The type-ahead search is a pure function. Tests cover ranking, limits, accents, and an exact match never being dropped.
- Each kit has a shape test, and its sample matches what the provider returns.
- The e2e script rebuilds the adventure app in the new editor and diffs it with `apps/adventure`.
