// Read a section and mark sentences, or switch to selecting words and phrases.
import { esc, act, ui, busy, go, render, shell, accordion, spinner, plural } from '../core.js';
import { state, getText, save, markSentence, itemsIn, findItem, saveItem, removeItem, ensureAnalysis, ensureUnpack, aiStatus } from '../store.js';
import { wordSpans, shorten } from '../text.js';

export const KINDS = {
  word: { label: 'Academic words', gloss: 'common across subjects' },
  subject: { label: 'Subject terms', gloss: 'language of your field' },
  grammar: { label: 'Grammar', gloss: 'how sentences are built' },
  linking: { label: 'Linking', gloss: 'how ideas connect' },
  stance: { label: 'Stance', gloss: 'how sure the writer is' },
};

function ctx(route) {
  const text = getText(route.path[1]);
  if (!text) return null;
  const si = text.current;
  return { text, si, sec: text.sections[si], akey: `analysis:${text.id}:${si}` };
}

export function enter(route) {
  const c = ctx(route);
  if (!c) return;
  c.text.openedAt = Date.now(); save();
  ui.mode = route.query.mode === 'word' ? 'word' : 'sentence';
  ui.layers = { word: true, subject: true, grammar: true, linking: true, stance: true };
  ui.open = {};
  const firstMarked = c.sec.sentences.findIndex((s) => s.marked);
  ui.selS = route.query.s !== undefined ? Number(route.query.s) : Math.max(firstMarked, 0);
  if (route.query.sel) {
    const [s, a, b] = route.query.sel.split('-').map(Number);
    ui.sel = { s, a, b };
  }
  ensureAnalysis(c.text, c.si);
}

// The word-by-word rendering of one sentence, with selection, saved outlines and suggestion marks.
function renderWords(sentence, s, sel, saved, shown) {
  const words = wordSpans(sentence);
  const cls = (a, b) => {
    const out = [];
    if (sel && sel.a <= a && sel.b >= b) out.push('sl');
    for (const r of saved) if (r.a <= a && r.b >= b) { out.push('sv'); if (r.a === a) out.push('sv-a'); if (r.b === b) out.push('sv-b'); break; }
    for (const r of shown) if (r.a <= a && r.b >= b) { out.push('ai-' + r.type); break; }
    return out.join(' ');
  };
  let html = '';
  let pos = 0;
  for (const w of words) {
    if (w.a > pos) {
      const c = cls(pos, w.a).replace(/\bsv-[ab]\b/g, '').trim();
      const gap = esc(sentence.slice(pos, w.a));
      html += c && pos > 0 ? `<span class="g ${c}">${gap}</span>` : gap;
    }
    html += `<span class="w ${cls(w.a, w.b)}" data-s="${s}" data-a="${w.a}" data-b="${w.b}">${esc(sentence.slice(w.a, w.b))}</span>`;
    pos = w.b;
  }
  return html + esc(sentence.slice(pos));
}

function selection(c) {
  const sel = ui.sel;
  if (!sel || !c.sec.sentences[sel.s]) return null;
  const sentence = c.sec.sentences[sel.s].text;
  const saved = findItem(c.text.id, c.si, sel.s, sel.a, sel.b);
  const sug = c.sec.analysis?.items.find((x) => x.s === sel.s && x.a === sel.a && x.b === sel.b);
  return { ...sel, term: sentence.slice(sel.a, sel.b), saved, type: saved?.type || sug?.type || 'own', kind: saved?.kind || sug?.kind || 'Your own selection' };
}

function questionBar(c) {
  const { sec } = c;
  if (ui.editQ) {
    return `<div class="qbar"><label class="body sb" for="ownq">Your reading question</label><div class="row g8" style="flex:1 1 100%"><input id="ownq" class="field" style="flex:1 1 240px;width:auto" data-bind="qDraft" value="${esc(ui.qDraft ?? sec.ownQuestion)}" placeholder="What do you want to find out from this section?"><button type="button" class="btn"${act('saveQ')}>Save</button></div></div>`;
  }
  const loading = busy.get(c.akey) === true;
  let q;
  if (sec.ownQuestion) q = `<span class="sb" style="color:var(--ink)">Your reading question:</span> ${esc(sec.ownQuestion)}`;
  else if (sec.question) q = `<span class="sb" style="color:var(--ink)">Reading question, suggested by Wordhoard:</span> ${esc(sec.question)}`;
  else if (loading) q = `${spinner} Wordhoard is preparing a reading question…`;
  else q = 'Read with a question in mind: it gives you a reason to read for meaning.';
  return `<div class="qbar"><p class="body muted" style="flex:1 1 320px">${q}</p><button type="button" class="linkbtn"${act('editQ')}>Write your own</button></div>`;
}

