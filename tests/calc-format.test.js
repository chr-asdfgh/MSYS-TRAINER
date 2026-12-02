'use strict';
const test = require('node:test');
const assert = require('node:assert');
const F = require('../src/calc/format.js');

const S = ' '; // non-breaking space between number and unit / thousand groups

test('num: Danish decimal comma, max 5 significant / 3 decimals, grouping from 5 digits', () => {
  assert.strictEqual(F.num(976.5625), '976,56');
  assert.strictEqual(F.num(3.90625), '3,906');
  assert.strictEqual(F.num(16.384), '16,384');
  assert.strictEqual(F.num(16000000), `16${S}000${S}000`);
  assert.strictEqual(F.num(1000), '1000');
  assert.strictEqual(F.num(-3.5), '−3,5');
  assert.strictEqual(F.num(250), '250');
});

test('si: picks a readable prefix', () => {
  assert.strictEqual(F.si(4e-6, 's'), `4${S}µs`);
  assert.strictEqual(F.si(0.016384, 's'), `16,384${S}ms`);
  assert.strictEqual(F.si(4.194304, 's'), `4,194${S}s`);
  assert.strictEqual(F.si(976.5625, 'Hz'), `976,56${S}Hz`);
  assert.strictEqual(F.si(3906.25, 'Hz'), `3,906${S}kHz`);
  assert.strictEqual(F.si(16e6, 'Hz'), `16${S}MHz`);
  assert.strictEqual(F.si(5 / 4096, 'V'), `1,221${S}mV`);
  assert.strictEqual(F.si(1.5e-7, 's'), `150${S}ns`);
});

test('hex and nibble-grouped binary', () => {
  assert.strictEqual(F.hex(49911, 4), '0xC2F7');
  assert.strictEqual(F.hex(0x42, 2), '0x42');
  assert.strictEqual(F.binGroup(0x42, 8), '0b0100 0010');
  assert.strictEqual(F.binGroup(0xc2f7, 16), '0b1100 0010 1111 0111');
  assert.strictEqual(F.binC(0x42, 8), '0b01000010');
  assert.strictEqual(F.pct(64 / 255), `25,1${S}%`);
});

test('parseRegister accepts 0b, 0x, decimal and bare 8/16-digit binary', () => {
  assert.strictEqual(F.parseRegister('0b01000010').value, 66);
  assert.strictEqual(F.parseRegister('0b0100 0010').value, 66);
  assert.strictEqual(F.parseRegister('0B0100_0010').value, 66);
  assert.strictEqual(F.parseRegister('0x42').value, 66);
  assert.strictEqual(F.parseRegister('0XC2F7').value, 49911);
  assert.strictEqual(F.parseRegister('66').value, 66);
  assert.strictEqual(F.parseRegister('01000010').value, 66);
  assert.strictEqual(F.parseRegister('$42').value, 66);
  assert.strictEqual(F.parseRegister('0b102').ok, false);
  assert.strictEqual(F.parseRegister('').ok, false);
  assert.strictEqual(F.parseRegister('abc').ok, false);
});

test('parseQuantity accepts Danish comma, spaces and unit prefixes', () => {
  assert.strictEqual(F.parseQuantity('16 MHz', 'Hz').value, 16e6);
  assert.strictEqual(F.parseQuantity('3,6864 MHz', 'Hz').value, 3686400);
  assert.strictEqual(F.parseQuantity('16 000 000', 'Hz').value, 16e6);
  assert.strictEqual(F.parseQuantity('16e6', 'Hz').value, 16e6);
  assert.strictEqual(F.parseQuantity('1 ms', 's').value, 0.001);
  assert.strictEqual(F.parseQuantity('100us', 's').value, 1e-4);
  assert.strictEqual(F.parseQuantity('100 µs', 's').value, 1e-4);
  assert.strictEqual(F.parseQuantity('1 kHz', 'Hz').value, 1000);
  assert.strictEqual(F.parseQuantity('2,5 V', 'V').value, 2.5);
  assert.strictEqual(F.parseQuantity('5 kg', 'V').ok, false);
  assert.strictEqual(F.parseQuantity('', 'Hz').ok, false);
});
