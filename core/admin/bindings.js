// @ts-check
// Bindings: how each API param gets its value. They are not saved anywhere. They are read from the
// templates already in the config (`params.tag = "{{vibe}}"`), so every existing app has them, and the
// config format never changes. DOM-free.
//
//   unbound   nothing is set
//   fixed     a plain value:                     "5", 9, "metric"
//   question  exactly one answer:                "{{vibe}}"
//   text      words and/or several answers:     "{{diet}} {{cuisine}} recipe"

const WHOLE = /^\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}$/;
const ANY = /\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g;

/**
 * @typedef {{param: string, kind: 'unbound'} | {param: string, kind: 'fixed', value: any} | {param: string, kind: 'question', question: string} | {param: string, kind: 'text', template: string}} Binding
 */

/**
 * The binding for one raw param value.
 * @param {string} param
 * @param {any} value
 * @returns {Binding}
 */
export function bindingOf(param, value) {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) return { param, kind: 'unbound' };
  if (typeof value !== 'string') return { param, kind: 'fixed', value };
  const whole = WHOLE.exec(value.trim());
  if (whole) return { param, kind: 'question', question: whole[1] };
  if (ANY.test(value)) {
    ANY.lastIndex = 0;
    return { param, kind: 'text', template: value };
  }
  return { param, kind: 'fixed', value };
}

/** The question ids a binding listens to. @param {Binding} binding @returns {string[]} */
export function questionsOf(binding) {
  if (binding.kind === 'question') return [binding.question];
  if (binding.kind !== 'text') return [];
  return [...new Set([...binding.template.matchAll(ANY)].map((m) => m[1]))];
}

/** The value to store for a binding, or undefined to leave the param out. @param {Binding} binding */
export function valueOf(binding) {
  switch (binding.kind) {
    case 'fixed': return binding.value;
    case 'question': return `{{${binding.question}}}`;
    case 'text': return binding.template;
    default: return undefined;
  }
}

/**
 * Every param of a kit, with how it is filled now, whether it is required, and which either-or groups it is in.
 * @param {any} config
 * @param {{inputs: {name: string, required?: boolean}[], oneOf?: string[][]}} kit
 * @returns {(Binding & {required: boolean, groups: number[]})[]}
 */
export function readBindings(config, kit) {
  const values = config?.data_source?.type === 'api' && config.data_source.params && typeof config.data_source.params === 'object' ? config.data_source.params : {};
  return kit.inputs.map((p) => ({
    ...bindingOf(p.name, Object.hasOwn(values, p.name) ? values[p.name] : undefined),
    required: Boolean(p.required),
    groups: (kit.oneOf ?? []).flatMap((g, i) => (g.includes(p.name) ? [i] : [])),
  }));
}

/**
 * Set one param's binding, returning a new config. An unbound param is removed. Other params keep their place.
 * @param {any} config
 * @param {Binding} binding
 */
export function writeBinding(config, binding) {
  if (config?.data_source?.type !== 'api') return config;
  const params = { ...(config.data_source.params ?? {}) };
  const value = valueOf(binding);
  if (value === undefined) delete params[binding.param];
  else params[binding.param] = value;
  return { ...config, data_source: { ...config.data_source, params } };
}

/** Write several bindings. @param {any} config @param {Binding[]} bindings */
export function writeBindings(config, bindings) {
  return bindings.reduce(writeBinding, config);
}

/** Which params each question feeds: { vibe: ['tag'], city: ['city'] }. @param {any} config */
export function questionUsage(config) {
  /** @type {Record<string, string[]>} */
  const usage = {};
  const params = config?.data_source?.type === 'api' ? config.data_source.params ?? {} : {};
  for (const [param, value] of Object.entries(params)) {
    for (const q of questionsOf(bindingOf(param, value))) (usage[q] ??= []).push(param);
  }
  return usage;
}

/** Question ids a config's params refer to that no question defines. @param {any} config */
export function danglingQuestions(config) {
  const have = new Set((config?.questions ?? []).map((/** @type {any} */ q) => q?.id));
  return Object.keys(questionUsage(config)).filter((id) => !have.has(id));
}
/**
 * Put the questions that fill settings in the order the settings are listed, so visitors meet them in that order too.
 * Questions that fill no setting keep their places. @param {any} config @param {string[]} settingOrder the setting names, as the admin lists them
 */
export function orderBySettings(config, settingOrder) {
  /** @type {Map<string, number>} */
  const rank = new Map();
  settingOrder.forEach((name, n) => { for (const id of questionsOf(bindingOf(name, config.data_source?.params?.[name]))) if (!rank.has(id)) rank.set(id, n); });
  const slots = /** @type {number[]} */ ([]);
  const fed = /** @type {any[]} */ ([]);
  config.questions.forEach((/** @type {any} */ q, /** @type {number} */ i) => { if (rank.has(q.id)) { slots.push(i); fed.push(q); } });
  const sorted = [...fed].sort((a, b) => /** @type {number} */ (rank.get(a.id)) - /** @type {number} */ (rank.get(b.id)));
  if (sorted.every((q, k) => q === fed[k])) return config;
  const questions = [...config.questions];
  slots.forEach((slot, k) => { questions[slot] = sorted[k]; });
  return { ...config, questions };
}
