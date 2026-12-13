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

test('set "Genererede spørgsmål": 22 new question types, valid options, deterministic', () => {
  const old = new Set(E.QUESTIONS.concat(E.QUESTIONS_T26).map((q) => q.id));
  assert.strictEqual(E.QUESTIONS_GEN.length, 22);
  assert.ok(E.QUESTIONS_GEN.every((q) => !old.has(q.id)));
  for (let seed = 1; seed <= SEEDS; seed++) {
    const ex = E.makeExam(seed, 'gen');
    assert.strictEqual(ex.set, 'gen');
    assert.strictEqual(ex.setTitle, 'Genererede spørgsmål');
    assert.strictEqual(ex.questions.length, 22);
    assert.strictEqual(ex.maxPoints, E.QUESTIONS_GEN.reduce((s, q) => s + q.points, 0));
    for (const q of ex.questions) {
      const where = `gen seed ${seed} ${q.id}`;
      assert.ok(q.prompt && q.solution.length >= 1 && q.link && q.link.href.startsWith('#/'), where);
      assert.strictEqual(q.options.length, 4, where);
      assert.strictEqual(new Set(q.options.map((o) => o.text)).size, 4, `${where}: ${q.options.map((o) => o.text)}`);
      assert.strictEqual(q.options.filter((o) => o.ok).length, 1, where);
      for (const o of q.options) if (!o.ok) assert.ok(o.why, `${where}: missing why for ${o.text}`);
    }
    assert.strictEqual(JSON.stringify(E.makeExam(seed, 'gen')), JSON.stringify(ex));
  }
});

