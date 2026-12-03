// @ts-check
import { defineProvider } from '../_lib/kit.js';
import sample from './samples/mealdb.json' with { type: 'json' };
// TheMealDB needs no code: one GET request and the place in the answer where the list sits. The rest is made for it,
// including the check that `category` is one of the listed values.
export default defineProvider({
  id: 'mealdb',
  label: 'TheMealDB',
  keyEnv: null,
  quota: 'The site and API remain free at point of access for testing and personal projects.',
  attribution: { text: 'Recipes from TheMealDB', url: 'https://www.themealdb.com/' },
  inputs: [
    {
      name: 'category',
      label: 'Kind of dish',
      type: 'enum',
      required: true,
      help: 'The kind of dish to look for.',
      values: ['Beef', 'Breakfast', 'Chicken', 'Dessert', 'Goat', 'Lamb', 'Miscellaneous', 'Pasta', 'Pork', 'Seafood', 'Side', 'Starter', 'Vegan', 'Vegetarian'].map((c) => ({ value: c, label: c })),
    },
  ],
  apiRequests: [
    {
      label: 'List recipes in a category',
      method: 'GET',
      url: 'https://www.themealdb.com/api/json/v1/1/filter.php',
      query: { c: '{{category}}' }, // the API calls it "c"; we call it "category"
    },
  ],
  itemsPath: 'meals', // the API answers { "meals": [ ... ] }, or { "meals": null } when nothing matches
  displayFields: [
    { label: 'Recipe name', kind: 'text', path: 'strMeal' },
    { label: 'Picture', kind: 'image', path: 'strMealThumb' },
    { label: 'Country', kind: 'text', path: 'strCountry' },
    { label: 'Recipe page', kind: 'link', template: 'https://www.themealdb.com/meal/{{idMeal}}' },
  ],
  sample,
});
