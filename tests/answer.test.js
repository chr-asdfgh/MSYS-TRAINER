'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { normalizeAnswer, isAccepted } = require('../src/answer.js');

test('normalizeAnswer strips whitespace and lowercases', () => {
  assert.strictEqual(normalizeAnswer('  65536 - 62500 '), '65536-62500');
  assert.strictEqual(normalizeAnswer('0xF4'), '0xf4');
  assert.strictEqual(normalizeAnswer('(1 << CS12)'), '(1<<cs12)');
});

test('isAccepted matches any accept entry', () => {
  const accept = ['3036', '65536-62500', '65536 - 62500'];
  assert.ok(isAccepted('3036', accept));
  assert.ok(isAccepted('65536 -62500', accept));
  assert.ok(!isAccepted('62500', accept));
  assert.ok(!isAccepted('   ', accept));
  assert.ok(isAccepted('sbi', ['SBI']));
  assert.ok(isAccepted('0X23', ['0x23']));
});