function sentencePanel(c) {
  const { sec, text } = c;
  const cur = sec.sentences[ui.selS];
  const marked = sec.sentences.map((s, i) => ({ s, i })).filter((x) => x.s.marked);
  const can = marked.length >= 1;
  const a = sec.analysis;
  const err = typeof busy.get(c.akey) === 'string';
  let aiRow;
  if (!can) aiRow = accordion('sAi', 'Mark one of your own to see suggestions', '', { disabled: true });
  else if (!a) {
    aiRow = busy.get(c.akey) === true
      ? accordion('sAi', `Suggestions are being prepared ${spinner}`, '', { disabled: true })
      : accordion('sAi', 'Suggestions are not available', `<p class="small muted">${esc(err ? busy.get(c.akey) : aiStatus.ai === false ? 'AI help is off on this server.' : 'They have not loaded yet.')}</p><button type="button" class="btn soft"${act('retryAnalysis')}>Try again</button>`);
  } else {
    const dense = a.dense.length
      ? a.dense.map((d) => `<button type="button" class="dense"${act('pickS', { s: d.s })}><span class="body sb">Sentence ${d.s + 1}</span><span class="small muted">${esc(d.reason)}</span></button>`).join('')
      : '<p class="small muted">Nothing in this section stands out as dense.</p>';
    aiRow = accordion('sAi', ui.open.sAi ? 'Sentences Wordhoard finds dense' : 'Show suggestions', `${dense}<p class="small muted">AI suggestions can be wrong.</p>`);
  }
  return `<div class="col g16">
<div id="selected" class="well col g10" style="padding:14px">
<span class="eyebrow">Selected sentence</span>
<span class="serif" style="font-size:18px;font-weight:500;line-height:1.4">${esc(shorten(cur.text, 70))}</span>
<div class="row g8"><a class="btn dark" style="flex:1 1 150px" href="#/text/${text.id}/s/${c.si}/${ui.selS}">Work on this sentence</a><button type="button" class="btn" style="flex:1 1 90px" aria-pressed="${!!cur.marked}"${act('toggleMark')}>${cur.marked ? 'Marked' : 'Mark it'}</button></div>
</div>
<div class="col">
${accordion('marked', `Sentences you marked · ${marked.length}`, marked.length ? `<ul class="plain lines col" style="width:100%">${marked.map((x) => `<li><button type="button" class="linkbtn grow serif" style="font-size:16px;font-weight:400;color:var(--ink);text-decoration:none;line-height:1.3"${act('pickS', { s: x.i })}>${esc(shorten(x.s.text))}</button><button type="button" class="linkbtn sm"${act('unmark', { s: x.i })}>Remove</button></li>`).join('')}</ul>` : '<p class="small muted">None yet. Click a sentence in the text, then “Mark it”.</p>')}
${aiRow}
</div></div>`;
}

