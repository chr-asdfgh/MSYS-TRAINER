'use strict';
// Timer drills ("antal trin først"): every expected answer is recomputed here from the
// exercise's meta with the plain formulas from the notes (L13 §5b, L14 §2, L15 §2).
const test = require('node:test');
const assert = require('node:assert');
const TT = require('../src/train/timer.js');
const { checkField, formatExpected } = require('../src/train/check.js');

const SEEDS = 300;
const PRESC = { 0: [1, 8, 64, 256, 1024], 1: [1, 8, 64, 256, 1024], 2: [1, 8, 32, 64, 128, 256, 1024], 3: [1, 8, 64, 256, 1024] };
const top1 = (bits) => (bits === 8 ? 256 : 65536);
const near = (a, b, rel) => Math.abs(a - b) <= (rel || 1e-9) * Math.max(1, Math.abs(b));

function each(kind, fn) {
  const def = TT.KINDS[kind];
  assert.ok(def && def.title && def.desc && typeof def.make === 'function', kind);
  for (let seed = 1; seed <= SEEDS; seed++) {
    const ex = def.make(seed);
    assert.strictEqual(ex.kind, kind);
    assert.strictEqual(ex.seed, seed);
    assert.ok(ex.prompt && ex.fields.length >= 1 && ex.solution.length >= 2, `${kind} ${seed}`);
    for (const f of ex.fields) {
      assert.ok(Number.isFinite(f.expected), `${kind} ${seed}: expected ${f.expected}`);
      // the shown answer must be accepted by the checker
      assert.ok(checkField(f, formatExpected(f).replace(/ /g, ' ')).ok, `${kind} ${seed}: ${formatExpected(f)} not accepted`);
    }
    // same seed → same exercise
    assert.deepStrictEqual(JSON.stringify(def.make(seed)), JSON.stringify(ex));
    fn(ex, ex.meta, seed);
  }
}

test('all seven kinds exist, in teaching order', () => {
  assert.deepStrictEqual(Object.keys(TT.KINDS), ['tsteps', 'tnorm', 'tnormback', 'tctc', 'tctcback', 'tpresc', 'tpwm']);
});

test('tsteps: tick time and number of steps', () => {
  const asks = new Set();
  each('tsteps', (ex, m) => {
    asks.add(m.ask);
    const f = ex.fields[0];
    if (m.ask === 'tick') assert.ok(near(f.expected, m.N / m.fcpu));
    else {
      assert.strictEqual(f.expected, Math.round((m.T * m.fcpu) / m.N));
      assert.ok(near((m.T * m.fcpu) / m.N, f.expected, 1e-9), 'whole number of steps');
    }
  });
  assert.deepStrictEqual([...asks].sort(), ['steps', 'tick']);
});

test('tnorm: start value from a time or an overflow frequency', () => {
  const asks = new Set();
  each('tnorm', (ex, m) => {
    asks.add(m.T != null ? 'T' : 'f');
    assert.ok(PRESC[m.timer].includes(m.N));
    const steps = m.T != null ? (m.T * m.fcpu) / m.N : m.fcpu / (m.N * m.f);
    assert.ok(near(steps, Math.round(steps)), `whole steps ${steps}`);
    const x = top1(m.bits) - Math.round(steps);
    assert.strictEqual(ex.fields[0].expected, x);
    assert.ok(x >= 0 && x < top1(m.bits));
    assert.ok(ex.prompt.includes(`Timer ${m.timer}`));
  });
  assert.deepStrictEqual([...asks].sort(), ['T', 'f']);
});

test('tnormback: delay or overflow frequency from a start value', () => {
  const asks = new Set();
  each('tnormback', (ex, m) => {
    asks.add(m.ask);
    const steps = top1(m.bits) - m.x;
    const T = (steps * m.N) / m.fcpu;
    assert.ok(near(ex.fields[0].expected, m.ask === 'T' ? T : 1 / T));
  });
  assert.deepStrictEqual([...asks].sort(), ['T', 'f']);
});

