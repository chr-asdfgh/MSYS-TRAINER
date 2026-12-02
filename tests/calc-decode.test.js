'use strict';
// "Læs timerkode" (SPEC §8): TCCRnA/B + OCRn/TCNTn/ICRn + f_cpu → mode, prescaler, COM and results.
// Expected values: code examples in notes L13–L15, slide quiz 391, ASM-F2.
const test = require('node:test');
const assert = require('node:assert');
const { decodeTimer } = require('../src/calc/decode.js');

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

test('slide 391: Timer1 0b11000011 / 0b00000001 → mode 3, Phase Correct 10 bit, TOP 1023, inverting', () => {
  const r = decodeTimer({ timer: 1, tccrA: '0b11000011', tccrB: '0b00000001', ocrA: '512', fcpu: 16e6 });
  assert.ok(r.ok, r.error);
  assert.strictEqual(r.values.wgm, 3);
  assert.strictEqual(r.values.kind, 'phase');
  assert.strictEqual(r.values.top, 1023);
  assert.strictEqual(r.values.N, 1);
  assert.strictEqual(r.values.channels.A.com, 3);
  assert.strictEqual(r.values.channels.A.inverting, true);
  near(r.values.channels.A.duty, 1 - 512 / 1023);
  near(r.values.f, 16e6 / (2 * 1024));
});

test('L14: Timer0 0b01000010 / 0b00000011, OCR0A = 124 → CTC, N=64, toggle, pin 1 kHz', () => {
  const r = decodeTimer({ timer: 0, tccrA: '0b01000010', tccrB: '0b00000011', ocrA: '124', fcpu: 16e6 });
  assert.strictEqual(r.values.wgm, 2);
  assert.strictEqual(r.values.kind, 'ctc');
  assert.strictEqual(r.values.N, 64);
  assert.strictEqual(r.values.channels.A.com, 1);
  near(r.values.fMatch, 2000);
  near(r.values.fPin, 1000);
  assert.strictEqual(r.values.channels.A.pin, 'PB7');
});

test('L14: Timer1 0b01000000 / 0b00001010, OCR1A = 249 → mode 4, N=8, pin 4 kHz', () => {
  const r = decodeTimer({ timer: 1, tccrA: '0x40', tccrB: '0x0A', ocrA: '249', fcpu: 16e6 });
  assert.strictEqual(r.values.wgm, 4);
  assert.strictEqual(r.values.N, 8);
  near(r.values.fPin, 4000);
  assert.strictEqual(r.values.channels.A.pin, 'PB5');
});

test('L15: Timer0 0b10000011 / 0b00000011, OCR0A = 64 → Fast PWM, 976,56 Hz, ≈ 25 %', () => {
  const r = decodeTimer({ timer: 0, tccrA: '0b10000011', tccrB: '0b00000011', ocrA: '64', fcpu: 16e6 });
  assert.strictEqual(r.values.wgm, 3);
  assert.strictEqual(r.values.kind, 'fast');
  near(r.values.f, 976.5625);
  near(r.values.channels.A.duty, 64 / 255);
  assert.strictEqual(r.values.channels.A.inverting, false);
});

test('L15: Timer1 0b10000001 / 0b00001010 → mode 5, Fast PWM 8 bit, 7812,5 Hz', () => {
  const r = decodeTimer({ timer: 1, tccrA: '0b10000001', tccrB: '0b00001010', fcpu: 16e6 });
  assert.strictEqual(r.values.wgm, 5);
  assert.strictEqual(r.values.top, 255);
  near(r.values.f, 7812.5);
});

test('L13 T1Delay: Timer1 normal, N=1024, TCNT1 = 18661 → 3 s', () => {
  const r = decodeTimer({ timer: 1, tccrA: '0', tccrB: '0b00000101', tcnt: '18661', fcpu: 16e6 });
  assert.strictEqual(r.values.kind, 'normal');
  near(r.values.tOverflow, 3);
});

test('ASM-F2: TCCR1B = 0b00001100, OCR1A = 0xF423 → CTC, N=256, 1 Hz', () => {
  const r = decodeTimer({ timer: 1, tccrA: '0', tccrB: '0b00001100', ocrA: '0xF423', fcpu: 16e6 });
  assert.strictEqual(r.values.wgm, 4);
  assert.strictEqual(r.values.N, 256);
  near(r.values.fMatch, 1);
});

