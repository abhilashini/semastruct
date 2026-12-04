// Checks the look system on real apps: the voices, the five ways of asking, the five layouts, the backdrops and the covers all look
// different; the stepper moves on by itself; the sentence reads and writes real answers; the results sit beside the questions and follow them.
// Makes no real searches and writes nothing.
//   npm run e2e:looks              checks only
//   npm run e2e:looks -- --shots /tmp/looks   also saves a screenshot per look
import { mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checker, freePort, openBrowser, sleep, startServer } from './cdp.mjs';
import { addExample, tempProject } from './example-apps.mjs';
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
// Runs in a temporary copy, with a matrix app of its own (made from a sample in test/fixtures/apps) for the checks on a file of written replies.
const work = tempProject(ROOT);
addExample(work, 'star', { id: 'looks-matrix', title: 'Looks matrix example' });
addExample(work, 'adventure', { id: 'looks-adventure', title: 'Looks adventure example' });
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });
const port = await freePort();
const server = startServer({ cwd: work, port });
const { check, failures } = checker();
const PHRASES = ['I am in', 'and I want', 'with'];
let b;
let crashed = false;
try {
  b = await openBrowser({ width: 1200, height: 900 });
  const { ev, go, waitFor, send } = b;
  // The page reads its theme from the URL hash, so one app can be shown in every look. Keys starting with __ change the app itself.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const f = window.fetch; window.fetch = async (u, ...r) => { const res = await f(u, ...r); if (!String(u).endsWith('config.json') || !location.hash) return res; const c = await res.json(); const t = JSON.parse(decodeURIComponent(location.hash.slice(1))); if (t.__results) c.results.layout = t.__results; if (t.__phrases) c.questions.forEach((q, i) => { q.phrase = t.__phrases[i]; }); if (t.__quote) c.quote = t.__quote; for (const k of Object.keys(t)) if (k.startsWith('__')) delete t[k]; c.theme = t; return new Response(JSON.stringify(c), { status: 200 }); }; })();` });
  const open = async (theme, name, app = 'looks-adventure', width = 1200) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
    await go(`http://localhost:${port}/apps/${app}/#${encodeURIComponent(JSON.stringify(theme))}`, 300);
    await send('Page.reload'); await sleep(700);
    await waitFor('document.querySelector("form")');
    if (shots && name) await b.screenshot(`${shots}/${name}.png`);
  };
  /** What a look does to the page, as plain words and numbers, so two looks can be compared. */
  const fingerprint = () => ev(`(() => { const cs = (e, p, pseudo) => getComputedStyle(e, pseudo)[p]; const root = document.documentElement; const h1 = document.querySelector('h1'); const btn = document.querySelector('button.primary'); const span = document.querySelector('.choice span');
    return JSON.stringify([cs(h1, 'fontFamily').slice(0, 30), cs(h1, 'fontWeight'), cs(h1, 'color'), cs(btn, 'borderTopLeftRadius'), cs(btn, 'textTransform'), span ? cs(span, 'borderTopWidth') + cs(span, 'borderTopLeftRadius') : '', cs(root, 'backgroundColor')]); })()`);
  const base = { accent: 'lagoon', mode: 'light' };
  const pairwise = (prints) => { const keys = Object.keys(prints), same = []; for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) if (prints[keys[i]] === prints[keys[j]]) same.push(`${keys[i]}=${keys[j]}`); return same; };

  console.log('voices');
  const voices = {};
  for (const voice of ['sans', 'serif', 'poster', 'studio', 'marker']) { await open({ ...base, voice }, `voice-${voice}`); voices[voice] = await fingerprint(); }
  check('no two voices look the same', pairwise(voices), []);
  check('the headings use the voice, not one font', await (async () => { await open({ ...base, voice: 'serif' }); const a = await ev(`getComputedStyle(document.querySelector('h1')).fontFamily`); await open({ ...base, voice: 'poster' }); const m = await ev(`getComputedStyle(document.querySelector('h1')).fontFamily`); return [/Georgia|Iowan|Palatino/.test(a), /Arial Narrow|Condensed|Franklin/.test(m)]; })(), [true, true]);
  await open({ ...base, voice: 'marker' });
  check('marker draws a highlighter under headings, the other voices do not', [await ev(`getComputedStyle(document.querySelector('h1 .hl')).backgroundImage !== 'none'`), await (async () => { await open({ ...base, voice: 'sans' }); return ev(`getComputedStyle(document.querySelector('h1 .hl')).backgroundImage === 'none'`); })()], [true, true]);

  console.log('five ways of asking');
  const asks = {};
  for (const structure of ['index', 'strip', 'stepper', 'sentence', 'compact']) {
    await open({ ...base, structure, __phrases: PHRASES }, `ask-${structure}`);
    asks[structure] = structure === 'sentence' ? await ev(`document.querySelectorAll('.sentence .blank').length + ':' + !!document.querySelector('.form .field:not([hidden])')`)
      : await ev(`(() => { const s = document.querySelector('.choice span'); const c = (p) => getComputedStyle(s, p); const row = getComputedStyle(s.closest('.choices')); return [c().display, c().textAlign, c().opacity, c().fontSize, c('::before').content, row.display, row.backgroundColor].join('|'); })()`);
  }
  check('index, strip, stepper, sentence and dropdown all look different', pairwise(asks), []);
  await open({ ...base, structure: 'index' });
  check('index numbers its choices and ticks the chosen one', await ev(`(() => { const s = document.querySelector('.choice span'); return [getComputedStyle(s, '::before').content, getComputedStyle(s, '::after').content]; })()`), ['counter(opt)', '"\u2713"']);

  console.log('five layouts');
  const lay = {};
  for (const layout of ['stack', 'beside', 'cover-left', 'cover-right', 'duotone']) {
    await open({ ...base, layout, cover: 'meditating' }, `layout-${layout}`);
    lay[layout] = await ev(`JSON.stringify({ beside: !!document.querySelector('.l-beside .aside'), frame: document.querySelector('.l-frame')?.className ?? '', cover: document.querySelector('.cover')?.dataset.art ?? '', duo: !!document.querySelector('.l-duo .duo-res'), w: Math.round(document.querySelector('.app').getBoundingClientRect().width), cols: getComputedStyle(document.querySelector('.l-beside, .l-frame, .l-duo') ?? document.body).gridTemplateColumns.split(' ').length })`);
  }
  const L = Object.fromEntries(Object.entries(lay).map(([k, v]) => [k, JSON.parse(v)]));
  check('stack is one column; beside, cover and duotone are two', [L.stack.cols, L.beside.cols, L['cover-left'].cols, L['cover-right'].cols, L.duotone.cols], [1, 2, 2, 2, 2]);
  check('the cover goes on the side that was asked for', [L['cover-left'].frame, L['cover-right'].frame, L['cover-left'].cover], ['l-frame left', 'l-frame right', 'meditating']);
  check('beside and duotone have a results pane, with the drawing shown before there are results', [L.beside.beside, L.duo ?? L.duotone.duo, await (async () => { await open({ ...base, layout: 'beside', cover: 'running' }); return ev(`document.querySelectorAll('.aside .empty-art img').length`); })()], [true, true, 1]);
  check('stack stays narrow and the wide layouts use more of the page', L.stack.w < L.beside.w && L.beside.w <= 1080 + 2, true);
  await open({ ...base, layout: 'cover-left' }, 'phone-cover', 'looks-adventure', 390);
  check('on a phone every layout is one column and the picture becomes a banner', [await ev(`getComputedStyle(document.querySelector('.l-frame')).gridTemplateColumns.split(' ').length`), await ev(`Math.round(document.querySelector('.cover').getBoundingClientRect().height)`) < 260], [1, true]);
  await open({ ...base, layout: 'duotone' }, null, 'looks-adventure', 390);
  check('the two tones stack on a phone', await ev(`getComputedStyle(document.querySelector('.l-duo')).gridTemplateColumns.split(' ').length`), 1);

  console.log('size, and the poster voice');
  const formH = () => ev(`Math.round(document.querySelector('.form').getBoundingClientRect().height)`);
  const heights = {};
  for (const size of ['small', 'medium', 'large']) { await open({ ...base, size }, `size-${size}`); heights[size] = await formH(); }
  check('large takes more room than medium, and medium more than small', [heights.large > heights.medium, heights.medium > heights.small], [true, true]);
  const rowsOf = () => ev(`(() => { const r = [...document.querySelectorAll('.choice span')].map((e) => e.getBoundingClientRect()); const rows = {}; for (const b of r) (rows[Math.round(b.top)] ??= []).push(Math.round(b.height)); return Object.values(rows).map((h) => new Set(h).size); })()`);
  await open({ ...base, structure: 'strip', layout: 'beside', size: 'medium' }, 'strip-beside-medium');
  check('a strip beside the results sits in equal cells: every row is one height', (await rowsOf()).every((n) => n === 1), true);
  await open({ ...base, structure: 'strip', layout: 'beside', size: 'small' }, 'strip-beside-small');
  check('a small strip is loose chips, with no shared box around them', await ev(`(() => { const c = getComputedStyle(document.querySelector('.choices')); const s = getComputedStyle(document.querySelector('.choice span')); return [c.boxShadow === 'none', parseFloat(s.borderTopLeftRadius) > 20]; })()`), [true, true]);
  await open({ ...base, structure: 'strip', layout: 'stack', size: 'large' }, 'strip-stack-large');
  check('a large strip in a wide column keeps its single shared box', await ev(`(() => { const c = getComputedStyle(document.querySelector('.choices')); return [c.display, c.boxShadow !== 'none']; })()`), ['flex', true]);
  await open({ ...base, structure: 'stepper', size: 'large' }); const bigWord = await ev(`parseFloat(getComputedStyle(document.querySelector('.choice span')).fontSize)`);
  await open({ ...base, structure: 'stepper', size: 'small' });
  check('the one-at-a-time words get smaller with the size', (await ev(`parseFloat(getComputedStyle(document.querySelector('.choice span')).fontSize)`)) < bigWord * .7, true);
  await open({ ...base, voice: 'poster', structure: 'strip' }, 'voice-poster-strip');
  check('poster sets headings in capitals and gives buttons and boxes a hard shadow', await ev(`(() => { const s = (e, p) => getComputedStyle(e)[p]; return [s(document.querySelector('h1'), 'textTransform'), s(document.querySelector('button.primary'), 'boxShadow').includes('4px 4px'), s(document.querySelector('.choices'), 'boxShadow') !== 'none']; })()`), ['uppercase', true, true]);
  console.log('backdrops');
  const back = {};
  for (const backdrop of ['plain', 'wash', 'dots', 'zigzag', 'waves']) {
    await open({ ...base, backdrop }, `backdrop-${backdrop}`);
    back[backdrop] = await ev(`(() => { const bd = document.querySelector('body > .backdrop'); const b = getComputedStyle(bd, '::before'), a = getComputedStyle(bd, '::after'); return JSON.stringify([!!bd, b.backgroundImage.slice(0, 30), b.backgroundColor, b.top, b.left, a.backgroundImage.slice(0, 30), a.maskImage !== 'none' && a.maskImage !== undefined ? 'mask' : '', getComputedStyle(document.querySelector('.backdrop i')).display]); })()`);
  }
  check('five backdrops, all different', pairwise(back), []);
  await open({ ...base, backdrop: 'zigzag' });
  check('zigzag leaves room above and below its edge, so the pattern stands out', await ev(`(() => { const b = getComputedStyle(document.querySelector('body > .backdrop'), '::before'); return [parseFloat(b.top) >= 60, parseFloat(b.bottom) >= 60]; })()`), [true, true]);
  await open({ ...base, backdrop: 'waves' });
  check('waves run down the left and right, not along the top', await ev(`(() => { const b = getComputedStyle(document.querySelector('body > .backdrop'), '::before'); return [parseFloat(b.left) >= 60, parseFloat(b.right) >= 60, parseFloat(b.top) === 0]; })()`), [true, true, true]);
  check('the little shapes sit in the margins, not on the content', await ev(`(() => { const app = document.querySelector('.app').getBoundingClientRect(); return [...document.querySelectorAll('body > .backdrop i')].every((i) => { const r = i.getBoundingClientRect(); return r.right <= app.left + 2 || r.left >= app.right - 2; }); })()`), true);

  console.log('covers');
  for (const cover of ['orbit', 'rings', 'quote', 'stripes', 'running', 'meditating', 'jumping']) {
    await open({ ...base, layout: 'cover-left', cover, __quote: { text: 'It just shows me one.', by: 'Priya Nair', role: 'Weekend runner' } }, `cover-${cover}`);
    const ok = await ev(`(() => { const c = document.querySelector('.cover'); const bg = getComputedStyle(c).backgroundImage; return JSON.stringify([c.dataset.art, c.getBoundingClientRect().height > 300, c.querySelector('.quote p')?.textContent ?? '', document.querySelector('.cover img') ? 'img' : '']); })()`);
    const want = { quote: ['quote', true, 'It just shows me one.', ''], running: ['running', true, '', 'img'], meditating: ['meditating', true, '', 'img'], jumping: ['jumping', true, '', 'img'] }[cover] ?? [cover, true, '', ''];
    check(`cover ${cover} is drawn`, JSON.parse(ok), want);
  }
  await open({ ...base, layout: 'cover-left', cover: 'running' });
  check('the drawing is a real picture that loads', await ev(`new Promise((r) => { const i = document.querySelector('.cover img'); i.complete ? r(i.naturalWidth > 0) : (i.onload = () => r(i.naturalWidth > 0), i.onerror = () => r(false)); })`), true);
  await open({ ...base, layout: 'cover-left', cover: 'stripes' });
  check('stripes are a pattern, with no label on it', await ev(`[document.querySelector('.cover').textContent.trim(), getComputedStyle(document.querySelector('.cover')).backgroundImage.startsWith('repeating-linear-gradient')]`), ['', true]);
  await open({ ...base, layout: 'cover-left', cover: 'quote' });
  check('a quote cover with no quote falls back to the description', await ev(`document.querySelector('.cover .quote p').textContent.length > 5`), true);

  console.log('the accents');
  const accents = {};
  for (const accent of ['lagoon', 'tangerine', 'blush', 'mist', 'matcha']) { await open({ accent, mode: 'light', layout: 'duotone' }, `accent-${accent}`); accents[accent] = await ev(`JSON.stringify([getComputedStyle(document.querySelector('.duo-form')).backgroundImage.slice(0, 40), getComputedStyle(document.documentElement).backgroundColor])`); }
  check('five accents, all different', pairwise(accents), []);
  check('text colours stay readable on every accent', await (async () => {
    const out = [];
    for (const mode of ['light', 'dark']) for (const accent of ['lagoon', 'tangerine', 'blush', 'mist', 'matcha']) {
      await open({ accent, mode });
      out.push(await ev(`(() => { const lum = (c) => { const k = c.startsWith('color(') ? 255 : 1; const [r, g, bl] = c.match(/[\\d.]+/g).slice(0, 3).map(Number).map((v) => { v = (v * k) / 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * bl; }; const ratio = (a, c) => { const [x, y] = [lum(a), lum(c)].sort((m, n) => n - m); return (x + .05) / (y + .05); }; const probe = document.createElement('i'); document.body.append(probe); const get = (p, v) => { probe.style.cssText = p + ':' + v; return getComputedStyle(probe)[p === 'color' ? 'color' : 'backgroundColor']; }; return [ratio(get('color', 'var(--ink)'), get('background-color', 'var(--bg)')), ratio(get('color', 'var(--accent-text)'), get('background-color', 'var(--accent)'))].every((r) => r >= 4.5); })()`));
    }
    return out;
  })(), Array(10).fill(true));

  console.log('one question at a time');
  await open({ ...base, structure: 'stepper' }, 'stepper');
  const visible = () => ev(`[...document.querySelectorAll('.form .field')].filter((f) => !f.hidden).map((f) => (f.querySelector('legend, label')?.textContent ?? '').replace(/\\s*\\*$/, ''))`);
  const shown = (sel) => ev(`!!document.querySelector(${JSON.stringify(sel)}) && !document.querySelector(${JSON.stringify(sel)}).hidden`);
  const buttons = () => ev(`[...document.querySelectorAll('.step-actions button')].filter((x) => !x.hidden).map((x) => x.textContent)`);
  check('only the first question shows, with a count, Next and no submit', [await visible(), await ev(`document.querySelector('.step-top span').textContent`), await buttons()], [['Which city are you in?'], '1 / 3', ['Next']]);
  await ev(`document.querySelector('.step-actions .primary').click()`);
  check('Next without an answer stays and says why', [await visible(), await ev(`document.querySelector('.field:not([hidden]) .error').textContent`)], [['Which city are you in?'], 'Please answer this question.']);
  await ev(`(() => { const i = document.querySelector('input[type=text]'); i.value = 'Bengaluru'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await ev(`document.querySelector('input[type=text]').form.requestSubmit()`); // Enter in the box
  check('Enter in the box moves on, and the answer shows in the trail', [await visible(), await ev(`[...document.querySelectorAll('.trail button')].map((x) => x.textContent)`)], [['What kind of outing?'], ['Bengaluru']]);
  check('the hint says which keys choose', await ev(`document.querySelector('.step-hint').textContent`), 'Press 1\u20134 to choose');
  await ev(`document.querySelector('.field:not([hidden]) .choice input').click()`);
  await sleep(450);
  check('choosing an answer moves on by itself', [await visible(), await ev(`document.querySelector('.step-top span').textContent`)], [['How much time do you have?'], '3 / 3']);
  check('on the last question the submit button replaces Next', await buttons(), ['Show results']);
  await ev(`document.querySelector('.step-top .link').click()`);
  check('Back returns, keeping the answer', [await visible(), await ev(`document.querySelector('.field:not([hidden]) .choice input:checked') !== null`)], [['What kind of outing?'], true]);
  await ev(`document.querySelector('.trail button').click()`);
  check('a name in the trail jumps back to that question', await visible(), ['Which city are you in?']);
  await ev(`document.querySelector('.step-actions .primary').click()`);
  await ev(`document.querySelector('.form').dispatchEvent(new KeyboardEvent('keydown', { key: '2', bubbles: true }))`);
  await sleep(450);
  check('a number key picks that choice and moves on', [await visible(), await ev(`document.querySelectorAll('.field')[1].querySelectorAll('input')[1].checked`)], [['How much time do you have?'], true]);
  await ev(`document.querySelector('.step-top .link').click()`);
  await ev(`(() => { const e = document.querySelector('.field:not([hidden]) .choice input'); e.focus(); e.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); e.checked = true; e.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await sleep(450);
  check('the arrow keys only move the selection, they never skip ahead', await visible(), ['What kind of outing?']);

  console.log('the sentence');
  await open({ ...base, structure: 'sentence', __phrases: PHRASES }, 'sentence');
  const blanks = () => ev(`[...document.querySelectorAll('.sentence .blank > *')].map((x) => (x.tagName === 'INPUT' ? x.value : x.textContent))`);
  check('three blanks in one paragraph, with the words between them', [await ev(`document.querySelector('.sentence').textContent.replace(/\\s+/g, ' ').trim().startsWith('I am in')`), (await blanks()).length, await ev(`document.querySelectorAll('.form .field:not([hidden])').length`)], [true, 3, 0]);
  await ev(`document.querySelector('.sentence .blank:nth-of-type(2) > button').click()`);
  check('a blank opens a list of the choices', [await ev(`document.querySelectorAll('.pop button').length`), await ev(`document.querySelector('.sentence .blank > button[aria-expanded="true"]') !== null`)], [4, true]);
  await ev(`document.querySelectorAll('.pop button')[2].click()`);
  const chosen = await ev(`document.querySelectorAll('.field')[1].querySelector('input:checked')?.nextElementSibling.textContent`);
  check('choosing from it sets the real answer and closes the list', [chosen, await ev(`document.querySelector('.pop') === null`), (await blanks())[1].toLowerCase()], [chosen, true, chosen.toLowerCase()]);
  await ev(`document.querySelector('.sentence .blank:nth-of-type(2) > button').click(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); document.querySelector('.sentence .blank:nth-of-type(2)').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  check('Escape closes the list', await ev(`document.querySelector('.pop') === null`), true);
  await ev(`document.querySelector('.form').requestSubmit()`);
  check('submitting with a required blank empty marks it and says so', [await ev(`document.querySelectorAll('.sentence .invalid').length`), await ev(`document.querySelector('.sentence-error').textContent`)], [2, 'Please fill in the highlighted blanks.']);
  await ev(`(() => { const i = document.querySelector('.sentence .blank > input'); i.value = 'Mysuru'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  check('typing in a blank writes the real text answer', await ev(`document.querySelector('.field input[type=text]').value`), 'Mysuru');
  await ev(`(() => { const i = document.querySelector('.sentence .blank > input'); i.value = 'Milford '; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  check('a space typed after a word stays in the blank, so a two-word name can be typed', await ev(`document.querySelector('.sentence .blank > input').value`), 'Milford ');
  await ev(`(() => { const i = document.querySelector('.sentence .blank > input'); i.value = 'Milford Sound'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  check('...and the answer is the whole name', await ev(`document.querySelector('.field input[type=text]').value`), 'Milford Sound');
  await ev(`document.querySelectorAll('.field')[2].querySelector('input').click(); document.querySelectorAll('.field')[2].querySelector('input').dispatchEvent(new Event('change', { bubbles: true }))`);
  check('answers written from outside show in the blanks', (await blanks()).every((t) => t && t !== '\u2026'), true);

  console.log('the dropdown');
  const formHeight = () => ev(`Math.round(document.querySelector('.form').getBoundingClientRect().height)`);
  await open({ ...base, structure: 'index' }, null, 'looks-matrix');
  const listHeight = await formHeight();
  await open({ ...base, structure: 'compact' }, 'compact-star', 'looks-matrix');
  const dropHeight = await formHeight();
  check('every single-choice question is one dropdown, with its choices hidden and kept', await ev(`[...document.querySelectorAll('.field')].map((f) => [f.querySelectorAll('select.compact-select').length, getComputedStyle(f.querySelector('.choices')).display === 'none' && f.querySelector('.choices').getBoundingClientRect().height === 0, f.querySelectorAll('input[type=radio]').length, f.querySelectorAll('select option').length])`), [[1, true, 5, 6], [1, true, 3, 4], [1, true, 2, 3]]);
  check('the dropdown takes a fraction of the room a list of every choice does', [listHeight > dropHeight * 1.5, dropHeight < 420], [true, true]);
  check('it sits right under its question, on one line', await ev(`(() => { const f = document.querySelector('.field'); const l = f.querySelector('legend').getBoundingClientRect(), s = f.querySelector('select').getBoundingClientRect(); return [s.top >= l.bottom - 1, s.top - l.bottom < 30, Math.round(s.height) < 60]; })()`), [true, true, true]);
  check('nothing is chosen at first, and it says so', await ev(`[...document.querySelectorAll('select')].map((s) => s.options[s.selectedIndex].textContent)`), ['Choose one\u2026', 'Choose one\u2026', 'Choose one\u2026']);
  await ev(`document.querySelector('.form').requestSubmit()`);
  check('submitting with a required question unanswered says why, next to it', await ev(`[...document.querySelectorAll('.field .error')].filter((e) => !e.hidden).map((e) => e.textContent)`), ['Please answer this question.', 'Please answer this question.', 'Please answer this question.']);
  await ev(`(() => { const s = document.querySelectorAll('select')[1]; s.value = '2'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  check('choosing from it sets the real choice, which is what is read and sent', await ev(`[document.querySelectorAll('.field')[1].querySelectorAll('input[type=radio]')[2].checked, document.querySelectorAll('select')[1].options[document.querySelectorAll('select')[1].selectedIndex].textContent]`), [true, await ev(`document.querySelectorAll('.field')[1].querySelectorAll('.choice span')[2].textContent`)]);
  await ev(`(() => { const r = document.querySelectorAll('.field')[0].querySelectorAll('input[type=radio]')[3]; r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  check('a change made from outside (a link, a script) shows in the dropdown', await ev(`document.querySelectorAll('select')[0].value`), '3');
  check('the list of choices is readable on any look', await ev(`getComputedStyle(document.querySelector('.compact-select option')).color`), 'rgb(31, 29, 26)');
  await open({ ...base, structure: 'compact', layout: 'beside', voice: 'studio' }, 'compact-beside', 'looks-matrix');
  await ev(`for (const s of document.querySelectorAll('select')) { s.value = '1'; s.dispatchEvent(new Event('change', { bubbles: true })); }`);
  await waitFor(`document.querySelector('.aside .response')`, 5000);
  check('with results beside, picking from the dropdowns shows the results by themselves', await ev(`[document.querySelectorAll('.aside .response > *').length > 0, document.querySelector('button.primary').hidden]`), [true, true]);
  await open({ ...base, structure: 'compact', layout: 'duotone' }, 'compact-duotone', 'looks-matrix');
  check('on the coloured half the dropdown is still clearly a box with readable words', await ev(`(() => { const s = document.querySelector('.compact-select'); const c = getComputedStyle(s); return [c.color === getComputedStyle(document.querySelector('.duo-form')).color, parseFloat(c.borderTopWidth) >= 1.5, Math.round(s.getBoundingClientRect().width) > 200]; })()`), [true, true, true]);
  check('a text question is still a text box when the others are dropdowns', await (async () => { await open({ ...base, structure: 'compact' }, null, 'looks-adventure'); return ev(`[document.querySelectorAll('input[type=text]').length, document.querySelectorAll('select.compact-select').length]`); })(), [1, 2]);
  console.log('results beside the questions');
  await open({ ...base, layout: 'beside', structure: 'index', cover: 'running' }, 'beside-star', 'looks-matrix');
  check('a matrix app with results beside has nothing to press', await ev(`document.querySelector('button.primary').hidden`), true);
  await ev(`for (const f of document.querySelectorAll('.field')) { const i = f.querySelector('input'); i.click(); }`);
  await waitFor(`document.querySelector('.aside .response')`, 5000);
  check('results appear beside the questions as soon as they are answered', await ev(`[document.querySelectorAll('.aside .response > *').length > 0, document.querySelector('.empty-art') === null]`), [true, true]);
  await open({ ...base, layout: 'duotone', structure: 'strip', voice: 'sans' }, 'duotone-star', 'looks-matrix');
  await ev(`for (const f of document.querySelectorAll('.field')) f.querySelector('input').click()`);
  await waitFor(`document.querySelector('.duo-res .response')`, 5000);
  check('and on the plain half of the two tones', await ev(`getComputedStyle(document.querySelector('.duo-res')).backgroundColor !== getComputedStyle(document.querySelector('.duo-form')).backgroundColor`), true);
  console.log('results follow the voice');
  await open({ ...base, voice: 'studio', __results: 'list' });
  const rowStudio = await ev(`(() => { const s = document.createElement('li'); s.className = 'row'; document.querySelector('.results').append(s); const c = getComputedStyle(s); return [c.borderTopWidth, c.borderTopLeftRadius]; })()`);
  await open({ ...base, voice: 'sans', __results: 'list' });
  const rowSans = await ev(`(() => { const s = document.createElement('li'); s.className = 'row'; document.querySelector('.results').append(s); const c = getComputedStyle(s); return [c.borderTopWidth, c.borderBottomWidth, c.borderTopLeftRadius]; })()`);
  check('a studio result is an outlined box; a sans one is a hairline row', [rowStudio, rowSans], [['2px', '12px'], ['0px', '1px', '0px']]);
  console.log('the timeline layout');
  await open({ ...base, __results: 'timeline' });
  check('the timeline is registered and the app still starts', await ev(`!!document.querySelector('form')`), true);
  /** Draw a layout's result into a results box of a chosen width, so a pane beside the questions can be tried at any size. */
  const draw = (layout, items, fields, { width = 440, name, context = {} } = {}) => ev(`(async () => { await import('/core/builtins.js'); const { get } = await import('/core/registry.js'); document.querySelectorAll('.t-test').forEach((e) => e.remove()); const box = document.createElement('div'); box.className = 'app t-test'; box.style.cssText = 'width:${width}px;padding:0'; const res = document.createElement('section'); res.className = 'results'; res.append(get('layout', ${JSON.stringify(layout)}).render(${JSON.stringify(items)}, ${JSON.stringify(fields)}, ${JSON.stringify(context)})); box.append(res); document.body.prepend(box); window.scrollTo(0, 0); })()`).then(async () => { await sleep(200); if (shots && name) await b.screenshot(`${shots}/${name}.png`); });
  const timeline = () => ev(`(() => { const t = document.querySelector('.t-test .timeline'); const m = [...t.querySelectorAll('.moment')]; return { list: getComputedStyle(t).listStyleType, dated: t.classList.contains('dated'), n: m.length, cals: m.map((x) => x.querySelector('.cal')?.textContent ?? null), dots: m.filter((x) => x.querySelector('.dot')).length, meta: m.map((x) => x.querySelector('.when')?.textContent ?? null), icons: m.map((x) => x.querySelectorAll('.when .ico').length), line: getComputedStyle(m[0].querySelector('.track'), '::after').borderLeftStyle, lines: m.map((x) => { const tr = x.querySelector('.track').getBoundingClientRect(); return Math.round(tr.height); }) }; })()`);
  const slots = [{ start: '2026-12-04T13:00', name: 'Run', why: 'dry', text: 'Fri 4 Dec 13:00\u201315:00' }, { start: '2026-12-05T10:30', name: 'Walk', why: 'mild', text: 'Sat 5 Dec' }, { start: 'not a date', name: 'Rest', why: 'rain', text: 'Thu 3 Dec 15:00' }];
  await open({ ...base, size: 'medium' });
  await draw('timeline', slots, { title: 'name', subtitle: 'why', when: 'start' }, { name: 'timeline-dated' });
  let t = await timeline();
  check('a timeline with dates puts each on a little calendar page, with the weekday and a clock beside the time, and what is not a date stays words on a dot', [t.list, t.dated, t.n, t.cals, t.dots, t.meta.map((m) => m && m.replace(/\s+/g, ' ')), t.icons], ['none', true, 3, ['Dec4', 'Dec5', null], 1, ['Fri13:00', 'Sat10:30', 'not a date'], [1, 1, 1]]);
  check('the line is drawn dotted, and runs the whole height of each moment so it reaches the next marker', [t.line, t.lines.every((h) => h > 40)], ['dotted', true]);
  await draw('timeline', slots, { title: 'name', subtitle: 'why', when: 'text' }, { name: 'timeline-words' });
  t = await timeline();
  check('times written as words get a clock (or a calendar when there is no time) and a dot on the line', [t.dated, t.dots, t.meta.map((m) => m.replace(/\s+/g, ' ')), t.icons], [false, 3, ['Fri 4 Dec 13:00\u201315:00', 'Sat 5 Dec', 'Thu 3 Dec 15:00'], [1, 1, 1]]);
  await draw('timeline', slots, { title: 'name', subtitle: 'why', when: 'start' }, { name: 'timeline-ranked', context: { ranked: true } });
  check('when the results are ordered by something other than time, the dates stay but nothing links one to the next', await ev(`(() => { const t = document.querySelector('.t-test .timeline'); const m = [...t.querySelectorAll('.moment')]; return [t.classList.contains('ranked'), m.length, t.querySelectorAll('.cal').length, m.every((x) => getComputedStyle(x.querySelector('.track'), '::after').display === 'none'), t.querySelectorAll('.first').length]; })()`), [true, 3, 2, true, 0]);
  await draw('timeline', slots, { title: 'name', subtitle: 'why' }, { name: 'timeline-plain' });
  t = await timeline();
  check('with no time at all it is a line of dots: no icons, no numbers', [t.dated, t.dots, t.meta, t.list], [false, 3, [null, null, null], 'none']);
  console.log('results follow the size');
  const items = [1, 2, 3, 4].map((n) => ({ name: `Result ${n}`, by: `Channel ${n}`, pic: 'https://example.invalid/p.png', url: `https://example.com/${n}` }));
  const fields = { title: 'name', subtitle: 'by', image: 'pic', link: 'url' };
  const shape = (sel) => ev(`(() => { const box = document.querySelector('.t-test'); const c = [...box.querySelectorAll(${JSON.stringify(sel)})].map((e) => e.getBoundingClientRect()); const cols = new Set(c.map((r) => Math.round(r.left))).size; const img = box.querySelector('img')?.getBoundingClientRect(); return { cols, card: Math.round(c[0].height), img: img ? [Math.round(img.width), Math.round(img.height)] : null }; })()`);
  const seen = {};
  for (const size of ['large', 'medium', 'small']) {
    await open({ ...base, size });
    await draw('grid', items, fields, { width: 440, name: `cards-${size}` }); seen[`cards-${size}`] = await shape('.card');
    await draw('list', items, fields, { width: 440, name: `list-${size}` }); seen[`list-${size}`] = await shape('.row');
  }
  check('cards in a side pane: one big picture at large, two across at medium, one compact row at small', [seen['cards-large'].cols, seen['cards-medium'].cols, seen['cards-small'].cols], [1, 2, 1]);
  check('the picture shrinks with the size, and a small card is a row with a thumbnail on its left', [seen['cards-large'].img[1] > seen['cards-medium'].img[1], seen['cards-small'].img[0] <= 60, seen['cards-small'].card < 90], [true, true, true]);
  check('a list with pictures is a thumbnail and words side by side, not a wall of pictures', [seen['list-large'].img[0] > seen['list-medium'].img[0], seen['list-medium'].img[0] > seen['list-small'].img[0], seen['list-small'].card < 90, seen['list-large'].cols], [true, true, true, 1]);
  await open({ ...base, size: 'medium' });
  await draw('list', items, fields, { width: 620 }); const wide = await shape('.row');
  await draw('list', items, { title: 'name', subtitle: 'by' }, { width: 440 }); const plain = await shape('.row');
  check('medium lists go two across once the pane has room, and a list without pictures stays a plain list', [wide.cols, plain.img], [2, null]);
} catch (err) {
  console.error('FAILED', err instanceof Error ? err.message : err);
  crashed = true;
} finally {
  b?.close();
  server.kill();
  rmSync(work, { recursive: true, force: true });
}
console.log(crashed || failures() ? `${failures()} FAILED${crashed ? ' (and the script stopped early)' : ''}` : 'ALL CHECKS PASSED', '| page errors:', b?.errors.length ? b.errors.join(' ') : 'none');
process.exitCode = crashed || failures() ? 1 : 0;
