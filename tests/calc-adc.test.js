'use strict';
// ADC. Expected values: notes/L19-adc.md §2–§3. Notes formula: N / (2^n − 1) = V_in / V_ref.
const test = require('node:test');
const assert = require('node:assert');
const { resolution, adcFromVoltage, voltageFromAdc, adcClock } = require('../src/calc/adc.js');

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

test('resolution: 12 bit at 5 V = 1,22 mV; 10 bit = 4,88 mV', () => {
  near(resolution({ vref: 5, bits: 12 }).values.lsb, 5 / 4096);
  near(resolution({ vref: 5, bits: 10 }).values.lsb, 5 / 1024);
});

test('V_in → N with the notes formula: 2,5 V of 5 V, 10 bit → 511,5 → 512', () => {
  const r = adcFromVoltage({ vin: 2.5, vref: 5, bits: 10 });
  near(r.values.nExact, 511.5);
  assert.strictEqual(r.values.n, 512);
});

test('V_in = V_ref gives 1023 (the largest value), above gives a warning', () => {
  assert.strictEqual(adcFromVoltage({ vin: 5, vref: 5, bits: 10 }).values.n, 1023);
  assert.ok(adcFromVoltage({ vin: 6, vref: 5, bits: 10 }).warnings.length > 0);
});

test('N → V_in: 1023 at 5 V → 5 V', () => {
  near(voltageFromAdc({ n: 1023, vref: 5, bits: 10 }).values.vin, 5);
  assert.ok(voltageFromAdc({ n: 1024, vref: 5, bits: 10 }).warnings.length > 0);
});

test('ADC clock: 16 MHz/128 = 125 kHz OK, conversion 13/125 kHz = 104 µs', () => {
  const r = adcClock({ fcpu: 16e6, prescaler: 128 });
  near(r.values.fAdc, 125000);
  assert.strictEqual(r.values.inRange, true);
  near(r.values.tConv, 104e-6);
  near(r.values.tFirst, 25 / 125000);
});

test('ADC clock: 16 MHz/64 = 250 kHz is too high', () => {
  const r = adcClock({ fcpu: 16e6, prescaler: 64 });
  assert.strictEqual(r.values.inRange, false);
  assert.ok(r.warnings.length > 0);
});

test('200 kHz → 65 µs per conversion', () => {
  near(adcClock({ fcpu: 3.2e6, prescaler: 16 }).values.tConv, 65e-6);
});

test('prescaler table marks which ADPS settings are in 50–200 kHz', () => {
  const ok = adcClock({ fcpu: 16e6, prescaler: 128 }).values.table.filter((p) => p.inRange).map((p) => p.prescaler);
  assert.deepStrictEqual(ok, [128]);
});
