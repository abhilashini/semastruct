// @ts-check
// REFERENCE for api/_providers/mealdb.js. Copy it there to use it (the import paths are written for that folder),
// or diff your file against it. The full list of fields is in docs/provider-fields.md.
import { defineProvider } from '../_lib/kit.js';
import sample from './samples/mealdb.json' with { type: 'json' };

// This provider needs no `run`. It has one GET request and says where the list sits in the answer (`itemsPath`),
// so the request is made for it, and every input is checked before that: a missing or unlisted category is refused.
export default defineProvider({
  // The name an app's config uses: "data_source": { "provider": "mealdb", ... }
  id: 'mealdb',
  // What the author sees in the admin's source list.
  label: 'TheMealDB',
  // The name of an env var holding an API key, or null. TheMealDB's test key is "1", written into the URL, so there is no secret.
  keyEnv: null,
  // One sentence shown to the author about limits or terms.
  quota: 'Free for development and education, using the public test key. Not for a commercial product.',

  // INPUTS: what an author can set. Each becomes a question the admin offers, and is the only kind of value a config may give.
  // `name` is for configs, `label` is for people. The API's own name for this ("c") appears only in apiRequests below.
  inputs: [
    {
      name: 'category',
      label: 'Kind of dish',
      type: 'enum', // a choice from a fixed list; the admin offers these values as chips and a searchable list
      required: true, // an app cannot be saved until it is filled in (asked, or decided)
      help: 'The kind of dish to look for.',
      // `value` is what is sent, `label` is what a person reads. The list is published at .../list.php?c=list
      values: ['Beef', 'Breakfast', 'Chicken', 'Dessert', 'Goat', 'Lamb', 'Miscellaneous', 'Pasta', 'Pork', 'Seafood', 'Side', 'Starter', 'Vegan', 'Vegetarian'].map((c) => ({ value: c, label: c })),
    },
  ],

  // API REQUESTS: the real request to the API, written once. {{category}} stands for the input of that name.
  apiRequests: [
    {
      label: 'List recipes in a category',
      method: 'GET',
      url: 'https://www.themealdb.com/api/json/v1/1/filter.php',
      query: { c: '{{category}}' }, // the API calls it "c"; we call it "category"
    },
  ],
  // Where the list of results sits in the API's answer: { "meals": [ ... ] }, or { "meals": null } when nothing matches.
  itemsPath: 'meals',

  // DISPLAY FIELDS: the parts of one result worth showing. The admin lists them with a real example from `sample`,
  // and the author chooses which to show. A field is a `path` into the item, or a `template`.
  // kind is one of: text, number, image, link.
  displayFields: [
    { label: 'Recipe name', kind: 'text', path: 'strMeal' },
    { label: 'Picture', kind: 'image', path: 'strMealThumb' },
    { label: 'Country', kind: 'text', path: 'strCountry' },
    { label: 'Recipe page', kind: 'link', template: 'https://www.themealdb.com/meal/{{idMeal}}' },
  ],

  // SAMPLE: a saved answer, shown in the admin's preview so nothing has to be searched while building.
  // The shape is { items: [...] }, where items are what the provider returns. At least three.
  sample,

  // A provider that needs more than one request, or some tidying of the answer, writes its own `run(inputs, { env, fetch })`.
  // See api/_providers/places.js. This one does not.
});
