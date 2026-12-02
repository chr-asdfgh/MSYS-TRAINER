'use strict';
// Normal mode. Expected values: notes/L13-timer-normal-mode.md §5–§7 and L13-F1/F2.
const test = require('node:test');
const assert = require('node:assert');
const { normalFromTime, normalFromStart } = require('../src/calc/normal.js');

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

test('Timer1, N=64 → tick 4 µs', () => {
  const r = normalFromTime({ fcpu: 16e6, N: 64, bits: 16, T: 0.001 });
  assert.ok(r.ok);
  near(r.values.tick, 4e-6);
});

test('Timer1, 1 s, N=1024 → 15625 steps, x = 49911 = 0xC2F7', () => {
  const r = normalFromTime({ fcpu: 16e6, N: 1024, bits: 16, T: 1 });
  assert.strictEqual(r.values.steps, 15625);
  assert.strictEqual(r.values.x, 49911);
  assert.strictEqual(r.values.xHex, '0xC2F7');
  near(r.values.actualT, 1);
  assert.deepStrictEqual(r.warnings, []);
});

test('T1Delay: 3 s, N=1024 → 46875 steps, x = 18661 (L13 §6)', () => {
  const r = normalFromTime({ fcpu: 16e6, N: 1024, bits: 16, T: 3 });
  assert.strictEqual(r.values.steps, 46875);
  assert.strictEqual(r.values.x, 18661);
});

test('Timer0, 1 ms, N=64 → 250 steps, x = 6 (L13 §7, L13-F2)', () => {
  const r = normalFromTime({ fcpu: 16e6, N: 64, bits: 8, T: 0.001 });
  assert.strictEqual(r.values.steps, 250);
  assert.strictEqual(r.values.x, 6);
  near(r.values.actualT, 0.001);
});

test('Timer1, 1 s, N=256 → x = 3036 (L13-F1)', () => {
  const r = normalFromTime({ fcpu: 16e6, N: 256, bits: 16, T: 1 });
  assert.strictEqual(r.values.x, 3036);
});

test('Timer0, N=8, 100 µs → 200 steps, x = 56 (slide 33 example)', () => {
  const r = normalFromTime({ fcpu: 16e6, N: 8, bits: 8, T: 100e-6 });
  assert.strictEqual(r.values.steps, 200);
  assert.strictEqual(r.values.x, 56);
});

test('max delay at N=1024: 16,384 ms (8 bit) and 4,194 s (16 bit)', () => {
  near(normalFromTime({ fcpu: 16e6, N: 1024, bits: 8, T: 0.001 }).values.maxT, 0.016384);
  near(normalFromTime({ fcpu: 16e6, N: 1024, bits: 16, T: 1 }).values.maxT, 4.194304);
});

test('overflow frequency without preload = f_cpu / (N·(MAX+1))', () => {
  near(normalFromTime({ fcpu: 16e6, N: 64, bits: 8, T: 0.001 }).values.overflowFreq, 976.5625);
});

test('warns when the delay needs more steps than the register has', () => {
  const r = normalFromTime({ fcpu: 16e6, N: 1, bits: 8, T: 0.001 });
  assert.strictEqual(r.values.steps, 16000);
  assert.ok(r.warnings.length > 0);
});

test('rounding: shows actual time and error when steps are not whole', () => {
  // 1 ms with N=1024 → 15,625 steps → 16 steps
  const r = normalFromTime({ fcpu: 16e6, N: 1024, bits: 8, T: 0.001 });
  assert.strictEqual(r.values.steps, 16);
  assert.strictEqual(r.values.x, 240);
  near(r.values.actualT, 0.001024);
  near(r.values.errorPct, 2.4);
});

test('prescaler table marks which N fit (Timer2 has 32 and 128)', () => {
  const r = normalFromTime({ fcpu: 16e6, N: 64, bits: 8, T: 0.001, prescalers: [1, 8, 32, 64, 128, 256, 1024] });
  const fits = r.values.prescalerTable.filter((p) => p.fits).map((p) => p.N);
  assert.deepStrictEqual(fits, [64, 128, 256, 1024]);
  assert.strictEqual(r.values.smallestN, 64);
});

test('from start value: x = 6, N = 64, 8 bit → 1 ms; T1Delay 18661 → 3 s', () => {
  near(normalFromStart({ fcpu: 16e6, N: 64, bits: 8, x: 6 }).values.T, 0.001);
  near(normalFromStart({ fcpu: 16e6, N: 1024, bits: 16, x: 18661 }).values.T, 3);
});

test('from start value: out of range is an error', () => {
  assert.strictEqual(normalFromStart({ fcpu: 16e6, N: 64, bits: 8, x: 256 }).ok, false);
});

test('invalid input gives a Danish error, not a crash', () => {
  const r = normalFromTime({ fcpu: 0, N: 64, bits: 8, T: 0.001 });
  assert.strictEqual(r.ok, false);
  assert.match(r.error, /f_cpu/);
});

test('steps are shown with units', () => {
  const r = normalFromTime({ fcpu: 16e6, N: 64, bits: 8, T: 0.001 });
  const text = r.steps.join('\n');
  assert.match(text, /µs/);
  assert.match(text, /256 − 250 = 6/);
});
