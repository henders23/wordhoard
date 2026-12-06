// Everything the student has is kept in this browser's localStorage.
import { busy, render } from './core.js';
import { findTerm, countWords } from './text.js';
import { SAMPLE } from './sample.js';

const KEY = 'wordhoard:v1';
const fresh = () => ({ v: 1, settings: { language: '' }, texts: [], items: [], practice: null });

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.v === 1) return { ...fresh(), ...s };
  } catch { /* start fresh */ }
  return fresh();
}
export const state = load();
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.error('Could not save', e); }
}

const uid = () => Math.random().toString(36).slice(2, 10);

// ---- Dates and review spacing -------------------------------------------
export const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
const GAPS = [1, 3, 7, 14, 30];
export function reviewed(thing, ok) {
  thing.level = ok ? Math.min((thing.level || 0) + 1, GAPS.length - 1) : 0;
  thing.due = today() + (ok ? GAPS[thing.level] : 1);
}
export function dueLabel(thing) {
  if (thing.known || thing.understood) return 'Known';
  const d = (thing.due ?? today() + 1) - today();
  return d <= 0 ? 'Review today' : d === 1 ? 'Tomorrow' : `In ${d} days`;
}
export const dueLower = (thing) => {
  const l = dueLabel(thing);
  return l === 'Known' ? 'marked as known' : l === 'Review today' ? 'review today' : 'next review ' + l.toLowerCase();
};
export const isDue = (thing) => !thing.known && !thing.understood && (thing.due ?? Infinity) <= today();

// ---- Texts ---------------------------------------------------------------
export const getText = (id) => state.texts.find((t) => t.id === id);

export function addText({ title, subject, sections, current = 0 }) {
  const text = {
    id: uid(), title: title.trim() || 'Untitled text', subject: subject.trim(), createdAt: Date.now(), openedAt: Date.now(), current,
    sections: sections.map((s) => {
      let n = 0;
      return {
        name: s.name, words: s.words ?? countWords(s.paras.flat().join(' ')),
        paras: s.paras.map((p) => p.map(() => n++)),
        sentences: s.paras.flat().map((t) => ({ text: t })),
        question: '', ownQuestion: '', answer: '', analysis: null, details: {},
      };
    }),
  };
  state.texts.unshift(text);
  save();
  return text;
}

export function addSample() {
  let text = state.texts.find((t) => t.sample);
  if (!text) {
    text = addText(SAMPLE);
    text.sample = true;
    const sec = text.sections[0];
    sec.question = SAMPLE.question;
    sec.analysis = normaliseAnalysis(sec, SAMPLE.analysis);
    for (const [i, u] of Object.entries(SAMPLE.unpack)) sec.sentences[i].unpack = u;
    save();
  }
  return text;
}

export function removeText(id) {
  state.texts = state.texts.filter((t) => t.id !== id);
  state.items = state.items.filter((i) => i.textId !== id);
  state.practice = null;
  save();
}

// Model output -> ranges in our own sentences. Anything that cannot be found is dropped.
export function normaliseAnalysis(sec, raw) {
  const n = sec.sentences.length;
  const seen = new Set();
  const items = [];
  for (const it of raw.items || []) {
    const s = it.s - 1;
    if (!(s >= 0 && s < n)) continue;
    const r = findTerm(sec.sentences[s].text, it.text);
    if (!r || seen.has(`${s}:${r}`)) continue;
    seen.add(`${s}:${r}`);
    items.push({ s, a: r[0], b: r[1], type: it.type, kind: it.kind });
  }
  const dense = (raw.dense || []).map((d) => ({ s: d.s - 1, reason: d.reason })).filter((d) => d.s >= 0 && d.s < n).slice(0, 8);
  return { dense, items };
}

// ---- Sentences -----------------------------------------------------------
export function markSentence(sent, on = true) {
  sent.marked = on;
  if (on && sent.due === undefined) { sent.level = 0; sent.due = today() + 1; sent.markedAt = Date.now(); }
  save();
}

// All sentences worth listing: marked, or holding a saved item.
export function studiedSentences() {
  const out = [];
  for (const text of state.texts) {
    text.sections.forEach((sec, si) => sec.sentences.forEach((sent, i) => {
      const items = state.items.filter((x) => x.textId === text.id && x.sec === si && x.sid === i);
      if (sent.marked || items.length) out.push({ text, sec, si, i, sent, items });
    }));
  }
  return out;
}

