'use strict';
// SPEC §9: reference/timer-register-tables.json is the source of truth for the calculators and
// the register helper. These tests check the timer module against it field by field.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const T = require('../src/calc/timers.js');
const J = require(path.join('..', 'content', 'reference', 'timer-register-tables.json'));

const topOf = (s) => (s === 'OCRnA' ? 'OCRA' : s === 'ICRn' ? 'ICR' : s ? parseInt(s, 16) : null);

test('prescalers and CS codes per timer (Timer 2 differs: 32 and 128)', () => {
  for (const n of ['0', '1', '2', '3', '4', '5']) {
    const t = T.timerInfo(Number(n));
    const j = J.timers[n];
    assert.strictEqual(t.bits, j.bits, `Timer ${n} bits`);
    for (const [code, v] of Object.entries(j.prescalers)) {
      const mine = t.cs[parseInt(code, 2)];
      if (v === null) assert.strictEqual(mine, null, `Timer ${n} CS ${code}`);
      else if (typeof v === 'number') assert.strictEqual(mine, v, `Timer ${n} CS ${code}`);
      else assert.strictEqual(mine, /falling/.test(v) ? 'ext-fall' : 'ext-rise', `Timer ${n} CS ${code}`);
    }
    // keys like "100" are integer-like, so Object.values() would not keep CS order: sort explicitly
    const inCsOrder = Object.keys(j.prescalers).sort().map((k) => j.prescalers[k]);
    assert.deepStrictEqual(t.prescalers, inCsOrder.filter((v) => typeof v === 'number'));
  }
  assert.deepStrictEqual(T.timerInfo(2).prescalers, [1, 8, 32, 64, 128, 256, 1024]);
});

test('OC pins and T pins per timer', () => {
  for (const n of ['0', '1', '2', '3', '4', '5']) {
    assert.deepStrictEqual(T.timerInfo(Number(n)).pins, J.timers[n].oc, `Timer ${n} OC pins`);
    assert.strictEqual(T.timerInfo(Number(n)).tPin, J.timers[n].t_pin, `Timer ${n} T pin`);
  }
  assert.deepStrictEqual(T.timerInfo(3).pins, { A: 'PE3', B: 'PE4', C: 'PE5' });
});

test('WGM modes: names, TOP and reserved modes (8 and 16 bit)', () => {
  for (const [bits, key] of [[8, 'wgm_8bit'], [16, 'wgm_16bit']]) {
    const modes = T.timerInfo(bits === 8 ? 0 : 1).modes;
    for (const [mode, j] of Object.entries(J[key])) {
      const m = modes[Number(mode)];
      if (j.name === 'Reserved') {
        assert.strictEqual(m.kind, 'reserved', `${key} mode ${mode}`);
        continue;
      }
      assert.strictEqual(m.jsonName, j.name, `${key} mode ${mode} name`);
      assert.strictEqual(m.top, topOf(j.top), `${key} mode ${mode} TOP`);
    }
  }
});

test('COM tables: texts come from the JSON, toggle rules match it (fast 14/15, phase 9/11)', () => {
  assert.match(J.com.fast_pwm['01'], /14 eller 15/);
  assert.match(J.com.phase_correct['01'], /9 eller 11/);
  const toggles = (kind, mode, bits, ch) => !!T.comMeaning(kind, 1, ch || 'A', mode, bits, 1).toggle;
  // 16-bit
  assert.deepStrictEqual([5, 6, 7, 14, 15].filter((m) => toggles('fast', m, 16)), [14, 15]);
  assert.deepStrictEqual([1, 2, 3, 8, 9, 10, 11].filter((m) => toggles('phase', m, 16)), [9, 11]);
  assert.strictEqual(toggles('fast', 15, 16, 'B'), false, 'only OCnA toggles');
  // 8-bit: WGM2 = 1
  assert.deepStrictEqual([3, 7].filter((m) => toggles('fast', m, 8)), [7]);
  assert.deepStrictEqual([1, 5].filter((m) => toggles('phase', m, 8)), [5]);
  // texts
  assert.strictEqual(T.comMeaning('ctc', 1, 'A', 4, 16, 1).text, 'Toggle OC1A ved compare match');
  assert.match(T.comMeaning('fast', 2, 'A', 3, 8, 0).text, /^Ikke-inverterende: clear ved match, set ved BOTTOM/);
  assert.match(T.comMeaning('fast', 3, 'A', 3, 8, 0).text, /^Inverterende: set ved match, clear ved BOTTOM/);
  assert.match(T.comMeaning('phase', 2, 'B', 1, 16, 3).text, /^Clear ved match op-tælling, set ved match ned-tælling/);
  assert.strictEqual(T.comMeaning('normal', 0, 'B', 0, 16, 1).text, 'OC1B frakoblet (normal port)');
});

test('formulas in the JSON are the ones the calculators use', () => {
  assert.strictEqual(J.formulas.ctc_pin_freq_toggle, 'f_cpu / (2 * N * (1 + OCR))');
  assert.strictEqual(J.formulas.fast_pwm_freq, 'f_cpu / (N * (1 + TOP))');
  assert.strictEqual(J.formulas.phase_correct_freq_slides, 'f_cpu / (N * 2 * (1 + TOP))');
  assert.strictEqual(J.formulas.phase_correct_freq_hargaard_datasheet, 'f_cpu / (N * 2 * TOP)');
  assert.strictEqual(J.formulas.duty_inverting, '1 - OCR / TOP');
});