test('"Genererede spørgsmål": answers recomputed from the notes', () => {
  const P = [0, 1, 8, 64, 256, 1024];
  const P2 = [0, 1, 8, 32, 64, 128, 256, 1024];
  const sec = (x) => F.si(x, 's', { maxSig: 3 });
  const bits = (s) => parseInt(s.match(/0b([01]{8})/)[1], 2);
  for (let seed = 1; seed <= SEEDS; seed++) {
    const q = Object.fromEntries(E.makeExam(seed, 'gen').questions.map((x) => [x.id, x]));
    const m = (id) => q[id].meta;
    const ok = (id) => correct(q[id]).text;
    // Fast PWM: f = f_cpu / (N · 256), N from the CS bits in the code
    const cs = parseInt(q['g-fastpwm'].code.match(/TCCR0B = 0b00000([01]{3})/)[1], 2);
    assert.ok(Math.abs(num(ok('g-fastpwm')) / (m('g-fastpwm').fcpu / (P[cs] * 256)) - 1) < 0.01, `seed ${seed}`);
    // Timer 2: its own prescaler list
    const c2 = parseInt(q['g-timer2'].code.match(/CS22:20 = ([01]{3})/)[1], 2);
    const x2 = Number(q['g-timer2'].code.match(/TCNT2 {2}= (\d+)/)[1]);
    assert.strictEqual(ok('g-timer2'), sec(((256 - x2) * P2[c2]) / m('g-timer2').fcpu));
    // smallest prescaler: fits, and the next smaller one does not
    const g3 = m('g-presc');
    const N3 = Number(ok('g-presc').split('=')[1]);
    const max = g3.timer === 0 ? 256 : 65536;
    assert.ok((g3.T * 16e6) / N3 <= max);
    const smaller = [1, 8, 64, 256, 1024].filter((n) => n < N3);
    assert.ok(smaller.every((n) => (g3.T * 16e6) / n > max));
    // overflows per second
    const g4 = m('g-ovf');
    assert.ok(Math.abs(num(ok('g-ovf')) / (g4.fcpu / (g4.N * g4.top1)) - 1) < 0.01);
    // UBRR = round(f_cpu / (16 or 8 · baud) − 1)
    const g5 = m('g-ubrr');
    assert.strictEqual(num(ok('g-ubrr')), Math.round(g5.fcpu / (g5.div * g5.baud) - 1));
    // baud error with the rounded UBRR
    const g6 = m('g-bauderr');
    const err = (g6.fcpu / (16 * (g6.ubrr + 1)) / g6.baud - 1) * 100;
    assert.ok(Math.abs(Number(ok('g-bauderr').replace('−', '-').replace(',', '.').replace(/[ %+]/g, '')) - err) < 0.051, `seed ${seed}`);
    // inverting PWM: (255 − OCR) / 255
    const ocr = Number(q['g-invpwm'].code.match(/OCR0A {2}= (\d+)/)[1]);
    assert.ok(Math.abs(num(ok('g-invpwm')) - ((255 - ocr) / 255) * 100) < 0.051);
    // UCSR0C bits
    const fr = m('g-frame');
    const v8 = bits(ok('g-frame'));
    assert.strictEqual((v8 >> 1) & 3, fr.data - 5);
    assert.strictEqual((v8 >> 3) & 1, fr.stop - 1);
    assert.strictEqual((v8 >> 4) & 3, { N: 0, E: 2, O: 3 }[fr.par]);
    assert.strictEqual(v8 >> 6, 0);
    // ADMUX
    const ad = m('g-admux');
    const v9 = bits(ok('g-admux'));
    assert.deepStrictEqual([v9 >> 6, (v9 >> 5) & 1, v9 & 31], [ad.ref, ad.adlar, ad.ch]);
    // ADC backwards with the lecture formula
    const g10 = m('g-adcback');
    const v10 = ok('g-adcback');
    assert.ok(Math.abs((num(v10) * (v10.includes('mV') ? 1e-3 : 1)) / ((g10.x * g10.vref) / 1023) - 1) < 0.01, v10);
    // ADLAR = 1: ADCH = N >> 2
    const g11 = m('g-adlar');
    assert.strictEqual(Number(ok('g-adlar')), Math.round((g11.vin * 1023) / 5) >> 2);
    // ADC time: 25 clocks first, 13 after
    const g12 = m('g-adctime');
    assert.ok([25, 13].includes(g12.clocks) || (g12.clocks - 25) % 13 === 0);
    assert.strictEqual(ok('g-adctime'), sec(g12.clocks / g12.fadc));
    // CP/SUB flags
    const g13 = m('g-cpflags');
    assert.strictEqual(ok('g-cpflags'), `Z = ${g13.a === g13.b ? 1 : 0} og C = ${g13.a < g13.b ? 1 : 0}`);
    // BRLO unsigned, BRLT signed
    const g14 = m('g-branch');
    const s8 = (v) => (v > 127 ? v - 256 : v);
    assert.strictEqual(ok('g-branch'), `BRLO ${g14.a < g14.b ? 'hopper' : 'hopper ikke'}, BRLT ${s8(g14.a) < s8(g14.b) ? 'hopper' : 'hopper ikke'}`);
    // return address: CALL + 2, RCALL + 1
    const g15 = m('g-retaddr');
    assert.strictEqual(parseInt(ok('g-retaddr'), 16), g15.A + (g15.op === 'CALL' ? 2 : 1));
    // SP: run the code
    let sp = 0x21ff;
    for (const line of q['g-sp'].code.split('\n')) {
      if (/\bCALL\b/.test(line)) sp -= 2;
      if (/\bPUSH\b/.test(line)) sp -= 1;
      if (/\bPOP\b/.test(line)) sp += 1;
    }
    assert.strictEqual(parseInt(ok('g-sp'), 16), sp);
    // interrupt cycles: 4 + 3 + body + 4 (PUSH/POP 2, the rest 1)
    const body = q['g-latency'].code.split('\n').filter((l) => !/RETI/.test(l)).reduce((s2, l) => s2 + (/PUSH|POP/.test(l) ? 2 : 1), 0);
    assert.strictEqual(Number(ok('g-latency')), 4 + 3 + body + 4);
    // EICRB: two bits per interrupt
    const g18 = m('g-eicrb');
    assert.strictEqual(bits(ok('g-eicrb')), g18.code << (2 * (g18.n - 4)));
    // TIMSK and ISR name
    const g19 = m('g-timsk');
    const b19 = { OVF: `TOIE${g19.n}`, COMPA: `OCIE${g19.n}A`, COMPB: `OCIE${g19.n}B` }[g19.ev];
    assert.strictEqual(ok('g-timsk'), `TIMSK${g19.n} |= (1<<${b19});  ISR(TIMER${g19.n}_${g19.ev}_vect)`);
    // volatile
    assert.match(ok('g-volatile'), /volatile/);
    // bit expression: evaluate the C expression
    const xv = bits(q['g-bitexpr'].code);
    const expr = q['g-bitexpr'].code.split('\n')[1].replace(/^uint8_t y = /, '').replace(/;$/, '').replace(/\bx\b/g, String(xv));
    assert.strictEqual(bits(ok('g-bitexpr')), Function(`return (${expr}) & 0xff`)(), `seed ${seed}: ${expr}`);
    // pull-up inputs: ~DDR & PORT
    const [ddr, port] = q['g-pullup'].code.split('\n').map(bits);
    assert.strictEqual(bits(ok('g-pullup')), ~ddr & port & 0xff);
  }
});

