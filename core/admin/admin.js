// @ts-check
// Admin page glue: wires the state, the store, and the UI sections together.
import '../builtins.js';
import { h } from '../dom.js';
import { MAX_BYTES, makeBundle, parseBundle } from './bundle.js';
import { download } from './download.js';
import { providerNames } from '../validate.js';
import { appIdFrom, blankConfig, duplicateConfig } from './model.js';
import { loadRepoApp, loadRepoApps } from './repo.js';
import { createState } from './state.js';
import { createStore } from './store.js';
import { renderIdea, signature as ideaSig } from './ui/idea.js';
import { renderNotes, signature as notesSig } from './ui/notes.js';
import { renderSettings, signature as settingsSig } from './ui/settings.js';
import { createJsonPanel } from './ui/json-panel.js';
import { renderLibrary } from './ui/library.js';
import { renderLook, signature as lookSig } from './ui/look.js';
import { createPreview } from './ui/preview.js';
import { renderQuestions, signature as questionsSig } from './ui/questions.js';
import { renderResults, signature as resultsSig } from './ui/results.js';
import { createSections } from './ui/sections.js';
import { createStepper } from './ui/stepper.js';
import { renderTransform, signature as transformSig } from './ui/transform.js';

const el = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));

/** localStorage can throw when blocked; fall back to memory so the admin still works. */
function pickStorage() {
  try {
    localStorage.getItem('semastruct.probe');
    return localStorage;
  } catch {
    const memory = new Map();
    return { getItem: (/** @type {string} */ k) => memory.get(k) ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => memory.set(k, v), removeItem: (/** @type {string} */ k) => memory.delete(k) };
  }
}

/** Each provider's rules: params, required params, either-or groups. Passed to every validation. */
const providers = await (await fetch('/api/providers')).json();
/** Just the param names, for the parts of the editor that list them. */
const names = providerNames(providers);
/** Provider details for hints and notes. The admin still works without them. */
const info = await fetch('/api/provider-info').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
let repo = await loadRepoApps(fetch.bind(window));
const store = createStore(pickStorage());

// Start from the autosaved working copy when there is one.
const draft = store.getDraft();
const restored = Boolean(draft && typeof draft.config === 'object' && draft.config);
/** A blank app whose id is free in the library and the apps folder. */
function freshConfig() {
  const blank = blankConfig();
  return { ...blank, id: appIdFrom(blank.title, [...store.list().map((a) => a.id), ...repo.map((a) => a.id)]) };
}
const state = createState(restored ? { config: draft?.config, matrix: draft?.matrix, from: draft?.from ?? null } : { config: freshConfig(), from: null });

// ---------- messages ----------
/** @param {string} message @param {'ok' | 'warn' | 'error' | ''} [kind] */
function say(message, kind = '') {
  const box = el('status');
  box.textContent = message;
  box.className = `status ${kind}`.trim();
}

/** A status message followed by a link, for "Created apps/x/. Open it". @param {string} message @param {string} href @param {string} label */
function sayLink(message, href, label) {
  const box = el('status');
  box.replaceChildren(`${message} `, h('a', { href, target: '_blank', rel: 'noopener' }, label));
  box.className = 'status ok';
}

const preview = createPreview({ state, providers, previewRoot: el('preview'), validityEl: el('validity'), issuesEl: el('issues'), noteEl: el('preview-note'), info });
/** @param {{path: string, message: string}[]} issues */
const showIssues = (issues) => preview.showIssues(issues);

// ---------- unsaved-change guard ----------
let discardArmed = false;
let overwriteArmed = /** @type {string | null} */ (null);

function isDirty() {
  const { config, matrix, from } = state.get();
  const saved = from ? store.get(from) : undefined;
  const baseline = saved ? { config: saved.config, matrix: saved.matrix } : { config: freshConfig(), matrix: undefined };
  return JSON.stringify({ config, matrix }) !== JSON.stringify(baseline);
}

/** True when it is safe to replace the working copy. Otherwise asks the user to repeat the action. */
function discardOk() {
  if (!isDirty() || discardArmed) {
    discardArmed = false;
    return true;
  }
  discardArmed = true;
  say('You have unsaved changes. Repeat the action to discard them, or save in the Share step first.', 'warn');
  setTimeout(() => (discardArmed = false), 5000);
  return false;
}

// ---------- narrow screens: tabs choose which column shows ----------
/** @param {string} name */
function showTab(name) {
  document.body.dataset.tab = name;
  for (const b of document.querySelectorAll('.tabs [data-tab]')) b.setAttribute('aria-pressed', String(/** @type {HTMLElement} */ (b).dataset.tab === name));
}
for (const b of document.querySelectorAll('.tabs [data-tab]')) b.addEventListener('click', () => showTab(/** @type {HTMLElement} */ (b).dataset.tab ?? 'build'));

