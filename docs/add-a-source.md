# Add a data source
Worked example: TheMealDB recipes. Any JSON API that answers a GET works the same way.
## What you will touch
- A new file `api/_providers/mealdb.js` (the provider, which also describes itself to the admin).
- A new sample `api/_providers/samples/mealdb.json`.
- Two lines in `api/_providers/index.js`.
- Nothing in `core/`, `core/admin/`, or `test/`. If one of those shows up in `git status`, something is wrong.
## 1. Look at the API
- Open `https://www.themealdb.com/api/json/v1/1/filter.php?c=Seafood`. The `1` in the path is the free test key, so there is no secret to hold.
- The answer is `{"meals": [{"strMeal", "strMealThumb", "idMeal", ...}]}`. Those are your result fields.
- `https://www.themealdb.com/api/json/v1/1/list.php?c=list` lists the 14 categories. They become the allowed values of your one setting.
- The API takes one filter at a time (category, area, or ingredient). Start with `category` only.
## 2. Write the provider
- Copy `api/_providers/youtube.js` as a starting point and read it once. `defineProvider` checks your description when the file loads, so a mistake fails at once with a plain message.
- Fill in: `id`, `label`, `keyEnv: null` (no key), `quota` (one sentence), `params`, `calls`, `resultFields`, `sample`, and `run`.
- `params`: `{ name: 'category', type: 'enum', required: true, help: '…', values: [{ value: 'Seafood', label: 'Seafood' }, …] }`. Add an optional `limit` number if you like.
- `calls`: the request you make, written once: method, url, and `query: { c: '{{category}}' }`. A test compares it with the request `run` really sends.
- `run(params, { fetch })`: build the URL, call `getJson(fetch, 'TheMealDB', url.href)` from `../_lib/provider.js`, return `{ items: body.meals ?? [], meta: {} }`.
## 3. Sample and register
- Save six meals from the real answer as `{ "items": [ … ], "meta": {} }` in `api/_providers/samples/mealdb.json`. A test wants at least three items, and every result field must resolve in them.
- In `api/_providers/index.js`, import it and add it to the `providers` object.
- A key would also go in `.env.example`, `.env.local`, and Vercel. This one has none.
## 4. Check
- `npm test` must pass without editing any test. A failure here means a check was too tied to the first three providers; tell me.
- `npm run dev`, then open `/api/providers` and `/api/provider-info`. Your source and its values should be there, and no key.
- Open `http://localhost:3000/core/admin/`. The source list should now include TheMealDB recipes.
## 5. Build an app on it
- Idea: name it "Recipe suggestor", pick TheMealDB. Questions: ask the visitor for `category`, and allow the values you want.
- Results: click Headline then the name, Picture then the thumbnail, Link then the recipe link. Order and amount: eight, by name.
- Look: choose a style. Share: Save, then "Create the app folder". Open `http://localhost:3000/apps/<id>/`.
## 6. Prove it
- Run `git status`. You should see your provider, the sample, `index.js`, and the new `apps/<id>/` folder with a line in `apps/index.json`.
- Run `npm test`, `npm run validate`, and `npm run e2e`. All must pass.
- Note in the submission that the TheMealDB test key is for development and education.
