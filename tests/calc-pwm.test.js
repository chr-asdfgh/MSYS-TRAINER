'use strict';
// PWM. Expected values: notes/L15-timer-pwm-mode.md §2, §5 and L15-F1. Slide formulas are used.
const test = require('node:test');
const assert = require('node:assert');
const { pwm, ocrForDuty } = require('../src/calc/pwm.js');

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

test('Fast PWM 8 bit: 16 MHz/(64·256) = 976,5625 Hz', () => {
  near(pwm({ fcpu: 16e6, N: 64, top: 255, kind: 'fast' }).values.f, 976.5625);
});

test('Fast PWM: 1 MHz/256 = 3,906 kHz (SPEC §4)', () => {
  near(pwm({ fcpu: 1e6, N: 1, top: 255, kind: 'fast' }).values.f, 3906.25);
});

test('Phase Correct 10 bit, 3,6864 MHz, N=256 → 7,03 Hz (slide 392)', () => {
  const r = pwm({ fcpu: 3686400, N: 256, top: 1023, kind: 'phase' });
  near(r.values.f, 7.03125);
  near(r.values.fDatasheet, 3686400 / (256 * 2 * 1023));
  assert.ok(r.notes.some((n) => /N·2·TOP/.test(n)), 'datasheet note shown');
});

test('duty non-inverting = OCR/TOP: 64/255 ≈ 25 % (L15 §5)', () => {
  const r = pwm({ fcpu: 16e6, N: 64, top: 255, ocr: 64, kind: 'fast', inverting: false });
  near(r.values.duty, 64 / 255);
  near(r.values.vAvg, (64 / 255) * 5);
});

test('duty inverting = 1 − OCR/TOP ≈ 75 %', () => {
  near(pwm({ fcpu: 16e6, N: 64, top: 255, ocr: 64, kind: 'fast', inverting: true }).values.duty, 1 - 64 / 255);
});

test('slide 391: phase correct 10 bit, inverting, OCR1A = 512 → ≈ 50 %', () => {
  const r = pwm({ fcpu: 16e6, N: 1, top: 1023, ocr: 512, kind: 'phase', inverting: true });
  near(r.values.duty, 1 - 512 / 1023);
  near(r.values.f, 16e6 / (2 * 1024));
});

test('OCR > TOP gives 100 % / 0 % duty with a warning, not an error', () => {
  const r = pwm({ fcpu: 16e6, N: 64, top: 255, ocr: 300, kind: 'fast' });
  assert.ok(r.ok);
  near(r.values.duty, 1);
  assert.ok(r.warnings.length > 0);
});

test('TOP above the 16-bit range warns', () => {
  assert.ok(pwm({ fcpu: 16e6, N: 64, top: 70000, kind: 'fast' }).warnings.some((w) => /65535/.test(w)));
});

test('ocrForDuty: 25 % of 255 → 64 (L15-F1), 50 % inverting of 1023 → 512', () => {
  assert.strictEqual(ocrForDuty({ top: 255, duty: 0.25, inverting: false }).values.ocr, 64);
  assert.strictEqual(ocrForDuty({ top: 1023, duty: 0.5, inverting: true }).values.ocr, 512);
});

test('fast datasheet duty (OCR+1)/(TOP+1) is shown as a note value', () => {
  const r = pwm({ fcpu: 16e6, N: 64, top: 255, ocr: 64, kind: 'fast' });
  near(r.values.dutyDatasheet, 65 / 256);
});