test('two mixed sets: "mix" only F23 + 2026, "mixall" from all sets', () => {
  const genIds = new Set(E.QUESTIONS_GEN.concat(E.QUESTIONS_GEN2).map((q) => q.id));
  let genInAll = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const mix = E.makeExam(seed, 'mix');
    assert.ok(mix.questions.every((q) => !genIds.has(q.id)), `seed ${seed}: mix has generated questions`);
    const all = E.makeExam(seed, 'mixall');
    assert.strictEqual(all.set, 'mixall');
    assert.strictEqual(all.questions.length, 22);
    assert.strictEqual(new Set(all.questions.map((q) => q.id)).size, 22);
    assert.ok(!(all.questions.some((q) => q.id === 'uart-poll') && all.questions.some((q) => q.id === 't-uart-poll')));
    genInAll += all.questions.filter((q) => genIds.has(q.id)).length;
    assert.strictEqual(JSON.stringify(E.makeExam(seed, 'mixall')), JSON.stringify(all));
  }
  // about half of the pool is generated (44 of 87 types)
  assert.ok(genInAll > 550 && genInAll < 800, String(genInAll));
});

test('set "Genererede spørgsmål 2": 22 more question types, valid options, deterministic', () => {
  const old = new Set(E.QUESTIONS.concat(E.QUESTIONS_T26, E.QUESTIONS_GEN).map((q) => q.id));
  assert.strictEqual(E.QUESTIONS_GEN2.length, 22);
  assert.ok(E.QUESTIONS_GEN2.every((q) => !old.has(q.id)));
  for (let seed = 1; seed <= SEEDS; seed++) {
    const ex = E.makeExam(seed, 'gen2');
    assert.strictEqual(ex.set, 'gen2');
    assert.strictEqual(ex.setTitle, 'Genererede spørgsmål 2');
    assert.strictEqual(ex.questions.length, 22);
    assert.strictEqual(ex.maxPoints, E.QUESTIONS_GEN2.reduce((s, q) => s + q.points, 0));
    for (const q of ex.questions) {
      const where = `gen2 seed ${seed} ${q.id}`;
      assert.ok(q.prompt && q.solution.length >= 1 && q.link && q.link.href.startsWith('#/'), where);
      assert.strictEqual(q.options.length, 4, where);
      assert.strictEqual(new Set(q.options.map((o) => o.text)).size, 4, `${where}: ${q.options.map((o) => o.text)}`);
      assert.strictEqual(q.options.filter((o) => o.ok).length, 1, where);
      for (const o of q.options) if (!o.ok) assert.ok(o.why, `${where}: missing why for ${o.text}`);
    }
    assert.strictEqual(JSON.stringify(E.makeExam(seed, 'gen2')), JSON.stringify(ex));
  }
});

