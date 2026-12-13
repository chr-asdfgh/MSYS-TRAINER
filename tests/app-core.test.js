'use strict';
// Non-DOM app modules: Markdown renderer, progress store, content index, helpers.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const md = require('../src/markdown.js');
const { createStore } = require('../src/store.js');
const { buildIndex } = require('../src/content.js');
const ui = require('../src/ui.js');

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

test('markdown: headings, bold, inline code, [ny] badge, escaping', () => {
  const html = md.renderMarkdown('# Titel\n\nTekst med **fed** og `TCNT0 = 6;` <b>x</b> **[ny]**');
  assert.match(html, /<h1>Titel<\/h1>/);
  assert.match(html, /<strong>fed<\/strong>/);
  assert.match(html, /<code>TCNT0 = 6;<\/code>/);
  assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.match(html, /class="badge ny"/);
});

test('markdown: code blocks keep indentation and labels exactly', () => {
  const src = '```\nLDI R16,50\nAGAIN: NOP      ; 1\n       DEC R16  ; 1\n```';
  const html = md.renderMarkdown(src);
  assert.ok(html.includes('AGAIN: NOP      ; 1\n       DEC R16  ; 1'));
  assert.ok(html.startsWith('<pre class="code"><code>'));
});

test('markdown: binary literals are grouped visually but text is unchanged', () => {
  const html = md.codeHtml('TCCR0A = 0b01000010;');
  assert.ok(html.includes('0b<span class="nib">0100</span><span class="nib">0010</span>'));
  assert.strictEqual(html.replace(/<[^>]+>/g, ''), 'TCCR0A = 0b01000010;');
});

test('markdown: tables with and without header separator', () => {
  assert.match(md.renderMarkdown('| a | b |\n|---|---|\n| 1 | 2 |'), /<thead><tr><th>a<\/th><th>b<\/th><\/tr><\/thead><tbody><tr><td>1<\/td>/);
  const noHead = md.renderMarkdown('| 00 | AREF |\n| 01 | **AVCC** |');
  assert.ok(!noHead.includes('<thead>'));
  assert.match(noHead, /<td><strong>AVCC<\/strong><\/td>/);
});

test('markdown: a table whose header is "Bit | 7 | … | 0" is a bit table (class bittable)', () => {
  const html = md.renderMarkdown('| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |\n|---|---|---|---|---|---|---|---|---|\n| UCSRnC | UMSELn1 | UMSELn0 | UPMn1 | UPMn0 | USBSn | UCSZn1 | UCSZn0 | UCPOLn |');
  assert.match(html, /^<table class="bittable">/);
  assert.match(html, /<td>UCSZn1<\/td>/);
  assert.match(md.renderMarkdown('| Bit | 7 | 0 |\n|---|---|---|\n| R | a | b |\n| Efter reset | 0 | 1 |'), /<tr class="reset"><td>Efter reset/);
  assert.ok(!md.renderMarkdown('| a | b |\n|---|---|\n| 1 | 2 |').includes('bittable'));
});

test('markdown: escaped pipe \\| in a table cell is a literal | (L10 §6 OR row)', () => {
  const html = md.renderMarkdown('| Op | Navn | Eksempel |\n|---|---|---|\n| `\\|` | OR | `0b1110 \\| 0b0001 = 0b1111` |');
  assert.equal((html.match(/<td>/g) || []).length, 3);
  assert.match(html, /<td><code>\|<\/code><\/td><td>OR<\/td>/);
  assert.match(html, /<code>0b1110 \| 0b0001 = 0b1111<\/code>/);
  assert.ok(!html.includes('\\|'));
});

test('markdown: italic only for *word*, not for C pointers or multiplication', () => {
  assert.strictEqual(md.renderInline('tæller *og* ned'), 'tæller <em>og</em> ned');
  assert.strictEqual(md.renderInline('Hvad er *p?'), 'Hvad er *p?');
  assert.strictEqual(md.renderInline('10 * y udregnes'), '10 * y udregnes');
  assert.strictEqual(md.renderInline('*p dereferencerer første element.'), '*p dereferencerer første element.');
});

test('markdown: blockquote and lists', () => {
  const html = md.renderMarkdown('> ⚠ Pas på\n\n- en\n- to\n\n1. a\n2. b');
  assert.match(html, /<blockquote><p>⚠ Pas på<\/p><\/blockquote>/);
  assert.match(html, /<ul><li>en<\/li><li>to<\/li><\/ul>/);
  assert.match(html, /<ol><li>a<\/li><li>b<\/li><\/ol>/);
});

test('markdown: every notes file renders without throwing', () => {
  const dir = path.join(__dirname, '..', 'content', 'notes');
  for (const f of fs.readdirSync(dir)) {
    const html = md.renderMarkdown(fs.readFileSync(path.join(dir, f), 'utf8'));
    assert.ok(html.length > 100, f);
    assert.ok(!html.includes('```'), `${f}: unclosed code fence`);
  }
});

