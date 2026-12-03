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

// ---------- messages: a small toast at the bottom. The text stays in the element, so it can be read after it fades. ----------
let toastTimer;
/** @param {string} message @param {'ok' | 'warn' | 'error' | ''} [kind] */
function say(message, kind = '') {
  const box = el('status');
  box.textContent = message;
  box.className = `toast show ${kind}`.trim();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), kind === 'error' ? 6000 : 3500);
}
/** A status message followed by a link, for "Created apps/x/. Open it". @param {string} message @param {string} href @param {string} label */
function sayLink(message, href, label) {
  const box = el('status');
  box.replaceChildren(`${message} `, h('a', { href, target: '_blank', rel: 'noopener' }, label));
  box.className = 'toast show ok';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 8000);
}
const preview = createPreview({ state, providers, frame: /** @type {HTMLIFrameElement} */ (el('preview')), wrap: el('frame-wrap'), validityEl: el('validity'), noteEl: el('preview-note'), info });
/** @param {{path: string, message: string}[]} issues */
const showIssues = (issues) => preview.showIssues(issues);

// ---------- unsaved work is set aside, never asked about ----------
let overwriteArmed = /** @type {string | null} */ (null);
function isDirty() {
  const { config, matrix, from } = state.get();
  const saved = from ? store.get(from) : undefined;
  const baseline = saved ? { config: saved.config, matrix: saved.matrix } : { config: freshConfig(), matrix: undefined };
  return JSON.stringify({ config, matrix }) !== JSON.stringify(baseline);
}
const KEPT = ' Your earlier unsaved work is kept in My apps.';
/** Before the working copy is replaced: when it has unsaved work, set it aside (one slot, shown in My apps). Returns the sentence to add to the message. */
function setAside() {
  if (!isDirty()) return '';
  return store.setStash(state.get()).ok ? KEPT : '';
}
// ---------- two screens: My apps, and the editor. The preview slides in beside the editor. ----------
/** @type {boolean | null} null: the step decides whether the preview is open; true or false: the author chose */
let previewChoice = null;
let currentStep = 'idea';
let showingAll = false;
/** The two screens have their own addresses: /core/admin/ is My apps, /core/admin/#edit is the editor. Back and forward move between them. */
const EDIT_HASH = '#edit';
/** @param {'home' | 'editor'} name @param {boolean} [push] false when the address already says so */
function showScreen(name, push = true) {
  if (push && (location.hash === EDIT_HASH) !== (name === 'editor')) history.pushState(null, '', name === 'editor' ? EDIT_HASH : location.pathname + location.search);
  document.body.dataset.screen = name;
  el('home').hidden = name !== 'home';
  el('workspace').hidden = name !== 'editor';
  for (const id of ['crumb', 'validity', 'preview-toggle', 'save']) el(id).hidden = name !== 'editor';
  el('home-link').hidden = name === 'editor';
  if (name === 'home') refreshLibrary();
  else syncDrawer();
}
const narrow = window.matchMedia('(max-width: 1100px)'); // the preview then slides over the form, so only the author opens it
/** The preview is open on the steps where seeing the app helps, always open in Look, and the author can overrule it for the rest of the step. On a narrow screen it stays closed until asked. */
function previewOpen() {
  if (narrow.matches) return previewChoice ?? false;
  if (currentStep === 'look' && !showingAll) return true;
  return previewChoice ?? ['questions', 'results', 'notes'].includes(currentStep);
}
function syncDrawer() {
  const open = previewOpen();
  const shell = el('workspace');
  shell.dataset.step = currentStep;
  shell.toggleAttribute('data-all', showingAll);
  shell.dataset.preview = open ? 'open' : 'closed';
  el('drawer').hidden = !open;
  const toggle = el('preview-toggle');
  toggle.textContent = open ? 'Hide preview' : 'Show preview';
  toggle.hidden = document.body.dataset.screen !== 'editor' || (currentStep === 'look' && !showingAll && !narrow.matches);
  if (open) requestAnimationFrame(() => preview.fit());
}
/** @param {string} step @param {boolean} all */
function onStep(step, all) {
  if (step !== currentStep) previewChoice = null; // a new step starts from what suits it
  currentStep = step;
  showingAll = all;
  syncDrawer();
}
narrow.addEventListener('change', () => { previewChoice = null; syncDrawer(); });
// The chip that counts the problems is also the way to the first one.
const chip = el('validity');
chip.addEventListener('click', () => { if (chip.classList.contains('bad')) stepper?.goToProblem(); });
chip.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && chip.classList.contains('bad')) { e.preventDefault(); stepper?.goToProblem(); } });
el('preview-toggle').addEventListener('click', () => { previewChoice = !previewOpen(); syncDrawer(); });
el('drawer-close').addEventListener('click', () => { previewChoice = false; syncDrawer(); });
for (const b of document.querySelectorAll('#device-seg button')) b.addEventListener('click', () => {
  const device = /** @type {'desktop' | 'phone'} */ (/** @type {HTMLElement} */ (b).dataset.device ?? 'desktop');
  for (const x of document.querySelectorAll('#device-seg button')) x.setAttribute('aria-pressed', String(x === b));
  preview.setDevice(device);
});
for (const b of document.querySelectorAll('#view-seg button')) b.addEventListener('click', () => {
  for (const x of document.querySelectorAll('#view-seg button')) x.setAttribute('aria-pressed', String(x === b));
  preview.scrollTo(/** @type {'top' | 'results'} */ (/** @type {HTMLElement} */ (b).dataset.view ?? 'top'));
});
el('brand').addEventListener('click', () => showScreen('home'));
for (const b of document.querySelectorAll('[data-action="home"]')) b.addEventListener('click', () => showScreen('home'));
el('save').addEventListener('click', () => save());
state.subscribe((s) => { el('crumb-name').textContent = String(s.config?.title ?? ''); });
el('crumb-name').textContent = String(state.get().config?.title ?? '');
// ---------- rendering ----------

