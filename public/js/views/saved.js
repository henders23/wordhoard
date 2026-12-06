// Saved: sentences with their words nested, plus a flat list of words and phrases.
import { esc, act, ui, busy, render, shell, chevron, spinner, plural } from '../core.js';
import { state, save, getText, studiedSentences, dueLabel, dueLower, removeItem, itemSentence, ensureDetail, detailKey, today } from '../store.js';
import { findTerm, shorten } from '../text.js';

const FILTERS = [['all', 'Every kind'], ['word', 'Academic words'], ['subject', 'Subject terms'], ['grammar', 'Grammar'], ['linking', 'Linking'], ['stance', 'Stance'], ['own', 'Your own']];

export function enter() {
  ui.view = 'sentence'; ui.filter = 'all'; ui.q = ''; ui.open = {}; ui.more = 6;
  const first = studiedSentences()[0];
  if (first) { ui.sel = 's:' + sKey(first); ui.open[sKey(first)] = true; }
}

const sKey = (x) => `${x.text.id}:${x.si}:${x.i}`;
const byDue = (a, b) => (a.due ?? 1e9) - (b.due ?? 1e9);

// Every place the term appears in the student's texts, split around it.
function concordance(term) {
  const out = [];
  for (const text of state.texts) for (const sec of text.sections) for (const s of sec.sentences) {
    const r = findTerm(s.text, term);
    if (r) out.push({ l: s.text.slice(0, r[0]), k: s.text.slice(r[0], r[1]), r: s.text.slice(r[1]), src: text.title });
    if (out.length >= 6) return out;
  }
  return out;
}

function wordRow(it, flat) {
  const on = ui.sel === 'w:' + it.id;
  const due = dueLabel(it);
  return `<li><button type="button" class="witem${flat ? ' flat' : ''}${on ? ' on' : ''}" aria-pressed="${on}"${act('pick', { sel: 'w:' + it.id })}><span class="grow col" style="gap:2px"><span class="term"${flat ? ' style="font-size:19px"' : ''}>${esc(it.term)}</span><span class="small muted">${esc(it.kind)}</span></span><span class="tag${due === 'Review today' ? ' gold' : ''}">${due}</span></button></li>`;
}

