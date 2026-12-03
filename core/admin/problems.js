// @ts-check
// Turning the validator's list of problems into something the editor can show next to the field that needs fixing. DOM-free.
import { stepOfPath } from './steps.js';
/** @typedef {{path: string, message: string}} Issue */
/** @typedef {{path: string, message: string, raw: string, step: string}} Problem */
/**
 * A question type reports its own problems against the question, with the part named at the start of the message ("options[1].label is required").
 * This finds that part, so the problem can sit beside the right box.
 * @param {Issue} issue @returns {string} the path of the part, or the issue's own path
 */
export function refine({ path, message }) {
  if (path === '$.id') return '$.title'; // the id is made from the name, so the name is where it is fixed
  if (/^\$\.questions\[\d+\]$/.test(path)) {
    const m = /^(options\[\d+\](?:\.(?:label|maps_to|say))?|options|default|min|max|step|unit|maxLength)\b/.exec(message);
    if (m) return `${path}.${m[1]}`;
  }
  return path;
}
/** The words an author reads. A problem the table does not know keeps the validator's words. @param {Issue} issue @param {string} path the refined path @param {boolean} [matrix] */
export function plainMessage(issue, path, matrix = false) {
  const { message } = issue;
  const own = (/** @type {RegExp} */ re) => re.exec(message);
  if (issue.path === '$.id') return 'The name needs at least one letter or digit, because the folder is named after it.';
  if (path === '$.title') return 'Give your app a name.';
  if (path === '$.questions') return matrix ? 'Add at least one question.' : 'Nothing asks the visitor anything yet. Choose "Ask the visitor" for a setting above, or add an extra question below.';
  if (/^\$\.questions\[\d+\]\.label$/.test(path)) return 'This question needs its wording.';
  if (/^\$\.questions\[\d+\]\.id$/.test(path)) return /^Duplicate/.test(message) ? 'Two questions share the same short name. Rename one of them.' : 'The short name can only use lowercase letters, digits and underscores.';
  const option = /^\$\.questions\[\d+\]\.options\[(\d+)\]\.label$/.exec(path);
  if (option) return `Option ${Number(option[1]) + 1} needs a label.`;
  if (/\.options$/.test(path)) return 'Add at least one option.';
  if (/\.min$/.test(path) && /min and max/.test(message)) return 'Min must be lower than max, and both must be numbers.';
  if (/\.step$/.test(path)) return 'Step must be more than 0.';
  if (/\.default$/.test(path) && /between min and max/.test(message)) return 'The default must be between min and max.';
  if (/\.default$/.test(path) && /match an option/.test(message)) return 'The default must be one of the options, written exactly as it is.';
  if (/\.maxLength$/.test(path)) return 'Max length must be a whole number above 0.';
  if (path === '$.quote.text') return /280/.test(message) ? 'Keep the quote under 280 characters.' : 'The quote needs some words.';
  const needed = own(/^"(.+)" is required by /);
  if (needed && path.startsWith('$.data_source.params.')) return `Choose who fills in "${needed[1]}": ask the visitor, or decide it yourself.`;
  if (path === '$.transform.limit') return 'How many items to show must be a whole number above 0.';
  if (path === '$.transform.sort') return 'Choose what the results are sorted by.';
  const token = own(/^Placeholder "\{\{(.+)\}\}" is not a question id$/);
  if (token) return `"{{${token[1]}}}" is not one of your questions. Click an answer to put it in, or fix the name.`;
  return message;
}
/**
 * Every problem, with where it belongs: the part it is about, the words to show, and the step.
 * @param {Issue[]} issues @param {boolean} [matrix] @returns {Problem[]}
 */
export function describe(issues, matrix = false) {
  return issues.map((issue) => {
    const path = refine(issue);
    return { path, message: plainMessage(issue, path, matrix), raw: issue.message, step: stepOfPath(path, matrix) };
  });
}
/**
 * The marked part a problem belongs to: its own, or the nearest one around it ($.questions[2].options[1].label falls back to the option, then the question).
 * @param {string} path @param {Set<string>} marked the paths of the parts the page has
 * @returns {string | null}
 */
export function targetFor(path, marked) {
  let at = path;
  while (at) {
    if (marked.has(at)) return at;
    const next = at.replace(/(?:\[\d+\]|\.[^.[\]]+)$/, '');
    if (next === at) break;
    at = next;
  }
  return marked.has('$') ? '$' : null;
}
