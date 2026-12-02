// Fills the Replies table the way a person does: pick answers, click "write what to show", type, Done.
// Used by the e2e scripts. `ev` evaluates in the page; `settle` waits a moment.
/** @param {{ev: (s: string) => Promise<any>, settle: () => Promise<void>}} page */
export function repliesTable({ ev, settle }) {
  const J = JSON.stringify;
  const call = (code) => ev(`(() => { ${code} })()`);
  const fire = (sel, value, event) => call(`const c = document.querySelector(${J(sel)}); if (!c) throw new Error('no ' + ${J(sel)}); c.value = ${J(value)}; c.dispatchEvent(new Event(${J(event)}, { bubbles: true }));`);
  const click = (sel) => call(`const c = document.querySelector(${J(sel)}); if (!c) throw new Error('no ' + ${J(sel)}); c.click();`);
  return {
    /** Adds one reply in the empty row. `when` maps a question id to an answer value; `kind` is text, steps, recommendation or warning. */
    async add({ when = {}, kind = 'text', title, text }) {
      const key = 'new';
      for (const [qid, value] of Object.entries(when)) { await fire(`[data-reply=${key}] select[data-ask=${J(qid).slice(1, -1)}]`, String(value), 'change'); }
      await click(`[data-write=${key}]`); await settle();
      if (kind !== 'text') { await fire(`[data-kind=${key}]`, kind, 'change'); await settle(); }
      if (title !== undefined) await fire(`[data-title=${key}]`, title, 'input');
      await fire(`[data-text=${key}]`, text, 'input');
      await click(`[data-done=${key}]`); await settle();
    },
    click, fire,
  };
}