test('Timer2 decodes its own prescaler list (CS = 011 → 32)', () => {
  const r = decodeTimer({ timer: 2, tccrA: '0', tccrB: '0b00000011', fcpu: 16e6 });
  assert.strictEqual(r.values.N, 32);
});

test('CS = 000 → timer stopped, warning', () => {
  const r = decodeTimer({ timer: 0, tccrA: '0', tccrB: '0', fcpu: 16e6 });
  assert.ok(r.ok);
  assert.strictEqual(r.values.N, null);
  assert.ok(r.warnings.some((w) => /stoppet/i.test(w)));
});

test('mode with TOP = ICR1 needs ICR1; mode 14 Fast PWM uses it', () => {
  const missing = decodeTimer({ timer: 1, tccrA: '0b10000010', tccrB: '0b00011001', fcpu: 16e6 });
  assert.ok(missing.warnings.some((w) => /ICR1/.test(w)));
  const r = decodeTimer({ timer: 1, tccrA: '0b10000010', tccrB: '0b00011001', icr: '39999', ocrA: '3000', fcpu: 16e6 });
  assert.strictEqual(r.values.wgm, 14);
  assert.strictEqual(r.values.top, 39999);
  near(r.values.f, 400);
});

test('reserved mode is reported', () => {
  const r = decodeTimer({ timer: 0, tccrA: '0', tccrB: '0b00001001', fcpu: 16e6 });
  assert.ok(r.warnings.some((w) => /reserveret/i.test(w)));
});

test('fast PWM COM = 01 with WGM02 = 0 is disconnected; mode 7 toggles OC0A', () => {
  const off = decodeTimer({ timer: 0, tccrA: '0b01000011', tccrB: '0b00000001', fcpu: 16e6 });
  assert.match(off.values.channels.A.meaning, /frakoblet/i);
  const tog = decodeTimer({ timer: 0, tccrA: '0b01000011', tccrB: '0b00001001', ocrA: '99', fcpu: 16e6 });
  assert.match(tog.values.channels.A.meaning, /toggle/i);
});

test('8-bit register value above 255 or bad syntax is an error', () => {
  assert.strictEqual(decodeTimer({ timer: 0, tccrA: '0x1FF', tccrB: '0', fcpu: 16e6 }).ok, false);
  assert.strictEqual(decodeTimer({ timer: 0, tccrA: 'hello', tccrB: '0', fcpu: 16e6 }).ok, false);
});

test('OCR0A above 255 warns', () => {
  const r = decodeTimer({ timer: 0, tccrA: '0b01000010', tccrB: '0b00000011', ocrA: '300', fcpu: 16e6 });
  assert.ok(r.warnings.some((w) => /255/.test(w)));
});

test('steps include the bit breakdown of both registers', () => {
  const r = decodeTimer({ timer: 0, tccrA: '0b01000010', tccrB: '0b00000011', ocrA: '124', fcpu: 16e6 });
  const text = r.steps.join('\n');
  assert.match(text, /WGM01/);
  assert.match(text, /COM0A0/);
  assert.match(text, /CS = 011/);
});

test('COM texts name the pin with the timer number (OC1B, not OCB)', () => {
  const r = decodeTimer({ timer: 1, tccrA: '0b11000011', tccrB: '0b00000001', fcpu: 16e6 });
  assert.match(r.values.channels.B.meaning, /OC1B/);
});

test('16-bit Phase Correct: COM1A = 01 toggles only in mode 9/11, not 8/10 (JSON com table, datasheet)', () => {
  // mode 10: WGM13:0 = 1010 → TCCR1A WGM11 = 1, TCCR1B WGM13 = 1
  const m10 = decodeTimer({ timer: 1, tccrA: '0b01000010', tccrB: '0b00010001', icr: '1000', fcpu: 16e6 });
  assert.strictEqual(m10.values.wgm, 10);
  assert.match(m10.values.channels.A.meaning, /^Frakoblet/);
  // mode 11: WGM13:0 = 1011
  const m11 = decodeTimer({ timer: 1, tccrA: '0b01000011', tccrB: '0b00010001', ocrA: '1000', fcpu: 16e6 });
  assert.strictEqual(m11.values.wgm, 11);
  assert.match(m11.values.channels.A.meaning, /^Toggle OC1A/);
});
