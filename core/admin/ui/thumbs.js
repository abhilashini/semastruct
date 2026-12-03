// @ts-check
// The small pictures in the Look step: one for each choice, drawn from a few boxes and lines so a choice can be seen before it is picked.
// Colours come from the admin's own stylesheet (class th), never from the apps. The drawings of covers are the real files in core/covers/.
import { h } from '../../dom.js';
import { ACCENT_FILL } from '../looks.js';
/** A box or a line inside a thumbnail. @param {string} style @param {string} [kind] "d" dark, "b" block, "pill", "card", "fill" */
const i = (style, kind = '') => h('i', { class: kind, style });
const SHAPES = /** @type {Record<string, Record<string, () => HTMLElement[]>>} */ ({
  structure: {
    index: () => [i('left:9px;top:11px;width:44px'), i('left:9px;top:22px;width:36px', 'd'), i('left:9px;top:33px;width:40px')],
    sentence: () => [i('left:8px;top:14px;width:22px'), i('left:34px;top:11px;width:26px', 'pill'), i('left:8px;top:30px;width:30px', 'pill'), i('left:42px;top:33px;width:18px')],
    stepper: () => [i('left:9px;top:8px;width:22px;height:2px'), i('left:9px;top:18px;width:50px;height:8px', 'd'), i('left:9px;top:31px;width:34px;height:8px;opacity:.35', 'd')],
    strip: () => [i('left:6px;top:17px;width:60px;height:16px;border-radius:8px', 'b'), i('left:24px;top:17px;width:20px;height:16px;border-radius:8px', 'd')],
    compact: () => [i('left:8px;top:8px;width:20px;height:2px'), i('left:8px;top:15px;width:56px;height:14px;border-radius:5px', 'card'), i('left:12px;top:21px;width:26px;height:3px', 'd'), i('left:54px;top:20px;width:5px;height:5px;border-radius:1px;transform:rotate(45deg)', 'd'), i('left:8px;top:35px;width:34px;height:2px'), i('left:8px;top:41px;width:28px;height:2px')],
  },
  layout: {
    stack: () => [i('left:20px;top:10px;width:32px'), i('left:20px;top:19px;width:32px'), i('left:20px;top:28px;width:32px'), i('left:20px;top:38px;width:14px;height:5px', 'd')],
    beside: () => [i('left:7px;top:12px;width:26px'), i('left:7px;top:21px;width:22px'), i('left:7px;top:30px;width:26px'), i('left:40px;top:8px;width:26px;height:34px', 'card')],
    'cover-left': () => [i('left:6px;top:6px;width:60px;height:38px', 'card'), i('left:9px;top:9px;width:24px;height:32px', 'fill'), i('left:38px;top:15px;width:22px'), i('left:38px;top:24px;width:18px'), i('left:38px;top:33px;width:20px')],
    'cover-right': () => [i('left:6px;top:6px;width:60px;height:38px', 'card'), i('left:39px;top:9px;width:24px;height:32px', 'fill'), i('left:11px;top:15px;width:22px'), i('left:11px;top:24px;width:18px'), i('left:11px;top:33px;width:20px')],
    duotone: () => [i('left:6px;top:6px;width:30px;height:38px;border-radius:5px 0 0 5px', 'fill'), i('left:36px;top:6px;width:30px;height:38px;border-radius:0 5px 5px 0', 'card'), i('left:41px;top:14px;width:20px'), i('left:41px;top:24px;width:20px'), i('left:41px;top:34px;width:20px')],
  },
  size: {
    small: () => [i('left:9px;top:8px;width:54px;height:6px', 'b'), i('left:9px;top:17px;width:54px;height:6px', 'b'), i('left:9px;top:26px;width:54px;height:6px', 'b'), i('left:9px;top:35px;width:54px;height:6px', 'b')],
    medium: () => [i('left:9px;top:7px;width:54px;height:10px', 'b'), i('left:9px;top:20px;width:54px;height:10px', 'b'), i('left:9px;top:33px;width:54px;height:10px', 'b')],
    large: () => [i('left:9px;top:6px;width:54px;height:17px', 'b'), i('left:9px;top:27px;width:54px;height:17px', 'b')],
  },
  results: {
    list: () => [i('left:8px;top:10px;width:56px;height:8px;opacity:.7', 'b'), i('left:8px;top:21px;width:56px;height:8px;opacity:.7', 'b'), i('left:8px;top:32px;width:56px;height:8px;opacity:.7', 'b')],
    grid: () => [i('left:8px;top:8px;width:26px;height:16px', 'b'), i('left:38px;top:8px;width:26px;height:16px', 'b'), i('left:8px;top:27px;width:26px;height:16px', 'b'), i('left:38px;top:27px;width:26px;height:16px', 'b')],
    highlight: () => [i('left:8px;top:7px;width:56px;height:20px', 'b'), i('left:8px;top:32px;width:56px;height:3px'), i('left:8px;top:39px;width:40px;height:3px')],
    timeline: () => [i('left:14px;top:8px;width:2px;height:34px;background:#8f897b'), i('left:11px;top:10px;width:8px;height:8px;border-radius:50%', 'd'), i('left:11px;top:26px;width:8px;height:8px;border-radius:50%', 'd'), i('left:24px;top:12px;width:34px'), i('left:24px;top:28px;width:28px')],
    response: () => [i('left:9px;top:9px;width:30px;height:5px', 'd'), i('left:9px;top:20px;width:54px'), i('left:9px;top:27px;width:50px'), i('left:9px;top:34px;width:40px')],
  },
});
const VOICES = /** @type {Record<string, string>} */ ({
  sans: 'font-family:system-ui;font-weight:600', serif: 'font-family:Georgia,serif', poster: 'font-family:"Arial Narrow",Arial,sans-serif;font-weight:800;text-transform:uppercase;border:2px solid #1f1d1a;box-shadow:3px 3px 0 #1f1d1a;background:#fff',
  studio: 'font-family:Didot,"Bodoni 72",Georgia,serif;font-weight:700', marker: 'font-family:"Arial Rounded MT Bold",ui-rounded,system-ui;background:linear-gradient(transparent 55%,#ffe46b 55% 90%,transparent 90%),#fff',
});
const DRAWINGS = ['running', 'meditating', 'jumping'];
/**
 * The picture for one choice.
 * @param {string} group structure, layout, voice, accent, backdrop, cover or results
 * @param {string} name the choice
 * @returns {HTMLElement}
 */
