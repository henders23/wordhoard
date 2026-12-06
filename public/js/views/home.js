import { esc, act, go, plural } from '../core.js';
import { state, studiedSentences, isDue, itemsIn, addSample, aiStatus } from '../store.js';

const icons = {
  home: '<path d="M4 11l8-7 8 7"/><path d="M6 10v9h12v-9"/>',
  practice: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9"/><path d="M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-14 5.3L4 15"/><path d="M4 20v-5h5"/>',
  saved: '<path d="M7 4h10v16l-5-4-5 4z"/>',
};
const icon = (n) => `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[n]}</svg>`;

function suggested() {
  const studied = studiedSentences();
  const open = studied.filter((x) => x.sent.marked && !x.sent.understood);
  const due = open.filter((x) => isDue(x.sent));
  const dueItems = state.items.filter(isDue);
  if (due.length || dueItems.length) {
    const n = Math.min(due.length, 3);
    const title = n ? `Go back to ${plural(n, 'sentence')} you marked` : `Review ${plural(Math.min(dueItems.length, 6), 'word')} you saved`;
    return { title, body: `About ${n ? n * 4 + 2 : 6} minutes. You will ${n ? 'say each one back, then use its words in sentences of your own' : 'use each one in a sentence of your own'}.`, href: '#/practice', label: 'Start practice' };
  }
  if (open.length || state.items.some((i) => !i.known)) {
    return { title: 'Nothing is due today', body: 'You can still practise what you marked and saved most recently.', href: '#/practice', label: 'Practise anyway' };
  }
  if (state.texts.length) {
    return { title: 'Mark a sentence you had to read twice', body: 'Open a text, read it for meaning, and mark what slowed you down. Practice is built from what you mark.', href: `#/text/${state.texts[0].id}`, label: 'Open your text' };
  }
  return { title: 'See how it works', body: 'Open a short sample text, mark a sentence you had to read twice, and work on it.', action: 'sample', label: 'Try the sample text' };
}

export function view() {
  const last = [...state.texts].sort((a, b) => b.openedAt - a.openedAt)[0];
  const sug = suggested();
  const lib = state.texts.map((t) => {
    const s = t.sections[t.current];
    return `<a class="t" href="#/text/${t.id}"><span class="body sb" style="line-height:1.3">${esc(t.title)}</span><span style="font-size:12px" class="muted">${esc(s.name)} · ${s.words.toLocaleString()} words</span></a>`;
  }).join('');
  let cont;
  if (last) {
    const sec = last.sections[last.current];
    const marked = sec.sentences.filter((s) => s.marked).length;
    const saved = itemsIn(last.id, last.current).length;
    cont = `<section class="hcard"><p class="eyebrow">Continue reading</p><h2>${esc(last.title)}</h2><p class="f15 muted">${esc(sec.name)} · ${plural(marked, 'sentence')} marked, ${plural(saved, 'word')} saved.</p><a class="btn" href="#/text/${last.id}">Open text</a></section>`;
  } else {
    cont = `<section class="hcard"><p class="eyebrow">Continue reading</p><h2>Your texts will appear here</h2><p class="f15 muted">Each text keeps the sentences you marked and the words you saved from it.</p></section>`;
  }
  const sugBtn = sug.href ? `<a class="btn gold" href="${sug.href}">${sug.label}</a>` : `<button type="button" class="btn gold"${act(sug.action)}>${sug.label}</button>`;
  return `<div class="home">
<aside class="sidebar">
<a class="brand" href="#/">Wordhoard</a>
<nav class="mainnav" aria-label="Main"><a href="#/" aria-current="page">${icon('home')}Home</a><a href="#/practice">${icon('practice')}Practice</a><a href="#/saved">${icon('saved')}Saved</a></nav>
<nav class="lib col g4" aria-label="Library">
<p class="eyebrow" style="padding:0 10px 4px">Library</p>
${lib || '<p class="small muted" style="padding:0 10px">No texts yet.</p>'}
<a class="btn soft" style="margin-top:8px;border-color:var(--ink)" href="#/add"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>Add a text</a>
</nav>
</aside>
<main class="homemain">
<h1 class="big">What would you like to do?</h1>
${aiStatus.ai === false ? '<p class="banner" role="status">AI help is off on this server, so sentences cannot be unpacked or checked. Reading, marking and saving still work, and the sample text is ready to use.</p>' : ''}
<div class="cards">
<section class="hcard dark"><p class="eyebrow">Suggested activity</p><h2>${sug.title}</h2><p class="f15">${sug.body}</p>${sugBtn}</section>
${cont}
<section class="hcard"><p class="eyebrow">New text</p><h2>Bring in something new to read</h2><p class="f15 muted">Upload a file or paste a section of about 600 to 1,000 words.</p><a class="btn" href="#/add">Add a text</a>${state.texts.some((t) => t.sample) || !state.texts.length ? '' : `<button type="button" class="linkbtn" style="margin-top:0"${act('sample')}>Or open the sample text</button>`}</section>
</div>
</main>
</div>`;
}

export const actions = {
  sample() { go(`#/text/${addSample().id}`); },
};
