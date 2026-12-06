// Add a text (new upload or paste), and choose a section of a text already in the library.
import { esc, act, ui, go, render, shell } from '../core.js';
import { state, getText, addText, removeText, save } from '../store.js';
import { toSections, lengthTag, pdfItemsToText } from '../text.js';

async function readPdf(file) {
  const pdfjs = await import('/vendor/pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    pages.push(pdfItemsToText((await page.getTextContent()).items));
  }
  return { text: pages.join('\n\n'), info: `${doc.numPages} ${doc.numPages === 1 ? 'page' : 'pages'}` };
}

async function readFile(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf') || file.type === 'application/pdf') return readPdf(file);
  if (/\.(txt|md|markdown|text)$/.test(name) || file.type.startsWith('text/')) return { text: await file.text(), info: 'text file' };
  throw new Error('That file type is not supported yet. Use a PDF or a text file, or paste the text.');
}

function useText(raw, fileName, info) {
  const sections = toSections(raw);
  if (!sections.length) throw new Error('No readable text was found. If this is a scanned PDF, paste the text instead.');
  ui.sections = sections;
  ui.fileName = fileName;
  ui.info = `${info} · ${sections.reduce((n, s) => n + s.words, 0).toLocaleString()} words`;
  ui.picked = Math.max(0, sections.findIndex((s) => s.words >= 350));
  ui.error = '';
  if (!ui.title && fileName) ui.title = fileName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

export async function handleFile(file) {
  ui.loading = true; ui.error = ''; render();
  try {
    const { text, info } = await readFile(file);
    useText(text, file.name, info);
    ui.paste = false;
  } catch (e) {
    ui.error = e.message || 'That file could not be read.';
  }
  ui.loading = false; render();
}

const excerpt = (sec) => {
  const words = sec.paras.flat().join(' ').split(' ');
  return words.slice(0, 34).join(' ') + (words.length > 34 ? '…' : '');
};

function sectionList(sections, picked) {
  return `<div role="radiogroup" aria-label="Section to study" class="col g8">${sections.map((s, i) => {
    const t = lengthTag(s);
    return `<label class="secrow${i === picked ? ' on' : ''}"><input type="radio" name="section"${i === picked ? ' checked' : ''}${act('pickSection', { i })}><span class="grow f15 sb">${esc(s.name)}</span><span class="small muted">${s.words.toLocaleString()} words</span><span class="tag ${t.tone}">${t.tag}</span></label>`;
  }).join('')}</div>`;
}

function preview(sec, button) {
  if (!sec) {
    return `<section class="card col g12" style="padding:24px"><p class="eyebrow">Preview</p><p class="f15 muted">Upload a file or paste a text, and its sections will be listed here.</p></section>`;
  }
  const t = lengthTag(sec);
  return `<section class="card col g16" style="padding:24px">
<div class="col g6"><p class="eyebrow">Preview</p><h2 class="serif" style="font-size:24px;font-weight:600;line-height:1.2">${esc(sec.name)}</h2><span class="body muted">${sec.words.toLocaleString()} words · ${t.tag.toLowerCase()}</span></div>
<p class="serif" style="font-size:18px;line-height:1.6">${esc(excerpt(sec))}</p>
<div class="col g8" style="padding-top:16px;border-top:1px solid var(--line)"><h3 class="body b">What happens next</h3><ol class="body col g6" style="padding-left:20px"><li>Read the section for meaning first.</li><li>Mark any sentence you had to read twice.</li><li>Work on those sentences and save the words that made them hard.</li></ol></div>
${button}
</section>`;
}

const notice = `<section class="notice col g10"><h2 class="f15 b">Your text and your data</h2><ul class="body col g6" style="padding-left:20px"><li>Your texts, marks and saved words are kept in this browser, on this device.</li><li>Only the section you open is sent for analysis, and only the sentences and words you work on after that.</li><li>Analysis is done by an AI model. Its suggestions can be wrong.</li></ul></section>`;

function viewNew() {
  const sections = ui.sections;
  const step1 = ui.paste
    ? `<div class="col g8"><label class="lab" for="paste">Paste your text</label><textarea id="paste" class="field" rows="9" data-bind="pasteText" placeholder="Paste an article, a chapter, or one section of it">${esc(ui.pasteText || '')}</textarea><div class="row g8"><button type="button" class="btn dark"${act('usePaste')}>Use this text</button><button type="button" class="linkbtn"${act('togglePaste')}>Upload a file instead</button></div></div>`
    : `<div class="drop" id="drop"><svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#151A2D" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/><path d="M10 12h5"/><path d="M10 16h5"/></svg>
<div class="col g4" style="flex:1 1 160px;min-width:0"><span class="body sb" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${ui.loading ? 'Reading the file…' : esc(ui.fileName || 'Drop a PDF or text file here')}</span><span class="small muted">${ui.loading ? '' : esc(ui.fileName ? ui.info : 'or choose one from your device')}</span></div>
<label class="btn soft" for="file" tabindex="0" role="button">${ui.fileName ? 'Replace' : 'Choose a file'}</label><input id="file" type="file" accept=".pdf,.txt,.md,.markdown,application/pdf,text/plain" hidden></div>
<button type="button" class="linkbtn" style="align-self:flex-start"${act('togglePaste')}>Paste text instead</button>`;

  const step2 = sections ? `<section class="card col g14">
<h2 style="font-size:16px" class="b">2 · Subject and section</h2>
<div class="col g6"><label class="lab" for="title">Title</label><input id="title" class="field" data-bind="title" value="${esc(ui.title || '')}" placeholder="What the text is called"></div>
<div class="col g6"><label class="lab" for="subject">Your subject</label><input id="subject" class="field" data-bind="subject" list="subjects" value="${esc(ui.subject ?? state.texts.find((t) => !t.sample)?.subject ?? '')}" placeholder="For example: Urban Planning · Housing Policy"><datalist id="subjects">${[...new Set(state.texts.filter((t) => !t.sample).map((t) => t.subject).filter(Boolean))].map((s) => `<option value="${esc(s)}">`).join('')}</datalist><p class="small muted">Used to find the key terms of your field in this text.</p></div>
<div class="col g6"><h3 class="body sb">Section to study</h3><p class="small muted">About 600 to 1,000 words works best: a short section gets closer reading. Longer sections are divided into parts. You can open the next one afterwards.</p></div>
${sectionList(sections, ui.picked)}
</section>` : '';

  return shell('', `<header class="col g6"><h1 class="big">Add a text</h1><p class="f15 muted">Bring something you have to read anyway: an article, a chapter, a set reading.</p></header>
<div class="split">
<div class="half col g16"><section class="card col g12"><h2 style="font-size:16px" class="b">1 · Upload or paste</h2>${step1}${ui.error ? `<p class="error" role="alert">${esc(ui.error)}</p>` : ''}</section>${step2}</div>
<div class="half col g16">${preview(sections && sections[ui.picked], `<button type="button" class="btn dark xl block"${act('create')}>Open this section</button>`)}${notice}</div>
</div>`);
}

function viewExisting(text) {
  const picked = ui.picked ?? text.current;
  const sections = text.sections.map((s) => ({ name: s.name, words: s.words, part: /· part (\d+) of (\d+)$/.exec(s.name)?.slice(1).map(Number), paras: s.paras.map((p) => p.map((i) => s.sentences[i].text)) }));
  return shell('', `<header class="pagehead"><div class="col g6"><h1>${esc(text.title)}</h1><span class="body muted">${esc(text.subject || 'No subject set')} · choose a section</span></div><a class="linkbtn" href="#/text/${text.id}">Back to the text</a></header>
<div class="split">
<div class="half col g16"><section class="card col g14"><h2 style="font-size:16px" class="b">Section to study</h2>${sectionList(sections, picked)}</section>
<button type="button" class="linkbtn" style="align-self:flex-start"${act('removeText', { id: text.id })}>Remove this text from your library</button></div>
<div class="half col g16">${preview(sections[picked], `<button type="button" class="btn dark xl block"${act('openSection', { id: text.id, i: picked })}>Open this section</button>`)}</div>
</div>`);
}

export function view(route) {
  if (route.path[0] === 'text') {
    const text = getText(route.path[1]);
    return text ? viewExisting(text) : null;
  }
  return viewNew();
}

export const actions = {
  togglePaste() { ui.paste = !ui.paste; ui.error = ''; render(); },
  usePaste() {
    try {
      if (!(ui.pasteText || '').trim()) throw new Error('Paste some text first.');
      useText(ui.pasteText, '', 'Pasted text');
      ui.fileName = 'Pasted text';
    } catch (e) { ui.error = e.message; }
    render();
  },
  pickSection({ i }) { ui.picked = i; render(); },
  create() {
    if (!ui.sections) return;
    const text = addText({ title: ui.title || 'Untitled text', subject: ui.subject ?? state.texts.find((t) => !t.sample)?.subject ?? '', sections: ui.sections, current: ui.picked });
    go(`#/text/${text.id}`);
  },
  openSection({ id, i }) {
    const text = getText(id);
    text.current = i; save();
    go(`#/text/${id}`);
  },
  removeText({ id }) {
    if (!confirm('Remove this text, with the sentences you marked and the words you saved from it?')) return;
    removeText(id);
    go('#/');
  },
};
