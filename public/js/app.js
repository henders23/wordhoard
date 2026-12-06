// Routing, rendering and event wiring.
import { ui, busy, setRender, parseRoute } from './core.js';
import * as home from './views/home.js';
import * as add from './views/add.js';
import * as read from './views/read.js';
import * as sentence from './views/sentence.js';
import * as word from './views/word.js';
import * as practice from './views/practice.js';
import * as saved from './views/saved.js';

const app = document.getElementById('app');

function pick(route) {
  const [a, , c] = route.path;
  if (!a) return home;
  if (a === 'add') return add;
  if (a === 'practice') return practice;
  if (a === 'saved') return saved;
  if (a === 'text') return c === 's' ? sentence : c === 'w' ? word : c === 'sections' ? add : read;
  return null;
}

let current = null; // { key, module, route }

function notFound() {
  return `<div class="app"><header class="top"><a class="brand" href="#/">Wordhoard</a></header><main class="page"><h1>That page was not found</h1><p class="f15 muted">The text may have been removed from this browser.</p><a class="btn dark" style="align-self:flex-start" href="#/">Go home</a></main></div>`;
}

function render() {
  if (!current) return;
  // Keep the keyboard where it was.
  const el = document.activeElement;
  const focus = el && el !== document.body ? (el.id ? '#' + CSS.escape(el.id) : el.dataset.k ? `[data-k="${CSS.escape(el.dataset.k)}"]` : null) : null;
  const caret = el && 'selectionStart' in el ? [el.selectionStart, el.selectionEnd] : null;
  const html = current.module ? current.module.view(current.route) : null;
  app.innerHTML = html ?? notFound();
  if (focus) {
    const again = app.querySelector(focus);
    if (again) {
      again.focus({ preventScroll: true });
      if (caret && 'setSelectionRange' in again) { try { again.setSelectionRange(caret[0], caret[1]); } catch { /* not a text field */ } }
    }
  }
}
setRender(render);

function onRoute() {
  const route = parseRoute();
  const key = location.hash;
  const module = pick(route);
  for (const k of Object.keys(ui)) delete ui[k];
  for (const [k, v] of busy) if (v !== true) busy.delete(k); // old errors do not follow you around
  current = { key, module, route };
  module?.enter?.(route);
  render();
  window.scrollTo(0, 0);
  document.title = 'Wordhoard';
}
window.addEventListener('hashchange', onRoute);

let dragSelected = 0;

app.addEventListener('click', (e) => {
  const w = e.target.closest('.w');
  if (w && current.module === read) {
    if (Date.now() - dragSelected < 80) return;
    read.pickWord(Number(w.dataset.s), Number(w.dataset.a), Number(w.dataset.b));
    return;
  }
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled || !current.module) return;
  const fn = current.module.actions?.[el.dataset.act];
  if (fn) fn(el.dataset.args ? JSON.parse(el.dataset.args) : {}, e);
});

// Dragging across words in one sentence selects the phrase.
app.addEventListener('mouseup', () => {
  if (current.module !== read || ui.mode !== 'word') return;
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return;
  const range = sel.getRangeAt(0);
  const words = [...app.querySelectorAll('#reader .w')].filter((n) => range.intersectsNode(n) && sel.containsNode(n, true));
  if (words.length < 2) return;
  const s = words[0].dataset.s;
  if (words.some((n) => n.dataset.s !== s)) return;
  sel.removeAllRanges();
  dragSelected = Date.now();
  ui.sel = { s: Number(s), a: Number(words[0].dataset.a), b: Number(words[words.length - 1].dataset.b) };
  render();
});

// Fields write straight into screen state; only live ones (search) re-render.
app.addEventListener('input', (e) => {
  const el = e.target;
  if (!el.dataset.bind) return;
  ui[el.dataset.bind] = el.value;
  if (el.dataset.bind === 'answer') ui.answerSaved = false;
  if ('live' in el.dataset) render();
});

app.addEventListener('change', (e) => {
  if (e.target.id === 'file' && e.target.files[0]) add.handleFile(e.target.files[0]);
});

app.addEventListener('keydown', (e) => {
  const el = e.target;
  if ((e.key === 'Enter' || e.key === ' ') && el.getAttribute('role') === 'button' && el.tagName !== 'BUTTON') {
    e.preventDefault();
    el.click();
  }
  if (e.key === 'Enter' && el.tagName === 'INPUT') {
    const map = { ownq: 'saveQ', answer: 'saveAnswer' };
    if (map[el.id]) current.module.actions[map[el.id]]();
  }
});

// Dropping a file on the upload box.
app.addEventListener('dragover', (e) => { if (e.target.closest('#drop')) { e.preventDefault(); e.target.closest('#drop').classList.add('over'); } });
app.addEventListener('dragleave', (e) => e.target.closest?.('#drop')?.classList.remove('over'));
app.addEventListener('drop', (e) => {
  const box = e.target.closest('#drop');
  if (!box) return;
  e.preventDefault();
  if (e.dataTransfer.files[0]) add.handleFile(e.dataTransfer.files[0]);
});

onRoute();
