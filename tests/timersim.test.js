'use strict';
// Timer simulator (Normal and CTC) and ADC simulator: the models behind the "Simulering" pages.
const test = require('node:test');
const assert = require('node:assert');
const TS = require('../src/train/timersim.js');
const AS = require('../src/train/adcsim.js');

const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
function runAll(sim, max) {
  for (let i = 0; i < (max || 1000) && !sim.snap().done; i++) sim.next();
  return sim.snap();
}

test('Normal: L13 example, 1 ms on Timer 0 (TCNT0 = 6, /64), two delays', () => {
  const sim = TS.createTimerSim({ mode: 'normal', timer: 0, fcpu: 16e6, N: 64, tcnt: 6 });
  assert.match(sim.lines.map((l) => l.code).join('\n'), /TCNT0  = 6;[\s\S]*TCCR0B = 0b00000011;[\s\S]*while \(\(TIFR0 & \(1<<TOV0\)\) == 0\) \{\}[\s\S]*TIFR0  = \(1<<TOV0\);/);
  let s = sim.snap();
  assert.strictEqual(s.regs.tcnt, 0, 'reset value before the first line');
  sim.next(); // TCNT0 = 6
  s = sim.snap();
  assert.strictEqual(s.regs.tcnt, 6);
  assert.match(s.desc, /250 trin/);
  sim.next(); // TCCR0A
  sim.next(); // TCCR0B: start
  assert.ok(sim.snap().running);
  sim.next(); // while: waiting
  s = sim.snap();
  assert.ok(s.waiting && s.regs.tov === 0);
  sim.tick(10);
  s = sim.snap();
  assert.strictEqual(s.regs.tcnt, 16);
  assert.strictEqual(s.count, 10);
  sim.tick(1000); // stops at the overflow
  s = sim.snap();
  assert.strictEqual(s.event, 'ovf');
  assert.strictEqual(s.regs.tcnt, 0);
  assert.strictEqual(s.regs.tov, 1);
  assert.strictEqual(s.count, 250);
  assert.ok(near(s.countTime, 1e-3));
  assert.ok(!s.waiting);
  s = runAll(sim);
  assert.deepStrictEqual(s.delays.map((d) => d.steps), [250, 250]);
  assert.ok(s.delays.every((d) => near(d.time, 1e-3)));
  assert.strictEqual(s.regs.tov, 0, 'flag cleared at the end');
  assert.ok(!s.warn);
});

test('Normal: forgetting to clear TOV makes the second delay end at once', () => {
  const sim = TS.createTimerSim({ mode: 'normal', timer: 0, fcpu: 16e6, N: 64, tcnt: 6, clearFlag: false });
  assert.ok(!sim.lines.some((l) => l.exec && /TIFR0  =/.test(l.code)), 'clear line is not executed');
  const s = runAll(sim);
  assert.deepStrictEqual(s.delays.map((d) => d.steps), [250, 0]);
  assert.ok(sim.history().some((h) => h.warn && /allerede 1/.test(h.desc)));
});

test('Normal: 16-bit Timer 1, 3 s (slides), and back() restores the previous step', () => {
  const sim = TS.createTimerSim({ mode: 'normal', timer: 1, fcpu: 16e6, N: 1024, tcnt: 18661 });
  for (let i = 0; i < 4; i++) sim.next();
  const before = JSON.stringify(sim.snap());
  sim.next(); // run to overflow
  const s = sim.snap();
  assert.strictEqual(s.count, 46875);
  assert.ok(near(s.countTime, 3));
  sim.back();
  assert.strictEqual(JSON.stringify(sim.snap()), before);
  assert.match(sim.lines.find((l) => /TCCR1B/.test(l.code)).code, /0b00000101/);
});

test('Normal: the timer stops counting after TCCRnB = 0', () => {
  const sim = TS.createTimerSim({ mode: 'normal', timer: 2, fcpu: 16e6, N: 32, tcnt: 0 });
  for (let i = 0; i < 6; i++) sim.next();
  const s = sim.snap();
  assert.ok(!s.running);
  assert.strictEqual(sim.canTick(), false);
  assert.match(sim.lines.find((l) => /TCCR2B = 0b/.test(l.code)).code, /0b00000011/, 'Timer 2: /32 = CS 011');
});

test('CTC: 1 kHz on OC0A (OCR0A = 124, /64), ISR count and pin toggles', () => {
  const sim = TS.createTimerSim({ mode: 'ctc', timer: 0, fcpu: 16e6, N: 64, ocr: 124 });
  const code = sim.lines.map((l) => l.code).join('\n');
  assert.match(code, /DDRB  \|= \(1<<7\);/);
  assert.match(code, /TCCR0A = 0b01000010;/);
  assert.match(code, /OCR0A  = 124;/);
  assert.match(code, /TCCR0B = 0b00000011;/);
  let i = 0;
  while (!sim.snap().waiting && i++ < 20) sim.next();
  assert.strictEqual(sim.snap().regs.tcnt, 0);
  for (let k = 0; k < 4; k++) sim.next();
  const s = sim.snap();
  assert.strictEqual(s.matches, 4);
  assert.strictEqual(s.isr, 4);
  assert.strictEqual(s.pinEdges.length, 4);
  assert.strictEqual(s.pin, 0, 'four toggles: back to low');
  assert.strictEqual(s.ticks, 4 * 125);
  assert.ok(near(s.fMatch, 2000) && near(s.fPin, 1000));
  sim.tick(5);
  assert.strictEqual(sim.snap().regs.tcnt, 5);
  assert.strictEqual(sim.snap().regs.ocf, 0, 'OCF cleared automatically by the ISR');
});

