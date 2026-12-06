// Practice: sentence tasks first, with the words practised inside them.
import { esc, act, ui, busy, go, render, shell, spinner, plural } from '../core.js';
import { state, save, getText, ai, once, reviewed, isDue, studiedSentences, itemSentence } from '../store.js';
import { shorten } from '../text.js';

const ITEM_TASKS = {
  word: ['use it in a new sentence', (t) => `Write a sentence of your own, about your subject, that uses “${t}”.`],
  subject: ['explain it in your own words', (t) => `Explain what “${t}” means in one or two sentences, as you would to a classmate. Use the term itself.`],
  grammar: ['use the same pattern', (t) => `Write a sentence of your own that uses the pattern in “${t}”.`],
  linking: ['join two ideas', (t) => `Write one sentence that joins two ideas with “${t}”.`],
  stance: ['how sure is the writer?', (t) => `Write a claim of your own that uses “${t}”, then add a few words saying how sure it sounds.`],
  own: ['use it in a new sentence', (t) => `Write a sentence of your own that uses “${t}”.`],
};

function itemTask(item) {
  const [label, instruction] = ITEM_TASKS[item.type] || ITEM_TASKS.own;
  const sent = itemSentence(item);
  const where = sent?.marked ? `from sentence ${item.sid + 1}` : 'you saved';
  return { kind: 'item', itemId: item.id, textId: item.textId, sec: item.sec, sid: item.sid, title: item.term, sub: `${item.type === 'word' || item.type === 'own' ? 'Word' : 'Phrase'} ${where} · ${label}`, label: `Word task · ${label}`, instruction: instruction(item.term), stimulus: sent?.text || '', small: true };
}

function build(query) {
  const tasks = [];
  if (query.item) {
    const item = state.items.find((x) => x.id === query.item);
    return item ? [itemTask(item)] : [];
  }
  const inScope = (textId) => !query.text || textId === query.text;
  let sentences = studiedSentences().filter((x) => x.sent.marked && !x.sent.understood && inScope(x.text.id));
  let items = state.items.filter((x) => !x.known && inScope(x.textId));
  if (!query.text) {
    // Due first; if nothing is due, take what is due soonest.
    const dueS = sentences.filter((x) => isDue(x.sent));
    const dueI = items.filter(isDue);
    if (dueS.length || dueI.length) { sentences = dueS; items = dueI; }
  }
  sentences.sort((a, b) => (a.sent.due ?? 0) - (b.sent.due ?? 0));
  items.sort((a, b) => (a.due ?? 0) - (b.due ?? 0));
  const used = new Set();
  for (const x of sentences.slice(0, 3)) {
    const base = { textId: x.text.id, sec: x.si, sid: x.i, title: `Sentence ${x.i + 1}` };
    tasks.push({ ...base, kind: 'say', sub: 'Say it back', label: 'Sentence task · say it back', instruction: 'Write this sentence in your own words. Keep the meaning, and keep it as cautious as the original.', stimulus: x.sent.text });
    const t = x.sent.unpack?.task;
    if (t?.instruction) tasks.push({ ...base, kind: 'sentence', sub: t.label[0].toUpperCase() + t.label.slice(1), label: `Sentence task · ${t.label}`, instruction: t.instruction, stimulus: t.stimulus, helpers: t.helpers || [], original: x.sent.text });
    for (const it of items.filter((i) => i.textId === x.text.id && i.sec === x.si && i.sid === x.i).slice(0, 2)) { used.add(it.id); tasks.push(itemTask(it)); }
  }
  for (const it of items) {
    if (tasks.length >= 8) break;
    if (!used.has(it.id)) { used.add(it.id); tasks.push(itemTask(it)); }
  }
  const pool = items.filter((i) => used.has(i.id)).slice(0, 3);
  if (pool.length === 3 && tasks.length >= 3) {
    const text = getText(pool[0].textId);
    tasks.push({ kind: 'summary', title: 'Three-sentence summary', sub: 'Write with three saved items', label: 'Writing task · three-sentence summary', instruction: `Write three sentences about “${text.title}”. Use each of these at least once.`, stimulus: '', helpers: pool.map((i) => i.term) });
  }
  return tasks;
}

