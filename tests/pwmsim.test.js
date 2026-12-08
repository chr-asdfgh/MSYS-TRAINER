'use strict';
// PWM simulator (L15): counter shape, pin output, events and the slide formulas.
const test = require('node:test');
const assert = require('node:assert');
const PS = require('../src/train/pwmsim.js');

const near = (a, b, r) => Math.abs(a - b) <= (r || 1e-9) * Math.max(1, Math.abs(b));
const setup = (sim) => {
  for (let i = 0; i < 20 && !sim.snap().running; i++) sim.next();
  return sim.snap();
};

test('Fast PWM, Timer 0, TOP 255, /64, OCR0A = 64 non-inverting (quiz: 976,6 Hz, 25 %)', () => {
  const sim = PS.createPwmSim({ timer: 0, fcpu: 16e6, N: 64, mode: 3, com: 2, ocr: 64 });
  const code = sim.lines.map((l) => l.code).join('\n');
  assert.match(code, /DDRB  \|= \(1<<7\);/);
  assert.match(code, /TCCR0A = 0b10000011;/);
  assert.match(code, /TCCR0B = 0b00000011;/);
  assert.match(code, /OCR0A  = 64;/);
  const I = sim.info;
  assert.strictEqual(I.kind, 'fast');
  assert.strictEqual(I.top, 255);
  assert.strictEqual(I.stepsPerPeriod, 256);
  assert.ok(near(I.f, 976.5625));
  assert.ok(near(I.duty, 64 / 255));
  const s = setup(sim);
  assert.strictEqual(s.tcnt, 0);
  assert.strictEqual(s.pin, 1, 'non-inverting: high from BOTTOM');
  sim.next(); // to the compare match
  let t = sim.snap();
  assert.strictEqual(t.event, 'match-up');
  assert.strictEqual(t.tcnt, 64);
  assert.strictEqual(t.pin, 0);
  sim.next(); // to TOP
  t = sim.snap();
  assert.strictEqual(t.event, 'top');
  assert.strictEqual(t.tcnt, 255);
  sim.next(); // BOTTOM: pin set again
  t = sim.snap();
  assert.strictEqual(t.event, 'bottom');
  assert.strictEqual(t.tcnt, 0);
  assert.strictEqual(t.pin, 1);
  assert.strictEqual(t.ticks, 256);
  assert.strictEqual(sim.pinAt(10), 1);
  assert.strictEqual(sim.pinAt(64), 0);
});

test('inverting gives 1 − OCR/TOP (quiz: 75 %)', () => {
  const sim = PS.createPwmSim({ timer: 0, fcpu: 16e6, N: 64, mode: 3, com: 3, ocr: 64 });
  assert.match(sim.lines.map((l) => l.code).join('\n'), /TCCR0A = 0b11000011;/);
  assert.ok(near(sim.info.duty, 1 - 64 / 255));
  assert.strictEqual(sim.pinAt(10), 0);
  assert.strictEqual(sim.pinAt(100), 1);
});

test('Phase Correct: counts up and down, slide formula f = f_cpu / (N · 2 · (TOP+1)) (quiz: ≈ 490 Hz)', () => {
  const sim = PS.createPwmSim({ timer: 0, fcpu: 16e6, N: 64, mode: 1, com: 2, ocr: 128 });
  const I = sim.info;
  assert.strictEqual(I.kind, 'phase');
  assert.strictEqual(I.stepsPerPeriod, 512);
  assert.ok(near(I.f, 488.28125));
  assert.strictEqual(sim.tcntAt(255), 255);
  assert.strictEqual(sim.tcntAt(256), 255, 'TOP is held one step at the turn');
  assert.strictEqual(sim.tcntAt(300), 211);
  assert.strictEqual(sim.tcntAt(511), 0);
  // symmetric pulse: high while TCNT < OCR, on both the way up and down
  assert.strictEqual(sim.pinAt(100), 1);
  assert.strictEqual(sim.pinAt(200), 0);
  assert.strictEqual(sim.pinAt(450), 1);
  setup(sim);
  const events = [];
  for (let i = 0; i < 4; i++) {
    sim.next();
    events.push(sim.snap().event);
  }
  assert.deepStrictEqual(events, ['match-up', 'top', 'match-down', 'bottom']);
});

test('Timer 1, Fast PWM 10 bit, /8 (quiz: 1953 Hz), and setOcr changes duty but not frequency', () => {
  const sim = PS.createPwmSim({ timer: 1, fcpu: 16e6, N: 8, mode: 7, com: 2, ocr: 512 });
  assert.match(sim.lines.map((l) => l.code).join('\n'), /TCCR1B = 0b00001010;/);
  assert.strictEqual(sim.info.top, 1023);
  assert.ok(near(sim.info.f, 1953.125));
  const f = sim.info.f;
  sim.setOcr(256);
  assert.ok(near(sim.info.f, f));
  assert.ok(near(sim.info.duty, 256 / 1023));
  assert.match(sim.lines.map((l) => l.code).join('\n'), /OCR1A  = 256;/);
});

test('mode 7 on Timer 0: TOP = OCR0A, PWM on OC0B; OC0A cannot be used for PWM', () => {
  const ok = PS.createPwmSim({ timer: 0, fcpu: 16e6, N: 8, mode: 7, com: 2, pin: 'B', topOcr: 99, ocr: 25 });
  const code = ok.lines.map((l) => l.code).join('\n');
  assert.match(code, /DDRG  \|= \(1<<5\);/);
  assert.match(code, /OCR0A  = 99;/);
  assert.match(code, /OCR0B  = 25;/);
  assert.strictEqual(ok.info.top, 99);
  assert.ok(near(ok.info.f, 16e6 / (8 * 100)));
  assert.ok(!ok.info.warn);
  const bad = PS.createPwmSim({ timer: 0, fcpu: 16e6, N: 8, mode: 7, com: 2, pin: 'A', topOcr: 99, ocr: 25 });
  assert.ok(bad.info.warn && /OC0B/.test(bad.info.warn));
});
