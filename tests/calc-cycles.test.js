'use strict';
// Assembly cycle counter. Expected values: notes/L05-06-assembly-sreg-delays.md §6.
const test = require('node:test');
const assert = require('node:assert');
const { countCycles } = require('../src/calc/cycles.js');

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

test('single loop: LDI R16,50 / NOP NOP DEC BRNE → 250 cycles = 15,625 µs at 16 MHz', () => {
  const r = countCycles({
    fcpu: 16e6,
    setup: 1,
    loops: [{ count: 50, body: 3 }],
    tail: 0,
  });
  assert.strictEqual(r.values.total, 250);
  near(r.values.time, 250 / 16e6);
});

test('nested loop (slide 104): 1 + 19·253 + 252 = 5060', () => {
  const r = countCycles({
    fcpu: 16e6,
    setup: 1,
    loops: [
      { count: 50, body: 3 },          // inner: NOP NOP DEC
      { count: 20, pre: 1, post: 1 },  // outer: LDI inner counter, DEC outer
    ],
    tail: 0,
  });
  assert.strictEqual(r.values.total, 5060);
});

test('slide quiz p. 105: counter starting at 0 runs 256 times; RET = 4 → 154005', () => {
  const r = countCycles({
    fcpu: 16e6,
    setup: 2,                          // CLR R17, LDI R18,200
    loops: [
      { count: 0, body: 1 },           // DEC R17 (R17 = 0 → 256 passes)
      { count: 200, pre: 0, post: 1 }, // DEC R18
    ],
    tail: 4,                           // RET (slides)
  });
  assert.strictEqual(r.values.total, 154005);
  assert.ok(r.steps.join('\n').includes('256'));
});

test('slide quiz p. 105 with RET = 5 (real Mega2560) → 154006', () => {
  const r = countCycles({
    fcpu: 16e6,
    setup: 2,
    loops: [{ count: 0, body: 1 }, { count: 200, pre: 0, post: 1 }],
    tail: 5,
  });
  assert.strictEqual(r.values.total, 154006);
});

test('branch cycles can be changed', () => {
  // one loop of 10 passes, body 1, taken 3 / not taken 1 → 9·(1+3) + (1+1) = 38
  const r = countCycles({ fcpu: 1e6, setup: 0, loops: [{ count: 10, body: 1 }], tail: 0, branchTaken: 3, branchNotTaken: 1 });
  assert.strictEqual(r.values.total, 38);
});

test('invalid counter values give an error', () => {
  assert.strictEqual(countCycles({ fcpu: 16e6, setup: 0, loops: [{ count: 300, body: 1 }], tail: 0 }).ok, false);
  assert.strictEqual(countCycles({ fcpu: 16e6, setup: 0, loops: [], tail: 0 }).ok, false);
});