function wordPanel(c) {
  const { sec, text } = c;
  const sel = selection(c);
  const saved = itemsIn(text.id, c.si);
  const can = saved.length >= 3;
  const a = sec.analysis;
  let selBox;
  if (!sel) {
    selBox = `<div id="selected" class="well col g8" style="padding:14px"><span class="eyebrow">Nothing selected</span><span class="body muted">Click a word in the text. To select a phrase, drag across it.</span></div>`;
  } else {
    const ukey = `unpack:${text.id}:${c.si}:${sel.s}`;
    const u = sec.sentences[sel.s].unpack;
    let ex = '';
    if (ui.ex) {
      if (u) ex = `<div class="col g10" style="padding-top:10px;border-top:1px solid var(--line)"><div class="col" style="gap:3px"><span class="eyebrow">In plain words</span><span class="body">${esc(u.plain)}</span></div><div class="col" style="gap:3px"><span class="eyebrow">What it does in the argument</span><span class="body">${esc(u.job)}</span></div><span class="muted" style="font-size:12px;line-height:1.4">AI explanation. Check it against the text.</span></div>`;
      else if (busy.get(ukey) === true) ex = `<p class="small muted">${spinner} Working on an explanation…</p>`;
      else ex = `<p class="error">${esc(busy.get(ukey) || 'No explanation yet.')}</p>`;
    }
    selBox = `<div id="selected" class="well col g8" style="padding:14px">
<span class="eyebrow">Selected in the text</span>
<span class="serif" style="font-size:24px;font-weight:600;line-height:1.15;overflow-wrap:anywhere">${esc(sel.term)}</span>
<span class="small muted">${esc(sel.kind)}</span>
<div class="row g8" style="padding-top:4px"><a class="btn dark" style="flex:1 1 120px" href="#/text/${text.id}/w/${c.si}/${sel.s}/${sel.a}-${sel.b}">Explore it</a><button type="button" class="btn" style="flex:1 1 90px" aria-pressed="${!!sel.saved}"${act('toggleSave')}>${sel.saved ? 'Saved' : 'Save'}</button></div>
<button type="button" class="linkbtn" style="align-self:flex-start" aria-expanded="${!!ui.ex}"${act('toggleEx')}>${ui.ex ? 'Hide the explanation' : 'Explain the sentence'}</button>${ex}
</div>`;
  }
  let aiRow;
  if (!can) aiRow = accordion('ai', 'Save 3 of your own to see suggestions', '', { disabled: true });
  else if (!a) {
    aiRow = busy.get(c.akey) === true
      ? accordion('ai', `Suggestions are being prepared ${spinner}`, '', { disabled: true })
      : accordion('ai', 'Suggestions are not available', `<p class="small muted">${esc(typeof busy.get(c.akey) === 'string' ? busy.get(c.akey) : aiStatus.ai === false ? 'AI help is off on this server.' : 'They have not loaded yet.')}</p><button type="button" class="btn soft"${act('retryAnalysis')}>Try again</button>`);
  } else {
    aiRow = accordion('ai', ui.open.ai ? 'Suggestions from Wordhoard' : 'Show suggestions', `<div role="group" aria-label="Suggestion layers" class="layers">${Object.entries(KINDS).map(([id, k]) => `<button type="button" class="layer${ui.layers[id] ? ' on' : ''}" aria-pressed="${!!ui.layers[id]}"${act('toggleLayer', { id })}><span class="nm"><span aria-hidden="true" class="swatch ${id}"></span>${k.label}</span><span style="font-size:12px;line-height:1.3">${k.gloss}</span></button>`).join('')}</div><p class="small muted">AI suggestions can be wrong. Select one in the text to save it.</p>`);
  }
  return `<div class="col g16">${selBox}<div class="col">
${accordion('saved', `Saved from this text · ${saved.length}`, saved.length ? `<ul class="plain lines col" style="width:100%">${saved.map((it) => `<li><button type="button" class="grow col" style="gap:1px;border:0;background:none;padding:0;text-align:left"${act('pickItem', { id: it.id })}><span class="term">${esc(it.term)}</span><span class="small muted">${esc(it.kind)}</span></button><button type="button" class="linkbtn sm"${act('unsave', { id: it.id })}>Remove</button></li>`).join('')}</ul>` : '<p class="small muted">Nothing saved from this section yet.</p>')}
${aiRow}
</div></div>`;
}

export function view(route) {
  const c = ctx(route);
  if (!c) return null;
  const { text, sec, si } = c;
  const wordMode = ui.mode === 'word';
  const suggestionsOn = wordMode && sec.analysis && ui.open.ai && itemsIn(text.id, si).length >= 3;
  const paras = sec.paras.map((p) => `<p>${p.map((i) => {
    const s = sec.sentences[i];
    if (!wordMode) return `<span class="sent${i === ui.selS ? ' sel' : s.marked ? ' mk' : ''}" role="button" tabindex="0" aria-pressed="${i === ui.selS}"${act('pickS', { s: i })}>${esc(s.text)}</span>`;
    const saved = itemsIn(text.id, si, i).filter((x) => x.a >= 0);
    const shown = suggestionsOn ? sec.analysis.items.filter((x) => x.s === i && ui.layers[x.type]) : [];
    return `<span data-sent="${i}">${renderWords(s.text, i, ui.sel && ui.sel.s === i ? ui.sel : null, saved, shown)}</span>`;
  }).join(' ')}</p>`).join('');
  const q = sec.ownQuestion || sec.question;
  const after = q ? q[0].toUpperCase() + q.slice(1) : 'What is the main point of this section, and what tells you?';
  const prev = text.sections[si - 1];
  const next = text.sections[si + 1];
  const many = text.sections.length > 1;
  return shell('', `<header class="pagehead"><div class="col g6"><h1>${esc(text.title)}</h1><span class="body muted">${text.subject ? esc(text.subject) + ' · ' : ''}${esc(sec.name)}${many ? ` · section ${si + 1} of ${text.sections.length}` : ''} · ${sec.words.toLocaleString()} words</span></div><a class="linkbtn" href="#/">Back to your library</a></header>
<div class="split">
<div class="main2 col g14">
<article class="card reader" id="reader">${questionBar(c)}<div class="col g20">${paras}</div></article>
<p class="body muted">${wordMode ? 'Click any word, or drag across a phrase. An outline shows what you have saved; blue is your current selection.' : 'Click any sentence you had to read twice. Gold shows the ones you have marked; blue is your current selection.'}</p>
<div class="card col g10" style="padding:20px 24px"><label for="answer" class="f15 b">After reading: ${esc(after)}</label><div class="row g8"><input id="answer" class="field" style="flex:1 1 280px;width:auto" data-bind="answer" value="${esc(ui.answer ?? sec.answer)}" placeholder="One sentence is enough"><button type="button" class="btn"${act('saveAnswer')}>${ui.answerSaved ? 'Saved' : 'Save answer'}</button></div></div>
<nav aria-label="Sections of this text" class="row g8" style="justify-content:space-between">
${prev ? `<button type="button" class="btn soft"${act('section', { i: si - 1 })}>Previous: ${esc(shorten(prev.name, 30))}</button>` : '<span></span>'}
${many ? `<span class="body muted">Section ${si + 1} of ${text.sections.length}</span>` : ''}
${next ? `<button type="button" class="btn soft"${act('section', { i: si + 1 })}>Next: ${esc(shorten(next.name, 30))}</button>` : ''}
<a class="btn soft" href="#/text/${text.id}/sections">${many ? 'Choose another section' : 'About this text'}</a>
</nav>
</div>
<section class="card side1 col g16">
<div role="group" aria-label="What a click selects" class="row g8" style="flex-wrap:nowrap"><span class="body muted">Select a</span>${[['sentence', 'Sentence'], ['word', 'Word or phrase']].map(([id, label]) => `<button type="button" class="btn grow ${ui.mode === id ? 'on' : 'soft'}" style="padding:0 8px" aria-pressed="${ui.mode === id}"${act('mode', { id })}>${label}</button>`).join('')}</div>
${wordMode ? wordPanel(c) : sentencePanel(c)}
<a class="btn dark lg" href="#/practice?text=${text.id}">Practise what you marked and saved</a>
</section>
</div>`);
}