export function thumb(group, name) {
  if (group === 'accent') return h('span', { class: 'th sw', style: `background:${ACCENT_FILL[name] ?? '#ddd'}`, 'aria-hidden': 'true' });
  if (group === 'voice') return h('span', { class: 'th aa', style: VOICES[name] ?? '', 'aria-hidden': 'true' }, 'Aa');
  if (group === 'cover' && DRAWINGS.includes(name)) return h('span', { class: 'th', 'aria-hidden': 'true' }, h('img', { src: `../covers/${name}.svg`, alt: '' }));
  if (group === 'cover' || group === 'backdrop') return h('span', { class: `th th-${group}-${name}`, 'aria-hidden': 'true' }, group === 'cover' && name === 'quote' ? '\u201c' : null, group === 'cover' && name === 'orbit' ? [i('left:15px;top:4px;width:42px;height:42px;border-radius:50%;border:2px solid #1f1d1a;background:#fff'), i('left:24px;top:22px;width:10px;height:10px;border-radius:50%;background:#0d7a85'), i('left:42px;top:13px;width:9px;height:9px;transform:rotate(18deg);background:#b6d6d9;border-radius:1px')] : null);
  return h('span', { class: 'th', 'aria-hidden': 'true' }, (SHAPES[group]?.[name] ?? (() => []))());
}
