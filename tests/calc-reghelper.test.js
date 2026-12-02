'use strict';
// Register helper: timer + mode + prescaler + COM → TCCRnA/B and C code (SPEC §4.7).
// Expected register values: code examples in notes L13–L15 and L13/L14/L15 fill exercises.
const test = require('node:test');
const assert = require('node:assert');
const { buildRegisters } = require('../src/calc/reghelper.js');

test('SPEC example: Timer1 CTC mode 4, N=64 → TCCR1B = (1<<WGM12)|(1<<CS11)|(1<<CS10);', () => {
  const r = buildRegisters({ timer: 1, mode: 4, cs: 64, com: {} });
  assert.strictEqual(r.values.tccrA, 0);
  assert.strictEqual(r.values.tccrB, 0b00001011);
  assert.ok(r.values.code.includes('TCCR1B = (1<<WGM12)|(1<<CS11)|(1<<CS10);'));
  assert.ok(r.values.code.includes('TCCR1A = 0;'));
});

test('Timer0 CTC, toggle OC0A, N=64 → 0b01000010 / 0b00000011 (L14, L14-F1)', () => {
  const r = buildRegisters({ timer: 0, mode: 2, cs: 64, com: { A: 1 } });
  assert.strictEqual(r.values.tccrA, 0b01000010);
  assert.strictEqual(r.values.tccrB, 0b00000011);
  assert.ok(r.values.code.includes('TCCR0A = (1<<COM0A0)|(1<<WGM01);'));
  assert.ok(r.values.codeBinary.includes('TCCR0A = 0b01000010;'));
});

test('Timer1 CTC, toggle OC1A, N=8 → 0b01000000 / 0b00001010 (L14)', () => {
  const r = buildRegisters({ timer: 1, mode: 4, cs: 8, com: { A: 1 } });
  assert.strictEqual(r.values.tccrA, 0b01000000);
  assert.strictEqual(r.values.tccrB, 0b00001010);
});

test('Timer0 Fast PWM 8 bit non-inverting, N=64 → 0b10000011 / 0b00000011 (L15-F1)', () => {
  const r = buildRegisters({ timer: 0, mode: 3, cs: 64, com: { A: 2 } });
  assert.strictEqual(r.values.tccrA, 0b10000011);
  assert.strictEqual(r.values.tccrB, 0b00000011);
});

test('Timer1 Fast PWM 8 bit (mode 5), non-inverting OC1A, N=8 → 0b10000001 / 0b00001010 (L15)', () => {
  const r = buildRegisters({ timer: 1, mode: 5, cs: 8, com: { A: 2 } });
  assert.strictEqual(r.values.tccrA, 0b10000001);
  assert.strictEqual(r.values.tccrB, 0b00001010);
});

test('slide 391: Timer1 mode 3, COM1A = 11, N=1 → 0b11000011 / 0b00000001', () => {
  const r = buildRegisters({ timer: 1, mode: 3, cs: 1, com: { A: 3 } });
  assert.strictEqual(r.values.tccrA, 0b11000011);
  assert.strictEqual(r.values.tccrB, 0b00000001);
});

test('Normal mode Timer1, N=1024 → TCCR1B = 0b00000101 (T1Delay)', () => {
  const r = buildRegisters({ timer: 1, mode: 0, cs: 1024, com: {} });
  assert.strictEqual(r.values.tccrB, 0b00000101);
});

test('Timer1 CTC mode 12 (TOP = ICR1), N=256 → WGM13 and WGM12 set', () => {
  const r = buildRegisters({ timer: 1, mode: 12, cs: 256, com: {} });
  assert.strictEqual(r.values.tccrB, 0b00011100);
});

test('Timer2 prescaler 32 → CS = 011; 64 → CS = 100', () => {
  assert.strictEqual(buildRegisters({ timer: 2, mode: 0, cs: 32, com: {} }).values.tccrB, 0b011);
  assert.strictEqual(buildRegisters({ timer: 2, mode: 0, cs: 64, com: {} }).values.tccrB, 0b100);
  assert.ok(buildRegisters({ timer: 2, mode: 0, cs: 64, com: {} }).values.code.includes('(1<<CS22)'));
});

test('a prescaler the timer does not have is an error', () => {
  assert.strictEqual(buildRegisters({ timer: 0, mode: 0, cs: 32, com: {} }).ok, false);
});

test('reserved mode is an error; COM 01 in Fast PWM mode 3 warns (disconnected)', () => {
  assert.strictEqual(buildRegisters({ timer: 0, mode: 4, cs: 1, com: {} }).ok, false);
  assert.ok(buildRegisters({ timer: 0, mode: 3, cs: 1, com: { A: 1 } }).warnings.length > 0);
});

test('channel C only exists on 16-bit timers', () => {
  assert.strictEqual(buildRegisters({ timer: 0, mode: 0, cs: 1, com: { C: 1 } }).ok, false);
  assert.strictEqual(buildRegisters({ timer: 3, mode: 4, cs: 1, com: { C: 1 } }).values.tccrA, 0b00000100);
});
