import test from 'node:test';
import assert from 'node:assert/strict';
import { splitSentences, toSections, headingName, findTerm, wordSpans, countWords, toParagraphs } from '../public/js/text.js';

test('splits sentences but not at abbreviations', () => {
  const s = splitSentences('Heat is rising (Smith et al. 2020). Green roofs may help, e.g. in dense areas. See Fig. 2 for details.');
  assert.equal(s.length, 3);
  assert.match(s[0], /2020\)\.$/);
});

test('recognises headings', () => {
  assert.equal(headingName('2. Methods'), 'Methods');
  assert.equal(headingName('## Discussion'), 'Discussion');
  assert.equal(headingName('INTRODUCTION'), 'Introduction');
  assert.equal(headingName('conclusion'), 'Conclusion');
  assert.equal(headingName('Green roofs cool cities.'), null);
  assert.equal(headingName('A short line that is not a heading'), null);
});

test('builds sections and drops references', () => {
  const body = (n) => Array.from({ length: n }, (_, i) => `Sentence number ${i} talks about roofs and heat in cities.`).join(' ');
  const raw = `Introduction\n\n${body(10)}\n\n${body(10)}\n\nMethods\n\n${body(12)}\n\nReferences\n\nSmith, J. 2020. A paper about some roofs and some more words to pass the minimum length for sure, with many more words added here.`;
  const secs = toSections(raw);
  assert.deepEqual(secs.map((s) => s.name), ['Introduction', 'Methods']);
  assert.equal(secs[0].paras.length, 2);
  assert.equal(secs[0].paras[0].length, 10);
});

test('divides long sections into parts', () => {
  const para = Array.from({ length: 20 }, (_, i) => `Sentence number ${i} talks about roofs and heat in cities.`).join(' ');
  const raw = Array.from({ length: 12 }, () => para).join('\n\n');
  const secs = toSections(raw);
  assert.ok(secs.length >= 2);
  assert.match(secs[0].name, /^Full text · part 1 of \d$/);
  assert.equal(secs.reduce((n, s) => n + s.words, 0), countWords(raw));
  assert.ok(secs.every((s) => s.words <= 1150));
});

test('joins hard-wrapped lines', () => {
  const p = toParagraphs('Cities are warming faster than\nthe regions around them. This pa-\nper asks why.\n\nSecond paragraph.');
  assert.deepEqual(p, ['Cities are warming faster than the regions around them. This paper asks why.', 'Second paragraph.']);
});

test('finds terms at word boundaries', () => {
  const s = 'Maybe green roofs may mitigate heat.';
  assert.deepEqual(findTerm(s, 'may'), [18, 21]);
  assert.equal(findTerm(s, 'roof'), null);
  assert.equal(wordSpans(s).length, 6);
});