/** Set once the steps exist; lets a section send the author to another step. @type {{go: (id: string | null) => void} | undefined} */
let stepper;
const sections = createSections(el('editor'), state, { providers: names, info, goTo: (/** @type {string} */ id) => stepper?.go(id), takenIds: () => [...store.list().map((a) => a.id), ...repo.map((a) => a.id)] }, [
  { id: 'idea', render: renderIdea, signature: ideaSig },
  { id: 'settings', render: renderSettings, signature: settingsSig },
  { id: 'questions', render: renderQuestions, signature: questionsSig },
  { id: 'results', render: renderResults, signature: resultsSig },
  { id: 'transform', render: renderTransform, signature: transformSig },
  { id: 'notes', render: renderNotes, signature: notesSig },
  { id: 'look', render: renderLook, signature: lookSig },
]);

function refreshLibrary() {
  // The working copy is kept as you go, so My apps offers a way back to it when it is not a blank app.
  const touched = Boolean(state.get().from) || isDirty();
  continueButton.hidden = !touched;
  continueButton.textContent = `Continue \u201c${state.get().config.title}\u201d`;
  el('lib-list').replaceChildren(
    renderLibrary({
      saved: store.list(),
      repo,
      currentId: state.get().from,
      onOpen: openSaved,
      onOpenRepo: openRepo,
      onDuplicate: duplicate,
      onDelete: remove,
      onDeleteRepo: canGenerate ? removeExample : undefined,
      stash: store.getStash(),
      onOpenStash: openStash,
      onDropStash: dropStash,
    }),
  );
}

/** @param {{config: any, matrix?: any, from: string | null}} next */
function load(next) {
  state.set(next, 'load');
  jsonPanel.reset();
  showScreen('editor'); // opening an app, or starting one, goes to the editor
  refreshLibrary();
}

