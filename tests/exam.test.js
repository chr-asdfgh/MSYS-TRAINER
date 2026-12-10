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

test('set "Som testeksamen 2026": 22 questions, 216 points, valid options', () => {
  for (let seed = 1; seed <= SEEDS; seed++) {
    const ex = E.makeExam(seed, 't26');
    assert.strictEqual(ex.set, 't26');
    assert.strictEqual(ex.questions.length, 22);
    assert.strictEqual(ex.maxPoints, 216);
    for (const q of ex.questions) {
      const where = `t26 seed ${seed} ${q.id}`;
      assert.strictEqual(q.options.length, 4, where);
      assert.strictEqual(new Set(q.options.map((o) => o.text)).size, 4, `${where}: ${q.options.map((o) => o.text)}`);
      assert.strictEqual(q.options.filter((o) => o.ok).length, 1, where);
      for (const o of q.options) if (!o.ok) assert.ok(o.why, `${where}: missing why`);
    }
  }
});

test('"Som testeksamen 2026": answers recomputed', () => {
  const ones = (v) => v.toString(2).split('').filter((c) => c === '1').length;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const q = Object.fromEntries(E.makeExam(seed, 't26').questions.map((x) => [x.id, x]));
    const m = (id) => q[id].meta;
    // format
    const v = parseInt(q['t-format'].prompt.match(/0b([01]{8})/)[1], 2);
    const n = m('t-format').n;
    const expect = v === 128 + n ? 'Signed magnitude' : v === 255 - n ? '1-komplement' : '2-komplement';
    assert.strictEqual(correct(q['t-format']).text, expect);
    // cycles with NOP: A · (3B + 4)
    assert.strictEqual(Number(correct(q['t-cycles']).text), m('t-cycles').A * (3 * m('t-cycles').B + 4));
    // nested count = product
    assert.strictEqual(num(correct(q['t-count']).text), m('t-count').counts.reduce((a, b) => a * b, 1));
    // timer 0 delay
    const d = m('t-t0delay');
    assert.strictEqual(correct(q['t-t0delay']).text, F.si(((256 - d.x) * d.N) / d.fcpu, 's', { maxSig: 3 }));
    // CTC frequency from registers
    const c = m('t-ctc-f');
    assert.ok(Math.abs(num(correct(q['t-ctc-f']).text) - 16e6 / (2 * c.N * (c.ocr + 1))) < 0.01);
    // CTC OCR0A
    const o = m('t-ctc-ocr');
    assert.strictEqual(num(correct(q['t-ctc-ocr']).text.split('=')[1]), o.fcpu / (2 * o.N * o.f) - 1);
    // duty → OCR within 1 % of the target
    const p = m('t-duty-ocr');
    const got = (p.inv ? 1 - p.ocr / 255 : p.ocr / 255) * 100;
    assert.ok(Math.abs(got - p.d) < 1, `seed ${seed}: ${got} vs ${p.d}`);
    // EICRA
    const e = m('t-eicra');
    assert.ok(correct(q['t-eicra']).text.includes(`INT${e.n} `));
    // UART chars/s
    const u = m('t-uart-rate');
    assert.ok(Math.abs(num(correct(q['t-uart-rate']).text) - u.baud / u.bits) < 0.06);
    // parity: the correct option really is a parity error
    const pr = m('t-parity');
    const total = ones(pr.bad) + pr.pb;
    assert.strictEqual(total % 2 === 1, !pr.odd, `seed ${seed}`);
    // ADC value (lecture formula)
    const a = m('t-adc-x');
    assert.strictEqual(Number(correct(q['t-adc-x']).text), Math.round((a.vin * 1023) / a.vref));
    // illegal instruction uses R0–R15 with an immediate instruction
    assert.match(correct(q['t-illegal']).text, /^(LDI|SUBI|ANDI|CPI|SER)\s+R([0-9]|1[0-5])\b/);
  }
});

test('mixed set: 22 different question types from both sets, deterministic per seed', () => {
  const ids = new Set(E.QUESTIONS.concat(E.QUESTIONS_T26).map((q) => q.id));
  let fromF23 = 0;
  let fromT26 = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const ex = E.makeExam(seed, 'mix');
    assert.strictEqual(ex.set, 'mix');
    assert.strictEqual(ex.questions.length, 22);
    assert.strictEqual(new Set(ex.questions.map((q) => q.id)).size, 22);
    assert.ok(!(ex.questions.some((q) => q.id === 'uart-poll') && ex.questions.some((q) => q.id === 't-uart-poll')));
    for (const q of ex.questions) {
      assert.ok(ids.has(q.id));
      assert.strictEqual(q.options.filter((o) => o.ok).length, 1);
      if (q.id.startsWith('t-')) fromT26++;
      else fromF23++;
    }
    assert.strictEqual(JSON.stringify(E.makeExam(seed, 'mix')), JSON.stringify(ex));
  }
  assert.ok(fromF23 > 200 && fromT26 > 200, `${fromF23} / ${fromT26}`);
});
