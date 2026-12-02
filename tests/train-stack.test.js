'use strict';
const test = require('node:test');
const assert = require('node:assert');
const T = require('../src/train/stack.js');
const S = require('../src/train/stacksim.js');
const check = require('../src/train/check.js');

const SEEDS = Array.from({ length: 300 }, (_, i) => i * 7919 + 13);

test('every stack exercise runs, has answers and a picture', () => {
  for (const [kind, def] of Object.entries(T.KINDS)) {
    for (const seed of SEEDS) {
      const ex = def.make(seed);
      assert.strictEqual(ex.kind, kind);
      assert.ok(ex.fields.length >= 1);
      for (const f of ex.fields) {
        assert.ok(Number.isInteger(f.expected), `${kind}/${seed}: ${f.id} = ${f.expected}`);
        assert.ok(check.checkField(f, check.formatExpected(f)).ok, `${kind}/${seed}: shown answer is accepted`);
      }
      assert.ok(ex.figures && ex.figures[0].snap && ex.figures[0].snap.mem, `${kind}/${seed}: figure`);
      assert.ok(ex.solution.every((s) => typeof s === 'string' && !/undefined|NaN/.test(s)), `${kind}/${seed}: ${ex.solution.join(' | ')}`);
      assert.ok(!/undefined|NaN/.test(ex.prompt + ex.code));
    }
  }
});

test('the same seed gives the same exercise', () => {
  for (const def of Object.values(T.KINDS)) assert.deepStrictEqual(def.make(42).fields, def.make(42).fields);
});

test('level 1: SP = RAMEND − PUSHes + POPs (independent count)', () => {
  for (const seed of SEEDS) {
    const ex = T.KINDS.stack1.make(seed);
    const pushes = (ex.code.match(/PUSH/g) || []).length;
    const pops = (ex.code.match(/POP/g) || []).length;
    assert.strictEqual(ex.fields[0].expected, 0x21ff - pushes + pops);
  }
});

test('level 3: return address = address of the instruction after CALL (counted by hand)', () => {
  for (const seed of SEEDS) {
    const ex = T.KINDS.stack3.make(seed);
    let addr = 0;
    let ret = null;
    for (const line of ex.code.split('\n')) {
      const t = line.replace(/;.*$/, '').replace(/^\s*[A-Za-z]+:/, '').trim();
      if (!t) continue;
      const org = t.match(/^\.ORG\s+0x([0-9A-F]+)/i);
      if (org) { addr = parseInt(org[1], 16); continue; }
      const op = t.split(/\s+/)[0].toUpperCase();
      const size = ['CALL', 'STS', 'LDS', 'JMP'].includes(op) ? 2 : 1;
      addr += size;
      if (op === 'CALL' || op === 'RCALL') ret = addr;
    }
    assert.strictEqual(ex.fields[0].expected, ret, ex.code);
  }
});

test('level 4: max stack = 2 bytes per call level + pushes', () => {
  for (const seed of SEEDS) {
    const ex = T.KINDS.stack4.make(seed);
    const calls = (ex.code.match(/CALL/g) || []).length;
    const pushes = (ex.code.match(/PUSH/g) || []).length;
    assert.strictEqual(ex.fields[1].expected, calls * 2 + pushes, ex.code);
    assert.strictEqual(ex.fields[0].expected, 0x21ff - calls * 2 - pushes);
  }
});

test('level 5: PUSH without POP jumps to (pushed byte)·256 + high return byte; wrong POP order swaps', () => {
  let seen = { jump: 0, swap: 0 };
  for (const seed of SEEDS) {
    const ex = T.KINDS.stack5.make(seed);
    if (ex.fields[0].id === 'pc') {
      seen.jump++;
      const v = parseInt(ex.code.match(/LDI R\d+,0x([0-9A-F]{2})\n/)[1], 16);
      assert.strictEqual(ex.fields[0].expected, v * 256);
    } else {
      seen.swap++;
      const vals = ex.code.match(/LDI R\d+,0x([0-9A-F]{2})/g).slice(0, 2).map((x) => parseInt(x.slice(-2), 16));
      assert.strictEqual(ex.fields[0].expected, vals[1]);
      assert.strictEqual(ex.fields[1].expected, vals[0]);
    }
  }
  assert.ok(seen.jump > 50 && seen.swap > 50);
});

test('LDS/STS do not move SP', () => {
  const r = S.run('LDI R16,HIGH(RAMEND)\nOUT SPH,R16\nLDI R16,LOW(RAMEND)\nOUT SPL,R16\nSTS 0x0200,R16\nLDS R20,0x0200\n');
  assert.ok(r.ok, r.error);
  assert.strictEqual(S.last(r).sp, 0x21ff);
  assert.strictEqual(S.last(r).regs[20], 0xff);
});
