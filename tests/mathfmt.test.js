'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const M = require('../src/mathfmt.js');

test('fractions, subscripts and superscripts', () => {
  const f = M.expression('f_cpu / (N · 2 · (TOP+1))');
  assert.ok(f.startsWith('<math'));
  assert.match(f, /<mfrac><mrow><msub><mi>f<\/mi><mi mathvariant="normal">cpu<\/mi><\/msub><\/mrow><mrow>/);
  assert.ok(!/<mfrac><mrow>[^]*<\/mrow><mrow><mrow><mo>\(<\/mo>/.test(f), 'outer parentheses of the denominator are dropped');
  assert.match(M.expression('V_ref / 2^n'), /<msup><mrow><mn>2<\/mn><\/mrow><mrow><mi>n<\/mi><\/mrow><\/msup>/);
  assert.match(M.expression('f_cpu / (N * 2 * TOP)'), /<mo>·<\/mo>/, '* becomes ·');
});

test('left-associative like Word: T · f_cpu / N has T · f_cpu on top', () => {
  const tree = M.parse('T · f_cpu / N');
  assert.strictEqual(tree.t, 'frac');
  assert.strictEqual(tree.a.t, 'bin');
  const t2 = M.parse('(256 − 6) · 64 / 16 000 000 Hz');
  assert.strictEqual(t2.t, 'frac');
  assert.deepStrictEqual(t2.b, { t: 'num', v: '16 000 000', unit: 'Hz' });
});

test('numbers keep Danish decimals, digit groups and units', () => {
  assert.deepStrictEqual(M.tokenize('16 000 000 Hz'), [{ t: 'num', v: '16 000 000', unit: 'Hz' }]);
  assert.deepStrictEqual(M.tokenize('1,024 ms'), [{ t: 'num', v: '1,024', unit: 'ms' }]);
  assert.deepStrictEqual(M.tokenize('0b1101 1001'), [{ t: 'num', v: '0b1101 1001' }]);
  assert.strictEqual(M.parse('afrundet 16'), null, 'prose is not a formula');
});

test('calculator steps: label stays text, the formula becomes math, comment stays text', () => {
  const h = M.step('Tid pr. trin: T_tick = N / f_cpu = 64 / 16 000 000 Hz = 4 µs');
  assert.match(h, /^<span class="step-label">Tid pr. trin:<\/span> <math/);
  assert.match(h, /<mfrac>/);
  const c = M.step('Ben-frekvens (toggle): OCR = f_cpu / (2 · N · f) − 1  (2 fordi én periode kræver to toggles)');
  assert.match(c, /<span class="step-comment">\(2 fordi én periode kræver to toggles\)<\/span>$/);
  const arrow = M.step('Mindste prescaler hvor OCR passer i 8 bit (0–255): N = 64 → OCR = 124');
  assert.match(arrow, /step-arrow/);
});

test('prose, code-like and column-aligned lines are not turned into math', () => {
  assert.ok(!M.step('Branch: 2 cyklusser når hoppet tages, 1 sidste gang (hoppet tages ikke).').includes('<math'));
  assert.ok(M.step('  0011 0101   (53, signed 53)').startsWith('<code class="step-code">'));
  assert.ok(M.step('LSL  R16: 0100 1100 (0x4C), C = 0   ← skift').startsWith('<code class="step-code">'));
  assert.strictEqual(M.equation('while ((UCSR0A & 0b10000000) == 0) {}'), null);
});

test('plain text gets sub/superscripts: 2^7 and f_cpu', () => {
  assert.strictEqual(M.prettyText('2^7, f_cpu'), '2<sup>7</sup>, f<sub>cpu</sub>');
  assert.strictEqual(M.prettyText('TIMER1_COMPA_vect'), 'TIMER1_COMPA_vect', 'register/vector names untouched');
});

test('formula blocks in the notes become math; code blocks do not', () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'content', 'notes', f), 'utf8');
  const blocks = (f) => [...read(f).matchAll(/```[a-z]*\n([\s\S]*?)```/g)].map((m) => m[1]);
  const l13 = blocks('L13-timer-normal-mode.md');
  assert.ok(M.formulaBlock(l13.find((b) => b.startsWith('T_timer'))), 'L13 delay formula');
  assert.ok(M.formulaBlock(l13.find((b) => b.startsWith('antal_trin'))), 'L13 reverse formula');
  assert.strictEqual(M.formulaBlock(l13.find((b) => b.includes('void T1Delay'))), null, 'C code stays code');
  const l14 = blocks('L14-timer-ctc-mode.md');
  assert.strictEqual(M.formulaBlock(l14[0]), null, 'TCNT diagram stays code');
  assert.ok(M.formulaBlock(blocks('L17-18-seriel-kommunikation.md').find((b) => b.startsWith('UBRR'))), 'two formulas on one line');
  assert.ok(M.formulaBlock(blocks('L19-adc.md')[0]), 'ADC resolution');
  for (const f of fs.readdirSync(path.join(__dirname, '..', 'content', 'notes'))) {
    for (const b of blocks(f)) {
      if (/[;{}]|^\s*(LDI|SER|CLR|DEC|IN|OUT|PUSH|POP|SBI|CBI|ADD|LDS|STS)\b/m.test(b)) assert.strictEqual(M.formulaBlock(b), null, `${f}: code block kept as code`);
    }
  }
});

test('a remark after 3 spaces is a comment, not column alignment', () => {
  const h = M.step('Ben-frekvens (toggle): OCR = f_cpu / (2 · N · f) − 1   (2 fordi én periode kræver to toggles)');
  assert.match(h, /<mfrac>/);
  assert.match(h, /step-comment/);
  assert.ok(M.step('LDI R16,0xFF     1').startsWith('<code class="step-code">'));
});
