'use strict';
// Practice exam: structure like F23 (22 questions, 214 points) and every "correct" option checked
// independently against the formulas from the notes.
const test = require('node:test');
const assert = require('node:assert');
const E = require('../src/train/exam.js');
const F = require('../src/calc/format.js');

const SEEDS = 150;
const num = (s) => Number(String(s).replace(/ /g, '').replace(/[^\d,.-]/g, '').replace(',', '.'));
const correct = (q) => q.options.find((o) => o.ok);

test('22 questions with the F23 points (214 in total), same order every time', () => {
  const ex = E.makeExam(1);
  assert.strictEqual(ex.questions.length, 22);
  assert.strictEqual(ex.maxPoints, 214);
  assert.deepStrictEqual(ex.questions.map((q) => q.points), [10, 10, 10, 8, 10, 11, 10, 8, 12, 8, 12, 10, 9, 11, 11, 10, 9, 9, 8, 10, 10, 8]);
});

test('every question: 4 distinct options, exactly one correct, a reason for each wrong one, a solution and a link', () => {
  for (let seed = 1; seed <= SEEDS; seed++) {
    const ex = E.makeExam(seed);
    for (const q of ex.questions) {
      const where = `seed ${seed} ${q.id}`;
      assert.ok(q.prompt && q.solution.length >= 1 && q.link && q.link.href.startsWith('#/'), where);
      assert.strictEqual(q.options.length, 4, where);
      assert.strictEqual(new Set(q.options.map((o) => o.text)).size, 4, `${where}: ${q.options.map((o) => o.text)}`);
      assert.strictEqual(q.options.filter((o) => o.ok).length, 1, where);
      for (const o of q.options) if (!o.ok) assert.ok(o.why, `${where}: missing why for ${o.text}`);
    }
    // same seed → same exam
    assert.strictEqual(JSON.stringify(E.makeExam(seed)), JSON.stringify(ex));
  }
});

test('numeric answers recomputed from the notes\' formulas', () => {
  for (let seed = 1; seed <= SEEDS; seed++) {
    const q = Object.fromEntries(E.makeExam(seed).questions.map((x) => [x.id, x]));
    const m = (id) => q[id].meta;
    // 1: Phase Correct, slide formula f = f_cpu / (N · 2 · (TOP+1))
    assert.ok(Math.abs(num(correct(q['pwm-phase']).text) / (m('pwm-phase').fcpu / (m('pwm-phase').N * 2 * 2 ** m('pwm-phase').bits)) - 1) < 0.01);
    // 2: ADC clock in range
    const fadc = m('adc-prescaler').fcpu / [2, 2, 4, 8, 16, 32, 64, 128][parseInt(correct(q['adc-prescaler']).text.match(/0b(\d+)/)[1], 2) & 7];
    assert.ok(fadc >= 50e3 && fadc <= 200e3, `seed ${seed}: ${fadc}`);
    // 3: CTC pin
    const c3 = m('ctc-ocr');
    assert.strictEqual(num(correct(q['ctc-ocr']).text.split('=')[1]), c3.fcpu / (2 * c3.N * c3.f) - 1);
    // 4: two's complement
    assert.strictEqual(parseInt(correct(q.twos).text.slice(2), 2), (256 - m('twos').n) & 0xff);
    // 5: duty within 3 % of the label
    assert.ok(Math.abs(num(correct(q['pwm-duty']).text) - m('pwm-duty').real) < 3);
    // 6: nested loop: A · (3B + 3) cycles
    const n6 = m('nested-loop');
    const w6 = (n6.A * (3 * n6.B + 3) / n6.fcpu) * 1e6;
    assert.ok(Math.abs(num(correct(q['nested-loop']).text) / w6 - 1) < 1e-3, `seed ${seed}: ${correct(q['nested-loop']).text} vs ${w6}`);
    // 7: UART time
    const u = m('uart-time');
    assert.ok(Math.abs(num(correct(q['uart-time']).text) / (((u.n * u.bits) / u.baud) * 1000) - 1) < 1e-3);
    // 8: single loop 3 · iterations
    assert.strictEqual(num(correct(q['loop-cycles']).text), 3 * m('loop-cycles').iter);
    // 11: TCNT1 = 65536 − steps
    assert.ok(correct(q['normal-tcnt']).text.includes(`(65536-${m('normal-tcnt').S})`));
    // 14: longest time
    const t14 = m('max-time');
    assert.strictEqual(correct(q['max-time']).text, F.si((t14.top1 * 1024) / t14.fcpu, 's', { maxSig: 3 }));
    // 17: flags
    const f17 = m('flags');
    assert.strictEqual(correct(q.flags).text, `Z = ${((f17.a + f17.b) & 0xff) === 0 ? 1 : 0} og C = ${f17.a + f17.b > 255 ? 1 : 0}`);
    // 19: write 1 to the bit
    assert.ok(correct(q['clear-flag']).text.endsWith(`0b${(1 << m('clear-flag').bit).toString(2).padStart(8, '0')};`));
  }
});

test('the assembly/stack questions behave as the code says', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const q = Object.fromEntries(E.makeExam(seed).questions.map((x) => [x.id, x]));
    // 12: run the PUSH/POP code
    let r16 = 0;
    const stack = [];
    for (const line of q['push-pop'].code.split('\n')) {
      const [op, arg] = line.trim().split(/\s+/);
      if (op === 'LDI') r16 = Number(arg.split(',')[1]);
      if (op === 'INC') r16++;
      if (op === 'DEC') r16--;
      if (op === 'PUSH') stack.push(r16);
      if (op === 'POP') r16 = stack.pop();
    }
    assert.strictEqual(Number(correct(q['push-pop']).text), r16);
    // 21: the crashing subroutine has more PUSH than POP
    const c = correct(q.subroutine).text;
    assert.ok((c.match(/PUSH/g) || []).length > (c.match(/POP/g) || []).length);
    // 18: lower vector first
    assert.ok(correct(q.priority).text.toLowerCase().startsWith(q.priority.meta.first.toLowerCase().slice(0, 8)));
  }
});
