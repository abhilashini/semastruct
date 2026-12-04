# Semastruct

[![Licence: MIT](https://img.shields.io/badge/licence-MIT-1f1d1a)](LICENSE)
![Node 22.9 or newer](https://img.shields.io/badge/node-%3E%3D22.9-1f1d1a)
![No runtime dependencies](https://img.shields.io/badge/runtime%20dependencies-none-1f1d1a)
![Unit tests: 438 passing](https://img.shields.io/badge/unit%20tests-438%20passing-1f1d1a)
![Built with Kiro](https://img.shields.io/badge/built%20with-Kiro-1f1d1a)
[![Live demo](https://img.shields.io/badge/demo-semastruct.vercel.app-1f1d1a)](https://semastruct.vercel.app/)

Turn how people feel into the exact query a source understands. One small core builds guided micro-apps, and each app is a folder of plain files.
Built for the Kiroween 2026 Skeleton Crew category.

## Not a quiz builder
- A quiz or form tool collects answers. Semastruct acts on them.
- The answers become a precise request to an API, or match replies that someone who knows the subject wrote.
- There is no model at run time. The same choices give the same result, and a link reproduces it.
- AI works at build time: Kiro agents draft the parts, and the checks the app itself uses verify them.

```mermaid
flowchart LR
  subgraph B["Build time: AI helps, a person decides"]
    I["Intent in one sentence"]
    G["Kiro agent: plans first, the author answers every open choice, then it drafts"]
    C["Checks the app uses: validation, question ids, every answer combination tried"]
    I --> G
    G --> C
  end
  F["Artifact: a provider file or an app file"]
  subgraph R["Run time: no model, the same choices give the same result"]
    Q["Visitor picks from a closed set of choices"]
    S["The author's mapping: choices become a precise request, or match written replies"]
    O["Result, with a link that reproduces it"]
    Q --> S
    S --> O
  end
  C --> F
  F --> S
  Perm["Permissions fence the agent: no writes to core, apps or secrets"] -.-> G
```

## Three apps from one core
| App | Source | What it does |
|---|---|---|
| Workout picker | YouTube | Four plain choices become a precise search and videos that fit. |
| Craving guide | Written replies, no API | What you crave, why, and what you can reach become a swap, a planned treat or a small game. |
| Best Window | Open-Meteo | A sentence such as "stargazing in Athens for two hours" becomes the best windows in the next two days, with a reason. |

Also in `apps/`: Micro Adventure Planner, Get recipes, Git rescue, Memory tricks and Nature near me.

## Run it yourself
1. `git clone https://github.com/abhilashini/semastruct.git`, then `cd semastruct`. There is no install step.
2. Keys are optional. For the Workout picker, run `cp .env.example .env.local` and set `YT_DATA_KW` to a YouTube Data API key. Every other app needs no key.
3. `npm run dev`, then open http://localhost:3000/. The admin is at http://localhost:3000/core/admin/.
4. `npm test` runs the unit tests and `npm run validate` checks every app. Both work with no key.
5. `npm run e2e` drives the admin and the apps in headless Chrome. Set `CHROME_BIN` to use another browser.

Needs Node 22.9 or newer. Without a key, the Workout picker says "Server is missing YT_DATA_KW" and the rest of the site works.

## Build an app
- Open `/core/admin/`. The steps are Idea, Questions, Replies, Results, Look and Share.
- For an API source, decide for each setting whether to ask the visitor, mix answers into text, or decide it.
- For written replies, add them and see which answer combinations have none.
- To use a new API, add one provider file, a sample and two lines. See `docs/add-a-source.md`.
- "Create the app folder" writes `apps/<name>/` on your own machine. On the hosted site, use Save or Export.

## How it is made
- Plain ES modules with JSDoc types. No build step and no runtime dependencies.
- `core/` is the runtime and its admin. `api/` holds the proxy and one file per provider. `apps/` holds the apps.
- Configs hold no code, URLs or keys. A provider owns its host, its key and its allowed inputs.
- Matching is equals, any-of and ranges joined by AND, with no expressions, so every answer combination can be tried.
- A provider sets its own cache, rate and daily limits, and credits its source under the results. See `docs/provider-fields.md`.

## Built with Kiro
- `.kiro/steering/` has five short files. The schema file loads only when an `apps/**/config.json` is touched.
- `.kiro/specs/` holds three specs, written as a record of each slice.
- `.kiro/hooks/` validates configs on save and keeps file tools out of `.env` files.
- `.kiro/agents/` holds `provider-writer` and `matrix-writer`. Each plans first, stops for approval, and is fenced by permissions.
- `docs/kiro-notes.md` records what worked and what did not.

## Credits and licence
- Data comes from the YouTube Data API, Open-Meteo (CC BY 4.0, non-commercial use), OpenStreetMap contributors, iNaturalist and TheMealDB.
- iNaturalist photos carry their own licences and are credited. TheMealDB's free test key is for development and education.
- The OpenWeather provider is included, but no app uses it now.
- MIT licence. See `LICENSE`.