test('tctc: OCR from a pin (toggle) or match frequency', () => {
  const asks = new Set();
  each('tctc', (ex, m) => {
    asks.add(m.target);
    const k = m.target === 'pin' ? 2 : 1;
    const ocr = Math.round(m.fcpu / (k * m.N * m.f)) - 1;
    assert.strictEqual(ex.fields[0].expected, ocr);
    assert.ok(ocr >= 0 && ocr < top1(m.bits), `seed range ${ocr}`);
    if (m.target === 'pin') assert.match(ex.prompt, /toggle/i);
  });
  assert.deepStrictEqual([...asks].sort(), ['match', 'pin']);
});

test('tctcback: pin frequency, ISR frequency or ISR period from OCR ("toggle eller ej")', () => {
  const asks = new Set();
  each('tctcback', (ex, m) => {
    asks.add(m.ask);
    const fMatch = m.fcpu / (m.N * (m.ocr + 1));
    const want = m.ask === 'pin' ? fMatch / 2 : m.ask === 'match' ? fMatch : 1 / fMatch;
    assert.ok(near(ex.fields[0].expected, want));
  });
  assert.deepStrictEqual([...asks].sort(), ['match', 'period', 'pin']);
});

test('tpresc: smallest prescaler that fits, incl. the Timer 2 list', () => {
  const answers = new Set();
  let timer2 = 0;
  each('tpresc', (ex, m) => {
    const list = PRESC[m.timer];
    const fits = (N) => (m.mode === 'normal' ? (m.T * m.fcpu) / N <= top1(m.bits) : m.fcpu / (2 * N * m.f) <= top1(m.bits));
    const smallest = list.find(fits);
    assert.ok(smallest, `seed: nothing fits`);
    assert.strictEqual(ex.fields[0].expected, smallest);
    answers.add(smallest);
    if (m.timer === 2) timer2++;
  });
  assert.ok(answers.size >= 4, `varied answers: ${[...answers]}`);
  assert.ok(timer2 > 10, 'Timer 2 appears');
});

test('tpwm: frequency (fast / phase correct, slide formulas), duty and OCR', () => {
  const asks = new Set();
  each('tpwm', (ex, m) => {
    asks.add(m.ask + (m.ask === 'f' ? '-' + m.type : ''));
    const f = ex.fields[0];
    if (m.ask === 'f') {
      const steps = m.type === 'fast' ? m.top + 1 : 2 * (m.top + 1);
      assert.ok(near(f.expected, m.fcpu / (m.N * steps)));
    } else if (m.ask === 'duty') {
      const d = m.ocr / m.top;
      assert.ok(near(f.expected, (m.inverting ? 1 - d : d) * 100));
    } else {
      assert.strictEqual(f.expected, Math.round(m.duty * m.top));
      assert.strictEqual(f.tol, 1);
    }
  });
  assert.deepStrictEqual([...asks].sort(), ['duty', 'f-fast', 'f-phase', 'ocr']);
});

test('solutions use the two-step method and name it', () => {
  for (const kind of Object.keys(TT.KINDS)) {
    if (kind === 'tsteps') continue;
    const ex = TT.KINDS[kind].make(7);
    assert.ok(ex.solution.some((s) => /antal trin/i.test(s)), `${kind}: ${ex.solution.join(' | ')}`);
  }
});

test('Normal and CTC exercises carry simulator settings', () => {
  for (const kind of ['tnorm', 'tnormback', 'tctc', 'tctcback']) {
    const ex = TT.KINDS[kind].make(11);
    assert.ok(ex.sim && ['normal', 'ctc'].includes(ex.sim.mode), kind);
    assert.ok(Number.isInteger(ex.sim.timer) && ex.sim.fcpu > 0 && ex.sim.N > 0, kind);
    if (ex.sim.mode === 'normal') assert.ok(Number.isInteger(ex.sim.tcnt));
    else assert.ok(Number.isInteger(ex.sim.ocr));
  }
});
