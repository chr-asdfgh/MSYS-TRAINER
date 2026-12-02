'use strict';
// The reference page must agree with the cycle table the trainer uses, and every row needs a source.
const test = require('node:test');
const assert = require('node:assert');
const ref = require('../src/data/reference.js');
const A = require('../src/train/asm.js');

test('assembly cycle numbers in Opslag match the trainer (slides and real Mega2560)', () => {
  let checked = 0;
  for (const gr of ref.asmGroups) {
    for (const [instr, , , cyc, real] of gr.rows) {
      const ops = instr.replace(/`/g, '').split(/\s*\/\s*|\s+/).filter((w) => /^[A-Z]{2,}$/.test(w));
      for (const op of ops) {
        if (A.CYCLES[op] == null) continue;
        assert.strictEqual(String(A.CYCLES[op]), cyc, `${op}: slide cycles`);
        if (A.REAL[op] != null) assert.strictEqual(String(A.REAL[op]), real, `${op}: real Mega2560 cycles`);
        checked++;
      }
    }
  }
  assert.ok(checked > 30, `checked ${checked}`);
});

test('every reference row has a known source', () => {
  const tables = [ref.prefixes, ref.cTypes, ref.cOperators, ref.cIdioms, ref.sreg, ref.directives, ref.io];
  for (const t of tables) for (const r of t.rows) assert.ok(['noter', 'databog', 'C'].includes(r[r.length - 1]), `${t.title}: ${r[0]}`);
  for (const gr of ref.asmGroups) for (const r of gr.rows) assert.ok(['noter', 'databog', 'C'].includes(r[6]), r[0]);
});
