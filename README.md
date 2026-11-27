# semastruct
A lean skeleton that turns a few questions into a structured query and shows the result. One core, many small apps.
Built for the Kiroween 2026 Skeleton Crew category.
## What it does
- A visitor answers a few questions. The answers fill an API call, or match entries in a file of written responses.
- The result appears in a layout and a style chosen in the config. Visitors see what they chose, can change one answer, and can share a link.
- The admin builds an app from the author's intent. It saves the app, exports it, or writes it to `apps/<name>/`.
- An app is a folder of plain files: `index.html`, `app.js`, `config.json`, and `matrix.json` for a matrix app.
- The core never changes for a new app, source, style or content block. They register themselves.
## Run it
- `npm run dev`, then open http://localhost:3000/. The admin is at `/core/admin/`.
- Keys go in `.env.local` (copy `.env.example`): `YT_DATA_KW` for YouTube, `OW_DATA_KW` for OpenWeather. Keys stay on the server.
- Places (OpenStreetMap) and the STAR coach need no key. Node 22.9 or newer. No install step: there are no dependencies.
- `npm test` runs the unit tests. `npm run validate` checks every app. `npm run e2e` drives the admin in headless Chrome.
- The same code runs on Vercel. The admin's "Create the app folder" button only works on your own machine.
## The apps
- **Workout picker** (YouTube): how you feel and what you want, as a video search.
- **Micro adventure planner** (OpenStreetMap): your city, a mood and the time you have, as nearby places.
- **STAR answer coach** (a matrix): the kind of interview question, your level and your time, as a structure for an answer.
- The adventure and STAR apps were built in the admin. The workout picker was typed by hand, then rebuilt in the admin to compare.
## Build an app
- Open the admin. Say what the app is for and where its answers come from.
- For an API source, decide for each setting whether to ask the visitor, mix answers into text, or decide it yourself.
- For your own content, write what to show for which answers. The admin shows which combinations have no response yet.
- Pick what each result shows by clicking real values, choose a style, then save, export, or create the app folder.
- To use a different API, follow `docs/add-a-source.md`. It is one new file, a sample, and two lines.
## How it is made
- Plain ES modules with JSDoc types. No build step, no runtime dependencies.
- `core/` is the runtime and `core/admin/` is its UI. `api/` holds the proxy and the providers. `apps/` holds the apps.
- Configs hold no URLs, keys or code. Matching is equals, any-of and ranges only.
- `.kiro/` holds the steering and specs this was built with. `docs/kiro-notes.md` says how Kiro behaved along the way.
## Licence
- MIT.