// ---------- wide screens: the library and the preview can be folded away to give the editor room ----------
const PANELS_KEY = 'semastruct.hidden-panels';
/** @type {string[]} */
let hiddenPanels = [];
try { hiddenPanels = JSON.parse(localStorage.getItem(PANELS_KEY) ?? '[]').filter((/** @type {any} */ p) => p === 'library' || p === 'preview'); } catch { /* storage may be blocked: the panels just start open */ }
function showPanels() {
  for (const name of ['library', 'preview']) {
    const hidden = hiddenPanels.includes(name);
    document.body.toggleAttribute(`data-hide-${name}`, hidden);
    /** @type {HTMLElement | null} */ (document.querySelector(`[data-unfold="${name}"]`))?.toggleAttribute('hidden', !hidden);
  }
}
/** @param {string} name @param {boolean} hide */
function fold(name, hide) {
  hiddenPanels = hide ? [...new Set([...hiddenPanels, name])] : hiddenPanels.filter((p) => p !== name);
  try { localStorage.setItem(PANELS_KEY, JSON.stringify(hiddenPanels)); } catch { /* not saved: it still works for this visit */ }
  showPanels();
}
for (const b of document.querySelectorAll('[data-fold]')) b.addEventListener('click', () => fold(/** @type {HTMLElement} */ (b).dataset.fold ?? '', true));
for (const b of document.querySelectorAll('[data-unfold]')) b.addEventListener('click', () => fold(/** @type {HTMLElement} */ (b).dataset.unfold ?? '', false));
showPanels();
// ---------- rendering ----------

const sections = createSections(el('editor'), state, { providers: names, info, takenIds: () => [...store.list().map((a) => a.id), ...repo.map((a) => a.id)] }, [
  { id: 'idea', render: renderIdea, signature: ideaSig },
  { id: 'settings', render: renderSettings, signature: settingsSig },
  { id: 'questions', render: renderQuestions, signature: questionsSig },
  { id: 'results', render: renderResults, signature: resultsSig },
  { id: 'transform', render: renderTransform, signature: transformSig },
  { id: 'notes', render: renderNotes, signature: notesSig },
  { id: 'look', render: renderLook, signature: lookSig },
]);

function refreshLibrary() {
  el('lib-list').replaceChildren(
    renderLibrary({
      saved: store.list(),
      repo,
      currentId: state.get().from,
      onOpen: openSaved,
      onOpenRepo: openRepo,
      onDuplicate: duplicate,
      onDelete: remove,
    }),
  );
}

/** @param {{config: any, matrix?: any, from: string | null}} next */
function load(next) {
  state.set(next, 'load');
  jsonPanel.reset();
  showTab('build'); // on a narrow screen, opening an app from the library goes to the editor
  refreshLibrary();
}

// ---------- actions ----------
function newApp() {
  if (!discardOk()) return;
  load({ config: freshConfig(), from: null });
  say('Started a new app.', 'ok');
}

/** @param {string} id */
function openSaved(id) {
  const record = store.get(id);
  if (!record || !discardOk()) return;
  load({ config: structuredClone(record.config), matrix: record.matrix === undefined ? undefined : structuredClone(record.matrix), from: id });
  say(`Opened "${record.config.title}".`, 'ok');
}

/** @param {string} id */
async function openRepo(id) {
  if (!discardOk()) return;
  try {
    const { config, matrix } = await loadRepoApp(fetch.bind(window), id);
    // A copy gets an id of its own, made from its name, so it never shares an id with the built-in app.
    load({ config: { ...config, id: appIdFrom(config.title, [...store.list().map((a) => a.id), ...repo.map((a) => a.id)]) }, matrix, from: null });
    say(`Opened a copy of "${config.title}". Saving keeps a copy in this browser and never changes the apps folder.`, 'ok');
  } catch (err) {
    say(err instanceof Error ? err.message : 'Could not open that app.', 'error');
  }
}

/** @param {string} id */
function duplicate(id) {
  const record = store.get(id);
  if (!record) return;
  const taken = [...store.list().map((a) => a.id), ...repo.map((a) => a.id)];
  const copy = duplicateConfig(record.config, taken);
  const result = store.save(copy, record.matrix, { providers });
  if (!result.ok) {
    if ('issues' in result) showIssues(result.issues);
    say('error' in result ? result.error : 'Could not duplicate that app.', 'error');
    return;
  }
  refreshLibrary();
  say(`Saved a copy as "${copy.id}".`, 'ok');
}

/** @param {string} id */
function remove(id) {
  const result = store.remove(id);
  if (!result.ok) return say(result.error, 'error');
  if (state.get().from === id) state.set({ ...state.get(), from: null }, 'text');
  refreshLibrary();
  say(`Deleted "${id}".`, 'ok');
}

