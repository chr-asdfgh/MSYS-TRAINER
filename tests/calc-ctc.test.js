'use strict';
// CTC. Expected values: notes/L14-timer-ctc-mode.md §2–§3, L14-F1, ASM-F2.
const test = require('node:test');
const assert = require('node:assert');
const { ctcFromOcr, ctcOcrFromFrequency } = require('../src/calc/ctc.js');

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

test('16 MHz/(64·250) = 1000 Hz match frequency, pin toggles at 500 Hz', () => {
  const r = ctcFromOcr({ fcpu: 16e6, N: 64, ocr: 249, bits: 8 });
  near(r.values.fMatch, 1000);
  near(r.values.tMatch, 0.001);
  near(r.values.fPin, 500);
});

test('Timer1 mode 4, N=8, OCR1A=249 → pin 4 kHz (L14 example)', () => {
  near(ctcFromOcr({ fcpu: 16e6, N: 8, ocr: 249, bits: 16 }).values.fPin, 4000);
});

test('ASM-F2: N=256, OCR1A=62499 → 1 Hz match', () => {
  near(ctcFromOcr({ fcpu: 16e6, N: 256, ocr: 62499, bits: 16 }).values.fMatch, 1);
});

test('1 kHz square wave on OC0A, N=64 → OCR0A = 124, not 125 (L14 §2, L14-F1)', () => {
  const r = ctcOcrFromFrequency({ fcpu: 16e6, N: 64, f: 1000, bits: 8, target: 'pin' });
  near(r.values.ocrExact, 124);
  assert.strictEqual(r.values.ocr, 124);
  near(r.values.actualF, 1000);
  assert.deepStrictEqual(r.warnings, []);
});

test('1 ms tick (1 kHz match), N=64 → OCR = 249', () => {
  const r = ctcOcrFromFrequency({ fcpu: 16e6, N: 64, f: 1000, bits: 8, target: 'match' });
  assert.strictEqual(r.values.ocr, 249);
});

test('OCR > 255 on an 8-bit timer warns', () => {
  const r = ctcOcrFromFrequency({ fcpu: 16e6, N: 8, f: 1000, bits: 8, target: 'pin' });
  assert.strictEqual(r.values.ocr, 999);
  assert.ok(r.warnings.some((w) => /255/.test(w)));
});

test('OCR > 65535 on a 16-bit timer warns', () => {
  const r = ctcOcrFromFrequency({ fcpu: 16e6, N: 1, f: 100, bits: 16, target: 'pin' });
  assert.ok(r.values.ocr > 65535);
  assert.ok(r.warnings.some((w) => /65535/.test(w)));
});

test('ctcFromOcr warns when OCR is out of range', () => {
  assert.ok(ctcFromOcr({ fcpu: 16e6, N: 64, ocr: 300, bits: 8 }).warnings.length > 0);
});

test('suggests the smallest prescaler where OCR fits', () => {
  const r = ctcOcrFromFrequency({ fcpu: 16e6, N: 1, f: 1000, bits: 8, target: 'pin' });
  assert.strictEqual(r.values.smallestN, 64);
  const t2 = ctcOcrFromFrequency({ fcpu: 16e6, N: 1, f: 1000, bits: 8, target: 'pin', prescalers: [1, 8, 32, 64, 128, 256, 1024] });
  assert.strictEqual(t2.values.smallestN, 32); // 16e6/(2·32·1000) − 1 = 249
  const t1 = ctcOcrFromFrequency({ fcpu: 16e6, N: 1, f: 1000, bits: 16, target: 'pin' });
  assert.strictEqual(t1.values.smallestN, 1); // 7999 fits in 16 bit
});

test('rounding shows actual frequency and error', () => {
  // 16e6/(2·64·3000) − 1 = 40,67 → 41 → 16e6/(2·64·42) = 2976,19 Hz
  const r = ctcOcrFromFrequency({ fcpu: 16e6, N: 64, f: 3000, bits: 8, target: 'pin' });
  assert.strictEqual(r.values.ocr, 41);
  near(r.values.actualF, 16e6 / (2 * 64 * 42));
  near(r.values.errorPct, (16e6 / (2 * 64 * 42) / 3000 - 1) * 100);
});

test('steps mention the −1 and the factor 2', () => {
  const r = ctcOcrFromFrequency({ fcpu: 16e6, N: 64, f: 1000, bits: 8, target: 'pin' });
  const text = r.steps.join('\n');
  assert.match(text, /2 · 64/);
  assert.match(text, /125 − 1 = 124/);
});
