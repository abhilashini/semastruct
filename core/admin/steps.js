// @ts-check
// The editor's steps, and which problems belong to which step. DOM-free.
export const STEPS = [
  { id: 'idea', label: 'Idea', hint: 'Say what this app is for and where its answers come from.' },
  { id: 'questions', label: 'Questions', hint: 'Decide what visitors are asked, and what you settle yourself.' },
  { id: 'notes', label: 'Replies', hint: 'Write what to show for each combination of answers.' },
  { id: 'results', label: 'Results', hint: 'Choose what each result shows, and how many.' },
  { id: 'look', label: 'Look', hint: 'Choose a style for the app.' },
  { id: 'publish', label: 'Share', hint: 'Check it, save it, and share it.' },
];
/** The steps this app needs: "Replies" for a matrix, and Results for everything else. @param {any} config */
export const stepsFor = (config) => {
  const matrix = config?.data_source?.type === 'local_matrix';
  return STEPS.filter((s) => (s.id !== 'notes' || matrix) && (s.id !== 'results' || !matrix)); // a matrix app shows its responses, so it has no Results step
};
/** Which step each editor section lives in. */
export const STEP_OF_SECTION = /** @type {Record<string, string>} */ ({
  idea: 'idea',
  settings: 'questions', questions: 'questions',
  notes: 'notes',
  transform: 'results', results: 'results',
  look: 'look',
});
/** The step where a problem is fixed, from the JSON path the validator reports. @param {string} path @param {boolean} [matrix] a matrix app has no Results step, so its JSON editor is in Replies */
export function stepOfPath(path, matrix = false) {
  if (/^\$\.(id|title|description)$/.test(path)) return 'idea';
  if (path.startsWith('$.questions') || path.startsWith('$.data_source.params')) return 'questions';
  if (path.startsWith('$.matrix')) return 'notes';
  if (path.startsWith('$.data_source')) return 'idea';
  if (path === '$.results.layout' || path.startsWith('$.theme') || path.startsWith('$.quote')) return 'look';
  if (path.startsWith('$.transform') || path.startsWith('$.results')) return 'results';
  return matrix ? 'notes' : 'results'; // anything else (an unknown key) is fixed in the JSON editor, which sits at the end of Results (Replies for a matrix app)
}
/** How many problems each step has. @param {{path: string}[]} issues @param {boolean} [matrix] */
export function problemsByStep(issues, matrix = false) {
  const counts = Object.fromEntries(STEPS.map((s) => [s.id, 0]));
  for (const issue of issues) counts[stepOfPath(issue.path, matrix)]++;
  return counts;
}
/** The step before or after, or null at the ends. @param {string} id @param {-1 | 1} direction @param {{id: string}[]} [list] */
export function neighbour(id, direction, list = STEPS) {
  const at = list.findIndex((s) => s.id === id);
  return list[at + direction]?.id ?? null;
}
