'use strict';
const test = require('node:test');
const assert = require('node:assert');
const S = require('../src/train/stacksim.js');

const INIT = `LDI R16,HIGH(RAMEND)
OUT SPH,R16
LDI R16,LOW(RAMEND)
OUT SPL,R16
`;

test('SP set-up with HIGH/LOW(RAMEND) gives 0x21FF', () => {
  const r = S.run(INIT);
  assert.ok(r.ok, r.error);
  assert.strictEqual(S.last(r).sp, 0x21ff);
});

test('L07 example: PUSH grows downwards, POP is LIFO', () => {
  const r = S.run(INIT + 'LDI R20,0x10\nLDI R21,0x20\nLDI R22,0x30\nPUSH R20\nPUSH R21\nPUSH R22\n');
  const s = S.last(r);
  assert.strictEqual(s.sp, 0x21fc);
  assert.deepStrictEqual([s.mem[0x21ff], s.mem[0x21fe], s.mem[0x21fd]], [0x10, 0x20, 0x30]);
  const r2 = S.run(INIT + 'LDI R20,0x10\nLDI R21,0x20\nLDI R22,0x30\nPUSH R20\nPUSH R21\nPUSH R22\nPOP R21\nPOP R0\nPOP R20\n');
  const e = S.last(r2);
  assert.ok(r2.ok, r2.error);
  assert.strictEqual(e.regs[21], 0x30);
  assert.strictEqual(e.regs[0], 0x20);
  assert.strictEqual(e.regs[20], 0x10);
  assert.strictEqual(e.sp, 0x21ff);
});

test('slide quiz 119: PUSH R30, PUSH R31, POP R30, POP R31 swaps them', () => {
  const r = S.run(INIT + 'LDI R30,30\nLDI R31,31\nPUSH R30\nPUSH R31\nPOP R30\nPOP R31\n');
  const s = S.last(r);
  assert.strictEqual(s.regs[30], 31);
  assert.strictEqual(s.regs[31], 30);
});

const CALLPROG = INIT + `CALL SUB
HERE: RJMP HERE
SUB:  NOP
      RET
`;

test('CALL pushes the return address (2 bytes on slides, low byte at the higher address)', () => {
  const r = S.run(CALLPROG);
  assert.ok(r.ok, r.error);
  const atSub = r.trace.find((t) => t.idx === 6); // the NOP in SUB
  assert.strictEqual(atSub.sp, 0x21fd);
  // CALL is at word address 4 and is 2 words long → return address 0x0006
  assert.strictEqual(atSub.mem[0x21ff], 0x06);
  assert.strictEqual(atSub.mem[0x21fe], 0x00);
  assert.strictEqual(S.last(r).sp, 0x21ff);
  assert.match(r.halted, /står stille/);
});

test('real ATmega2560: 3 bytes per CALL', () => {
  const r = S.run(CALLPROG, { retBytes: 3 });
  const atSub = r.trace.find((t) => t.idx === 6);
  assert.strictEqual(atSub.sp, 0x21fc);
  assert.deepStrictEqual([atSub.mem[0x21ff], atSub.mem[0x21fe], atSub.mem[0x21fd]], [0x06, 0x00, 0x00]);
});

test('RCALL is one word: return address is the next word', () => {
  const r = S.run(INIT + 'RCALL SUB\nHERE: RJMP HERE\nSUB: RET\n');
  const t = r.trace.find((x) => x.idx === 4);
  assert.strictEqual(t.mem[0x21ff], 0x05);
});

test('PUSH without POP: RET jumps to an address made of the pushed data', () => {
  const r = S.run(INIT + 'CALL SUB\nHERE: RJMP HERE\nSUB: PUSH R16\nRET\n');
  assert.ok(!r.ok);
  const ret = r.trace.find((t) => t.warn);
  // pops 0xFF (R16 = LOW(RAMEND)) as the high byte and 0x00 as the low byte → 0xFF00
  assert.strictEqual(ret.pc, 0xff00);
  assert.match(r.error, /ingen instruktion/);
});

test('interrupt pseudo-op pushes PC, RETI returns and continues once', () => {
  const r = S.run(INIT + 'SEI\nLDI R20,1\nINT ISR\nLDI R20,2\nHERE: RJMP HERE\nISR: PUSH R20\nPOP R20\nRETI\n');
  assert.ok(r.ok, r.error);
  const inIsr = r.trace.find((t) => t.idx === 9); // PUSH R20 in ISR
  assert.strictEqual(inIsr.I, 0);
  assert.strictEqual(inIsr.sp, 0x21fc);
  const end = S.last(r);
  assert.strictEqual(end.regs[20], 2);
  assert.strictEqual(end.I, 1);
  assert.strictEqual(end.sp, 0x21ff);
});

test('errors: LDI on R0–R15, PUSH before SP set-up, POP on empty stack, unknown label', () => {
  assert.match(S.run('LDI R5,1').error, /R16–R31/);
  assert.match(S.run('LDI R16,1\nPUSH R16').error, /SP er ikke sat op/);
  assert.match(S.run(INIT + 'POP R16').error, /tom stack/);
  assert.match(S.run(INIT + 'CALL NOWHERE').error, /findes ikke/);
  assert.match(S.run('FOO R1').error, /kender ikke/);
});

test('nested calls use 2 bytes per level', () => {
  const r = S.run(INIT + 'CALL A\nHERE: RJMP HERE\nA: CALL B\nRET\nB: NOP\nRET\n');
  assert.ok(r.ok, r.error);
  const inB = r.trace.find((t) => t.idx === 8);
  assert.strictEqual(inB.sp, 0x21fb);
  assert.strictEqual(inB.depth, 2);
});
