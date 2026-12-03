# Provider fields
What each field of `defineProvider({...})` means. The shape is in `api/_lib/provider-types.js`: add `// @ts-check` to your file and the editor flags a missing or misspelled field. `defineProvider` also checks them when the file loads and says what is wrong. A finished example is `docs/examples/mealdb.js`.
## The idea
- A provider is one file that describes one API: what an author can set, the real requests it needs, and what comes back.
- `inputs` are what the app asks for (named for people: `category`). `apiRequests` are the real requests to the API (named as the API names things: `c`). The two meet in `{{category}}`.
- `displayFields` and `sample` describe what comes back. `itemsPath` says where the list sits, and then nothing else is needed.
- A config's `data_source.params` fills the provider's `inputs`.
## Identity
- `id`: the name an app's config uses, as `"provider": "mealdb"`. Lowercase, no spaces.
- `label`: what the author sees in the source list.
- `keyEnv`: the name of an env var that holds the API key, or `null` when none is needed. The value is never in code or config.
- `quota`: one sentence about limits or terms, shown to the author.
- `attribution`: `{ text, url }`, who the data comes from. It is shown as a link under the results. Text up to 80 characters, an https link. Every registered provider must have one, and a test checks it.
## inputs
- A list of settings an author can fill. Each has a `name` (for configs), a `label` (for people, shown in the admin), a `type`, `required`, and a one-line `help`.
- `type: 'text'` is free text. `'number'` may have `min`, `max` and `default`. `'enum'` is a choice and needs `values`: a list of `{ value, label }`.
- `value` is what is sent. `label` is what a person reads. The list comes from the API's own documentation, copied once into the file.
- Every input is checked for you before your provider runs: required ones must be there, an enum must be one of its values, a number is moved into `min` and `max`. `allowCustom` with a `pattern` lets an enum take typed values too.
- `oneOf: [['q'], ['lat', 'lon']]` (next to `inputs`) says at least one whole group must be given, for APIs that take a city or coordinates.
## apiRequests
- The request or requests made to the API: `method`, `url`, and `query` (or `form`). The admin and the tests read them.
- `{{category}}` stands for the input of that name. `{{key}}` is the API key. `{{prev.x}}` is a value from an earlier request.
- With `itemsPath` and one GET request, this is also what is sent, so the URL is written once.
- A provider that makes two requests lists two, as `places` does, and writes `run` itself.
## limits (optional)
- For a source with a small quota. All three are optional whole numbers: `cacheMs` (how long an answer is reused), `perMinute` (how often one IP may ask this source), `perDay` (real requests one server instance makes per day).
- Without them, every source gets a 5-minute cache and the shared limit of 30 requests a minute per IP.
- When the day's requests are spent, or the source fails, an older answer is sent if there is one, and otherwise a plain message.
- Each instance counts for itself, so on Vercel a limit is a guard and not a guarantee. Also restrict the key where it was issued.
- A typo is refused when the file loads: unknown names, and numbers beyond a sensible cap.

## displayFields and sample
- `displayFields` lists the parts of one result worth showing. Each has a `label`, a `kind` (`text`, `number`, `image`, `link`), and either a `path` into the item or a `template`.
- The admin shows them with a real example from the sample, and the author chooses which to show on the result.
- `sample` is `{ items: [...] }`, a saved answer with at least three items. They are exactly what the provider returns, so save them from the real response. A `meta` object is allowed but nothing reads it.
- A test checks that every display field gives a value in the sample.
## itemsPath and run
- `itemsPath: 'meals'` is where the list sits in the API's answer. An answer with nothing there gives an empty list. With it, and one GET request, you write no `run`.
- `run(inputs, { env, fetch })` is only for an API that needs more than one request or some tidying. It receives values that were already checked, as text.
- In `run`, use `getJson(fetch, 'Name', url)` and `needKey(env, KEY)` from `api/_lib/provider.js`. Their messages are safe to show. An error must never contain a URL or a key.
## What a provider does not do
- It does not limit how many results show. The Results step does that for every source.
- It does not choose a layout or fields. The author does, in the admin.
