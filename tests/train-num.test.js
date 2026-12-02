'use strict';
// Number converter (examples from notes L02/L09) and number/bit exercises, each answer
// recomputed independently.
const test = require('node:test');
const assert = require('node:assert');
const NC = require('../src/calc/numconv.js');
const N = require('../src/train/num.js');
const { checkField, formatExpected } = require('../src/train/check.js');

test('converter: notes L02 examples', () => {
  assert.strictEqual(NC.convert({ input: '0b00010100' }).values.unsigned, 20);
  const r = NC.convert({ input: '217' });
  assert.strictEqual(r.values.bin, '0b1101 1001');
  assert.strictEqual(r.values.hex, '0xD9');
  assert.ok(r.steps.join('\n').includes('217 = 128 + 64 + 16 + 8 + 1'));
  assert.ok(r.steps.join('\n').includes('1101 1001 → D 9 → 0xD9'));
  assert.strictEqual(NC.convert({ input: '0x6B' }).values.unsigned, 107);
  assert.strictEqual(NC.convert({ input: '$6B' }).values.unsigned, 107);
});

test('converter: notes L09 examples (2-komplement, signed magnitude, 1-komplement)', () => {
  const m5 = NC.convert({ input: '-5' });
  assert.strictEqual(m5.values.bin, '0b1111 1011');
  assert.strictEqual(m5.values.signMagnitude, 0b10000101);
  assert.strictEqual(m5.values.onesComplement, 0b11111010);
  const p = NC.convert({ input: '0b10001000' });
  assert.strictEqual(p.values.unsigned, 136);
  assert.strictEqual(p.values.signed, -120);
  assert.strictEqual(NC.convert({ input: '-128' }).values.bin, '0b1000 0000');
  assert.strictEqual(NC.convert({ input: '-129' }).ok, false);
  assert.strictEqual(NC.convert({ input: '300' }).ok, false);
  assert.strictEqual(NC.convert({ input: '300', bits: 16 }).values.hex, '0x012C');
});

test('converter: BCD packed/unpacked and decoding', () => {
  const r = NC.convert({ input: '47' });
  assert.strictEqual(r.values.bcdPacked, 0x47);
  assert.deepStrictEqual(r.values.bcdUnpacked, [4, 7]);
  assert.strictEqual(NC.convert({ input: '0x47', as: 'bcd' }).values.bcdDecoded, 47);
  assert.strictEqual(NC.convert({ input: '0b0100 0111', as: 'bcd' }).values.bcdDecoded, 47);
  const bad = NC.convert({ input: '0x3A', as: 'bcd' });
  assert.strictEqual(bad.values.bcdDecoded, null);
  assert.match(bad.steps[0], /Ikke gyldig BCD/);
  assert.strictEqual(NC.convert({ input: '1234', bits: 16 }).values.bcdPacked, 0x1234);
  assert.strictEqual(NC.convert({ input: '200' }).values.bcdPacked, null);
});

test('nconv: expected answer equals the number in the prompt', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const ex = N.KINDS.nconv.make(seed);
    const m = ex.prompt.match(/Omregn (.+?) fra/)[1].replace(/\s/g, '');
    const n = /^0b/.test(m) ? parseInt(m.slice(2), 2) : /^0x/.test(m) ? parseInt(m.slice(2), 16) : Number(m);
    assert.strictEqual(ex.fields[0].expected, n, `seed ${seed}`);
    assert.ok(checkField(ex.fields[0], formatExpected(ex.fields[0])).ok, `seed ${seed}: own format accepted`);
  }
});

test('nsigned: matches Int8Array', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const ex = N.KINDS.nsigned.make(seed);
    const f = ex.fields[0];
    if (f.type === 'int') {
      const m = ex.prompt.match(/Bitmønstret (.+?) er/)[1].replace(/\s/g, '');
      const p = /^0b/.test(m) ? parseInt(m.slice(2), 2) : parseInt(m.slice(2), 16);
      assert.strictEqual(f.expected, new Int8Array([p])[0]);
    } else {
      const a = Number(ex.prompt.match(/−(\d+)/)[1]);
      assert.strictEqual(f.expected, new Uint8Array([-a])[0]);
    }
  }
});

test('nadd: result, C and V match the AVR flag definitions', () => {
  for (let seed = 1; seed <= 400; seed++) {
    const ex = N.KINDS.nadd.make(seed);
    const [a, b] = ex.code.split('\n').slice(0, 2).map((l) => {
      const v = l.split(',')[1];
      return v.startsWith('0b') ? parseInt(v.slice(2), 2) : parseInt(v.slice(2), 16);
    });
    const res = (a + b) & 0xff;
    const C = a + b > 255 ? 1 : 0;
    const V = (a & b & ~res & 0x80) | (~a & ~b & res & 0x80) ? 1 : 0; // instruction set manual
    assert.deepStrictEqual(ex.fields.map((f) => f.expected), [res, C, V], `seed ${seed}`);
  }
});

test('nbcd: hex digits equal the decimal digits', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const ex = N.KINDS.nbcd.make(seed);
    const f = ex.fields[0];
    if (f.type === 'hex') {
      const n = ex.prompt.match(/Skriv (\d+)/)[1];
      assert.strictEqual(f.expected.toString(16), n, `seed ${seed}`);
    } else {
      const hex = ex.prompt.match(/\((0x[0-9A-F]+)\)/)[1];
      assert.strictEqual(String(f.expected), hex.slice(2), `seed ${seed}`);
    }
  }
});

test('nbitops: matches JavaScript evaluation with uint8_t truncation', () => {
  for (let seed = 1; seed <= 400; seed++) {
    const ex = N.KINDS.nbitops.make(seed);
    const x = parseInt(ex.code.match(/x = 0b([01]+)/)[1], 2);
    const expr = ex.code.match(/y = (.+);$/m)[1].replace(/0b([01]+)/g, (m, d) => String(parseInt(d, 2)));
    const val = new Function('x', `return (${expr}) & 0xff;`)(x);
    assert.strictEqual(ex.fields[0].expected, val, `seed ${seed}: ${expr}`);
  }
});

test('nshift: notes L09 examples and generated sequences', () => {
  // 0x26, C = 0, 3×ROR → 0b10000100, C = 1 (slide 194)
  let r = 0x26;
  let c = 0;
  for (let i = 0; i < 3; i++) [r, c] = N.SHIFT.ROR(r, c);
  assert.deepStrictEqual([r, c], [0b10000100, 1]);
  // LSR chain 0x26 → 19 (C=0) → 9 (C=1) → 4 (C=1)
  const seq = [];
  r = 0x26;
  for (let i = 0; i < 3; i++) {
    [r, c] = N.SHIFT.LSR(r, c);
    seq.push([r, c]);
  }
  assert.deepStrictEqual(seq, [[19, 0], [9, 1], [4, 1]]);
  assert.deepStrictEqual(N.SHIFT.ASR(0b11010000, 0).slice(0, 2), [0b11101000, 0]); // −48 → −24
  assert.deepStrictEqual(N.SHIFT.SWAP(0xa5, 1).slice(0, 2), [0x5a, 1]);
  for (let seed = 1; seed <= 200; seed++) {
    const ex = N.KINDS.nshift.make(seed);
    assert.ok(ex.code.split('\n').length === ex.meta.seq.length + 1);
  }
});
