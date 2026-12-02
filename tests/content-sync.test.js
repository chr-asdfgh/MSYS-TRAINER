'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { check } = require('../scripts/sync-content.js');

test('content/ is a byte-identical copy of msys/ and the bundle is up to date', () => {
  assert.deepStrictEqual(check(), []);
});
