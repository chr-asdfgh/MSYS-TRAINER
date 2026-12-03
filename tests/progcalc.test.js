// Programmer calculator: conversions, arithmetic with flags, and the key-press state machine.
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../src/calc/progcalc.js');

test('views: hex, dec (unsigned/signed), oct, bin, BCD and Gray', () => {
  const v = P.views(217n, 8);
  assert.equal(v.hex, 'D9');
  assert.equal(v.dec, '217');
  assert.equal(v.decSigned, '−39');
  assert.equal(v.oct, '331');
  assert.equal(v.bin, '1101 1001');
  assert.equal(v.gray, '1011 0101'); // 217 ^ 108 = 181
  assert.equal(v.bcd.fits, false); // 217 needs 12 bits as BCD
  assert.equal(v.bcd.bin, '0010 0001 0111');
  const w = P.views(59n, 8);
  assert.equal(w.bcd.fits, true);
  assert.equal(w.bcd.hex, '59');
  assert.equal(w.bcd.bin, '0101 1001');
  assert.equal(P.views(0x1234n, 16).bin, '0001 0010 0011 0100');
  assert.equal(P.views(0xdeadbeefn, 32).hex, 'DEAD BEEF');
});

test('Gray code both ways', () => {
  for (let i = 0n; i < 256n; i++) assert.equal(P.fromGray(P.toGray(i)), i);
  assert.equal(P.toGray(5n), 7n); // 101 → 111
  assert.equal(P.fromGray(7n), 5n);
  // neighbours differ in exactly one bit
  for (let i = 0n; i < 255n; i++) {
    const d = P.toGray(i) ^ P.toGray(i + 1n);
    assert.equal(d & (d - 1n), 0n);
  }
});

test('parse in each base, with width check', () => {
  assert.deepEqual(P.parse('D9', 'hex', 8), { ok: true, value: 217n });
  assert.deepEqual(P.parse('1101 1001', 'bin', 8), { ok: true, value: 217n });
  assert.deepEqual(P.parse('331', 'oct', 8), { ok: true, value: 217n });
  assert.deepEqual(P.parse('-39', 'dec', 8), { ok: true, value: 217n });
  assert.deepEqual(P.parse('1011 0101', 'gray', 8), { ok: true, value: 217n });
  assert.equal(P.parse('256', 'dec', 8).ok, false);
  assert.equal(P.parse('-129', 'dec', 8).ok, false);
  assert.equal(P.parse('8', 'oct', 8).ok, false);
  assert.equal(P.parse('G', 'hex', 8).ok, false);
});

test('add: carry and signed overflow like SREG', () => {
  let r = P.apply('add', 0xf0n, 0x20n, { bits: 8 });
  assert.equal(r.value, 0x10n);
  assert.equal(r.flags.C, 1);
  assert.equal(r.flags.V, 0);
  r = P.apply('add', 0x7fn, 0x01n, { bits: 8 });
  assert.equal(r.value, 0x80n);
  assert.deepEqual(r.flags, { C: 0, V: 1, N: 1, Z: 0 });
  r = P.apply('add', 0x80n, 0x80n, { bits: 8 });
  assert.deepEqual(r.flags, { C: 1, V: 1, N: 0, Z: 1 });
  assert.ok(r.steps.some((s) => s.includes('C = 1')));
});

test('sub: borrow sets C, overflow sets V', () => {
  let r = P.apply('sub', 0x10n, 0x20n, { bits: 8 });
  assert.equal(r.value, 0xf0n);
  assert.equal(r.flags.C, 1);
  assert.equal(r.flags.N, 1);
  r = P.apply('sub', 0x80n, 0x01n, { bits: 8 });
  assert.equal(r.value, 0x7fn);
  assert.equal(r.flags.V, 1);
  r = P.apply('sub', 5n, 5n, { bits: 8 });
  assert.equal(r.flags.Z, 1);
});