const cur = () => ctx({ path: location.hash.replace(/^#\/?/, '').split('?')[0].split('/') });

export const actions = {
  mode({ id }) { ui.mode = id; render(); },
  pickS({ s }) { ui.selS = s; ui.mode = 'sentence'; render(); },
  toggleMark() { const c = cur(); const s = c.sec.sentences[ui.selS]; markSentence(s, !s.marked); render(); },
  unmark({ s }) { markSentence(cur().sec.sentences[s], false); render(); },
  toggleOpen({ key }) { ui.open[key] = !ui.open[key]; render(); },
  retryAnalysis() { const c = cur(); ensureAnalysis(c.text, c.si, true); },
  toggleLayer({ id }) { ui.layers[id] = !ui.layers[id]; render(); },
  toggleSave() {
    const c = cur(); const sel = selection(c);
    if (!sel) return;
    if (sel.saved) removeItem(sel.saved.id);
    else saveItem({ textId: c.text.id, sec: c.si, sid: sel.s, a: sel.a, b: sel.b, term: sel.term, type: sel.type, kind: sel.kind });
    render();
  },
  unsave({ id }) { removeItem(id); render(); },
  pickItem({ id }) { const it = state.items.find((x) => x.id === id); if (it && it.a >= 0) ui.sel = { s: it.sid, a: it.a, b: it.b }; render(); },
  toggleEx() {
    ui.ex = !ui.ex;
    const c = cur();
    if (ui.ex && ui.sel) ensureUnpack(c.text, c.si, ui.sel.s, true);
    render();
  },
  editQ() { ui.editQ = true; render(); document.getElementById('ownq')?.focus(); },
  saveQ() { const c = cur(); c.sec.ownQuestion = (ui.qDraft ?? c.sec.ownQuestion).trim(); ui.editQ = false; save(); render(); },
  saveAnswer() { const c = cur(); c.sec.answer = (ui.answer ?? c.sec.answer).trim(); ui.answerSaved = true; save(); render(); },
  section({ i }) { const c = cur(); c.text.current = i; save(); enter({ path: ['text', c.text.id], query: {} }); ui.sel = null; ui.answer = undefined; ui.answerSaved = false; render(); window.scrollTo(0, 0); },
};

// Clicking a word selects it, or the saved phrase or visible suggestion it belongs to.
export function pickWord(s, a, b) {
  const c = cur();
  if (!c) return;
  const ranges = itemsIn(c.text.id, c.si, s).filter((x) => x.a >= 0).map((x) => [x.a, x.b]);
  if (c.sec.analysis && ui.open.ai && itemsIn(c.text.id, c.si).length >= 3) {
    for (const x of c.sec.analysis.items) if (x.s === s && ui.layers[x.type]) ranges.push([x.a, x.b]);
  }
  const hit = ranges.filter((r) => r[0] <= a && r[1] >= b).sort((x, y) => (x[1] - x[0]) - (y[1] - y[0]))[0];
  ui.sel = hit ? { s, a: hit[0], b: hit[1] } : { s, a, b };
  if (ui.ex) ensureUnpack(c.text, c.si, s);
  render();
}