test('"Genererede spørgsmål 2": answers recomputed independently', () => {
  const P = [0, 1, 8, 64, 256, 1024];
  const sec = (x) => F.si(x, 's', { maxSig: 3 });
  const b8 = (s) => parseInt(s.match(/0b([01]{8})/)[1], 2);
  const parseNum = (s) => (s.startsWith('0x') ? parseInt(s, 16) : s.startsWith('0b') ? parseInt(s.slice(2), 2) : Number(s));
  const SH = { LSL: (x) => (x * 2) % 256, LSR: (x) => Math.floor(x / 2), ASR: (x) => Math.floor(x / 2) + (x >= 128 ? 128 : 0), ROL: (x, c) => ((x * 2) % 256) + c, ROR: (x, c) => Math.floor(x / 2) + 128 * c, SWAP: (x) => (x % 16) * 16 + Math.floor(x / 16) };
  const IO = { PORTA: 2, DDRA: 1, PORTB: 5, DDRB: 4, PORTC: 8, DDRC: 7, PORTD: 11, DDRD: 10, PORTE: 14, DDRE: 13, PORTF: 17, DDRF: 16, PORTG: 20, DDRG: 19 };
  for (let seed = 1; seed <= SEEDS; seed++) {
    const q = Object.fromEntries(E.makeExam(seed, 'gen2').questions.map((x) => [x.id, x]));
    const ok = (id) => correct(q[id]).text;
    const w = `seed ${seed}`;
    // hex/bin/dec: the correct option is the same number as in the prompt
    const from = q['g2-hex'].prompt.match(/\*\*(0x[0-9A-F]{2}|0b[01]{8}|\d+)\*\*/)[1];
    assert.strictEqual(parseNum(ok('g2-hex')), parseNum(from), w);
    // 16-bit add
    const a16 = q['g2-add16'];
    if (a16.code) {
      const [a, b] = [...a16.prompt.matchAll(/0x([0-9A-F]{4})/g)].map((m) => parseInt(m[1], 16));
      assert.strictEqual(parseInt(ok('g2-add16'), 16), (a + b) % 65536, w);
    } else assert.strictEqual(ok('g2-add16'), 'ADD R20,R22\nADC R21,R23', w);
    // V and C after ADD
    const [a, b] = [...q['g2-vflag'].code.matchAll(/LDI R1[67],(\d+)/g)].map((m) => Number(m[1]));
    const s = (x) => (x >= 128 ? x - 256 : x);
    const V = s(a) + s(b) > 127 || s(a) + s(b) < -128 ? 1 : 0;
    assert.strictEqual(ok('g2-vflag'), `V = ${V} og C = ${a + b > 255 ? 1 : 0}`, w);
    // shift/rotate
    const op = q['g2-shift'].code.split(' ')[0];
    const x = b8(q['g2-shift'].prompt), c = Number(q['g2-shift'].prompt.match(/C = (\d)/)[1]);
    assert.strictEqual(b8(ok('g2-shift')), SH[op](x, c), w);
    // int8_t
    const by = parseNum(q['g2-int8'].prompt.match(/\*\*(0x[0-9A-F]{2}|0b[01]{8})\*\*/)[1]);
    assert.strictEqual(Number(ok('g2-int8').replace(F.MINUS, '-')), by - 256, w);
    // intermediate result in 16 bit
    const m = q['g2-mellem'].code.match(/x = (\d+);\nunsigned int {2}y = (\d+);\nz = x \+ \((\d+) \* y\);/);
    const [X, Y, K] = [m[1], m[2], m[3]].map(Number);
    if (q['g2-mellem'].prompt.includes('rettelse')) assert.strictEqual(ok('g2-mellem'), `z = x + (${K} * (unsigned long)y);`, w);
    else assert.strictEqual(ok('g2-mellem'), `z = ${X + ((K * Y) % 65536)}`, w);
    // big → small
    const big = Number(q['g2-trunc'].code.match(/x = (\d+);/)[1]);
    assert.strictEqual(ok('g2-trunc'), `y = ${big % 256}`, w);
    // OUT or STS
    const port = q['g2-sts'].prompt.match(/\*\*(PORT[A-L])\*\*/)[1];
    assert.strictEqual(ok('g2-sts'), /PORT[HJKL]/.test(port) ? `STS ${port},R16` : `OUT ${port},R16`, w);
    // SBI/CBI: the register must have I/O address below 0x20
    const sreg = ok('g2-sbi').match(/^[SC]BI (\w+),/)[1];
    assert.ok(IO[sreg] !== undefined && IO[sreg] < 0x20, `${w}: ${sreg}`);
    // loop count: n · (NOPs + 3) = cycles
    const C = Number(q['g2-loopn'].prompt.match(/præcis \*\*(\d+) cyklusser/)[1]);
    const nops = (q['g2-loopn'].code.match(/NOP/g) || []).length;
    assert.strictEqual(Number(ok('g2-loopn').match(/,(\d+)/)[1]) * (nops + 3), C, w);
    // CLKPR: only works right after CLKPCE = 1
    const f0 = num(q['g2-clkpr'].prompt.match(/\*\*([\d,]+\s?MHz)\*\*/)[1]) * 1e6;
    const cl = q['g2-clkpr'].code;
    const cps = parseInt(cl.match(/0b0000([01]{4});$/)[1], 2);
    assert.strictEqual(ok('g2-clkpr'), F.si(cl.includes('0b10000000') ? f0 / 2 ** cps : f0, 'Hz'), w);
    // 16-bit registers: write H first, read L first
    const o16 = ok('g2-16bit');
    if (q['g2-16bit'].prompt.includes('læses')) assert.ok(/^LDS {2}R16,\w+L\nLDS {2}R17,\w+H$/.test(o16), w);
    else assert.ok(/STS {2}\w+H,R17\nSTS {2}\w+L,R16$/.test(o16), w);
    // CTC: t = N · (OCR1A + 1) / f
    const ct = q['g2-ctcisr'];
    const fct = num(ct.prompt.match(/\*\*([\d,]+\s?MHz)\*\*/)[1]) * 1e6;
    const Nct = P[parseInt(ct.code.match(/TCCR1B = 0b00001([01]{3})/)[1], 2)];
    const ocr = Number(ct.code.match(/OCR1A {2}= (\d+)/)[1]);
    assert.strictEqual(ok('g2-ctcisr'), sec((Nct * (ocr + 1)) / fct), w);
    // Fast PWM, TOP = ICR1
    const ic = q['g2-icr1'].code;
    const fp = 16e6 / (P[parseInt(ic.match(/TCCR1B = 0b00011([01]{3})/)[1], 2)] * (Number(ic.match(/ICR1 {3}= (\d+)/)[1]) + 1));
    assert.ok(Math.abs(num(ok('g2-icr1')) / fp - 1) < 0.01, w);
    // WGM bits
    const wc = q['g2-wgm'].code;
    const wgm = (b8(wc.split('\n')[0]) & 3) | ((b8(wc.split('\n')[1]) >> 3) & 1) * 4;
    assert.ok(ok('g2-wgm').startsWith(`Mode ${wgm}:`), w);
    // ISR in assembly: save R16 first, then SREG, end with RETI
    assert.ok(/^PUSH R16\nIN {3}R16,SREG\nPUSH R16\n[\s\S]*OUT {2}SREG,R16\nPOP {2}R16\nRETI$/.test(ok('g2-israsm')), w);
    // UCSRnB
    const ub = q['g2-ucsrb'].prompt, ubv = b8(ok('g2-ucsrb'));
    assert.strictEqual(!!(ubv & 0x10), ub.includes('modtage'), w);
    assert.strictEqual(!!(ubv & 0x08), ub.includes('sende'), w);
    assert.strictEqual(!!(ubv & 0x80), ub.includes('give interrupt'), w);
    assert.strictEqual(ubv & 0x67, 0, w);
    // receive: wait while RXC (bit 7) = 0, with parentheses
    assert.ok(/^while \(\(UCSR\dA & 0b10000000\) == 0\)/.test(ok('g2-rxc')), w);
    // ADC8–15: MUX5 in ADCSRB
    const ch = Number(q['g2-mux5'].prompt.match(/ADC(\d+)/)[1]);
    const [admux, adcsrb] = [...ok('g2-mux5').matchAll(/0b([01]{8})/g)].map((mm) => parseInt(mm[1], 2));
    assert.deepStrictEqual([admux, adcsrb], [0x40 | (ch - 8), 0x08], w);
    // data address = I/O address + 0x20
    const ad = q['g2-addr'];
    if (ad.meta.kind === 'addr') assert.strictEqual(parseInt(ok('g2-addr'), 16), parseInt(ad.prompt.match(/\*\*(0x[0-9A-F]{2})\*\*/)[1], 16) + 0x20, w);
  }
});

