# Requirements Document
## Introduction
- The admin lets an author build a micro-app by following their intent: what it is for, what to ask, what to show, how it looks.
- It is the UI for the core. The config format stays small; the admin hides how an API or a matrix works.
- Scope: the steps, API settings, matrix responses, results, looks, and what a visitor sees.
## Glossary
- **Setting**: one param of an API, such as `city` or `tag`. A provider kit lists them.
- **Provider kit**: what a provider tells the admin: settings, required flags, allowed values, a sample response, quota.
- **Response**: in a matrix, "when these answers are given, show this content". Content is made of blocks.
- **Style**: a named look (style, answer style, spacing, panel, flow). Names only, never free CSS.
## Requirements
### Requirement 1: Steps that follow intent
**User Story:** As an app author, I want to answer a few plain questions in order, so that I never need to know how the API works.
#### Acceptance Criteria
1. The editor SHALL guide the author through Idea, Questions, Replies (matrix apps only), Results, Look, and Share, with a count of problems on each step.
2. The top bar SHALL hold only the title, Home, and the status. New app and Import SHALL sit in the library. Save, Export, and Create the app folder SHALL sit in Share.
3. Narrow screens SHALL switch to tabs: Build, Preview, Library. The unsaved-changes and overwrite guards SHALL keep working.
4. The source list SHALL show what is ready, what needs a key, the author's own matrix, and a note on adding a new source.
5. The API call and other implementation details SHALL NOT appear in the main flow. The whole app as JSON SHALL stay available under Advanced.
### Requirement 2: Questions from settings
**User Story:** As an app author, I want to decide for each API setting who fills it in, so that the questions come from what the API needs.
#### Acceptance Criteria
1. Each setting SHALL show its name, whether it is needed, and a one-line meaning, with required settings first and optional ones added from a list.
2. The author SHALL choose for each: ask the visitor (a question is made and edited in place), mix answers into text, or decide the value.
3. For a setting with allowed values, the author SHALL choose which values to allow, and "maps to" SHALL be a searchable list that disables values used by another option.
4. A number setting SHALL offer a slider or a few choices, and typed values SHALL be checked against its range.
5. A required setting with nothing filled in SHALL be flagged and SHALL fail validation. The config format SHALL NOT change.
### Requirement 3: Results
**User Story:** As an app author, I want to see real example values and click the ones to show, so that I never type a path.
#### Acceptance Criteria
1. The preview SHALL show saved sample results, labelled as sample data, with a "Run live" button.
2. The author SHALL click a spot on the card, then a real value from the first result. Values that do not fit the spot SHALL be dimmed.
3. Order and amount SHALL read in plain words, such as "Distance in metres: lowest first". Keeping only some results SHALL be folded away.
4. Switching source SHALL reset the result fields to the new source's own.
5. Sample data SHALL come from saved samples and SHALL NOT call the real API.
### Requirement 4: Look and what visitors see
**User Story:** As an app author, I want a good look from one click, so that my app does not look like a form.
#### Acceptance Criteria
1. The author SHALL start from a ready-made style and MAY adjust each choice. The chosen style SHALL be marked clearly.
2. The preview SHALL wear the app's look. The admin's own look SHALL NOT change.
3. Every combination of look choices SHALL validate, and every look name SHALL have CSS.
4. After a search, visitors SHALL see their answers as buttons that jump back to the question, and a link that carries the answers.
5. A link SHALL be treated as untrusted: only values the question could produce are kept.
### Requirement 5: Matrix replies
**User Story:** As an app author, I want to write what to show for which answers, so that expert knowledge becomes a guided tool.
#### Acceptance Criteria
1. A matrix SHALL be a list of entries. Each has a match (equals, any of, a range, several keys together, or always) and content blocks. Every matching entry SHALL contribute, in file order, and say which answers it came from.
2. Blocks SHALL be text, recommendation, steps, and warning, and a new block type SHALL register without editing the core. The older `parts` file SHALL keep working.
3. The builder SHALL offer questions and answers from a list. Validation SHALL name a question, answer or `{{name}}` that does not exist.
4. The builder SHALL show which answer combinations have no reply of their own.
5. Text MAY have several ways to say it, and words MAY be swapped by the answers (written in JSON for now). The pick SHALL stay the same for a given link, and change on a new search.
