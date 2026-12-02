# Tech and workflow
## Stack
- Plain ES modules with JSDoc types and `// @ts-check`. No TypeScript, no bundler, no build step.
- No runtime dependencies unless clearly justified. Node >= 22.9.
- Browser code lives in `core/` (the runtime, plus `core/admin/`, the admin UI) and `apps/`. Server code lives in `api/` as plain `(req, res)` Node handlers that run on Vercel and on `server.js`.
- `core/looks.css` holds the CSS for every look name. A name without CSS fails a test.
- Providers live in `api/_providers/`, shaped by `api/_lib/provider-types.js`. A new one is a file there, a sample, and two lines in `index.js`. A simple API needs no code.
## Run and test
- `npm run dev` serves on http://localhost:3000. The admin is at `/core/admin/`. `npm test` runs `node:test`; tests live in `test/`.
- `npm run validate` checks every `apps/*/config.json` and its matrix file. Hooks in `.kiro/hooks/` run it on save and block `.env` access.
- `npm run e2e` drives the admin and the apps in headless Chrome: home, layout, library, adventure, questions, results, matrix, star, looks, share, and the workout build. Each also runs alone as `npm run e2e:<name>`.
- `npm run e2e:star -- --into-repo` writes `apps/star/` from the admin. `npm run e2e:admin -- --search` spends real YouTube quota.
- Write a test with each feature. Keep tests fast and offline. Prove a new check can fail by breaking the code once.
## Env vars
- `YT_DATA_KW`: YouTube Data API key. `OW_DATA_KW`: OpenWeather key.
- Local values live in `.env.local` (ignored). `.env.example` lists names only.
- Do not read or print `.env.local`. Report whether a key is set, never its value.
## APIs
- YouTube Data API v3, OpenWeather 5-day forecast, Nominatim (geocoding), Overpass (places).
- Nominatim and Overpass need no key but need a User-Agent and low request rates. Cache results in the proxy.
- Save sample responses in `api/_providers/samples/` and `test/fixtures/`.
## Screenshots
- Read a screenshot only after the script that wrote it has finished. Otherwise the image is stale.