// ---------- actions ----------
function newApp() {
  const kept = setAside();
  load({ config: freshConfig(), from: null });
  say(`Started a new app.${kept}`, 'ok');
}
/** Start over from scratch: the working copy goes back to a blank app, and the editor to its first step. Apps already saved are not touched. */
function startOver() {
  const kept = setAside();
  load({ config: freshConfig(), from: null });
  previewChoice = null;
  el('editor').scrollTop = 0;
  say(`Started over with a blank app. The apps you saved are untouched.${kept}`, 'ok');
}
/** Open the work that was set aside. What is on screen now is set aside in its place. */
function openStash() {
  const record = store.getStash();
  if (!record) return;
  store.clearStash();
  const kept = setAside();
  load({ config: record.config, matrix: record.matrix, from: record.from });
  say(`Opened your unsaved work "${record.config.title}".${kept}`, 'ok');
}
function dropStash() {
  store.clearStash();
  refreshLibrary();
  say('Removed the unsaved work.', 'ok');
}

/** @param {string} id */
function openSaved(id) {
  const record = store.get(id);
  if (!record) return;
  const kept = setAside();
  load({ config: structuredClone(record.config), matrix: record.matrix === undefined ? undefined : structuredClone(record.matrix), from: id });
  say(`Opened "${record.config.title}".${kept}`, 'ok');
}

/** @param {string} id */
async function openRepo(id) {
  try {
    const { config, matrix } = await loadRepoApp(fetch.bind(window), id);
    const kept = setAside();
    // A copy gets an id of its own, made from its name, so it never shares an id with the built-in app.
    load({ config: { ...config, id: appIdFrom(config.title, [...store.list().map((a) => a.id), ...repo.map((a) => a.id)]) }, matrix, from: null });
    say(`Opened a copy of "${config.title}". Saving keeps a copy in this browser and never changes the apps folder.${kept}`, 'ok');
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

/** Only drawn when the local dev server answers, so it does not exist on the hosted site. The folder moves to apps/.trash/ and can be put back. @param {string} id */
async function removeExample(id) {
  let res;
  try {
    res = await fetch('/__dev/remove', { method: 'POST', headers: { 'content-type': 'application/json', 'x-semastruct-dev': '1' }, body: JSON.stringify({ id }) });
  } catch {
    return say('Could not reach the dev server. Is npm run dev still running?', 'error');
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return say(body.error ?? 'Could not delete that example.', 'error');
  repo = await loadRepoApps(fetch.bind(window));
  refreshLibrary();
  say(body.trashed ? `Removed "${id}" from the project. Its folder is in apps/${body.trashed}/, so you can move it back.` : `Removed "${id}" from the list.`, 'ok');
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
  // An app saved under its old name moves to its new one, so a rename never leaves two copies behind.
  const replaces = from && from !== config.id && store.get(from) ? from : undefined;
  const result = store.save(config, matrix, { providers, replaces });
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
  say(replaces ? `Saved as "${config.title}". The copy under its old name (${replaces}) was replaced.` : 'Saved in this browser. Use Run on its tile in the library to try it as a standalone app.', 'ok');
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
  const kept = setAside();
  load({ config: parsed.config, matrix: parsed.matrix, from: null });
  say(`Imported "${parsed.config.title}". Press Save to keep it in this browser.${kept}`, 'ok');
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

const continueButton = /** @type {HTMLButtonElement} */ (h('button', { type: 'button', class: 'secondary', 'data-action': 'continue', hidden: true, onclick: () => showScreen('editor') }));
el('lib-actions').append(
  h('button', { type: 'button', class: 'primary', 'data-action': 'new', onclick: newApp }, '\uff0b New app'),
  h('button', { type: 'button', class: 'secondary', 'data-action': 'import', onclick: () => fileInput.click() }, 'Import a file'),
  continueButton,
  fileInput,
);

// ---------- autosave and start ----------
state.subscribe((s) => {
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
stepper = createStepper({ editor: el('editor'), rail: el('rail'), state, providers, storage: pickStorage(), jsonEl: jsonPanel.el, actions: { save, exportApp, generate: canGenerate ? generate : undefined }, startOver, importFile: () => fileInput.click(), onStep });
preview.run();
refreshLibrary();
// The bare address is always My apps. #edit opens the editor on the working copy, which is kept as you go.
const opensEditor = location.hash === EDIT_HASH;
showScreen(opensEditor ? 'editor' : 'home', false);
window.addEventListener('popstate', () => showScreen(location.hash === EDIT_HASH ? 'editor' : 'home', false));
if (opensEditor && restored) say('Restored your last working copy.', 'ok');