test('store: wrong answer adds to mistakes, later correct answer removes it', () => {
  const s = createStore(memoryStorage());
  const q = { id: 'L13-05', lesson: 'L13' };
  s.recordAnswer(q, false, 1000);
  assert.deepStrictEqual(s.mistakeIds(), ['L13-05']);
  s.recordAnswer(q, true, 2000);
  assert.deepStrictEqual(s.mistakeIds(), []);
  assert.deepStrictEqual(s.state.answers['L13-05'], { attempts: 2, correct: 1, wrong: 1, last: true, at: 2000 });
  assert.strictEqual(s.state.lessonLast.L13, 2000);
});

test('store: lesson progress counts latest answers', () => {
  const s = createStore(memoryStorage());
  const qs = [{ id: 'a', lesson: 'X' }, { id: 'b', lesson: 'X' }, { id: 'c', lesson: 'X' }, { id: 'd', lesson: 'X' }];
  s.recordAnswer(qs[0], true, 5);
  s.recordAnswer(qs[1], false, 6);
  const p = s.lessonProgress('X', qs);
  assert.deepStrictEqual(p, { answered: 2, right: 1, total: 4, pct: 25, last: 6 });
});

test('store: persists, exports and imports; rejects foreign files', () => {
  const storage = memoryStorage();
  const s = createStore(storage);
  s.recordAnswer({ id: 'L02-01', lesson: 'L02' }, false, 1);
  s.set('theme', 'dark');
  const again = createStore(storage);
  assert.strictEqual(again.get('theme'), 'dark');
  assert.ok(again.state.mistakes['L02-01']);

  const exported = s.exportJson();
  const other = createStore(memoryStorage());
  other.importJson(exported);
  assert.ok(other.state.mistakes['L02-01']);
  // exam attempts (with the chosen answers) survive export → import
  const exam = { set: 'gen3', mode: 'slut', seed: 7, at: 1, score: 10, max: 213, seconds: 60, answers: { 'g3-kanal': 2 } };
  other.set('examResults', [exam]);
  const third = createStore(null);
  third.importJson(other.exportJson());
  assert.deepStrictEqual(third.get('examResults'), [exam]);
  assert.throws(() => other.importJson('{"foo":1}'), /MSYS Trainer/);
  assert.throws(() => other.importJson('not json'), /JSON/);
});

test('content index: 16 lessons, 249 questions, ASM/REF titles, notes headings', () => {
  const data = (() => {
    const window = {};
    new Function('window', fs.readFileSync(path.join(__dirname, '..', 'content', 'content.bundle.js'), 'utf8'))(window);
    return window.MSYS_CONTENT;
  })();
  const idx = buildIndex(data);
  assert.strictEqual(idx.lessons.length, 16);
  assert.strictEqual(Object.keys(idx.questionById).length, 249);
  assert.strictEqual(idx.lessonById.REF.title, 'Reference: timere og ekstra noter');
  assert.strictEqual(idx.lessonById.ASM.title, 'Assembly ↔ C og timere fra kode');
  assert.strictEqual(idx.lessonById.L13.shortTitle, 'Timere i Normal Mode (ATmega2560)');
  assert.strictEqual(idx.lessonById['L05-06'].shortTitle, 'Assembly, statusregister og delays');
});

test('shuffle keeps all elements', () => {
  const a = ['A', 'B', 'C', 'D'];
  assert.deepStrictEqual(ui.shuffle(a).sort(), a);
});

test('looksLikeCode: C/asm options are monospace, prose is not', () => {
  assert.ok(ui.looksLikeCode('PORTB |= (1<<3);'));
  assert.ok(ui.looksLikeCode('0b00001011'));
  assert.ok(ui.looksLikeCode('LDI R16,0b00000001 / OUT TIFR1,R16'));
  assert.ok(!ui.looksLikeCode('Næste delay slutter med det samme'));
  assert.ok(!ui.looksLikeCode('Ca. 4,2 sekunder'));
});

test('markdown: bold around inline code (L13 §8 "**`|=` på TIFR**")', () => {
  assert.strictEqual(md.renderInline('**`|=` på TIFR** (se afsnit 4)'), '<strong><code>|=</code> på TIFR</strong> (se afsnit 4)');
  assert.strictEqual(md.renderInline('`a * b` og *c*'), '<code>a * b</code> og <em>c</em>');
});

test('markdown: no literal ** left in any rendered note', () => {
  const dir = path.join(__dirname, '..', 'content', 'notes');
  for (const f of fs.readdirSync(dir)) {
    const html = md.renderMarkdown(fs.readFileSync(path.join(dir, f), 'utf8')).replace(/<code>[\s\S]*?<\/code>/g, '');
    assert.ok(!html.includes('**'), `${f} has unrendered **`);
  }
});

test('store: training stats and replayable training mistakes', () => {
  const s = createStore(memoryStorage());
  s.recordTraining('asm3', 123, false, 10);
  s.recordTraining('asm3', 456, true, 11);
  assert.deepStrictEqual(s.state.training.asm3, { attempts: 2, correct: 1, at: 11 });
  assert.deepStrictEqual(s.trainingMistakes(), [{ kind: 'asm3', seed: 123, at: 10 }]);
  s.recordTraining('asm3', 123, true, 12);
  assert.deepStrictEqual(s.trainingMistakes(), []);
});
