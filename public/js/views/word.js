// Word detail: guess first, then the meaning, with more behind expandable rows.
import { esc, act, ui, busy, render, shell, accordion, spinner } from '../core.js';
import { state, getText, save, findItem, saveItem, removeItem, ensureDetail, detailKey, otherTextsWith, dueLabel } from '../store.js';

function ctx(route) {
  const text = getText(route.path[1]);
  const si = Number(route.path[3]);
  const i = Number(route.path[4]);
  const [a, b] = (route.path[5] || '').split('-').map(Number);
  const sec = text?.sections[si];
  const sent = sec?.sentences[i];
  if (!sent || !(a >= 0 && b > a && b <= sent.text.length)) return null;
  const term = sent.text.slice(a, b);
  const dk = detailKey(i, a, b, term);
  return { text, si, i, a, b, sec, sent, term, dk, key: `word:${text.id}:${si}:${dk}`, from: route.query.from };
}
const parse = () => {
  const [p, q = ''] = location.hash.replace(/^#\/?/, '').split('?');
  return { path: p.split('/'), query: Object.fromEntries(new URLSearchParams(q)) };
};
const cur = () => ctx(parse());

export function enter(route) {
  const c = ctx(route);
  if (!c) return;
  ui.open = {};
  ensureDetail(c.text, c.si, c.i, c.a, c.b, c.term);
}

export function view(route) {
  const c = ctx(route);
  if (!c) return null;
  const { text, sec, sent, term } = c;
  const d = sec.details[c.dk];
  const saved = findItem(text.id, c.si, c.i, c.a, c.b);
  const sug = sec.analysis?.items.find((x) => x.s === c.i && x.a === c.a && x.b === c.b);
  const back = c.from === 's' ? `#/text/${text.id}/s/${c.si}/${c.i}` : `#/text/${text.id}?mode=word&sel=${c.i}-${c.a}-${c.b}`;
  const backLabel = c.from === 's' ? 'Back to the sentence' : 'Back to the text';

  const paras = sec.paras.map((p) => `<p${p.includes(c.i) ? '' : ' class="dim"'}>${p.map((i) => (i === c.i ? `${esc(sent.text.slice(0, c.a))}<span class="hl sb">${esc(term)}</span>${esc(sent.text.slice(c.b))}` : esc(sec.sentences[i].text))).join(' ')}</p>`).join('');

  let body;
  const err = typeof busy.get(c.key) === 'string' ? busy.get(c.key) : '';
  if (!d) {
    body = busy.get(c.key) === true
      ? `<p class="body muted" role="status">${spinner} Looking at how “${esc(term)}” is used in this sentence…</p>`
      : `<p class="error" role="alert">${esc(err || 'No explanation yet.')}</p><button type="button" class="btn soft" style="align-self:flex-start"${act('again')}>Try again</button>`;
  } else {
    const done = ui.picked === d.correct || ui.skipped;
    if (!done) {
      body = `<div class="col g12"><h3 style="font-size:16px" class="b">What does it mean in this sentence? Guess first.</h3><div class="col g8">${d.options.map((o, n) => `<button type="button" class="opt${ui.picked === n ? ' wrong' : ''}" aria-pressed="${ui.picked === n}"${act('guess', { n })}><span>${esc(o)}</span>${ui.picked === n ? '<span class="small b" style="color:#8A174C">Not quite</span>' : ''}</button>`).join('')}</div>${ui.picked !== undefined && d.hint ? `<p class="error" style="border-radius:12px">${esc(d.hint)}</p>` : ''}<button type="button" class="linkbtn" style="align-self:flex-start"${act('skip')}>Skip the guess and show me</button></div>`;
    } else {
      const others = otherTextsWith(term, text.id);
      const lang = state.settings.language;
      const stale = (d.lang || '') !== (lang || '');
      const rows = [];
      if (d.partners) rows.push(accordion('partners', 'Words it often goes with', `<p class="body">${esc(d.partners)}</p>`, { thin: true }));
      rows.push(accordion('family', 'Word family and your other texts', `<p class="body">${esc(d.family || 'No close relatives worth learning.')} ${others ? `You have also met “${esc(term)}” in ${others} of your other texts.` : 'It has not come up in your other texts yet.'}</p>`, { thin: true }));
      rows.push(accordion('l1', 'In my language', `${lang && !stale && d.translation ? `<p class="body"><span class="sb">${esc(lang)}:</span> ${esc(d.translation)}</p>` : lang && busy.get(c.key) === true ? `<p class="body muted">${spinner} Translating…</p>` : lang ? `<p class="body muted">${esc(err || 'No translation yet.')}</p>` : '<p class="body muted">Choose your language to see a translation here.</p>'}<div class="row g8" style="width:100%"><input class="field" style="flex:1 1 140px;width:auto" aria-label="Your language" data-bind="lang" list="langs" value="${esc(ui.lang ?? lang)}" placeholder="Your language"><datalist id="langs">${['Arabic', 'Bengali', 'Chinese (Simplified)', 'Chinese (Traditional)', 'French', 'German', 'Hindi', 'Indonesian', 'Italian', 'Japanese', 'Korean', 'Persian', 'Polish', 'Portuguese', 'Russian', 'Spanish', 'Thai', 'Turkish', 'Ukrainian', 'Urdu', 'Vietnamese'].map((l) => `<option value="${l}">`).join('')}</datalist><button type="button" class="btn soft"${act('setLang')}>${lang ? 'Change' : 'Set'}</button></div>`, { thin: true }));
      rows.push(accordion('source', 'Where this explanation comes from', `<p class="body">Written by an AI model from this sentence, not taken from a dictionary. It can be wrong: check it against the text and a dictionary you trust.</p><button type="button" class="linkbtn"${act('again')}>Something looks wrong: explain it again</button>`, { thin: true }));
      body = `<div class="col g14"><div class="well col g6" style="padding:16px"><span class="eyebrow">Meaning here</span><span style="font-size:18px;font-weight:600;line-height:1.4">${esc(d.meaning)}</span><span class="small muted">${ui.picked === d.correct ? 'Your guess was right.' : 'You skipped the guess.'}</span></div><div class="col">${rows.join('')}</div></div>`;
    }
  }

  const sub = [d?.pos, d?.ipa].filter(Boolean).join(' · ') || saved?.kind || sug?.kind || '';
  return shell('', `<header class="pagehead"><div class="col g6"><h1>${esc(text.title)}</h1><span class="body muted">${text.subject ? esc(text.subject) + ' · ' : ''}${esc(sec.name)} · ${sec.words.toLocaleString()} words</span></div><a class="linkbtn" href="${back}">${backLabel}</a></header>
<div class="split">
<article class="card main2 reader" style="padding-top:40px">${paras}</article>
<section aria-label="Word detail" class="card side1 wordpanel">
<div class="row g12" style="align-items:flex-start;justify-content:space-between;flex-wrap:nowrap">
<div class="col g6"><h2>${esc(term)}</h2><div class="row g10">${sub ? `<span class="body muted">${esc(sub)}</span>` : ''}${'speechSynthesis' in window ? `<button type="button" class="btn soft" style="padding:0 12px;gap:6px"${act('listen')}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16.5 9a4 4 0 0 1 0 6"/></svg>Listen</button>` : ''}</div></div>
<a href="${back}" aria-label="Close word detail" class="iconbtn"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12"/><path d="M18 6L6 18"/></svg></a>
</div>
${body}
<div class="row g8"><button type="button" class="btn lg ${saved ? 'kept' : 'dark'}" style="flex:1 1 200px" aria-pressed="${!!saved}"${act('keep')}>${saved ? `Saved · ${dueLabel(saved) === 'Tomorrow' ? 'first review tomorrow' : dueLabel(saved).toLowerCase()}` : 'Save this word'}</button><a href="${back}" class="linkbtn" style="font-size:15px;color:var(--ink);padding:0 16px;min-height:48px">${backLabel}</a></div>
</section>
</div>`);
}

export const actions = {
  toggleOpen({ key }) { ui.open[key] = !ui.open[key]; render(); },
  guess({ n }) { ui.picked = n; render(); },
  skip() { ui.skipped = true; render(); },
  again() { const c = cur(); ui.picked = undefined; ui.skipped = false; delete c.sec.details[c.dk]; ensureDetail(c.text, c.si, c.i, c.a, c.b, c.term, true); },
  listen() {
    const u = new SpeechSynthesisUtterance(cur().term);
    u.lang = 'en-GB'; u.rate = 0.9;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  },
  setLang() {
    const c = cur();
    state.settings.language = (ui.lang ?? state.settings.language ?? '').trim().slice(0, 40);
    save();
    if (state.settings.language) ensureDetail(c.text, c.si, c.i, c.a, c.b, c.term, true);
    render();
  },
  keep() {
    const c = cur();
    const saved = findItem(c.text.id, c.si, c.i, c.a, c.b);
    if (saved) removeItem(saved.id);
    else {
      const sug = c.sec.analysis?.items.find((x) => x.s === c.i && x.a === c.a && x.b === c.b);
      saveItem({ textId: c.text.id, sec: c.si, sid: c.i, a: c.a, b: c.b, term: c.term, type: sug?.type, kind: sug?.kind });
    }
    render();
  },
};
