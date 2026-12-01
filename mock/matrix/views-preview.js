// @ts-check
// The preview: answer the questions, see the response. "Show another wording" is the only thing that changes the seed.
import { h } from '../../core/dom.js';
import { get } from '../../core/registry.js';
import { answerOf } from '../../core/questions/shared.js';
import { respond, wordValues } from './model.js';

const newSeed = () => String(Math.floor(Math.random() * 1e9));
/** @param {ReturnType<typeof import('./store.js').createStore>} store */
export function previewView(store) {
  const form = h('div', { class: 'stack' });
  const out = h('div', { class: 'result' });
  const words = h('p', { class: 'fine', 'data-picked': '' });
  /** @param {string} id @param {any} value */
  const answer = (id, value) => store.set({ ...store.get(), answers: { ...store.get().answers, [id]: value } }, 'text');
  function drawForm() {
    const { questions, answers } = store.get();
    form.replaceChildren(...questions.map((q) => {
      const options = q.options ?? [];
      const mine = [].concat(answers[q.id] ?? []).map(String);
      if (q.type === 'text') return h('div', { class: 'field' }, h('label', {}, q.label), h('input', { type: 'text', value: String(answers[q.id] ?? ''), placeholder: /** @type {any} */ (q).placeholder, oninput: (/** @type {any} */ e) => answer(q.id, e.target.value) }));
      return h('div', { class: 'field' }, h('label', {}, q.label), h('div', { class: 'chips' }, options.map((o) => {
        const v = String(answerOf(o));
        const on = mine.includes(v);
        return h('button', { type: 'button', class: `chip${on ? ' on' : ''}`, 'aria-pressed': String(on), onclick: () => {
          if (q.type === 'single') answer(q.id, answerOf(o));
          else answer(q.id, on ? mine.filter((x) => x !== v) : [...mine, v]);
          drawForm();
        } }, o.label);
      })));
    }));
  }
  function drawResult() {
    const { questions, matrix, answers, seed } = store.get();
    const items = respond(matrix, questions, answers, seed);
    const layout = get('layout', 'response');
    out.replaceChildren(items.length ? layout.render(items) : h('p', { class: 'hint' }, 'Nothing applies to these answers yet.'));
    words.textContent = `Words picked: ${Object.entries(wordValues(matrix, answers, seed)).map(([k, v]) => `${k} = "${v}"`).join(', ') || 'none'}   (wording #${seed.slice(0, 5)})`;
  }
  store.subscribe((_s, kind) => { drawResult(); if (kind === 'structure') drawForm(); });
  drawForm();
  drawResult();
  return h('section', { class: 'panel step-panel' }, h('h2', {}, 'Try it'),
    h('p', { class: 'sub' }, 'What a visitor sees for these answers.'), form,
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', id: 'another', onclick: () => store.set({ ...store.get(), seed: newSeed() }, 'text') }, 'Show another wording')),
    words, out);
}
