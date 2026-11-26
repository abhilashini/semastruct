# Requirements Document

## Introduction
- Improves the admin so an author can see and control how a questionnaire becomes an API call.
- Builds on the working PoC. The config format and the core runtime do not change.
- Scope: steady layout, provider kits, a live call panel, a connect view, and sample results.

## Glossary
- **Provider kit**: what a provider tells the admin about its API: params, required flags, allowed values, a sample response, and quota.
- **Param binding**: how one API param is filled. A fixed value, one question, or text built from several questions. Derived from the templates already in the config.
- **Live call**: the API request(s) the app would send, shown with sample answers. Keys never appear.
- **Sample response**: a saved, normalized response from a provider, used for result previews. It is never fetched live.
- **Refine results**: filter, sort, and limit in plain words. This is the `transform`.

## Requirements

### Requirement 1: A steady editor layout
**User Story:** As an app author, I want the controls to stay put while I scroll the form, so that I never hunt for Save.
#### Acceptance Criteria
1. The toolbar (Save, New, Import, Export, Generate) SHALL stay fixed. Only the editor column scrolls; the library and preview keep their place.
2. Narrow screens SHALL switch to tabs: Build, Preview, Library.
3. Clicking an app tile SHALL open it. Duplicate and Delete SHALL sit in a menu on the tile, and Run SHALL appear on the tile only.
4. The editor SHALL guide the author in steps: Source, Connect, Results, Look, Publish. The live call stays visible.
5. The unsaved-changes and overwrite guards SHALL keep working.

### Requirement 2: Provider kits
**User Story:** As an app author, I want each API to explain itself, so that I know what it needs and what it returns.
#### Acceptance Criteria
1. Each provider SHALL declare its params with a type, a required flag, and help text, plus allowed values, a range, or a default where they apply.
2. A provider MAY declare that one of several param groups is required, such as a city, or a latitude with a longitude.
3. A provider SHALL ship a sample response, the result fields worth showing (with labels), and the API calls it makes (method, endpoint, query), written once in the kit.
4. `/api/provider-info` SHALL serve the kit and SHALL NOT contain keys or secrets. Public endpoints MAY appear, so the author can see the call.
5. The list of allowed params SHALL be derived from the kit, so there is one source of truth.

### Requirement 3: See the call
**User Story:** As an app author, I want to see the API call my app will make, so that nothing is a black box.
#### Acceptance Criteria
1. The editor SHALL list the provider's params with required ones first and highlighted. Optional ones SHALL sit in a drawer.
2. A live call panel SHALL show the API call as the provider will make it (method, endpoint, query), with sample answers filled in and the key shown as set or not set. It SHALL update as the author edits.
3. A required param with nothing bound SHALL be flagged in the editor and SHALL fail validation.
4. The panel SHALL show the key as set or not set, never its value.
5. Hints and examples SHALL come from the chosen provider and the current questions, not from fixed text.

### Requirement 4: Connect questions to params
**User Story:** As an app author, I want to connect each param to a question where I can see it, so that I understand how answers become the call.
#### Acceptance Criteria
1. For each param the author SHALL choose how it is filled: a fixed value, one question, or text built from several questions.
2. The author SHALL be able to create a question straight from a param, pre-filled from the kit.
3. For a param with allowed values, an option's "maps to" SHALL be a searchable dropdown: typing filters long lists by label or value, arrow keys and Enter select, and a value already used by another option SHALL be disabled. A param that allows custom values SHALL accept typed text checked against its pattern.
4. For other params, "maps to" SHALL be a typed input checked against the param's type and range.
5. The connections SHALL be derived from the config's templates. The config format SHALL NOT change.

### Requirement 5: See the results
**User Story:** As an app author, I want to see sample results while I build, so that I can judge the layout and fields.
#### Acceptance Criteria
1. The preview SHALL show sample results in the chosen layout, labelled as sample data, with a "Run live" button.
2. The author SHALL pick result fields from the sample response's fields, not by typing paths.
3. Refine results SHALL offer: keep only results where (field, condition, value), sort by (field), and show at most N.
4. The refine controls SHALL read as plain sentences, and the transform JSON box SHALL move under advanced.
5. Sample data SHALL come from saved samples and SHALL NOT call the real API.