const keyOf = (q) => (q.item ? 'item:' + q.item : q.text ? 'text:' + q.text : 'all');

export function enter(route) {
  const key = keyOf(route.query);
  const p = state.practice;
  if (!p || p.key !== key || p.i >= p.tasks.length || route.query.item) {
    state.practice = { key, tasks: build(route.query), i: 0 };
    save();
  }
  ui.text = state.practice.tasks[state.practice.i]?.attempt || '';
}

export function view() {
  const p = state.practice;
  if (!p) return null;
  const n = p.tasks.length;
  if (!n) {
    return shell('practice', `<header class="col g12"><h1 class="big">Practice</h1></header><section class="card col g12" style="padding:32px 36px;max-width:720px"><h2 class="serif" style="font-size:26px;font-weight:500">Nothing to practise yet</h2><p class="f15 muted">Practice is built from the sentences you mark and the words you save. Open a text, mark a sentence you had to read twice, and come back.</p><a class="btn dark lg" style="align-self:flex-start" href="${state.texts[0] ? `#/text/${state.texts[0].id}` : '#/add'}">${state.texts[0] ? 'Open your text' : 'Add a text'}</a></section>`);
  }
  if (p.i >= n) {
    const ok = p.tasks.filter((t) => t.ok).length;
    return shell('practice', `<header class="col g12"><div class="row" style="align-items:baseline;justify-content:space-between;gap:12px"><h1 class="big">Practice</h1><span class="f15 sb">${n} of ${n} · done</span></div><div class="progress" aria-hidden="true"><div style="width:100%"></div></div></header><section class="card col g12" style="padding:32px 36px;max-width:720px"><h2 class="serif" style="font-size:26px;font-weight:500">Session complete</h2><p class="f15 muted">You worked through ${plural(n, 'task')}${ok ? `, and ${ok} needed no fixing` : ''}. What you practised will come back for review, spaced further apart each time you get it right.</p><div class="row g8"><a class="btn dark lg" href="#/saved">See what you saved</a><a class="btn lg" href="#/">Home</a></div></section>`);
  }
  const t = p.tasks[p.i];
  const ckey = 'practice';
  const checking = busy.get(ckey) === true;
  const err = typeof busy.get(ckey) === 'string' ? busy.get(ckey) : '';
  const r = ui.result;
  let fb = '';
  if (checking) fb = `<div class="feedback" role="status" style="padding:16px"><span class="body muted">${spinner} Reading your sentence…</span></div>`;
  else if (err) fb = `<div class="feedback" role="status" style="padding:16px"><span class="f15">${esc(err)} You can go on to the next task.</span></div>`;
  else if (r) {
    const rows = [[r.goodLabel || 'What works', r.good], ['One thing to fix', r.fix], [ui.fix ? 'The fix' : '', ui.fix ? r.answer : '']].filter((x) => x[0] && x[1]);
    fb = `<div class="feedback" role="status" style="padding:16px"><span class="f15 b">${esc(r.title)}</span>${rows.map(([l, b]) => `<div class="col" style="gap:2px"><span class="eyebrow">${l}</span><span class="f15">${esc(b)}</span></div>`).join('')}${!ui.fix && r.answer ? `<button type="button" class="btn soft" style="border-color:var(--ink)"${act('showFix')}>${t.kind === 'say' ? 'I am stuck: show one way to say it' : 'I am stuck: show me the fix'}</button>` : ''}</div>`;
  }
  const left = Math.max(1, Math.round((n - p.i) * 1.3));
  return shell('practice', `<header class="col g12"><div class="row" style="align-items:baseline;justify-content:space-between;gap:12px"><h1 class="big">Practice</h1><span class="f15 sb">${p.i + 1} of ${n} · about ${plural(left, 'minute')} left</span></div><div class="progress" aria-hidden="true"><div style="width:${Math.round((p.i / n) * 100)}%"></div></div></header>
<div class="split">
<section class="card main2 col" style="padding:32px 36px;gap:18px">
<div class="col g6"><p class="eyebrow">${esc(t.label)}</p><label for="attempt" class="f15">${esc(t.instruction)}</label></div>
${t.stimulus ? `<p class="stimulus"${t.small ? ' style="font-size:20px;line-height:1.5;color:var(--muted)"' : ''}>${esc(t.stimulus)}</p>` : ''}
${t.helpers?.length ? `<div class="row g6"><span class="body muted" style="margin-right:2px">${t.kind === 'summary' ? 'Use these' : 'These may help'}</span>${t.helpers.map((h) => `<span class="chip">${esc(h)}</span>`).join('')}</div>` : ''}
<textarea id="attempt" class="field" rows="3" style="font-size:17px;min-height:96px;padding:14px 16px" data-bind="text">${esc(ui.text || '')}</textarea>
<div class="row g8" style="justify-content:flex-end"><button type="button" class="btn lg dark"${checking ? ' disabled' : ''}${act('check')}>Check my sentence</button><button type="button" class="btn lg"${act('next')}>${p.i === n - 1 ? 'Finish' : 'Next'}</button></div>
${fb}
</section>
<section class="card side1 col g12"><h2 style="font-size:16px" class="b">This session</h2><ol class="plain steps col">${p.tasks.map((x, i) => `<li${i === p.i ? ' aria-current="step"' : ''}><span class="body ${i === p.i ? 'b' : 'sb'}">${esc(shorten(x.title, 40))}</span><span class="small${i === p.i ? '' : ' muted'}">${esc(x.sub)}${i < p.i ? ' · done' : i === p.i ? ' · now' : ''}</span></li>`).join('')}</ol></section>
</div>`);
}

export const actions = {
  check() {
    const p = state.practice;
    const t = p.tasks[p.i];
    const attempt = (ui.text || '').trim();
    if (!attempt) { document.getElementById('attempt')?.focus(); return; }
    t.attempt = attempt; ui.result = null; ui.fix = false; save();
    once('practice', async () => {
      if (t.kind === 'say') {
        const r = await ai('paraphrase', { sentence: t.stimulus, attempt });
        ui.result = { ok: r.ok && !r.check, title: r.check ? 'Nearly there: one thing to check' : 'That keeps the meaning', goodLabel: 'Meaning', good: r.meaning, fix: r.check, answer: r.model };
        const sent = getText(t.textId)?.sections[t.sec]?.sentences[t.sid];
        if (sent) { sent.own = attempt; sent.ownResult = { ...r, for: attempt }; }
      } else {
        const item = t.itemId && state.items.find((x) => x.id === t.itemId);
        ui.result = await ai('practice', { label: t.label, instruction: t.instruction, stimulus: t.kind === 'item' ? '' : t.stimulus, original: t.kind === 'item' ? t.stimulus : t.original, target: item?.term || (t.helpers || []).join(', '), kind: item?.kind || '', attempt });
      }
      if (p.tasks[p.i] === t) t.ok = !!ui.result.ok;
    });
  },
  showFix() { ui.fix = true; render(); },
  next() {
    const p = state.practice;
    const t = p.tasks[p.i];
    const attempt = (ui.text || '').trim();
    if (attempt) t.attempt = attempt;
    t.done = true;
    // Review comes sooner if it was not right, later each time it was.
    if (t.kind === 'say') {
      const sent = getText(t.textId)?.sections[t.sec]?.sentences[t.sid];
      if (sent) { reviewed(sent, !!t.ok); if (attempt && !sent.own) sent.own = attempt; }
    } else if (t.kind === 'item') {
      const item = state.items.find((x) => x.id === t.itemId);
      if (item) { reviewed(item, !!t.ok); if (t.ok) item.used = true; }
    }
    p.i += 1;
    busy.delete('practice');
    ui.text = p.tasks[p.i]?.attempt || ''; ui.result = null; ui.fix = false;
    save(); render();
    document.getElementById('attempt')?.focus();
  },
};
