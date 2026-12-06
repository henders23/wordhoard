// Turning raw text into paragraphs, sentences and study sections.
// Pure functions: no DOM, so they also run under `node --test`.

export const countWords = (s) => (String(s).match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;

const ABBREV = /(?:\b(?:e\.g|i\.e|et al|cf|vs|viz|etc|approx|ca|Fig|Figs|Eq|Eqs|No|Nos|Vol|pp|p|ch|Ch|sec|Sec|Dr|Prof|Mr|Mrs|Ms|St|Jr|Sr|ed|eds|trans)\.|\b[A-Z]\.)\s*$/;

export function splitSentences(paragraph) {
  const text = paragraph.replace(/\s+/g, ' ').trim();
  if (!text) return [];
  let raw;
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    raw = [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text)].map((x) => x.segment);
  } else {
    raw = text.match(/[^.!?]+(?:[.!?]+["”’)\]]*\s*|$)/g) || [text];
  }
  const out = [];
  for (const seg of raw) {
    const prev = out[out.length - 1];
    // Rejoin breaks made after an abbreviation, or before a lower-case continuation.
    if (prev !== undefined && (ABBREV.test(prev) || /^[\p{Ll}\d(,;]/u.test(seg) || countWords(prev) === 0)) {
      out[out.length - 1] = prev + seg;
    } else {
      out.push(seg);
    }
  }
  return out.map((s) => s.trim()).filter(Boolean);
}

// Raw text to paragraphs. Handles blank-line paragraphs, one-line-per-paragraph
// pastes, and hard-wrapped text.
export function toParagraphs(raw) {
  const text = String(raw).replace(/\r\n?/g, '\n').replace(/[ \t ]+/g, ' ').replace(/­/g, '');
  let blocks = text.split(/\n\s*\n+/).map((b) => b.trim()).filter(Boolean);
  const out = [];
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 1) { out.push(lines[0]); continue; }
    const avg = lines.reduce((n, l) => n + l.length, 0) / lines.length;
    if (avg > 130) { out.push(...lines); continue; } // each line is a paragraph
    // Hard-wrapped: join the lines, but keep heading-like lines apart.
    let cur = '';
    for (const line of lines) {
      if (headingName(line)) {
        if (cur) out.push(cur);
        out.push(line);
        cur = '';
      } else if (cur.endsWith('-') && /^[\p{Ll}]/u.test(line)) {
        cur = cur.slice(0, -1) + line;
      } else {
        cur = cur ? cur + ' ' + line : line;
      }
    }
    if (cur) out.push(cur);
  }
  return out;
}

const KNOWN = /^(abstract|summary|introduction|background|literature review|related work|theoretical framework|theory|methods?|methodology|materials and methods|data and methods|data|results?|findings|results and discussion|analysis|discussion|discussion and conclusions?|conclusions?|concluding remarks|implications|limitations|recommendations|references|bibliography|works cited|acknowledge?ments|appendix|appendices|notes|keywords)$/i;
const ENDS = /^(references|bibliography|works cited|acknowledge?ments|appendix|appendices|notes)$/i;

// Returns a clean heading name if the paragraph looks like a section heading.
export function headingName(par) {
  const line = par.trim();
  if (!line || line.length > 90 || countWords(line) > 10) return null;
  const md = line.match(/^#{1,6}\s+(.+?)\s*#*$/);
  if (md) return md[1];
  if (/[.!?,;:]$/.test(line)) return null;
  const numbered = line.match(/^(?:\d{1,2}(?:\.\d{1,2}){0,2}\.?|[IVX]{1,4}\.)\s+(\p{Lu}.*)$/u);
  if (numbered && countWords(numbered[1]) <= 9) return numbered[1];
  if (KNOWN.test(line)) return line[0].toUpperCase() + line.slice(1).toLowerCase();
  const letters = line.replace(/[^\p{L}]/gu, '');
  if (letters.length >= 4 && line === line.toUpperCase() && countWords(line) <= 8) {
    return line[0] + line.slice(1).toLowerCase();
  }
  return null;
}

const TARGET = 850; // words per study part
const LONG = 1150;

// Break very long paragraphs at sentence ends so a section can be divided.
function breakLong(paras) {
  const out = [];
  for (const sents of paras) {
    const words = sents.reduce((n, s) => n + countWords(s), 0);
    if (words <= 500) { out.push(sents); continue; }
    let cur = [];
    let n = 0;
    for (const s of sents) {
      cur.push(s);
      n += countWords(s);
      if (n >= 250) { out.push(cur); cur = []; n = 0; }
    }
    if (cur.length) out.push(cur);
  }
  return out;
}

function splitLong(name, paras) {
  const total = paras.flat().reduce((n, s) => n + countWords(s), 0);
  if (total <= LONG) return [{ name, paras }];
  paras = breakLong(paras);
  const count = Math.ceil(total / TARGET);
  const per = total / count;
  const parts = [];
  let cur = [];
  let n = 0;
  for (const p of paras) {
    cur.push(p);
    n += p.reduce((k, s) => k + countWords(s), 0);
    if (n >= per && parts.length < count - 1) { parts.push(cur); cur = []; n = 0; }
  }
  if (cur.length) parts.push(cur);
  return parts.map((ps, i) => ({ name: `${name} · part ${i + 1} of ${parts.length}`, paras: ps, part: [i + 1, parts.length] }));
}

// Raw text to study sections: [{ name, paras: [[sentence, ...], ...], words, part? }]
export function toSections(raw) {
  const groups = [];
  let cur = { name: null, paras: [] };
  let ended = false;
  for (const par of toParagraphs(raw)) {
    const h = headingName(par);
    if (h) {
      if (cur.paras.length) groups.push(cur);
      ended = ENDS.test(h);
      cur = { name: h, paras: [] };
    } else if (!ended) {
      const sents = splitSentences(par);
      if (sents.length) cur.paras.push(sents);
    }
  }
  if (cur.paras.length) groups.push(cur);

  const words = (g) => g.paras.flat().reduce((n, s) => n + countWords(s), 0);
  const titled = groups.some((g) => g.name);
  let kept = groups.filter((g) => words(g) >= 30);
  if (!kept.length) kept = groups;
  const sections = [];
  for (const g of kept) {
    const name = g.name || (titled ? 'Opening' : 'Full text');
    sections.push(...splitLong(name, g.paras));
  }
  return sections.map((s) => ({ ...s, words: words(s) }));
}

export function lengthTag(section) {
  if (section.part) return { tag: `Part ${section.part[0]} of ${section.part[1]}`, tone: 'gold' };
  if (section.words < 350) return { tag: 'Short', tone: 'grey' };
  return { tag: 'Good length', tone: 'green' };
}

// Words in a sentence with their character offsets: [{ a, b }]
export function wordSpans(sentence) {
  const out = [];
  for (const m of sentence.matchAll(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)) out.push({ a: m.index, b: m.index + m[0].length });
  return out;
}

// Find a phrase in a sentence at word boundaries, ignoring case. Returns [a, b] or null.
export function findTerm(sentence, term) {
  const hay = sentence.toLowerCase();
  const needle = term.toLowerCase().trim();
  if (!needle) return null;
  let from = 0;
  for (;;) {
    const i = hay.indexOf(needle, from);
    if (i < 0) return null;
    const before = i === 0 || !/[\p{L}\p{N}]/u.test(hay[i - 1]);
    const after = i + needle.length >= hay.length || !/[\p{L}\p{N}]/u.test(hay[i + needle.length]);
    if (before && after) return [i, i + needle.length];
    from = i + 1;
  }
}

export function shorten(sentence, max = 56) {
  if (sentence.length <= max) return sentence;
  const cut = sentence.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), 20)).replace(/[,;:]$/, '') + '…';
}

// Rebuild paragraphs from the positioned text items of one PDF page.
export function pdfItemsToText(items) {
  const lines = [];
  let cur = null;
  for (const it of items) {
    if (!it.str && !it.hasEOL) continue;
    const y = it.transform[5];
    const size = Math.abs(it.transform[3]) || it.height || 10;
    if (cur && Math.abs(cur.y - y) < size * 0.5) {
      const gap = it.transform[4] - cur.end;
      cur.text += (gap > size * 0.2 && !cur.text.endsWith(' ') ? ' ' : '') + it.str;
      cur.end = it.transform[4] + it.width;
    } else {
      if (cur) lines.push(cur);
      cur = { y, size, x: it.transform[4], text: it.str, end: it.transform[4] + it.width };
    }
  }
  if (cur) lines.push(cur);
  let out = '';
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const text = line.text.trim();
    if (!text) continue;
    const prev = lines[i - 1];
    if (prev && out) {
      const gap = prev.y - line.y;
      const newPara = gap > Math.max(prev.size, line.size) * 1.9 || gap < 0 || Math.abs(prev.size - line.size) > 1 || line.x - prev.x > line.size * 0.9;
      out += newPara ? '\n\n' : '\n';
    }
    out += text;
  }
  return out;
}
