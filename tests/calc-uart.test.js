'use strict';
// UART. Expected values: notes/L17-18-seriel-kommunikation.md §2 and §6.
const test = require('node:test');
const assert = require('node:assert');
const { ubrrFromBaud, baudFromUbrr, frameTime } = require('../src/calc/uart.js');

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

test('UBRR 9600 @ 16 MHz = 103', () => {
  const r = ubrrFromBaud({ fcpu: 16e6, baud: 9600 });
  assert.strictEqual(r.values.ubrr, 103);
  near(r.values.ubrrExact, 16e6 / (16 * 9600) - 1);
  near(r.values.actualBaud, 16e6 / (16 * 104));
  near(r.values.errorPct, (16e6 / (16 * 104) / 9600 - 1) * 100);
});

test('19200 @ 16 MHz → 51; 115200 → 8 with about −3,5 % error', () => {
  assert.strictEqual(ubrrFromBaud({ fcpu: 16e6, baud: 19200 }).values.ubrr, 51);
  const r = ubrrFromBaud({ fcpu: 16e6, baud: 115200 });
  assert.strictEqual(r.values.ubrr, 8);
  assert.ok(Math.abs(r.values.errorPct - -3.55) < 0.01);
  assert.ok(r.warnings.length > 0, 'error above 2 % is flagged');
});

test('3,6864 MHz gives 0 % error for standard rates', () => {
  const r = ubrrFromBaud({ fcpu: 3686400, baud: 9600 });
  assert.strictEqual(r.values.ubrr, 23);
  near(r.values.errorPct, 0);
});

test('UBRR1 = 3332 @ 16 MHz → 300 baud', () => {
  const r = baudFromUbrr({ fcpu: 16e6, ubrr: 3332 });
  assert.ok(Math.abs(r.values.baud - 300) < 0.1);
});

test('UBRRH = 2, UBRRL = 255 → UBRR = 767 → 300 baud @ 3,6864 MHz', () => {
  const r = baudFromUbrr({ fcpu: 3686400, ubrrH: 2, ubrrL: 255 });
  assert.strictEqual(r.values.ubrr, 767);
  near(r.values.baud, 300);
});

test('UBRR above 12 bit (4095) warns', () => {
  assert.ok(ubrrFromBaud({ fcpu: 16e6, baud: 100 }).warnings.some((w) => /4095/.test(w)));
});

test('frame time 9600 8N1: 10 bits, bit ≈ 104 µs, character ≈ 1,04 ms', () => {
  const r = frameTime({ baud: 9600, dataBits: 8, parity: 'none', stopBits: 1 });
  assert.strictEqual(r.values.bitsPerChar, 10);
  near(r.values.bitTime, 1 / 9600);
  near(r.values.charTime, 10 / 9600);
});

test('frame with parity and 2 stop bits: 1 + 7 + 1 + 2 = 11 bits', () => {
  assert.strictEqual(frameTime({ baud: 9600, dataBits: 7, parity: 'even', stopBits: 2 }).values.bitsPerChar, 11);
});