test('set "Genererede spørgsmål 3": 22 more question types, valid options, deterministic', () => {
  const old = new Set(E.QUESTIONS.concat(E.QUESTIONS_T26, E.QUESTIONS_GEN, E.QUESTIONS_GEN2).map((q) => q.id));
  assert.strictEqual(E.QUESTIONS_GEN3.length, 22);
  assert.ok(E.QUESTIONS_GEN3.every((q) => !old.has(q.id)));
  for (let seed = 1; seed <= 1500; seed++) {
    const ex = E.makeExam(seed, 'gen3');
    assert.strictEqual(ex.setTitle, 'Genererede spørgsmål 3');
    assert.strictEqual(ex.questions.length, 22);
    for (const q of ex.questions) {
      const where = `gen3 seed ${seed} ${q.id}`;
      assert.ok(q.prompt && q.solution.length >= 1 && q.link && q.link.href.startsWith('#/'), where);
      assert.strictEqual(new Set(q.options.map((o) => o.text)).size, 4, `${where}: ${q.options.map((o) => o.text)}`);
      assert.strictEqual(q.options.filter((o) => o.ok).length, 1, where);
      for (const o of q.options) if (!o.ok) assert.ok(o.why, `${where}: missing why for ${o.text}`);
      assert.ok(!/undefined|NaN|\[object/.test(JSON.stringify([q.prompt, q.code || '', q.options, q.solution])), where);
    }
    if (seed < 50) assert.strictEqual(JSON.stringify(E.makeExam(seed, 'gen3')), JSON.stringify(ex));
  }
});

test('"alle" draws from set 3 too, "mixall" still gives the sets from before set 3', () => {
  const g3 = new Set(E.QUESTIONS_GEN3.map((q) => q.id));
  let n = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const ids = E.makeExam(seed, 'alle').questions.map((q) => q.id);
    assert.strictEqual(new Set(ids).size, 22);
    n += ids.filter((i) => g3.has(i)).length;
    assert.ok(E.makeExam(seed, 'mixall').questions.every((q) => !g3.has(q.id)));
  }
  assert.ok(n > 150, String(n));
  // pinned: an attempt saved before set 3 must show the same questions again
  assert.deepStrictEqual(E.makeExam(4040, 'mixall').questions.slice(0, 4).map((q) => q.id), ['buttons', 't-c-asm', 't-count', 'g-bitexpr']);
});

