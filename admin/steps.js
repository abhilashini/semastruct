// @ts-check
// The editor's steps, and which problems belong to which step. DOM-free.

export const STEPS = [
  { id: 'source', label: 'Source', hint: 'Name the app and choose where its results come from.' },
  { id: 'connect', label: 'Connect', hint: 'Ask the questions, and connect the answers to the API.' },
  { id: 'results', label: 'Results', hint: 'Choose what each result shows, and refine the list.' },
  { id: 'look', label: 'Look', hint: 'Pick a layout and a style.' },
  { id: 'publish', label: 'Publish', hint: 'Check it, save it, and share it.' },
];

/** Which step each editor section lives in. */
export const STEP_OF_SECTION = /** @type {Record<string, string>} */ ({
  basics: 'source', source: 'source',
  questions: 'connect', connect: 'connect',
  transform: 'results', results: 'results',
  look: 'look',
});

/** The step where a problem is fixed, from the JSON path the validator reports. @param {string} path */
export function stepOfPath(path) {
  if (/^\$\.(id|title|description)$/.test(path)) return 'source';
  if (path.startsWith('$.questions') || path.startsWith('$.data_source.params')) return 'connect';
  if (path.startsWith('$.data_source') || path.startsWith('$.matrix')) return 'source';
  if (path === '$.results.layout' || path.startsWith('$.theme')) return 'look';
  if (path.startsWith('$.transform') || path.startsWith('$.results')) return 'results';
  return 'publish'; // anything else (an unknown key) is fixed in the JSON editor, which lives in Publish
}

/** How many problems each step has. @param {{path: string}[]} issues */
export function problemsByStep(issues) {
  const counts = Object.fromEntries(STEPS.map((s) => [s.id, 0]));
  for (const issue of issues) counts[stepOfPath(issue.path)]++;
  return counts;
}

/** The step before or after, or null at the ends. @param {string} id @param {-1 | 1} direction */
export function neighbour(id, direction) {
  const at = STEPS.findIndex((s) => s.id === id);
  return STEPS[at + direction]?.id ?? null;
}
