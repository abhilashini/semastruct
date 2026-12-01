// @ts-check
// Hints and examples for the editor, built from the chosen provider's kit and the app's own questions,
// so nothing the author reads is a fixed example about some other API. DOM-free.

/** @typedef {{name: string, type: string, required: boolean, help: string, min?: number, max?: number, default?: any, values?: {value: string, label: string}[], allowCustom?: boolean}} KitParam */
/** @typedef {{label: string, kind: string, path?: string, template?: string}} KitField */

/**
 * A kit's params in the order an author needs them: required first, then either-or groups, then the rest.
 * @param {{inputs?: KitParam[], oneOf?: string[][]} | undefined} kit
 */
export function groupParams(kit) {
  const params = kit?.inputs ?? [];
  const byName = new Map(params.map((p) => [p.name, p]));
  const inGroup = new Set((kit?.oneOf ?? []).flat());
  return {
    required: params.filter((p) => p.required),
    groups: (kit?.oneOf ?? []).map((g) => g.map((n) => byName.get(n)).filter((p) => p !== undefined)),
    optional: params.filter((p) => !p.required && !inGroup.has(p.name)),
  };
}

/** `{{id}}` for the nth question, or '' when there is none. @param {any} config @param {number} n */
const answer = (config, n) => {
  const q = (config?.questions ?? []).filter((/** @type {any} */ x) => typeof x?.id === 'string' && x.id)[n];
  return q ? `{{${q.id}}}` : '';
};

/** A template built from the app's own first questions, such as "{{vibe}} {{time}}". @param {any} config */
export function templateExample(config) {
  return [answer(config, 0), answer(config, 1)].filter(Boolean).join(' ');
}

/** What an empty box shows: a real value for the param, or one of the app's own answers. @param {KitParam} param @param {any} config */
export function paramPlaceholder(param, config) {
  if (param.type === 'enum') return param.values?.[0]?.value ?? '';
  if (param.type === 'number') return param.default === undefined ? '' : String(param.default); // only a real default is worth showing
  return answer(config, 0);
}

/** One line about the values a param takes, beyond its help text. @param {KitParam} param */
export function paramHint(param) {
  if (param.type === 'enum' && param.values?.length) {
    const shown = param.values.slice(0, 5).map((v) => v.value).join(', ');
    const more = param.values.length - 5;
    return `Pick one: ${shown}${more > 0 ? ` and ${more} more` : ''}.${param.allowCustom ? ' You can also type your own.' : ''}`;
  }
  if (param.type === 'number') {
    const hasMin = Number.isFinite(param.min);
    const hasMax = Number.isFinite(param.max);
    const range = hasMin && hasMax ? `A number from ${param.min} to ${param.max}` : hasMin ? `A number, at least ${param.min}` : hasMax ? `A number, at most ${param.max}` : 'A number';
    return `${range}${param.default !== undefined ? ` (default ${param.default})` : ''}.`;
  }
  return '';
}

/** @param {KitField | undefined} f */
const valueOf = (f) => (f ? f.path ?? f.template ?? '' : '');

/**
 * What to suggest in each result slot, from the provider's result fields.
 * @param {{displayFields?: KitField[]} | undefined} kit
 * @returns {{title: string, subtitle: string, image: string, link: string, body: string}}
 */
export function resultPlaceholders(kit) {
  const fields = kit?.displayFields ?? [];
  const text = fields.filter((f) => f.kind === 'text');
  return {
    title: valueOf(text[0]),
    subtitle: valueOf(text[1]),
    image: valueOf(fields.find((f) => f.kind === 'image')),
    link: valueOf(fields.find((f) => f.kind === 'link')),
    body: valueOf(text[2]),
  };
}

/**
 * Examples for the refine controls: a path from this provider's results, and one of the app's own answers.
 * @param {{displayFields?: KitField[]} | undefined} kit
 * @param {any} config
 */
export function refinePlaceholders(kit, config) {
  const fields = (kit?.displayFields ?? []).filter((f) => f.path);
  const path = (fields.find((f) => f.kind === 'number') ?? fields[0])?.path ?? '';
  return { path, answer: answer(config, 0) };
}
