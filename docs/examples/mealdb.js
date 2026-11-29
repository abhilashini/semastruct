// @ts-check
// REFERENCE for api/_providers/mealdb.js. Copy it there to use it (the import paths are written for that folder),
// or diff your file against it. The comments say what each part is for; the full list is in docs/provider-fields.md.
import { ProviderError, getJson } from '../_lib/provider.js';
import { defineProvider } from '../_lib/kit.js';
import sample from './samples/mealdb.json' with { type: 'json' };

// The kinds of dish the API knows. It lists them at https://www.themealdb.com/api/json/v1/1/list.php?c=list
const CATEGORIES = ['Beef', 'Breakfast', 'Chicken', 'Dessert', 'Goat', 'Lamb', 'Miscellaneous', 'Pasta', 'Pork', 'Seafood', 'Side', 'Starter', 'Vegan', 'Vegetarian'];

export default defineProvider({
  // The name an app's config uses: "data_source": { "provider": "mealdb", ... }
  id: 'mealdb',
  // What the author sees in the admin's source list.
  label: 'TheMealDB recipes',
  // The name of an env var that holds an API key, or null. TheMealDB's test key is "1", written into the URL, so there is no secret.
  keyEnv: null,
  // One sentence shown to the author about limits or terms.
  quota: 'Free for development and education, using the public test key. Not for a commercial product.',

  // PARAMS: what an author can set. These are the questions the admin will offer, and the only names a config may use.
  // The API wants a category in the "c" part of the address. We name our setting "category" because that is what it means
  // to a person. The link between the two is the `calls` below and the `run` function.
  params: [
    {
      name: 'category',
      type: 'enum', // a choice from a fixed list. The admin shows these values as chips and as a searchable list.
      required: true, // an app cannot be saved until this is filled in (asked, or decided)
      help: 'The kind of dish to look for.',
      values: CATEGORIES.map((c) => ({ value: c, label: c })), // value is what is sent; label is what a person reads
    },
  ],

  // CALLS: a description of the request run() makes, for the admin and for a test. Nothing here sends anything.
  // {{category}} stands for the param of that name. A test compares this with the request run() really sends.
  calls: [
    {
      label: 'List recipes in a category',
      method: 'GET',
      url: 'https://www.themealdb.com/api/json/v1/1/filter.php',
      query: { c: '{{category}}' },
    },
  ],

  // RESULT FIELDS: the parts of one result worth showing. The admin lists them with a real example next to each,
  // and the author clicks one to fill a spot (headline, picture, link). A field is a `path` into the result, or a `template`.
  // kind is one of: text, number, image, link.
  resultFields: [
    { label: 'Recipe name', kind: 'text', path: 'strMeal' },
    { label: 'Picture', kind: 'image', path: 'strMealThumb' },
    { label: 'Country', kind: 'text', path: 'strCountry' },
    { label: 'Recipe page', kind: 'link', template: 'https://www.themealdb.com/meal/{{idMeal}}' },
  ],

  // SAMPLE: a saved answer, shown in the admin's preview so nothing has to be searched while building.
  // The shape is { items: [...], meta: {} }, where items are what run() returns. At least three items.
  sample,

  // RUN: does the real work. `params` holds the values the visitor's answers filled in, always as text.
  // The proxy only passes the names listed in `params` above. It does not check the values, so run() must.
  async run(params, { fetch }) {
    if (!CATEGORIES.includes(params.category)) throw new ProviderError(400, 'category must be one of the listed kinds of dish');
    const url = new URL('https://www.themealdb.com/api/json/v1/1/filter.php');
    url.search = new URLSearchParams({ c: params.category }).toString(); // this is where the param meets the API's own name, "c"
    const body = await getJson(fetch, 'TheMealDB', url.href);
    // The API answers { "meals": [ ... ] }, or { "meals": null } when nothing matches. We return the list as `items`.
    return { items: body.meals ?? [], meta: {} };
  },
});
