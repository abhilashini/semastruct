// @ts-check
// What an info pop-up says about the value in its own box: how the field reads with the question as it is now. DOM-free.
/** @param {any} t */
const plain = (t) => String(t ?? '').replace(/^e\.g\.?\s*/i, '').trim();
/** A sample answer, as it would sit after the words of a sentence. @param {any} q  */
export function sampleAnswer(q) {
  if (q?.type === 'slider') return `${q.default ?? q.min ?? 0}${q.unit ? ` ${q.unit}` : ''}`;
  if (q?.type === 'single') {
    const o = q.options?.[0];
    return o ? String(o.say ?? o.label).toLowerCase() : 'an answer';
  }
  return plain(q?.placeholder) || plain(q?.default) || '[your answer]';
}
/** The words before an answer, then a sample answer. @param {any} q @param {string} words */
export const readsAs = (q, words) => `\u201c${words.trim()} ${sampleAnswer(q)}\u201d`;
/**
 * The live line for one field, or undefined when a field has nothing useful to show.
 * @param {string} key the question's key for the field @param {() => any} question the question as it is right now
 * @returns {{empty: string, show: (value: string) => string | null} | undefined}
 */
export function liveFor(key, question) {
  const q = () => question() ?? {};
  switch (key) {
    case 'phrase': return { empty: 'Type the words that come before the answer, and the sentence shows here.', show: (v) => readsAs(q(), v) };
    case 'unit': return { empty: 'Type a unit, such as hours, and it shows here after the number.', show: (v) => `\u201c${q().default ?? q().min ?? 0} ${v.trim()}\u201d` };
    case 'placeholder': return { empty: 'Type some example text, and it shows here as the empty box has it.', show: (v) => `The empty box shows \u201c${v.trim()}\u201d.` };
    case 'default': return { empty: 'Fill this in to see what visitors start with.', show: (v) => `Visitors start with \u201c${v.trim()}\u201d.` };
    case 'maxLength': return { empty: 'Fill this in to see how long an answer can be.', show: (v) => `Answers stop at ${v.trim()} characters.` };
    case 'step': return {
      empty: 'Fill this in to see the values the slider moves through.',
      show: (v) => { const n = Number(v); const from = Number(q().min ?? 0); return Number.isFinite(n) && n > 0 ? `${from}, ${from + n}, ${from + 2 * n}\u2026` : null; },
    };
    case 'say': return { empty: 'Type how this choice reads inside a sentence, and it shows here.', show: (v) => `\u201c${String(q().phrase ?? '').trim()} ${v.trim()}\u201d`.replace('\u201c ', '\u201c') };
    default: return undefined;
  }
}