function summaryText(studied) {
  const lines = ['Wordhoard: what I have been working on', ''];
  for (const text of state.texts) {
    const mine = studied.filter((x) => x.text.id === text.id);
    if (!mine.length) continue;
    lines.push(`${text.title}${text.subject ? ` (${text.subject})` : ''}`);
    for (const x of mine) {
      lines.push(`- “${x.sent.text}”`);
      if (x.sent.own) lines.push(`  My version: ${x.sent.own}`);
      if (x.items.length) lines.push(`  Saved: ${x.items.map((i) => `${i.term} (${i.kind})`).join('; ')}`);
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}

function detail(studied) {
  if (!ui.sel) return '';
  if (ui.sel.startsWith('s:')) {
    const x = studied.find((y) => 's:' + sKey(y) === ui.sel);
    if (!x) return '';
    const u = x.sent.unpack;
    return `<section class="card col g16" style="padding:24px">
<span class="body muted">Sentence from ${esc(x.text.title)} · ${x.sent.marked ? dueLower(x.sent) : 'not marked'}</span>
<h2 class="serif" style="font-size:22px;font-weight:500;line-height:1.45">${esc(x.sent.text)}</h2>
${u ? `<div class="well col g4"><span class="eyebrow">What it does in the argument</span><span class="f15">${esc(u.job)}</span></div>` : ''}
<div class="well col g4"><span class="eyebrow">Your version</span><span class="f15${x.sent.own ? '' : ' muted'}">${esc(x.sent.own || 'You have not said this one back yet.')}</span></div>
<div class="row g8"><a class="btn dark lg" href="#/text/${x.text.id}/s/${x.si}/${x.i}">${x.sent.own ? 'Work on it again' : 'Work on it'}</a>${x.sent.marked ? `<button type="button" class="btn lg" aria-pressed="${!!x.sent.understood}"${act('understood', { key: sKey(x) })}>${x.sent.understood ? 'Understood · bring it back' : 'I understand this now'}</button>` : ''}</div>
</section>`;
  }
  const it = state.items.find((y) => 'w:' + y.id === ui.sel);
  if (!it) return '';
  const text = getText(it.textId);
  const sec = text.sections[it.sec];
  const d = sec.details[detailKey(it.sid, it.a, it.b, it.term)];
  const key = `word:${text.id}:${it.sec}:${detailKey(it.sid, it.a, it.b, it.term)}`;
  const lines = concordance(it.term);
  let note;
  if (d) note = esc(d.note || d.meaning);
  else if (busy.get(key) === true) note = `<span class="muted">${spinner} Writing a note…</span>`;
  else note = `<span class="muted">${esc(typeof busy.get(key) === 'string' ? busy.get(key) : 'No note yet.')}</span> <button type="button" class="linkbtn" style="min-height:0"${act('note', { id: it.id })}>Explain it</button>`;
  return `<section class="card col g16" style="padding:24px">
<div class="col g6"><h2 class="serif" style="font-size:30px;font-weight:600;line-height:1.1;overflow-wrap:anywhere">${esc(it.term)}</h2><span class="body muted">${esc(it.kind)} · ${dueLower(it)}${it.used ? ' · used correctly in your own sentence' : ''}</span></div>
<div class="well col g4"><span class="eyebrow">What it does</span><span class="f15">${note}</span></div>
<h3 class="body b">In sentences you have read</h3>
<div class="col g12">${lines.map((ln) => `<div class="col" style="gap:2px"><div class="kwic"><span class="l">${esc(ln.l)}</span><span class="k">${esc(ln.k)}</span><span class="r">${esc(ln.r)}</span></div><span class="muted" style="font-size:12px;text-align:center">${esc(ln.src)}</span></div>`).join('') || `<p class="small muted">From: “${esc(itemSentence(it)?.text || '')}”</p>`}</div>
<div class="row g8"><a class="btn dark lg" href="#/practice?item=${it.id}">Write with this now</a><button type="button" class="btn lg" aria-pressed="${!!it.known}"${act('known', { id: it.id })}>${it.known ? 'Known · bring it back' : 'I know this now'}</button><button type="button" class="linkbtn"${act('remove', { id: it.id })}>Remove</button></div>
</section>`;
}

export function view() {
  const studied = studiedSentences();
  const sentCount = studied.filter((x) => x.sent.marked).length;
  const texts = new Set([...studied.map((x) => x.text.id)]).size;
  const used = state.items.filter((i) => i.used).length;
  const known = state.items.filter((i) => i.known).length + studied.filter((x) => x.sent.understood).length;
  const q = (ui.q || '').trim().toLowerCase();

  if (!studied.length) {
    return shell('saved', `<header class="col g6"><h1 class="big">Saved sentences and words</h1><p class="f15 muted">Nothing saved yet.</p></header><section class="card col g12" style="padding:32px 36px;max-width:720px"><p class="f15 muted">Sentences you mark and words you save while reading are collected here, each with the sentence it came from.</p><a class="btn dark lg" style="align-self:flex-start" href="${state.texts[0] ? `#/text/${state.texts[0].id}` : '#/add'}">${state.texts[0] ? 'Open your text' : 'Add a text'}</a></section>`);
  }

  let list;
  if (ui.view === 'sentence') {
    const groups = studied.filter((x) => !q || x.sent.text.toLowerCase().includes(q) || x.items.some((i) => i.term.toLowerCase().includes(q)))
      .sort((a, b) => byDue(a.sent, b.sent));
    list = `<ul class="plain col g8">${groups.slice(0, ui.more).map((x) => {
      const k = sKey(x);
      const on = ui.sel === 's:' + k;
      const open = !!ui.open[k];
      return `<li class="group${on ? ' on' : ''}"><div class="head"><button type="button" class="pick" aria-pressed="${on}"${act('pick', { sel: 's:' + k, open: k })}><span class="serif" style="font-size:18px;font-weight:600;line-height:1.25">${esc(shorten(x.sent.text))}</span><span class="small muted">${esc(x.text.title)} · ${plural(x.items.length, 'word')} · ${x.sent.marked ? dueLower(x.sent) : 'not marked'}</span></button><button type="button" class="tog" aria-expanded="${open}" aria-label="${open ? 'Hide' : 'Show'} the words from this sentence"${act('toggle', { key: k })}>${chevron}</button></div>${open && x.items.length ? `<ul class="plain">${x.items.map((i) => wordRow(i, false)).join('')}</ul>` : ''}</li>`;
    }).join('')}</ul>${groups.length > ui.more ? `<button type="button" class="linkbtn" style="align-self:flex-start"${act('more')}>Show ${plural(Math.min(groups.length - ui.more, 6), 'more sentence')}</button>` : ''}${groups.length ? '' : '<p class="f15 muted">Nothing matches your search.</p>'}`;
  } else {
    const items = state.items.filter((i) => (ui.filter === 'all' || i.type === ui.filter) && (!q || i.term.toLowerCase().includes(q))).sort(byDue);
    list = `<ul class="plain col g8">${items.map((i) => wordRow(i, true)).join('')}</ul>${items.length ? '' : '<p class="f15 muted">Nothing here yet.</p>'}`;
  }

  const summary = ui.summary ? `<section class="card col g12"><div class="row" style="justify-content:space-between;gap:8px"><h2 style="font-size:16px" class="b">A summary to share</h2><button type="button" class="linkbtn"${act('summary')}>Close</button></div><p class="small muted">Plain text you can paste into an email or a message to a tutor or classmate. Nothing is sent anywhere until you send it.</p><textarea id="summary" class="field" rows="10" readonly style="font-size:14px">${esc(summaryText(studied))}</textarea><div class="row g8"><button type="button" class="btn dark"${act('copy')}>${ui.copied ? 'Copied' : 'Copy'}</button><button type="button" class="btn"${act('download')}>Download as a text file</button></div></section>` : '';

  return shell('saved', `<header class="col g14">
<div class="col g6"><h1 class="big">Saved sentences and words</h1><p class="f15 muted">${plural(sentCount, 'sentence')} and ${plural(state.items.length, 'word')} from ${plural(texts, 'text')} · ${used} used correctly in your own sentences · ${known} marked as known</p></div>
<div class="row g8"><input id="search" type="search" class="field" style="flex:1 1 260px;width:auto" aria-label="Search saved sentences and words" placeholder="Search saved sentences and words" value="${esc(ui.q || '')}" data-bind="q" data-live><button type="button" class="btn"${act('summary')}>Create a summary to share</button></div>
<div role="group" aria-label="How to list what you saved" class="row g8">${[['sentence', 'By sentence'], ['flat', 'All words and phrases']].map(([id, label]) => `<button type="button" class="pill${ui.view === id ? ' on' : ''}" aria-pressed="${ui.view === id}"${act('setView', { id })}>${label}</button>`).join('')}${ui.view === 'flat' ? FILTERS.map(([id, label]) => `<button type="button" class="pill f${ui.filter === id ? ' on' : ''}" aria-pressed="${ui.filter === id}"${act('setFilter', { id })}>${label}</button>`).join('') : ''}</div>
</header>
${summary}
<div class="split"><div class="col g8" style="flex:1 1 420px;min-width:0">${list}</div><div style="flex:1 1 420px;min-width:0">${detail(studied)}</div></div>`);
}

function findSentence(key) {
  return studiedSentences().find((x) => sKey(x) === key);
}

export const actions = {
  pick({ sel, open }) {
    ui.sel = sel;
    if (open) ui.open[open] = true;
    render();
  },
  toggle({ key }) { ui.open[key] = !ui.open[key]; render(); },
  more() { ui.more += 6; render(); },
  setView({ id }) { ui.view = id; render(); },
  setFilter({ id }) { ui.filter = id; render(); },
  summary() { ui.summary = !ui.summary; ui.copied = false; render(); },
  async copy() {
    const text = document.getElementById('summary').value;
    try { await navigator.clipboard.writeText(text); } catch { document.getElementById('summary').select(); document.execCommand('copy'); }
    ui.copied = true; render();
  },
  download() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([document.getElementById('summary').value], { type: 'text/plain' }));
    a.download = 'wordhoard-summary.txt';
    a.click();
    URL.revokeObjectURL(a.href);
  },
  understood({ key }) {
    const x = findSentence(key);
    if (!x) return;
    x.sent.understood = !x.sent.understood;
    if (!x.sent.understood) x.sent.due = today();
    save(); render();
  },
  known({ id }) {
    const it = state.items.find((x) => x.id === id);
    it.known = !it.known;
    if (!it.known) it.due = today();
    save(); render();
  },
  note({ id }) {
    const it = state.items.find((x) => x.id === id);
    ensureDetail(getText(it.textId), it.sec, it.sid, it.a, it.b, it.term, true);
  },
  remove({ id }) { removeItem(id); ui.sel = null; render(); },
};


