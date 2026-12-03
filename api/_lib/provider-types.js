// @ts-check
// The shape of a provider: what you write in api/_providers/<name>.js and pass to defineProvider().
// With `// @ts-check` at the top of your file, the editor flags a missing or misspelled field as you type.
// Plain-language notes on each field: docs/provider-fields.md.

/**
 * One thing an author can set, such as "the kind of dish". The admin turns it into a question.
 * @typedef {Object} ProviderInput
 * @property {string} name          the name a config uses, as `data_source.params.category`. Letters, digits, underscores.
 * @property {string} label         what a person calls it, shown in the admin: "Kind of dish"
 * @property {'text' | 'number' | 'enum'} type   free text, a number, or a choice from a fixed list
 * @property {boolean} required     an app cannot be saved until it is filled in
 * @property {string} help          one line saying what it is
 * @property {number} [min]         number: the lowest allowed. Values outside min and max are moved to the nearest.
 * @property {number} [max]         number: the highest allowed
 * @property {number} [default]     number: used when nothing is given
 * @property {{value: string, label: string}[]} [values]  enum: the allowed choices. `value` is sent; `label` is read.
 * @property {boolean} [allowCustom]  enum: also accept typed values that match `pattern`
 * @property {string} [pattern]     enum with allowCustom: a regular expression a typed value must match
 */

/**
 * One request the provider makes to the real API, written once. It is also what the admin and the tests read.
 * `{{name}}` stands for an input, `{{key}}` for the API key, `{{prev.x}}` for something an earlier request returned.
 * @typedef {Object} ApiRequest
 * @property {string} label         what this request does, in words
 * @property {'GET' | 'POST'} method
 * @property {string} url           an https address with a path
 * @property {Record<string, string>} [query]   address parameters, as the API names them: `{ c: '{{category}}' }`
 * @property {Record<string, string>} [form]    form fields for a POST
 * @property {string} [note]
 */

/**
 * One part of a result worth showing. The admin lists these with a real example, and the author picks which to show.
 * Give exactly one of `path` and `template`.
 * @typedef {Object} DisplayField
 * @property {string} label         "Recipe name"
 * @property {'text' | 'number' | 'image' | 'link'} kind
 * @property {string} [path]        where it sits in one item: `strMeal`, or `snippet.title`
 * @property {string} [template]    text with item values in it: `https://example.com/meal/{{idMeal}}`
 */

/**
 * @typedef {Object} ProviderDefinition
 * @property {string} id            the name an app uses: `"provider": "mealdb"`
 * @property {string} label         what the author sees in the source list
 * @property {string | null} keyEnv the name of the env var holding the API key, or null when none is needed
 * @property {string} quota         one sentence about limits or terms
 * @property {{text: string, url: string}} [attribution]   who the data comes from: a line shown under the results, linking to them
 * @property {{cacheMs?: number, perMinute?: number, perDay?: number}} [limits]   protection for a source with a small quota, all optional:
 *   `cacheMs` how long an answer is reused, `perMinute` how often one IP may ask this source per minute, `perDay` how many real requests
 *   one server instance makes per day. When the day's requests are spent, or the source fails, an older answer is sent if there is one.
 * @property {ProviderInput[]} inputs   what the author can set
 * @property {string[][]} [oneOf]   groups of input names where at least one whole group is needed (a city, or a latitude with a longitude)
 * @property {ApiRequest[]} apiRequests   the real requests made to the API
 * @property {string} [itemsPath]   where the list of results sits in the API's answer: `meals`. With this, and one GET request, `run` is not needed.
 * @property {DisplayField[]} displayFields   the parts of a result worth showing
 * @property {{items: any[], meta?: any}} sample   a saved answer, shown in the admin's preview. At least three items.
 * @property {(inputs: Record<string, string>, ctx: {env: any, fetch: typeof fetch}) => Promise<{items: any[], meta?: any}>} [run]
 *   Only for APIs that need more than one request or some tidying of the answer. Receives checked values, always as text.
 */

export {};
