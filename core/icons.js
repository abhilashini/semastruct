// @ts-check
// The small icons the results use. Drawn inline (no web font, no network): the shapes are from Lucide (https://lucide.dev, ISC licence).
const SHAPES = /** @type {Record<string, [string, Record<string, string>][]>} */ ({
  clock: [['circle', { cx: '12', cy: '12', r: '10' }], ['polyline', { points: '12 6 12 12 16 14' }]],
  sort: [['path', { d: 'm21 16-4 4-4-4M17 20V4M3 8l4-4 4 4M7 4v16' }]],
  calendar: [['path', { d: 'M8 2v4M16 2v4M3 10h18' }], ['rect', { x: '3', y: '4', width: '18', height: '18', rx: '2' }]],
});
/** @param {'clock' | 'calendar' | 'sort'} name @returns {SVGElement} an icon that takes the colour of the text around it */
export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'ico' })) svg.setAttribute(k, v);
  for (const [tag, attrs] of SHAPES[name]) {
    const part = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) part.setAttribute(k, v);
    svg.append(part);
  }
  return svg;
}
