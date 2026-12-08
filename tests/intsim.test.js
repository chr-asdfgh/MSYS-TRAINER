'use strict';
// Interrupt simulator (L16): the sequence from slide 403, ISC trigger modes, enable on two
// levels, priority, and RET instead of RETI in the assembly version.
const test = require('node:test');
const assert = require('node:assert');
const IS = require('../src/train/intsim.js');

const toLoop = (sim) => {
  for (let i = 0; i < 40 && !sim.snap().inLoop; i++) sim.next();
  return sim.snap();
};
const steps = (sim, k) => {
  for (let i = 0; i < k; i++) sim.next();
  return sim.snap();
};
// run until the CPU has left the main program (interrupt) and come back
const untilMain = (sim) => {
  let left = sim.snap().ctx !== 'main';
  for (let i = 0; i < 40; i++) {
    sim.next();
    const c = sim.snap().ctx;
    if (c !== 'main') left = true;
    else if (left) return sim.snap();
  }
  return sim.snap();
};

test('C, falling edge: press → flag → PC on stack → vector, I = 0 → ISR → RETI', () => {
  const sim = IS.createIntSim({ lang: 'c', isc: 'fall' });
  const code = sim.lines.map((l) => l.code).join('\n');
  assert.match(code, /EICRA = 0b00000010;/);
  assert.match(code, /EIMSK = \(1<<INT0\);/);
  assert.match(code, /sei\(\);/);
  assert.match(code, /ISR\(INT0_vect\)/);
  let s = toLoop(sim);
  assert.strictEqual(s.I, 1);
  const sp0 = s.sp;
  sim.press();
  s = sim.snap();
  assert.strictEqual(s.intf0, 1, 'falling edge sets INTF0');
  s = steps(sim, 1); // finish instruction, push PC
  assert.strictEqual(s.ctx, 'entry');
  assert.strictEqual(s.sp, sp0 - 2, 'two bytes return address (slides)');
  s = steps(sim, 1); // jump to vector
  assert.strictEqual(s.I, 0);
  assert.strictEqual(s.intf0, 0, 'flag cleared when the ISR starts');
  assert.strictEqual(s.pc, 0x0002);
  s = untilMain(sim);
  assert.strictEqual(s.tryk, 1);
  assert.strictEqual(s.I, 1, 'RETI sets I again');
  assert.strictEqual(s.sp, sp0);
  // holding the button does not trigger again; releasing does not either (falling edge only)
  steps(sim, 4);
  sim.release();
  s = steps(sim, 4);
  assert.strictEqual(s.tryk, 1);
  assert.deepStrictEqual(s.served, ['INT0']);
});

test('any change: press and release give two interrupts', () => {
  const sim = IS.createIntSim({ lang: 'c', isc: 'any' });
  assert.match(sim.lines.map((l) => l.code).join('\n'), /EICRA = 0b00000001;/);
  toLoop(sim);
  sim.press();
  untilMain(sim);
  sim.release();
  const s = untilMain(sim);
  assert.strictEqual(s.tryk, 2);
});

test('low level: the interrupt comes again and again while the button is held', () => {
  const sim = IS.createIntSim({ lang: 'c', isc: 'low' });
  toLoop(sim);
  sim.press();
  const s = steps(sim, 30);
  assert.ok(s.tryk >= 4, `tryk = ${s.tryk}`);
  sim.release();
  const t = steps(sim, 20).tryk;
  assert.strictEqual(steps(sim, 10).tryk, t, 'stops when released');
});

test('without sei(): the flag is set but nothing happens', () => {
  const sim = IS.createIntSim({ lang: 'c', isc: 'fall', sei: false });
  assert.ok(sim.lines.some((l) => !l.exec && /sei\(\);/.test(l.code)));
  toLoop(sim);
  sim.press();
  const s = steps(sim, 10);
  assert.strictEqual(s.intf0, 1);
  assert.strictEqual(s.tryk, 0);
  assert.ok(/sei|I = 0/.test(sim.history().map((h) => h.desc).join(' ')));
});

test('without the local enable (EIMSK) nothing happens either', () => {
  const sim = IS.createIntSim({ lang: 'c', isc: 'fall', local: false });
  toLoop(sim);
  sim.press();
  const s = steps(sim, 10);
  assert.strictEqual(s.intf0, 1);
  assert.strictEqual(s.tryk, 0);
});

test('priority: INT0 and Timer 1 overflow at the same time → INT0 first (lowest vector)', () => {
  const sim = IS.createIntSim({ lang: 'c', isc: 'fall', timer: true });
  assert.match(sim.lines.map((l) => l.code).join('\n'), /ISR\(TIMER1_OVF_vect\)/);
  toLoop(sim);
  sim.both();
  const s = steps(sim, 30);
  assert.deepStrictEqual(s.served, ['INT0', 'TIMER1_OVF']);
  assert.strictEqual(s.tryk, 1);
  assert.strictEqual(s.ov, 1);
});

test('assembly: vector table, return address, and RET instead of RETI leaves I = 0', () => {
  const sim = IS.createIntSim({ lang: 'asm', isc: 'fall' });
  const code = sim.lines.map((l) => l.code).join('\n');
  assert.match(code, /\.ORG INT0addr/);
  assert.match(code, /STS  EICRA,R16/);
  assert.match(code, /RETI/);
  let s = toLoop(sim);
  sim.press();
  const retAddr = s.nextAddr;
  s = steps(sim, 1);
  assert.deepStrictEqual(s.stack.map((b) => b.val), [retAddr & 0xff, retAddr >> 8]);
  s = untilMain(sim);
  assert.strictEqual(s.tryk, 1);
  assert.strictEqual(s.I, 1);

  const bug = IS.createIntSim({ lang: 'asm', isc: 'fall', reti: false });
  assert.match(bug.lines.map((l) => l.code).join('\n'), /\bRET\b/);
  toLoop(bug);
  bug.press();
  let b = untilMain(bug);
  assert.strictEqual(b.I, 0, 'RET does not set I');
  bug.release();
  bug.press();
  b = steps(bug, 20);
  assert.strictEqual(b.tryk, 1, 'no more interrupts');
  assert.strictEqual(b.intf0, 1);
});
