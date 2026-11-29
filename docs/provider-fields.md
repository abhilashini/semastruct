# Provider fields
What each field of `defineProvider({...})` means. `api/_lib/kit.js` checks them when the file loads and says what is wrong. A worked example is `docs/examples/mealdb.js`.
## The idea
- A provider is one file that knows how to ask one API a question, and describes itself so the admin can guide the author.
- `params` are the questions an author can set. `run` turns them into the API's own request. `calls` describes that request. `resultFields` and `sample` describe what comes back.
- Params are named for people (`category`). The API's own names (`c`) appear only in `calls` and `run`.
## Identity
- `id`: the name an app's config uses, as `"provider": "mealdb"`. Lowercase, no spaces.
- `label`: what the author sees in the source list.
- `keyEnv`: the name of an env var that holds the API key, or `null` when none is needed. The value is never in code or config.
- `quota`: one sentence about limits or terms, shown to the author.
## params
- A list of settings an author can fill. Each has a `name`, a `type`, `required`, and a one-line `help`.
- `type: 'text'` is free text. `'number'` may have `min`, `max` and `default`. `'enum'` is a choice and needs `values`: a list of `{ value, label }`.
- `value` is what is sent. `label` is what a person reads. Where the list comes from is up to you; for TheMealDB it is the category list the API publishes.
- `required: true` means an app cannot be saved until it is filled in. `allowCustom` with a `pattern` lets an enum take typed values too.
- `oneOf: [['q'], ['lat', 'lon']]` (outside `params`) says at least one whole group must be filled, for APIs that take a city or coordinates.
## calls
- A description of the request or requests `run` makes: `method`, `url`, and `query` (or `form`). It sends nothing.
- `{{category}}` stands for the param of that name. `{{key}}` is the API key, shown as a placeholder. `{{prev.x}}` is a value from an earlier call.
- A test compares it with the request `run` really sends, so the two cannot drift apart. Keep it in step with `run`.
- A provider that makes two requests lists two calls, as `places` does.
## resultFields and sample
- `resultFields` lists the parts of one result worth showing. Each has a `label`, a `kind` (`text`, `number`, `image`, `link`), and either a `path` into the result or a `template`.
- The admin shows them with a real example from the sample, and the author clicks one to fill a spot on the card.
- `sample` is `{ items: [...], meta: {} }`: a saved answer, with at least three items. `items` are exactly what `run` returns, so save them from the real response.
- A test checks that every result field gives a value in the sample.
## run
- `run(params, { env, fetch })` returns `{ items, meta }`. `params` hold the visitor's answers as text, for the names listed in `params` only.
- The proxy does not check the values. `run` must, and throw `ProviderError(400, 'plain message')` for a bad one.
- Use `getJson(fetch, 'Name', url)` for the request, and `needKey(env, KEY)` for a key. Their messages are safe to show.
- Errors from `run` reach the browser, so they must never contain a URL or a key.
## What a provider does not do
- It does not limit how many results show. The Results step does that for every source.
- It does not choose a layout or fields. The author does, in the admin.