// ---- Saved words and phrases ---------------------------------------------
export const itemsIn = (textId, sec, sid) => state.items.filter((x) => x.textId === textId && x.sec === sec && (sid === undefined || x.sid === sid));
export const findItem = (textId, sec, sid, a, b) => state.items.find((x) => x.textId === textId && x.sec === sec && x.sid === sid && x.a === a && x.b === b);
export const findItemByTerm = (textId, sec, sid, term) => state.items.find((x) => x.textId === textId && x.sec === sec && x.sid === sid && x.term.toLowerCase() === term.toLowerCase());

export function saveItem({ textId, sec, sid, a = -1, b = -1, term, type = 'own', kind = 'Your own selection' }) {
  const item = { id: uid(), textId, sec, sid, a, b, term, type, kind, savedAt: Date.now(), level: 0, due: today() + 1 };
  state.items.push(item);
  save();
  return item;
}
export function removeItem(id) {
  state.items = state.items.filter((x) => x.id !== id);
  save();
}
export function itemSentence(item) {
  const text = getText(item.textId);
  return text?.sections[item.sec]?.sentences[item.sid];
}
export const detailKey = (sid, a, b, term) => (a >= 0 ? `${sid}:${a}:${b}` : `${sid}:${term.toLowerCase()}`);

// ---- AI ------------------------------------------------------------------
export const aiStatus = { ai: null };
fetch('/api/status').then((r) => r.json()).then((s) => { aiStatus.ai = !!s.ai; render(); }).catch(() => { aiStatus.ai = false; render(); });

export async function ai(task, data) {
  let res;
  try {
    res = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ task, data }) });
  } catch {
    throw new Error('Could not reach the server. Check your connection and try again.');
  }
  const body = await res.json().catch(() => ({}));
  if (res.status === 503) aiStatus.ai = false;
  if (!res.ok) throw new Error(body.error || 'Something went wrong. Try again.');
  return body.result;
}

// Run a request once per key, tracking it in `busy` so screens can show progress.
export async function once(key, fn) {
  if (busy.get(key) === true) return;
  busy.set(key, true);
  render();
  try {
    await fn();
    busy.delete(key);
  } catch (e) {
    busy.set(key, e.message || 'Something went wrong. Try again.');
  }
  save();
  render();
}

export function ensureAnalysis(text, si, retry = false) {
  const sec = text.sections[si];
  const key = `analysis:${text.id}:${si}`;
  if (sec.analysis || (busy.has(key) && !retry)) return;
  once(key, async () => {
    const raw = await ai('analyze', { title: text.title, subject: text.subject, section: sec.name, sentences: sec.sentences.map((s) => s.text) });
    sec.analysis = normaliseAnalysis(sec, raw);
    sec.question = raw.question;
  });
}

export function ensureUnpack(text, si, i, retry = false) {
  const sec = text.sections[si];
  const sent = sec.sentences[i];
  const key = `unpack:${text.id}:${si}:${i}`;
  if (sent.unpack || (busy.has(key) && !retry)) return;
  once(key, async () => {
    const context = sec.sentences.slice(Math.max(0, i - 4), i).map((s) => s.text).join(' ');
    const u = await ai('unpack', { subject: text.subject, sentence: sent.text, context });
    // The parts must rebuild the sentence; otherwise show it whole.
    const flat = (s) => s.replace(/\s+/g, '');
    if (!u.parts.length || flat(u.parts.map((p) => p.text).join('')) !== flat(sent.text)) {
      u.parts = [{ text: sent.text, label: 'Core claim', hint: '' }];
      u.core = 0;
    }
    if (!(u.core >= 0 && u.core < u.parts.length)) u.core = 0;
    sent.unpack = u;
  });
}

export function ensureDetail(text, si, i, a, b, term, retry = false) {
  const sec = text.sections[si];
  const dk = detailKey(i, a, b, term);
  const key = `word:${text.id}:${si}:${dk}`;
  const lang = state.settings.language || '';
  const have = sec.details[dk];
  if ((have && (have.lang || '') === lang && !retry) || busy.get(key) === true || (busy.has(key) && !retry)) return;
  once(key, async () => {
    const d = await ai('word', { subject: text.subject, language: lang, sentence: sec.sentences[i].text, term });
    if (!(d.correct >= 0 && d.correct < d.options.length)) d.correct = 0;
    sec.details[dk] = { ...d, lang };
  });
}

// How many other texts contain this term.
export function otherTextsWith(term, textId) {
  return state.texts.filter((t) => t.id !== textId && t.sections.some((s) => s.sentences.some((x) => findTerm(x.text, term)))).length;
}
