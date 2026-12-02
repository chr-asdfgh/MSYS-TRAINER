'use strict';
// C exercises are checked independently: timer answers against the decoder, loops and types
// against JavaScript typed arrays (real 8/16-bit wrap-around).
const test = require('node:test');
const assert = require('node:assert');
const C = require('../src/train/c.js');
const { decodeTimer } = require('../src/calc/decode.js');

const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));

test('ctimer: 400 exercises agree with the timer-code decoder', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 400; seed++) {
    const ex = C.KINDS.ctimer.make(seed);
    const f = ex.fields[0];
    seen.add(f.id);
    assert.ok(ex.code.includes('f_cpu'), 'f_cpu stated');
    if (!ex.meta) {
      // reverse: TCNT start value. Put it back and decode.
      assert.ok(ex.code.includes('???'));
      const m = ex.code.match(/TCNT(\d)/);
      const n = Number(m[1]);
      const tccrB = ex.code.match(new RegExp(`TCCR${n}B = (0b[01]+)`))[1];
      const fcpu = /= 8 MHz/.test(ex.code) ? 8e6 : 16e6;
      const wanted = ex.prompt.match(/være (.+?)\. /)[1];
      const r = decodeTimer({ timer: n, tccrA: '0', tccrB, tcnt: String(f.expected), fcpu });
      const T = require('../src/calc/format.js').parseQuantity(wanted.replace(' ', ' '), 's').value;
      assert.ok(near(r.values.tOverflow, T), `seed ${seed}: ${r.values.tOverflow} vs ${T}`);
      continue;
    }
    const m = ex.meta;
    const r = decodeTimer({ timer: m.timer, tccrA: String(m.tccrA), tccrB: String(m.tccrB), tcnt: m.tcnt != null ? String(m.tcnt) : '', ocrA: m.ocrA != null ? String(m.ocrA) : '', icr: m.icr != null && m.timer % 2 === 1 ? String(m.icr) : '', fcpu: m.fcpu });
    assert.ok(r.ok && r.warnings.length === 0, `seed ${seed}: ${r.error || r.warnings}`);
    if (f.id === 't') assert.ok(near(r.values.tOverflow, f.expected), `seed ${seed}`);
    else if (f.id === 'f') {
      const expect = ex.prompt.includes('ISR') ? r.values.fMatch : r.values.fPin != null && r.values.kind === 'ctc' ? r.values.fPin : r.values.f;
      assert.ok(near(expect, f.expected), `seed ${seed}: ${expect} vs ${f.expected}`);
    } else if (f.id === 'd') assert.ok(near(r.values.channels.A.duty * 100, f.expected), `seed ${seed}`);
  }
  assert.deepStrictEqual([...seen].sort(), ['d', 'f', 't', 'x']);
});

// Independent loop runner with typed arrays.
function typed(type) {
  return { uint8_t: new Uint8Array(1), int8_t: new Int8Array(1), uint16_t: new Uint16Array(1) }[type];
}
function bruteForce(code) {
  let m = code.match(/^for \((\w+) i = (-?\d+); i (<|<=|>|>=) (\d+); i(\+\+|--| \+= (\d+))\)/);
  if (m) {
    const v = typed(m[1]);
    v[0] = Number(m[2]);
    const lim = Number(m[4]);
    const step = m[5] === '++' ? 1 : m[5] === '--' ? -1 : Number(m[6]);
    const cmp = { '<': (a) => a < lim, '<=': (a) => a <= lim, '>': (a) => a > lim, '>=': (a) => a >= lim }[m[3]];
    let n = 0;
    while (cmp(v[0])) {
      if (++n > 300000) return Infinity;
      v[0] = v[0] + step;
    }
    if (/for \(uint8_t j = 0; j < (\d+)/.test(code)) {
      const B = Number(code.match(/j < (\d+)/)[1]);
      return B > 255 ? Infinity : n * B;
    }
    return n;
  }
  m = code.match(/^uint8_t i = (\d+);/);
  const v = new Uint8Array(1);
  v[0] = Number(m[1]);
  let n = 0;
  do {
    n++;
    v[0]++;
  } while (v[0] !== 0);
  return n;
}

test('cloops: 400 exercises agree with typed-array brute force; all templates appear', () => {
  const tpls = new Set();
  let endless = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const ex = C.KINDS.cloops.make(seed);
    tpls.add(ex.meta.tpl);
    const expected = ex.fields[0].expected;
    if (expected === Infinity) endless++;
    assert.strictEqual(bruteForce(ex.code), expected, `seed ${seed}\n${ex.code}`);
  }
  assert.strictEqual(tpls.size, 7);
  assert.ok(endless > 30 && endless < 250, `endless share ${endless}`);
});

test('cloops: known cases', () => {
  assert.strictEqual(C.runFor('uint8_t', 0, '<', 300, 1), Infinity);
  assert.strictEqual(C.runFor('uint8_t', 0, '<=', 255, 1), Infinity);
  assert.strictEqual(C.runFor('int8_t', 0, '<', 200, 1), Infinity);
  assert.strictEqual(C.runFor('uint8_t', 0, '<', 200, 1), 200);
  assert.strictEqual(C.runFor('uint16_t', 0, '<', 50000, 1), 50000);
  assert.strictEqual(C.runFor('uint8_t', 10, '>=', 0, -1), Infinity);
});

test('ctypes: answers match typed-array arithmetic', () => {
  const tpls = new Set();
  for (let seed = 1; seed <= 400; seed++) {
    const ex = C.KINDS.ctypes.make(seed);
    tpls.add(ex.meta.tpl);
    const code = ex.code;
    const nums = (code.match(/-?\d+/g) || []).map(Number);
    let expect;
    switch (ex.meta.tpl) {
      case 'u8add': {
        const v = new Uint8Array([nums[1]]);
        v[0] = v[0] + nums[2];
        expect = [v[0]];
        break;
      }
      case 'u16to8':
        expect = [new Uint8Array([nums[1]])[0]];
        break;
      case 'i8add': {
        const v = new Int8Array([nums[1]]);
        v[0] = v[0] + nums[2];
        expect = [v[0]];
        break;
      }
      case 'mul16': {
        const y = new Uint16Array([nums[1]]);
        expect = [new Uint16Array([nums[3] * y[0]])[0]];
        break;
      }
      case 'promo': {
        const a = nums[1];
        const b = nums[2];
        expect = [new Uint16Array([code.includes('*') ? a * b : a + b])[0]];
        break;
      }
      case 'neg':
        expect = [new Uint8Array([-Math.abs(nums[1])])[0]];
        break;
      case 'u8toi8':
        expect = [new Int8Array([nums[1]])[0]];
        break;
      case 'div':
        expect = [Math.floor(nums[1] / nums[3]), nums[1] % nums[5]];
        break;
    }
    assert.deepStrictEqual(ex.fields.map((f) => f.expected), expect, `seed ${seed} ${ex.meta.tpl}\n${code}`);
  }
  assert.strictEqual(tpls.size, 8);
});