function save() {
  const { config, matrix, from } = state.get();
  const taken = typeof config?.id === 'string' && store.get(config.id) !== undefined;
  if (taken && from !== config.id && overwriteArmed !== config.id) {
    overwriteArmed = config.id;
    say(`An app named "${config.id}" is already saved. Press Save again to replace it.`, 'warn');
    return;
  }
  const result = store.save(config, matrix, { providers });
  if (!result.ok) {
    if ('issues' in result) {
      showIssues(result.issues);
      say('Not saved. Fix the problems below.', 'error');
    } else say(result.error, 'error');
    return;
  }
  state.set({ ...state.get(), from: config.id }, 'text');
  overwriteArmed = null;
  refreshLibrary();
  say('Saved in this browser. Use Run on its tile in the library to try it as a standalone app.', 'ok');
}

function exportApp() {
  const { config, matrix } = state.get();
  const made = makeBundle(config, matrix, { providers });
  if (!made.ok) {
    showIssues(made.issues);
    return say('Not exported. Fix the problems below.', 'error');
  }
  download(`${config.id}.app.json`, made.text);
  say(`Exported ${config.id}.app.json.`, 'ok');
}

/**
 * Local only: ask the dev server to write apps/<id>/. The first answer "already exists" arms an overwrite;
 * pressing Generate again sends force.
 */
let overwriteGenerate = /** @type {string | null} */ (null);
async function generate() {
  const { config, matrix } = state.get();
  const made = makeBundle(config, matrix, { providers });
  if (!made.ok) {
    showIssues(made.issues);
    return say('Not generated. Fix the problems below.', 'error');
  }
  let res;
  try {
    res = await fetch('/__dev/generate', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-semastruct-dev': '1' },
      body: JSON.stringify({ bundle: made.text, force: overwriteGenerate === config.id }),
    });
  } catch {
    return say('Could not reach the dev server. Is npm run dev still running?', 'error');
  }
  const body = await res.json().catch(() => ({}));
  if (res.status === 409) {
    overwriteGenerate = config.id;
    return say(`apps/${config.id}/ already exists. Press Generate again to overwrite its generated files (your own extend.js is kept).`, 'warn');
  }
  if (!res.ok) {
    if (body.issues?.length) showIssues(body.issues);
    return say(body.error ?? 'Generate failed.', 'error');
  }
  overwriteGenerate = null;
  repo = await loadRepoApps(fetch.bind(window));
  refreshLibrary();
  sayLink(`Created apps/${body.id}/ (${body.files.length} files). It is also listed on the home page.`, body.url, 'Open the app');
}

/** @param {File} file */
async function importFile(file) {
  if (file.size > MAX_BYTES) {
    showIssues([{ path: '$', message: 'The file is larger than 200 KB' }]);
    return say('Import refused.', 'error');
  }
  const parsed = parseBundle(await file.text(), { providers });
  if (!parsed.ok) {
    showIssues(parsed.issues);
    return say('Import refused. The file has problems.', 'error');
  }
  if (!discardOk()) return;
  load({ config: parsed.config, matrix: parsed.matrix, from: null });
  say(`Imported "${parsed.config.title}". Press Save to keep it in this browser.`, 'ok');
}

// ---------- the library's own buttons: starting an app or bringing one in. Saving and exporting live in the Share step. ----------
const fileInput = /** @type {HTMLInputElement} */ (h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-label': 'Import an app file' }));
fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  fileInput.value = '';
  if (file) importFile(file);
});
// Generate only exists when the local dev server answers. On the hosted site the probe 404s and no button is drawn.
const canGenerate = await fetch('/__dev/ping').then((r) => r.ok).catch(() => false);

el('lib-actions').append(
  h('button', { type: 'button', class: 'primary', onclick: newApp }, 'New app'),
  h('button', { type: 'button', class: 'secondary', onclick: () => fileInput.click() }, 'Import'),
  fileInput,
);

// ---------- autosave and start ----------
state.subscribe((s) => {
  discardArmed = false;
  overwriteArmed = null;
  overwriteGenerate = null;
  const result = store.setDraft(s);
  const warning = el('storage-warning');
  warning.hidden = result.ok;
  warning.textContent = result.ok ? '' : result.error;
});

sections.rebuildAll();
const jsonPanel = createJsonPanel(state);
el('editor').append(jsonPanel.el);
createStepper({ editor: el('editor'), state, providers, storage: pickStorage(), jsonEl: jsonPanel.el, actions: { save, exportApp, generate: canGenerate ? generate : undefined } });
preview.run();
refreshLibrary();

if (restored) say('Restored your last working copy.', 'ok');
