// @ts-check
// Look-ahead search over a long list of choices. DOM-free.
/** @typedef {{value: string, label: string}} Choice */
/**
 * Choices that match the query, best first: exact, then starts-with, then a word starts with it, then contains.
 * Matches the label or the value, ignoring case. Ties keep the list's order. An empty query keeps everything.
 * @param {string} query @param {Choice[]} choices @returns {Choice[]}
 */
export function rank(query, choices) {
  const q = query.trim().toLowerCase();
  if (!q) return [...choices];
  /** @param {string} text */
  const score = (text) => {
    const t = text.toLowerCase();
    if (t === q) return 0;
    if (t.startsWith(q)) return 1;
    if (t.split(/[^a-z0-9]+/).some((w) => w.startsWith(q))) return 2;
    return t.includes(q) ? 3 : 9;
  };
  return choices
    .map((c, i) => ({ c, i, s: Math.min(score(c.label), score(c.value)) }))
    .filter((r) => r.s < 9)
    .sort((a, b) => a.s - b.s || a.i - b.i)
    .map((r) => r.c);
}