test('CTC: Timer 1 mode 4 registers, and missing DDR gives no signal on the pin', () => {
  const sim = TS.createTimerSim({ mode: 'ctc', timer: 1, fcpu: 4e6, N: 8, ocr: 249, ddr: false });
  const code = sim.lines.map((l) => l.code).join('\n');
  assert.match(code, /TCCR1A = 0b01000000;/);
  assert.match(code, /TCCR1B = 0b00001010;/);
  let i = 0;
  while (!sim.snap().waiting && i++ < 20) sim.next();
  sim.next();
  sim.next();
  const s = sim.snap();
  assert.strictEqual(s.matches, 2);
  assert.strictEqual(s.pinEdges.length, 0, 'no edges on the pin without DDR');
  assert.ok(s.warn && /DDR/.test(s.desc));
});

test('timer: graph points follow TCNT', () => {
  const sim = TS.createTimerSim({ mode: 'normal', timer: 0, fcpu: 16e6, N: 8, tcnt: 56 });
  for (let i = 0; i < 5; i++) sim.next();
  const pts = sim.snap().points;
  assert.deepStrictEqual(pts.slice(0, 3), [[0, 56], [200, 256], [200, 0]]);
});

test('ADC: 2,5 V of 5 V (lecture formula: 2,5 · 1023 / 5 = 511,5 → 512), ADLAR = 0', () => {
  const sim = AS.createAdcSim({ vin: 2.5, ref: 'avcc', fcpu: 16e6, adps: 7, adlar: false });
  assert.match(sim.lines.map((l) => l.code).join("\n"), /ADMUX  = 0b01000000;/);
  assert.match(sim.lines.map((l) => l.code).join("\n"), /ADCSRA = 0b10000111;/);
  const s = runAll(sim);
  assert.strictEqual(s.result, 512);
  assert.strictEqual(s.regs.adch, 512 >> 8);
  assert.strictEqual(s.regs.adcl, 512 & 0xff);
  assert.strictEqual(s.x, 512);
  assert.deepStrictEqual(s.conversions.map((c) => c.clocks), [25, 13]);
  assert.ok(near(s.fAdc, 125e3));
  assert.ok(near(s.conversions[1].time, 104e-6));
});

test('ADC: successive approximation decides bit 9 → 0 and ends on the result', () => {
  const sim = AS.createAdcSim({ vin: 3.1, ref: 'avcc', fcpu: 16e6, adps: 7, adlar: false });
  const target = Math.round((3.1 * 1023) / 5);
  const steps = [];
  for (let i = 0; i < 200 && !sim.snap().done; i++) {
    sim.next();
    const s = sim.snap();
    if (s.sar && s.sar.bit != null && !steps.some((x) => x.conv === s.conv && x.bit === s.sar.bit)) steps.push({ conv: s.conv, bit: s.sar.bit, keep: s.sar.keep, value: s.sar.value });
  }
  const first = steps.filter((x) => x.conv === 1);
  assert.deepStrictEqual(first.map((x) => x.bit), [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  assert.strictEqual(first[9].value, target);
  for (const x of first) assert.strictEqual(x.keep, ((target >> x.bit) & 1) === 1);
});

test('ADC: ADLAR = 1 left-adjusts (x = ADCH = 8 bit), clock warning and saturation', () => {
  const sim = AS.createAdcSim({ vin: 4, ref: 'avcc', fcpu: 16e6, adps: 6, adlar: true });
  assert.match(sim.lines.map((l) => l.code).join("\n"), /ADMUX  = 0b01100000;/);
  const s = runAll(sim);
  const n = Math.round((4 * 1023) / 5); // 818
  assert.strictEqual(s.result, n);
  assert.strictEqual(s.regs.adch, n >> 2);
  assert.strictEqual(s.regs.adcl, (n & 3) << 6);
  assert.strictEqual(s.x, n >> 2);
  assert.ok(s.warnings.some((w) => /250\skHz/.test(w)), s.warnings.join());
  const sat = runAll(AS.createAdcSim({ vin: 1.5, ref: '1v1', fcpu: 16e6, adps: 7, adlar: false }));
  assert.strictEqual(sat.result, 1023);
  assert.match(AS.createAdcSim({ vin: 1, ref: '1v1', fcpu: 16e6, adps: 7 }).lines.map((l) => l.code).join("\n"), /0b10000000/);
});