test('"Genererede spørgsmål 3": answers recomputed from the code shown', () => {
  const P = [0, 1, 8, 64, 256, 1024];
  const s3 = (x) => F.num(x, { maxSig: 3 });
  const sec = (x) => F.si(x, 's', { maxSig: 3 });
  const b = (text, name) => parseInt(text.match(new RegExp(name + '\\s*=\\s*0b([01]{8})'))[1], 2);
  const d = (text, name) => Number(text.match(new RegExp(name + '\\s*=\\s*(\\d+)'))[1]);
  const REF = ['AREF', 'AVCC', 'intern 1,1 V', 'intern 2,56 V'];
  const MODES = { 0: 'Normal', 1: 'Phase Correct 8', 2: 'Phase Correct 9', 3: 'Phase Correct 10', 4: 'CTC, TOP = OCR1A', 5: 'Fast PWM 8', 6: 'Fast PWM 9', 7: 'Fast PWM 10', 10: 'Phase Correct, TOP = ICR1', 11: 'Phase Correct, TOP = OCR1A', 12: 'CTC, TOP = ICR1', 14: 'Fast PWM, TOP = ICR1', 15: 'Fast PWM, TOP = OCR1A' };
  const OC = { OC0A: 'B7', OC0B: 'G5', OC1A: 'B5', OC1B: 'B6', OC1C: 'B7', OC2A: 'B4', OC2B: 'H6', OC3A: 'E3', OC3B: 'E4', OC3C: 'E5', OC4A: 'H3', OC4B: 'H4', OC4C: 'H5', OC5A: 'L3', OC5B: 'L4', OC5C: 'L5' };
  const fcpu = (q) => Number(q.prompt.match(/\*\*(\d+).MHz\*\*/)[1]) * 1e6;
  for (let seed = 1; seed <= 400; seed++) {
    const q = Object.fromEntries(E.makeExam(seed, 'gen3').questions.map((x) => [x.id, x]));
    const eq = (id, want) => assert.strictEqual(correct(q[id]).text, want, `seed ${seed} ${id}`);
    let c = q['g3-kanal'].code;
    eq('g3-kanal', `ADC${(b(c, 'ADMUX') % 32) + (b(c, 'ADCSRB') & 8)} med ${REF[b(c, 'ADMUX') >> 6]} som reference`);
    const u = b(q['g3-ramme'].code, 'UCSR\\dC');
    assert.ok(correct(q['g3-ramme']).text.endsWith(`(${5 + ((u >> 1) & 3)}${['N', '?', 'E', 'O'][(u >> 4) & 3]}${1 + ((u >> 3) & 1)})`));
    eq('g3-graense', `Cirka ${s3((Number(q['g3-graense'].code.match(/>= (\d+)/)[1]) * 4 * 5) / 1023)} V`);
    c = q['g3-blink'].code;
    eq('g3-blink', F.si(16e6 / (P[b(c, 'TCCR1B') & 7] * (d(c, 'OCR1A') + 1)) / Number(c.match(/n == (\d+)/)[1]) / 2, 'Hz', { maxSig: 3 }));
    c = q['g3-ovftid'].code;
    eq('g3-ovftid', `Cirka ${sec(((65536 - d(c, 'TCNT1')) * P[b(c, 'TCCR1B') & 7]) / fcpu(q['g3-ovftid']))}`);
    c = q['g3-wgm1'].code;
    const w = ((b(c, 'TCCR1B') >> 3) & 3) * 4 + (b(c, 'TCCR1A') & 3);
    assert.ok(correct(q['g3-wgm1']).text.startsWith(`Mode ${w}: ${MODES[w]}`), `seed ${seed} wgm ${w}`);
    // pulse: simulate the counter formula duty = OCR/TOP
    c = q['g3-puls'].code;
    const T = (P[b(c, 'TCCR1B') & 7] * (d(c, 'ICR1') + 1)) / 16e6;
    const shown = correct(q['g3-puls']).text;
    const meant = q['g3-puls'].meta.t;
    assert.ok(Math.abs((d(c, 'OCR1A') / d(c, 'ICR1')) * T - meant) / meant < 0.01 && shown === `Cirka ${sec(meant)}`, `seed ${seed} puls`);
    // run the 8-bit loop
    c = q['g3-rundt'].code;
    let r16 = Number(c.match(/R16,(\d+)/)[1]), n = 0;
    do {
      n++;
      r16 = (r16 + (/DEC/.test(c) ? 255 : 1)) % 256;
    } while (r16 !== 0);
    eq('g3-rundt', `${n} gange`);
    // run the PUSHes
    c = q['g3-stackadr'].code;
    const [hi, lo] = [...c.matchAll(/LDI {2}R20,0x([0-9A-F]{2})/g)].map((m) => parseInt(m[1], 16));
    let sp = hi * 256 + lo;
    const mem = {};
    for (const m of c.matchAll(/PUSH (R\d+)/g)) mem[m[1]] = sp--;
    const reg = q['g3-stackadr'].prompt.match(/\*\*(R\d+)\*\*/)[1];
    const h4 = (x) => '0x' + x.toString(16).toUpperCase().padStart(4, '0');
    eq('g3-stackadr', `${reg} ligger på ${h4(mem[reg])}, og SP = ${h4(sp)}`);
    // SBRS/SBRC
    const k = q['g3-skip'].code.match(/R16,0b([01]{8})\nLDI {2}R20,(\d+)\nSBR(S|C) R16,(\d)\nLDI {2}R20,(\d+)/);
    const bit = k[1][7 - Number(k[4])];
    eq('g3-skip', String(Number(bit === (k[3] === 'S' ? '1' : '0') ? k[2] : k[5]) + 1));
    const pin = OC[q['g3-ocben'].prompt.match(/OC\d[ABC]/)[0]];
    eq('g3-ocben', `DDR${pin[0]} |= (1<<${pin[1]});`);
    const a = b(q['g3-adcsra'].code, 'ADCSRA');
    const at = correct(q['g3-adcsra']).text;
    assert.ok(a & 128 && at.includes('og starter') === !!(a & 64) && at.includes('slået til') === !!(a & 8) && at.endsWith(`/${2 ** (a & 7)}.`), `seed ${seed} adcsra`);
    const bm = q['g3-bits'].code.match(/0b([01]{8});[^<]*<<(\d)[^<]*<<(\d)[^<]*<<(\d)/);
    const bits = bm[1].split('');
    bits[7 - bm[2]] = '1';
    bits[7 - bm[3]] = '0';
    bits[7 - bm[4]] = bits[7 - bm[4]] === '1' ? '0' : '1';
    eq('g3-bits', '0b' + bits.join(''));
    c = q['g3-heltal'].code;
    if (/int p/.test(c)) eq('g3-heltal', 'p = 0');
    else eq('g3-heltal', `z = ${Math.trunc(d(c, 'a') / d(c, 'b')) * d(c, 'c')}`);
    // run the for loop with the declared type
    const l = q['g3-loekke'].code.match(/unsigned (char|int) i;\nfor \(i = (\d+); i (<=|>=|<) (\d+); i(\+\+|--)\)/);
    const mod = l[1] === 'char' ? 256 : 65536;
    let i = Number(l[2]), count = 0;
    const test1 = (x) => (l[3] === '<' ? x < l[4] : l[3] === '<=' ? x <= l[4] : x >= l[4]);
    while (test1(i) && count < 70000) {
      count++;
      i = (i + (l[5] === '++' ? 1 : mod - 1)) % mod;
    }
    eq('g3-loekke', count >= 70000 ? 'Løkken stopper aldrig' : `${count} gange`);
    // exactly one of the four things is wrong, and it is the one in the answer
    c = q['g3-fejl'].code;
    const int = Number(q['g3-fejl'].prompt.match(/INT(\d)/)[1]);
    const bugs = [!/sei\(\);/.test(c) && 'sei()', b(c, 'EIMSK') !== 1 << int && 'EIMSK', !c.includes(`ISR(INT${int}_vect)`) && 'ISR', /DDRB\s*= 0x00/.test(c) && 'Port B'].filter(Boolean);
    assert.strictEqual(bugs.length, 1, `seed ${seed} fejl`);
    assert.ok(correct(q['g3-fejl']).text.startsWith(bugs[0]), `seed ${seed} fejl`);
    assert.strictEqual((b(c, 'EICRA') >> (2 * int)) & 3, 2);
    c = q['g3-baud'].code;
    eq('g3-baud', `Cirka ${s3(fcpu(q['g3-baud']) / ((b(c, 'UCSR0A') & 2 ? 8 : 16) * (d(c, 'UBRR0') + 1)))} baud`);
    const line = q['g3-linje'].prompt.match(/\*\*0 ([01]{8}) 1\*\*/)[1];
    const byte = line.split('').reduce((s, x, j) => s + Number(x) * 2 ** j, 0);
    eq('g3-linje', '0x' + byte.toString(16).toUpperCase().padStart(2, '0'));
    const p = q['g3-sensor'].prompt;
    const vr = Number(p.match(/\*\*[^*]*?([\d,]+) V\*\* som/)[1].replace(',', '.'));
    const adc = p.match(/ADC-værdien er \*\*(\d+)/), tmp = p.match(/Temperaturen er \*\*(\d+)/);
    eq('g3-sensor', adc ? `Cirka ${Math.round(((adc[1] * vr) / 1023) * 100)} °C` : `Cirka ${Math.round(((tmp[1] / 100) * 1023) / vr)}`);
    eq('g3-pulser', String((d(q['g3-pulser'].code, 'TCNT0') + Number(q['g3-pulser'].prompt.match(/(\d+) pulser/)[1])) % 256));
    const asc = q['g3-ascii'];
    if (/char s\[\]/.test(asc.code)) eq('g3-ascii', `${Buffer.byteLength(asc.code.match(/"(.*)"/)[1]) + 1} byte`);
    else if (/SendChar/.test(asc.code)) eq('g3-ascii', String(String(d(asc.code, 'x')).charCodeAt(0)));
    else eq('g3-ascii', `x = ${asc.prompt.match(/\*\*(\d)\*\*/)[1]}`);
    c = q['g3-fcpu'].code;
    eq('g3-fcpu', `${F.num((Number(c.match(/_delay_ms\((\d+)/)[1]) * Number(c.match(/F_CPU (\d+)/)[1])) / fcpu(q['g3-fcpu']))} ms`);
  }
});
