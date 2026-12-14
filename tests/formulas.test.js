// Formula engine behind the "Formler" page: every formula can be solved for each of its
// variables, auto prescaler picks the smallest that fits, and the numbers agree with the
// original calculator modules.
const test = require('node:test');
const assert = require('node:assert/strict');
const FX = require('../src/calc/formulas.js');
const ctc = require('../src/calc/ctc.js');
const normal = require('../src/calc/normal.js');
const pwm = require('../src/calc/pwm.js');
const uart = require('../src/calc/uart.js');
const adc = require('../src/calc/adc.js');
const cycles = require('../src/calc/cycles.js');

const close = (a, b, msg) => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${msg}: ${a} ≠ ${b}`);
const solve = (id, inputs, unknown, ctx) => FX.solve(id, inputs, unknown, ctx || { timer: 0 });

test('every formula has topic, title, layout, an example and at least two solvable variables', () => {
  assert.ok(FX.FORMULAS.length >= 15);
  const topics = new Set(FX.TOPICS.map((t) => t.id));
  const ids = new Set();
  for (const f of FX.FORMULAS) {
    assert.ok(!ids.has(f.id), 'unique id ' + f.id);
    ids.add(f.id);
    assert.ok(topics.has(f.topic), f.id + ' topic');
    assert.ok(f.title && f.layout && f.example && f.lhs, f.id);
    assert.ok(Object.keys(f.solve).length >= 2, f.id + ' solvable vars');
    assert.ok(f.solve[f.lhs], f.id + ' lhs solvable');
    assert.ok(f.vars[f.unknown] && f.solve[f.unknown], f.id + ' default unknown');
  }
});

test('round trip: each solvable variable is found again from the example values', () => {
  for (const f of FX.FORMULAS) {
    for (const u of Object.keys(f.solve)) {
      const inputs = Object.assign({}, f.example);
      const want = FX.solve(f.id, inputs, '__none__', f.exampleCtx || { timer: 0 }).values[u];
      delete inputs[u];
      const r = FX.solve(f.id, inputs, u, f.exampleCtx || { timer: 0 });
      assert.ok(r.ok, `${f.id} → ${u}: ${r.error}`);
      close(r.value, want, `${f.id} → ${u}`);
      assert.ok(r.steps.length >= 1 && r.steps[0].includes("="), `${f.id} → ${u}: steps`);
    }
  }
});

test('CTC pin: 1 kHz on timer 0 with auto prescaler → N = 64, OCR = 124 (same as ctc module)', () => {
  const r = solve('ctc-pin', { f: '1 kHz', fcpu: '16 MHz', N: 'auto' }, 'ocr');
  assert.equal(r.ok, true);
  assert.equal(r.values.N, 64);
  assert.equal(r.value, 124);
  const old = ctc.ctcOcrFromFrequency({ fcpu: 16e6, N: 64, f: 1000, bits: 8, target: 'pin' });
  assert.equal(r.value, old.values.ocr);
  assert.equal(r.table.rows.find((row) => row.pick).N, 64);
  assert.ok(r.steps[0].includes('N = 64'));
  // and back
  const b = solve('ctc-pin', { ocr: '124', fcpu: '16 MHz', N: '64' }, 'f');
  close(b.value, 1000, 'f');
});

test('CTC match: 1 ms tick needs OCR 249 at N = 64', () => {
  const r = solve('ctc-match', { f: '1 kHz', fcpu: '16 MHz', N: '64' }, 'ocr');
  assert.equal(r.value, 249);
  const old = ctc.ctcFromOcr({ fcpu: 16e6, N: 64, ocr: 249, bits: 8 });
  close(solve('ctc-match', { ocr: '249', fcpu: '16 MHz', N: '64' }, 'f').value, old.values.fMatch, 'fMatch');
});

test('Normal mode: x for 1 ms and 0,5 s, auto prescaler, max delay step', () => {
  let r = solve('normal', { T: '1 ms', fcpu: '16 MHz', N: '64' }, 'x');
  assert.equal(r.value, 6);
  r = solve('normal', { T: '0,5 s', fcpu: '16 MHz', N: '256' }, 'x', { timer: 1 });
  assert.equal(r.value, 34286);
  assert.equal(r.value, normal.normalFromTime({ fcpu: 16e6, N: 256, bits: 16, T: 0.5 }).values.x);
  r = solve('normal', { T: '1 ms', fcpu: '16 MHz', N: 'auto' }, 'x');
  assert.equal(r.values.N, 64);
  assert.equal(r.value, 6);
  assert.ok(r.steps.some((s) => s.includes('Største tid')));
  // too long for timer 0 even at N = 1024
  r = solve('normal', { T: '1 s', fcpu: '16 MHz', N: 'auto' }, 'x');
  assert.equal(r.ok, false);
  // MAX follows the timer
  assert.equal(solve('normal', { x: '0', fcpu: '16 MHz', N: '1024' }, 'T', { timer: 1 }).values.MAX, 65535);
});

test('rounded register value gets a check step with the real result', () => {
  const r = solve('ctc-pin', { f: '440 Hz', fcpu: '16 MHz', N: '256' }, 'ocr');
  assert.equal(r.value, 70); // 16e6/(2·256·440) − 1 = 70,02
  assert.equal(r.rounded, true);
  assert.ok(r.steps.some((s) => s.startsWith('Tjek')));
});

test('auto prescaler is refused when the unknown is not the register', () => {
  const r = solve('ctc-pin', { ocr: '124', fcpu: '16 MHz', N: 'auto' }, 'f');
  assert.equal(r.ok, false);
  assert.match(r.error, /prescaler/i);
});

test('solving for N names the nearest valid prescaler', () => {
  const r = solve('ctc-pin', { f: '1 kHz', fcpu: '16 MHz', ocr: '124' }, 'N');
  close(r.value, 64, 'N');
  const r2 = solve('ctc-pin', { f: '1 kHz', fcpu: '16 MHz', ocr: '159' }, 'N');
  close(r2.value, 50, 'N');
  assert.ok(r2.warnings.some((w) => w.includes('64')));
});

test('PWM frequencies match the pwm module (fast and phase correct with datasheet note)', () => {
  const f = solve('pwm-fast', { fcpu: '16 MHz', N: '64', top: '255' }, 'f');
  close(f.value, pwm.pwm({ fcpu: 16e6, N: 64, top: 255, kind: 'fast', bits: 8 }).values.f, 'fast');
  const p = solve('pwm-phase', { fcpu: '16 MHz', N: '64', top: '255' }, 'f');
  const old = pwm.pwm({ fcpu: 16e6, N: 64, top: 255, kind: 'phase', bits: 8 });
  close(p.value, old.values.f, 'phase');
  assert.ok(p.steps.some((s) => s.includes('2 · 64 · 255')));
  // TOP for 1 kHz Fast PWM on timer 1 with auto N
  const t = solve('pwm-fast', { fcpu: '16 MHz', N: 'auto', f: '1 kHz' }, 'top', { timer: 1 });
  assert.equal(t.values.N, 1);
  assert.equal(t.value, 15999);
});

test('duty: OCR for 25 % and both polarities', () => {
  assert.equal(solve('duty-non', { D: '25', top: '255' }, 'ocr').value, 64);
  assert.equal(solve('duty-non', { D: '25 %', top: '255' }, 'ocr').value, pwm.ocrForDuty({ top: 255, duty: 0.25 }).values.ocr);
  close(solve('duty-non', { ocr: '64', top: '255' }, 'D').value, 64 / 255, 'D');
  assert.equal(solve('duty-inv', { D: '25', top: '255' }, 'ocr').value, 191);
  assert.ok(solve('duty-non', { ocr: '300', top: '255' }, 'D').warnings.length > 0);
});

test('UART: 9600 baud at 16 MHz → UBRR 103 with baud error', () => {
  const r = solve('ubrr', { baud: '9600', fcpu: '16 MHz' }, 'ubrr');
  const old = uart.ubrrFromBaud({ fcpu: 16e6, baud: 9600 });
  assert.equal(r.value, old.values.ubrr);
  assert.ok(r.steps.some((s) => s.includes('Baud-fejl')));
  close(solve('ubrr', { ubrr: '103', fcpu: '16 MHz' }, 'baud').value, uart.baudFromUbrr({ fcpu: 16e6, ubrr: 103 }).values.baud, 'baud');
  close(solve('uart-char', { nb: '10', baud: '9600' }, 't').value, uart.frameTime({ baud: 9600 }).values.charTime, 'char');
});

test('ADC: value, LSB, clock with auto prescaler and conversion time', () => {
  const r = solve('adc-value', { vin: '2,5 V', vref: '5 V', n: '10' }, 'adc');
  assert.equal(r.value, adc.adcFromVoltage({ vin: 2.5, vref: 5, bits: 10 }).values.n);
  close(solve('adc-value', { adc: '512', vref: '5 V', n: '10' }, 'vin').value, adc.voltageFromAdc({ n: 512, vref: 5, bits: 10 }).values.vin, 'vin');
  close(solve('adc-lsb', { vref: '5 V', n: '10' }, 'lsb').value, 5 / 1024, 'lsb');
  const c = solve('adc-clock', { fcpu: '16 MHz', ps: 'auto' }, 'fadc');
  assert.equal(c.values.ps, 128);
  close(c.value, 125000, 'fadc');
  assert.equal(c.table.rows.length, 7);
  close(solve('adc-conv', { fadc: '125 kHz' }, 't').value, adc.adcClock({ fcpu: 16e6, prescaler: 128 }).values.tConv, 'tconv');
});

test('cycles: single DEC/BRNE loop agrees with the cycle counter; time from cycles', () => {
  const r = solve('cyc-loop', { n: '50', W: '3' }, 'C');
  const old = cycles.countCycles({ fcpu: 16e6, loops: [{ count: 50, body: 3 }] });
  assert.equal(r.value, old.values.total);
  assert.equal(solve('cyc-loop', { C: '249', W: '3' }, 'n').value, 50);
  close(solve('cyc-time', { C: '16000', fcpu: '16 MHz' }, 't').value, 0.001, 't');
});

test('errors in Danish for empty and invalid input', () => {
  let r = solve('ctc-pin', { f: '', fcpu: '16 MHz', N: '64' }, 'ocr');
  assert.equal(r.ok, false);
  assert.match(r.error, /f_OC/);
  r = solve('ctc-pin', { f: 'abc', fcpu: '16 MHz', N: '64' }, 'ocr');
  assert.equal(r.ok, false);
});

test('search finds formulas by words, symbols and topic', () => {
  assert.ok(FX.search('baud').includes('ubrr'));
  assert.ok(FX.search('OCR').includes('ctc-pin'));
  assert.ok(FX.search('duty inverting').includes('duty-inv'));
  assert.ok(FX.search('konvertering').includes('adc-conv'));
  assert.equal(FX.search('').length, FX.FORMULAS.length);
  assert.equal(FX.search('xyzzy').length, 0);
});

test('TOP: the text follows the chosen timer (1023 for 10 bit only on 16-bit timers)', () => {
  for (const id of ['pwm-fast', 'pwm-phase', 'duty-non', 'duty-inv']) {
    const top = FX.BY_ID[id].vars.top;
    for (const n of [1, 3, 4, 5]) assert.ok(/255.*511.*1023/.test(top.descFor(n)) && top.descFor(n).includes('ICR' + n), id + ' ' + n);
    for (const n of [0, 2]) assert.ok(!/1023|ICR/.test(top.descFor(n)) && top.descFor(n).includes('255'), id + ' ' + n);
  }
});
