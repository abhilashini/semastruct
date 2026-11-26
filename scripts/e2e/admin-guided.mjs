// Checks, in a real browser: sample results in the preview, "Run live", and required params flagged as you edit.
// Makes no real API calls: the proxy is stubbed, and the script counts calls to prove the sample views make none.
//   npm run e2e:guided
import { fileURLToPath } from 'node:url';
import { checker, freePort, openBrowser, sleep, startServer } from './cdp.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const port = await freePort();
const server = startServer({ cwd: ROOT, port });
const { check, failures } = checker();
let b;
try {
  b = await openBrowser({ width: 1500, height: 1000 });
  const { ev, go, waitFor, send } = b;
  const settle = () => sleep(500); // live validation and the preview wait 250 ms after an edit
  const q = (sel) => ev(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? null`);
  const openTile = (title) => ev(`[...document.querySelectorAll('#library .app-row')].find(r => r.querySelector('strong').textContent === ${JSON.stringify(title)}).querySelector('.app-main').click()`);
  const setParam = (label, value) => ev(`(() => { const l = [...document.querySelectorAll('[data-section=source] .param-field label')].find(l => l.textContent.startsWith(${JSON.stringify(label)})); const i = document.getElementById(l.htmlFor); i.focus(); i.value = ${JSON.stringify(value)}; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const typeJson = (label, text) => ev(`(() => { const l = [...document.querySelectorAll('#json-panel label')].find(l => l.textContent === ${JSON.stringify(label)}); const a = document.getElementById(l.htmlFor); a.focus(); a.value = ${JSON.stringify(text)}; a.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const rows = () => ev('[...document.querySelectorAll("#preview .row")].map(r => [r.querySelector("strong").textContent, r.querySelector(".muted")?.textContent])');
  const dist = (r) => Number(r[1].match(/^(\d+) m away$/)?.[1]);

  // count every call to the proxy, and answer them with a fixed live result so nothing real is searched
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__proxy = []; const f = window.fetch; window.fetch = (u, ...r) => { if (String(u).startsWith('/api/proxy')) { window.__proxy.push(String(u)); return Promise.resolve(new Response(JSON.stringify({ items: [{ name: 'Live Result Cafe', distance_m: 42, osm: 'node/1', snippet: { title: 'Live video' } }], meta: {} }), { status: 200 })); } return f(u, ...r); };` });
  await go(`http://localhost:${port}/admin/`);
  await waitFor('document.querySelector("#preview form")');

  console.log('the starter app (YouTube)');
  check('the preview shows labelled sample results before anything is searched', await ev('[!!document.querySelector("#preview .sample-note"), document.querySelectorAll("#preview .card").length]'), [true, 3]);
  check('the note says it is a sample, and how to go live', (await q('#preview .sample-note')).startsWith('Sample data, not a live search.') && (await q('#preview .sample-note')).includes('Run live'), true);
  check('the button is called "Run live"', await q('#preview button.primary'), 'Run live');
  check('the quota note says the results are saved samples', (await q('#preview-note')).startsWith('Results below are saved samples.'), true);
  check('no search was made to show all this', await ev('window.__proxy.length'), 0);

  console.log('required params are flagged as you edit (the places provider)');
  await ev(`(() => { const l = [...document.querySelectorAll('[data-section=source] label')].find(l => l.textContent === 'Provider'); const s = document.getElementById(l.htmlFor); s.value = 'places'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await settle();
  check('switching to Places: city and tag are required and unbound, and the app is not valid', [await q('#validity'), await ev('[...document.querySelectorAll("#issues code")].map(c => c.textContent).sort()')], ['2 problems', ['$.data_source.params.city', '$.data_source.params.tag']]);
  check('the message says what to do', (await q('#issues li')).includes('is required by places. Connect it to a question or give it a fixed value.'), true);
  check('the preview waits until they are fixed', await q('#preview'), 'Fix the problems above to see the preview.');
  await setParam('city', 'Pune'); await setParam('tag', 'amenity=cafe'); await settle();
  check('a fixed value satisfies it', await q('#validity'), '✔ Valid');
  await setParam('city', ''); await settle();
  check('clearing it flags it again, at its own path', [await q('#validity'), await ev('[...document.querySelectorAll("#issues code")].map(c => c.textContent)')], ['1 problem', ['$.data_source.params.city']]);

  console.log('sample results for the adventure app');
  await ev('document.querySelector("#toolbar button:nth-child(2)").click()'); // New: leaves the draft
  await ev(`(() => { const t = [...document.querySelectorAll('#toolbar button')].find(b => b.textContent === 'New'); t.click(); t.click(); })()`);
  await sleep(300);
  await openTile('Micro Adventure Planner');
  await waitFor('document.querySelector("[data-section=basics] input").value === "Micro Adventure Planner"');
  await settle();
  const sample = await rows();
  check('the sample is shown as a list of places, with distances', sample.length > 0 && sample.every((r) => /^\d+ m away$/.test(r[1])), true);
  check('the app\'s own "nearest first" setting was applied to the sample', sample.map(dist).every((d, i, a) => i === 0 || d >= a[i - 1]), true);
  check('the note says the refine settings were applied', /refine settings were applied \(\d+ of \d+ sample items kept\)/.test(await q('#preview .sample-note')), true);
  check('still no search has been made', await ev('window.__proxy.length'), 0);

  console.log('a filter that removes every sample item');
  await ev('document.getElementById("json-panel").open = true');
  await typeJson('Transform (JSON)', '{ "filter": [{ "path": "distance_m", "op": "<", "value": 1 }], "limit": 8 }');
  await settle();
  check('the preview says why it is empty, instead of showing a blank', [(await q('#preview .sample-note')).includes('removes every item in the sample'), (await rows()).length], [true, 0]);
  await typeJson('Transform (JSON)', '{ "sort": { "path": "distance_m", "dir": "desc" }, "limit": 3 }');
  await settle();
  const three = await rows();
  check('a different transform changes the sample at once (3 farthest first)', [three.length, three.map(dist).every((d, i, a) => i === 0 || d <= a[i - 1])], [3, true]);

  console.log('Run live');
  await ev(`(() => { document.querySelector('#preview #q-city').value = 'Pune'; const r = (n, i) => document.querySelectorAll('#preview input[name="' + n + '"]')[i].click(); r('q-vibe', 1); r('q-time', 0); document.querySelector('#preview button.primary').click(); })()`);
  await waitFor('!document.querySelector("#preview .sample-note")');
  check('one live search was made, with the answers as params', await ev('window.__proxy.map(u => decodeURIComponent(u))'), ['/api/proxy?provider=places&city=Pune&tag=amenity=cafe&radius_m=1500']);
  check('the live result replaced the sample', [await ev('document.querySelectorAll("#preview .row").length'), (await rows())[0][0]], [1, 'Live Result Cafe']);
  await settle();
  check('editing the app afterwards brings the labelled sample back', await ev('document.querySelector("#preview .sample-note") === null'), true);
  await typeJson('Transform (JSON)', '{ "limit": 4 }'); await settle();
  check('...with the new setting applied', [!!(await q('#preview .sample-note')), (await rows()).length], [true, 4]);

  console.log('a matrix app shows an example, too');
  await ev(`(() => { const l = [...document.querySelectorAll('[data-section=source] label')].find(l => l.textContent === 'Where do results come from?'); const s = document.getElementById(l.htmlFor); s.value = 'local_matrix'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await ev(`(() => { const l = [...document.querySelectorAll('[data-section=source] label')].find(l => l.textContent === 'Matrix (JSON)'); const a = document.getElementById(l.htmlFor); a.value = ${JSON.stringify(JSON.stringify({ parts: [{ id: 'a', text: 'Try the {{vibe}} option near {{city}}.' }] }))}; a.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await typeJson('Transform (JSON)', '');
  await ev(`(() => { for (const label of ['Title', 'Subtitle', 'Image', 'Link']) { const l = [...document.querySelectorAll('[data-section=results] label')].find(l => l.textContent === label); const i = document.getElementById(l.htmlFor); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); } const l = [...document.querySelectorAll('[data-section=results] label')].find(l => l.textContent === 'Body'); const i = document.getElementById(l.htmlFor); i.value = 'text'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await ev('document.querySelector(\'[data-section=look] [data-key="layout:highlight"]\').click()');
  await settle();
  check('the matrix example uses the default answers', [await q('#preview .sample-note'), await q('#preview .highlight .big')], ['Example result using the default answers.', 'Try the leisure=park option near <city>.']);
  check('the button for a matrix app is still "Show results" (it is not a live API)', await q('#preview button.primary'), 'Show results');

  console.log(failures() ? `\n${failures()} FAILED` : '\nALL CHECKS PASSED', '| page errors:', b.errors.length ? b.errors.join('\n') : 'none');
  process.exitCode = failures() ? 1 : 0;
} catch (e) { console.log('FAILED', e.message, '\n', b?.errors.join('\n') ?? ''); process.exitCode = 1; } finally { b?.close(); server.kill(); }
