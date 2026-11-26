// @ts-check
// The live call: the API request(s) the app will make, with example answers, kept current as you edit.
// It reads the provider's own description of its calls, so what you see is what is sent (a test checks it).
import { h } from '../../core/dom.js';
import { describeCalls } from '../live-call.js';

/**
 * @param {{state: ReturnType<typeof import('../state.js').createState>, info: Record<string, any>, root: HTMLElement}} o
 */
export function createCallPanel({ state, info, root }) {
  /** @param {import('../call.js').RenderedCall} call @param {Set<string>} requiredMissing */
  function callView(call, requiredMissing) {
    const rows = [...Object.entries(call.query), ...Object.entries(call.form)].map(([name, value]) =>
      h('div', { class: `call-row${String(value).startsWith('‹key') ? ' secret' : ''}` }, h('dt', {}, name), h('dd', {}, h('code', {}, value))));
    const left = call.omitted.filter((n) => !n.startsWith('prev.'));
    const required = left.filter((n) => requiredMissing.has(n));
    const other = left.filter((n) => !requiredMissing.has(n));
    return h('div', { class: 'call' },
      h('p', { class: 'call-label' }, call.label),
      h('p', { class: 'call-line' }, h('span', { class: 'method' }, call.method), ' ', h('code', { class: 'url' }, call.url)),
      rows.length ? h('dl', { class: 'call-params' }, rows) : null,
      required.length ? h('p', { class: 'call-left bad' }, `Not sent, and required: ${required.join(', ')}.`) : null,
      other.length ? h('p', { class: 'call-left' }, `Not sent (nothing connected): ${other.join(', ')}.`) : null,
      call.note ? h('p', { class: 'hint' }, call.note) : null);
  }

  function render() {
    const { config } = state.get();
    if (config?.data_source?.type !== 'api') {
      root.hidden = true;
      return;
    }
    root.hidden = false;
    const kit = info?.[config.data_source.provider];
    const d = describeCalls(config, kit);
    if (!d) {
      root.replaceChildren(h('h2', {}, 'API call'), h('p', { class: 'hint' }, 'Call details are not available for this provider, so the call cannot be shown here.'));
      return;
    }
    const keyBadge = d.keyState === 'none' ? 'No key needed' : d.keyState === 'set' ? 'Key set on the server' : 'Key NOT set on the server';
    const missing = new Set(d.unbound);
    // replaceChildren turns a null into the text "null", so only real nodes go in
    root.replaceChildren(
      ...[
        h('div', { class: 'preview-head' }, h('h2', {}, 'API call'), h('span', { class: `validity ${d.keyState === 'missing' ? 'bad' : 'ok'}` }, keyBadge)),
        h('p', { class: 'hint' }, 'The request as the app sends it. Words in <angle brackets> are answers the visitor gives; the other values come from the first option of each question.'),
        ...d.calls.map((c) => callView(c, missing)),
        d.unbound.length ? h('p', { class: 'flag' }, `Required, not connected: ${d.unbound.join(', ')}.`) : null,
        d.groupMissing ? h('p', { class: 'flag' }, `${config.data_source.provider} needs ${d.groupMissing.map((g) => g.map((n) => `"${n}"`).join(' and ')).join(', or ')}.`) : null,
      ].filter((n) => n !== null),
    );
  }

  state.subscribe(render);
  render();
}