test('mul, div and mod (unsigned and signed)', () => {
  let r = P.apply('mul', 20n, 20n, { bits: 8 });
  assert.equal(r.value, 400n % 256n);
  assert.equal(r.overflow, true);
  r = P.apply('mul', 12n, 10n, { bits: 8 });
  assert.equal(r.value, 120n);
  assert.equal(r.overflow, false);
  r = P.apply('div', 200n, 7n, { bits: 8 });
  assert.equal(r.value, 28n);
  r = P.apply('mod', 200n, 7n, { bits: 8 });
  assert.equal(r.value, 4n);
  // signed: −56 / 7 = −8
  r = P.apply('div', 200n, 7n, { bits: 8, signed: true });
  assert.equal(r.value, 248n);
  // −56 mod 7 = 0, −57 mod 7 = −1 (sign follows the dividend, as in C)
  assert.equal(P.apply('mod', 199n, 7n, { bits: 8, signed: true }).value, 255n);
  assert.equal(P.apply('div', 5n, 0n, { bits: 8 }).ok, false);
  // signed mul −2 · 3 = −6
  assert.equal(P.apply('mul', 254n, 3n, { bits: 8, signed: true }).value, 250n);
});

test('logic, NOT, negate and shifts', () => {
  assert.equal(P.apply('and', 0b11001100n, 0b10101010n, { bits: 8 }).value, 0b10001000n);
  assert.equal(P.apply('or', 0b11001100n, 0b10101010n, { bits: 8 }).value, 0b11101110n);
  assert.equal(P.apply('xor', 0b11001100n, 0b10101010n, { bits: 8 }).value, 0b01100110n);
  assert.equal(P.unary('not', 0x0fn, { bits: 8 }).value, 0xf0n);
  const n = P.unary('neg', 5n, { bits: 8 });
  assert.equal(n.value, 251n);
  assert.ok(n.steps.some((s) => s.includes('+ 1')));
  let r = P.apply('shl', 0b10000001n, 1n, { bits: 8 });
  assert.equal(r.value, 0b00000010n);
  assert.equal(r.flags.C, 1);
  r = P.apply('shr', 0b10000001n, 1n, { bits: 8 });
  assert.equal(r.value, 0b01000000n);
  assert.equal(r.flags.C, 1);
  // arithmetic shift keeps the sign when signed
  assert.equal(P.apply('shr', 0b10000000n, 2n, { bits: 8, signed: true }).value, 0b11100000n);
  assert.equal(P.apply('shl', 1n, 3n, { bits: 8 }).value, 8n);
  assert.equal(P.apply('shl', 1n, 9n, { bits: 8 }).value, 0n);
});

test('state machine: 0xF0 + 0x20 = 0x10 with history', () => {
  const c = P.createCalc({ bits: 8, base: 'hex' });
  ['F', '0'].forEach((k) => c.digit(k));
  c.op('add');
  ['2', '0'].forEach((k) => c.digit(k));
  assert.equal(c.state.expr, 'F0 +');
  c.equals();
  assert.equal(c.state.value, 0x10n);
  assert.equal(c.state.history.length, 1);
  assert.equal(c.state.history[0].expr, 'F0 + 20');
  assert.equal(c.state.history[0].flags.C, 1);
  // new digit after = starts a new number
  c.digit('3');
  assert.equal(c.state.value, 3n);
});

test('state machine: chaining, operator replace, digits refused when too wide', () => {
  const c = P.createCalc({ bits: 8, base: 'dec' });
  c.digit('1');
  c.digit('0');
  c.op('add');
  c.op('sub'); // replaces +
  c.digit('3');
  c.op('mul'); // 10 − 3 = 7 computed first
  assert.equal(c.state.value, 7n);
  c.digit('2');
  c.equals();
  assert.equal(c.state.value, 14n);
  c.clear();
  ['2', '5', '5'].forEach((k) => c.digit(k));
  assert.equal(c.digit('0'), false); // 2550 > 255
  assert.equal(c.state.value, 255n);
  c.backspace();
  assert.equal(c.state.value, 25n);
});

test('state machine: base and width switch keep the value; bit toggle', () => {
  const c = P.createCalc({ bits: 16, base: 'dec' });
  ['3', '0', '0'].forEach((k) => c.digit(k));
  c.setBase('hex');
  assert.equal(c.state.entry, '12C');
  c.setBits(8);
  assert.equal(c.state.value, 0x2cn);
  c.toggleBit(7);
  assert.equal(c.state.value, 0xacn);
  c.setBase('bin');
  assert.equal(c.digit('2'), false);
  c.unary('not');
  assert.equal(c.state.value, 0x53n);
  assert.equal(c.state.history[0].expr, 'NOT 1010 1100');
});
