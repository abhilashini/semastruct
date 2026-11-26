# Tech and workflow

## Stack
- Plain ES modules with JSDoc types and `// @ts-check`. No TypeScript, no bundler, no build step.
- No runtime dependencies unless clearly justified. Node >= 22.9.
- Browser code lives in `core/`, `apps/`, `admin/`. Server code lives in `api/` as plain `(req, res)` Node handlers that run on Vercel and on `server.js`.

## Run and test
- `npm run dev` serves on http://localhost:3000. `npm test` runs `node:test`. Tests live in `test/`.
- `npm run validate` checks every `apps/*/config.json`. Hooks in `.kiro/hooks/` run it on save and block `.env` access.
- `npm run e2e:admin` drives the admin in headless Chrome (temp copy by default; `--search` spends real quota). `npm run e2e:layout` checks the admin shell. `npm run samples` rebuilds provider samples from saved responses.
- Write a test with each feature. Keep tests fast and offline; use saved sample responses, not live APIs.

## Env vars
- `YT_DATA_KW`: YouTube Data API key. `OW_DATA_KW`: OpenWeather key.
- Local values live in `.env.local` (ignored). `.env.example` lists names only.
- Do not read or print `.env.local`. Report whether a key is set, never its value.

## APIs
- YouTube Data API v3, OpenWeather 5-day forecast, Nominatim (geocoding), Overpass (places).
- Nominatim and Overpass need no key but need a User-Agent and low request rates. Cache results in the proxy.
- Save sample responses in `test/fixtures/`.
- Each provider is a kit: its params, required flags, allowed values, sample, and quota live in its own file.
