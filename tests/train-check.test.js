'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { checkField, formatExpected } = require('../src/train/check.js');

test('int: decimal, hex, binary and negative', () => {
  const f = { type: 'int', expected: 154005 };
  assert.ok(checkField(f, '154005').ok);
  assert.ok(checkField(f, ' 154 005 ').ok);
  assert.ok(!checkField(f, '154006').ok);
  assert.ok(checkField({ type: 'int', expected: 66 }, '0x42').ok);
  assert.ok(checkField({ type: 'int', expected: -120 }, '-120').ok);
  assert.ok(checkField({ type: 'int', expected: -120 }, '−120').ok);
  assert.ok(checkField(f, 'abc').error);
  assert.ok(checkField(f, '').empty);
});

test('int with tol accepts ± tol (OCR from a duty that falls between two values)', () => {
  const f = { type: 'int', expected: 512, tol: 1 };
  assert.ok(checkField(f, '511').ok);
  assert.ok(checkField(f, '513').ok);
  assert.ok(!checkField(f, '510').ok);
  assert.ok(!checkField({ type: 'int', expected: 512 }, '511').ok, 'no tol = exact');
});

test('bin and hex require their own notation', () => {
  assert.ok(checkField({ type: 'bin', expected: 20 }, '0b0001 0100').ok);
  assert.ok(checkField({ type: 'bin', expected: 20 }, '10100').ok);
  assert.ok(checkField({ type: 'bin', expected: 20 }, '20').error);
  assert.ok(checkField({ type: 'hex', expected: 0xd9 }, '0xd9').ok);
  assert.ok(checkField({ type: 'hex', expected: 0xd9 }, '$D9').ok);
  assert.ok(checkField({ type: 'hex', expected: 0xd9 }, 'D9').ok);
  assert.ok(checkField({ type: 'hex', expected: 0xd9 }, '0xZZ').error);
});

test('quantity: default unit, explicit unit, 1 % tolerance', () => {
  const f = { type: 'quantity', unit: 'µs', expected: 15.625e-6 };
  assert.ok(checkField(f, '15,6').ok);
  assert.ok(checkField(f, '15.625').ok);
  assert.ok(checkField(f, '0,015625 ms').ok);
  assert.ok(!checkField(f, '16,5').ok);
  assert.ok(checkField({ type: 'quantity', unit: 'Hz', expected: 976.5625 }, '976,6').ok);
  assert.ok(checkField({ type: 'quantity', unit: 'Hz', expected: 976.5625 }, '0,977 kHz').ok);
});

test('count accepts "uendelig" for endless loops', () => {
  const f = { type: 'count', expected: Infinity };
  assert.ok(checkField(f, 'uendelig').ok);
  assert.ok(checkField(f, '∞').ok);
  assert.ok(!checkField(f, '300').ok);
  assert.ok(checkField({ type: 'count', expected: 300 }, '300').ok);
});

test('percent and flag', () => {
  assert.ok(checkField({ type: 'percent', expected: 25.098 }, '25').ok);
  assert.ok(checkField({ type: 'percent', expected: 25.098 }, '25,1 %').ok);
  assert.ok(!checkField({ type: 'percent', expected: 25.098 }, '75').ok);
  assert.ok(checkField({ type: 'flag', expected: 1 }, '1').ok);
  assert.ok(checkField({ type: 'flag', expected: 1 }, '2').error);
});

test('formatExpected', () => {
  assert.strictEqual(formatExpected({ type: 'bin', expected: 20 }), '0b0001 0100');
  assert.strictEqual(formatExpected({ type: 'hex', expected: 0xd9 }), '0xD9');
  assert.strictEqual(formatExpected({ type: 'quantity', unit: 'µs', expected: 15.625e-6 }), '15,625 µs');
  assert.match(formatExpected({ type: 'count', expected: Infinity }), /uendelig/);
});
