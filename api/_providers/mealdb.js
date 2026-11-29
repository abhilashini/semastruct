// @ts-check
import { ProviderError, decodeEntities, getJson, intParam, needKey } from '../_lib/provider.js';
import { defineProvider } from '../_lib/kit.js';
import sample from './samples/mealdb.json' with { type: 'json' };

const CATEGORIES = ['Beef', 'Breakfast', 'Chicken', 'Dessert', 'Goat', 'Lamb', 'Miscellaneous', 'Pasta', 'Pork', 'Seafood', 'Side', 'Starter', 'Vegan', 'Vegetarian'];

export default defineProvider({
    id: 'mealdb',
    label: 'TheMealDB',
    keyEnv: null,
    quota: 'The site and API remain free at point of access for testing and personal projects.',
    params: [
        {
            name: 'category',
            type: 'enum',
            required: true,
            help: 'The kind of dish to look for.',
            values: [{ "value": "Beef", "label": "Beef" }, { "value": "Breakfast", "label": "Breakfast" }, { "value": "Chicken", "label": "Chicken" }, { "value": "Dessert", "label": "Dessert" }, { "value": "Goat", "label": "Goat" }, { "value": "Lamb", "label": "Lamb" }, { "value": "Miscellaneous", "label": "Miscellaneous" }, { "value": "Pasta", "label": "Pasta" }, { "value": "Pork", "label": "Pork" }, { "value": "Seafood", "label": "Seafood" }, { "value": "Side", "label": "Side" }, { "value": "Starter", "label": "Starter" }, { "value": "Vegan", "label": "Vegan" }, { "value": "Vegetarian", "label": "Vegetarian" }]
        },
    ],
    calls: [
        {
            label: 'List recipes in a category',
            method: 'GET',
            url: 'https://www.themealdb.com/api/json/v1/1/filter.php',
            query: { c: '{{category}}' },
        },
    ],
    resultFields: [
        { label: 'Recipe name', kind: 'text', path: 'strMeal' },
        { label: 'Picture', kind: 'image', path: 'strMealThumb' },
        { label: 'Country', kind: 'text', path: 'strCountry' },
        { label: 'Recipe page', kind: 'link', template: 'https://www.themealdb.com/meal/{{idMeal}}' },
    ],
    sample,
    /** @param {Record<string, string>} params @param {{env: any, fetch: typeof fetch}} ctx */
    async run(params, { fetch }) {
        if (!CATEGORIES.includes(params.category)) throw new ProviderError(400, 'category must be one of the listed kinds of dish');
        const url = new URL('https://www.themealdb.com/api/json/v1/1/filter.php');
        url.search = new URLSearchParams({ c: params.category }).toString(); // this is where the param meets the API's own name, "c"
        const body = await getJson(fetch, 'TheMealDB', url.href);
        // The API answers { "meals": [ ... ] }, or { "meals": null } when nothing matches. We return the list as `items`.
        return { items: body.meals ?? [], meta: {} };
      },
});
