// Work on one sentence: unpack it, say it back, save what made it hard.
import { esc, act, ui, busy, render, shell, accordion, spinner } from '../core.js';
import { getText, save, markSentence, ai, once, ensureUnpack, itemsIn, findItem, findItemByTerm, saveItem, removeItem } from '../store.js';
import { findTerm } from '../text.js';

function ctx(route) {
  const text = getText(route.path[1]);
  const si = Number(route.path[3]);
  const i = Number(route.path[4]);
  const sec = text?.sections[si];
  const sent = sec?.sentences[i];
  if (!sent) return null;
  return { text, si, i, sec, sent, ukey: `unpack:${text.id}:${si}:${i}`, ckey: `check:${text.id}:${si}:${i}` };
}
const cur = () => ctx({ path: location.hash.replace(/^#\/?/, '').split('?')[0].split('/') });

export function enter(route) {
  const c = ctx(route);
  if (!c) return;
  if (!c.sent.marked) markSentence(c.sent, true);
  ui.open = { 1: !c.sent.unpacked, 2: !!c.sent.unpacked };
  ui.text = c.sent.own || '';
  ui.result = c.sent.ownResult && c.sent.ownResult.for === ui.text ? c.sent.ownResult : null;
  ensureUnpack(c.text, c.si, c.i);
}

// What might have made the sentence hard: from the unpacking, the section analysis, and anything already saved.
function hardItems(c) {
  const out = [];
  const seen = new Set();
  const add = (term, type, kind, a = -1, b = -1) => {
    const k = term.toLowerCase();
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ term, type, kind, a, b });
  };
  for (const it of c.sent.unpack?.items || []) {
    const r = findTerm(c.sent.text, it.text);
    add(r ? c.sent.text.slice(r[0], r[1]) : it.text, it.type, it.kind, r ? r[0] : -1, r ? r[1] : -1);
  }
  for (const it of c.sec.analysis?.items || []) if (it.s === c.i) add(c.sent.text.slice(it.a, it.b), it.type, it.kind, it.a, it.b);
  for (const it of itemsIn(c.text.id, c.si, c.i)) add(it.term, it.type, it.kind, it.a, it.b);
  return out.map((x) => ({ ...x, saved: x.a >= 0 ? findItem(c.text.id, c.si, c.i, x.a, x.b) : findItemByTerm(c.text.id, c.si, c.i, x.term) }));
}

function nextMarked(c) {
  const list = [];
  c.text.sections.forEach((sec, si) => sec.sentences.forEach((s, i) => { if (s.marked) list.push({ si, i }); }));
  const at = list.findIndex((x) => x.si === c.si && x.i === c.i);
  const next = list[(at + 1) % list.length];
  return list.length > 1 && next ? next : null;
}

export function view(route) {
  const c = ctx(route);
  if (!c) return null;
  const { text, sec, sent } = c;
  const u = sent.unpack;
  const loading = busy.get(c.ukey) === true;
  const failed = typeof busy.get(c.ukey) === 'string' ? busy.get(c.ukey) : '';
  const single = u && u.parts.length < 2;
  const unpacked = !!u && (sent.unpacked || single);

  let partsCard;
  if (u) {
    partsCard = `<h2 class="f15 b">${unpacked ? 'Your sentence, unpacked' : 'Click the part that holds the main claim'}</h2><div class="col g10">${u.parts.map((p, n) => {
      const core = unpacked && n === u.core;
      const wrong = !unpacked && ui.pick === n;
      const tag = unpacked ? 'div' : 'button';
      return `<${tag} class="part${core ? ' core' : ''}${wrong ? ' wrong' : ''}${unpacked && ui.coreOnly && !core ? ' faded' : ''}"${unpacked ? '' : ` type="button"${act('pickPart', { n })}`}><span class="eyebrow">${esc(unpacked ? p.label : 'Part ' + (n + 1))}</span><span class="tx">${esc(p.text)}</span></${tag}>`;
    }).join('')}</div>${unpacked && u.reference ? `<p class="body muted">${esc(u.reference)}</p>` : ''}`;
  } else {
    partsCard = `<h2 class="f15 b">Your sentence</h2><div class="part"><span class="tx">${esc(sent.text)}</span></div>${loading ? `<p class="body muted" role="status">${spinner} Wordhoard is unpacking this sentence…</p>` : `<p class="error" role="alert">${esc(failed || 'This sentence has not been unpacked.')} You can still say it back and save words from it.</p><button type="button" class="btn soft" style="align-self:flex-start"${act('retryUnpack')}>Try again</button>`}`;
  }

  const para = sec.paras.find((p) => p.includes(c.i)) || [c.i];
  const where = para.filter((i) => i <= c.i + 1).map((i) => (i === c.i ? `<span class="hl">${esc(sec.sentences[i].text)}</span>` : esc(sec.sentences[i].text))).join(' ');

  let step1;
  if (!u) step1 = loading ? 'One moment: the sentence is being divided into its parts.' : 'Unpacking is not available for this sentence right now.';
  else if (unpacked) step1 = u.summary;
  else if (ui.pick !== undefined && ui.pick !== u.core) step1 = u.parts[ui.pick].hint || 'Not quite. Try another.';
  else step1 = 'Click the part of the sentence that holds the main claim.';
  const body1 = `<p class="body">${esc(step1)}</p>${unpacked && !single ? `<button type="button" class="btn soft" style="border-color:var(--ink)" aria-pressed="${!!ui.coreOnly}"${act('toggleCore')}>${ui.coreOnly ? 'Show the whole sentence' : 'Show only the core claim'}</button>` : ''}`;

  const r = ui.result;
  const checking = busy.get(c.ckey) === true;
  const checkErr = typeof busy.get(c.ckey) === 'string' ? busy.get(c.ckey) : '';
  let fb = '';
  if (checking) fb = `<div class="feedback" role="status"><span class="body muted">${spinner} Comparing your version with the original…</span></div>`;
  else if (checkErr) fb = `<div class="feedback" role="status"><span class="body">${esc(checkErr)} Your version is saved.</span></div>`;
  else if (r) {
    const rows = [['Meaning', r.meaning], [r.check ? 'One thing to check' : '', r.check], [ui.model ? 'One way to say it' : '', ui.model ? r.model : '']].filter((x) => x[0] && x[1]);
    fb = `<div class="feedback" role="status">${rows.map(([l, b]) => `<div class="col" style="gap:2px"><span class="eyebrow">${l}</span><span class="body">${esc(b)}</span></div>`).join('')}${!ui.model && r.model ? `<button type="button" class="linkbtn"${act('showModel')}>I am stuck: show one way to say it</button>` : ''}</div>`;
  }
  const body2 = `<label for="own" class="body">Write the sentence in your own words.</label><textarea id="own" class="field" rows="3" data-bind="text">${esc(ui.text)}</textarea><button type="button" class="btn dark"${checking ? ' disabled' : ''}${act('check')}>Check my version</button>${fb}`;

  const items = hardItems(c);
  const body3 = items.length ? `<ul class="plain col" style="width:100%">${items.map((it, n) => `<li style="min-height:52px;display:flex;align-items:center;gap:8px;border-top:1px solid var(--line2)"><span class="grow col" style="gap:1px"><span class="term">${esc(it.term)}</span><span class="small muted">${esc(it.kind)}</span></span>${it.a >= 0 ? `<a class="linkbtn sm" href="#/text/${text.id}/w/${c.si}/${c.i}/${it.a}-${it.b}?from=s">Explore</a>` : ''}<button type="button" class="savebtn${it.saved ? ' on' : ''}" aria-pressed="${!!it.saved}"${act('toggleItem', { n })}>${it.saved ? 'Saved' : 'Save'}</button></li>`).join('')}</ul>` : `<p class="small muted">${u ? 'Nothing was picked out.' : 'Suggestions appear here once the sentence is unpacked.'} To save a word of your own, go back to the text and choose “Word or phrase”.</p>`;

  const next = nextMarked(c);
  return shell('', `<header class="pagehead"><div class="col g6"><h1>Work on a sentence</h1><span class="body muted">${esc(text.title)} · ${esc(sec.name)} · sentence ${c.i + 1} of ${sec.sentences.length}</span></div><a class="linkbtn" href="#/text/${text.id}?s=${c.i}">Back to the text</a></header>
<div class="split">
<div class="main2 col g14">
<section class="card col g14" style="padding:28px 32px">${partsCard}</section>
<section class="card col g10" style="padding:24px 32px"><h2 class="eyebrow">Where it sits in the text</h2><p class="serif muted" style="font-size:18px;line-height:1.6">${where}</p></section>
</div>
<section class="card side1 col g16" style="padding-top:8px">
<div class="col">
${accordion(1, unpacked ? '1 · Unpack it · done' : '1 · Unpack it', body1)}
${accordion(2, sent.own ? '2 · Say it back · done' : '2 · Say it back', body2)}
${accordion(3, `3 · Save what made it hard · ${items.length}`, body3)}
</div>
${next ? `<a class="btn dark lg" href="#/text/${text.id}/s/${next.si}/${next.i}">Next marked sentence</a>` : `<a class="btn dark lg" href="#/practice?text=${text.id}">Practise what you marked</a>`}
</section>
</div>`);
}

export const actions = {
  toggleOpen({ key }) { ui.open[key] = !ui.open[key]; render(); },
  retryUnpack() { const c = cur(); ensureUnpack(c.text, c.si, c.i, true); },
  pickPart({ n }) {
    const c = cur();
    ui.pick = n;
    ui.open[1] = true;
    if (n === c.sent.unpack.core) { c.sent.unpacked = true; save(); }
    render();
  },
  toggleCore() { ui.coreOnly = !ui.coreOnly; render(); },
  check() {
    const c = cur();
    const attempt = (ui.text || '').trim();
    if (!attempt) { document.getElementById('own')?.focus(); return; }
    c.sent.own = attempt; ui.model = false; ui.result = null; save();
    once(c.ckey, async () => {
      const r = await ai('paraphrase', { sentence: c.sent.text, attempt });
      c.sent.ownResult = { ...r, for: attempt };
      ui.result = c.sent.ownResult;
    });
  },
  showModel() { ui.model = true; render(); },
  toggleItem({ n }) {
    const c = cur();
    const it = hardItems(c)[n];
    if (!it) return;
    if (it.saved) removeItem(it.saved.id);
    else saveItem({ textId: c.text.id, sec: c.si, sid: c.i, a: it.a, b: it.b, term: it.term, type: it.type, kind: it.kind });
    render();
  },
};
