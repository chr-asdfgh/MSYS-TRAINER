// Programmer calculator (like Windows' "Programmer" mode): one value in 8/16/32 bit, shown in
// hex, decimal (unsigned and 2's complement), octal, binary, packed BCD and Gray code.
// Arithmetic and logic with SREG-style flags and short steps. Values are BigInt in [0, 2^bits).
(function (g) {
  'use strict';

  const MINUS = '−';
  const mask = (bits) => (1n << BigInt(bits)) - 1n;
  const signBit = (bits) => 1n << BigInt(bits - 1);
  const toSigned = (v, bits) => (v & signBit(bits) ? v - (1n << BigInt(bits)) : v);
  const signedStr = (n) => (n < 0n ? MINUS + String(-n) : String(n));

  // "11011001" → "1101 1001" (groups of n from the right)
  function group(s, n) {
    const out = [];
    for (let i = s.length; i > 0; i -= n) out.unshift(s.slice(Math.max(0, i - n), i));
    return out.join(' ');
  }
  const pad = (s, n) => s.padStart(n, '0');

  const toGray = (v) => v ^ (v >> 1n);
  function fromGray(gr) {
    let v = gr;
    for (let s = gr >> 1n; s; s >>= 1n) v ^= s;
    return v;
  }

  function bcd(v, bits) {
    const digits = v.toString(10).split('');
    return {
      digits: digits.map(Number),
      fits: digits.length * 4 <= bits,
      hex: digits.join(''),
      bin: digits.map((d) => pad(Number(d).toString(2), 4)).join(' '),
    };
  }

  // All the ways to show one value.
  function views(v, bits) {
    return {
      hex: group(pad(v.toString(16).toUpperCase(), bits / 4), 4),
      dec: v.toString(10),
      decSigned: signedStr(toSigned(v, bits)),
      oct: v.toString(8),
      bin: group(pad(v.toString(2), bits), 4),
      gray: group(pad(toGray(v).toString(2), bits), 4),
      bcd: bcd(v, bits),
    };
  }

  const DIGITS = { hex: /^[0-9A-F]+$/, dec: /^[0-9]+$/, oct: /^[0-7]+$/, bin: /^[01]+$/, gray: /^[01]+$/ };
  const RADIX = { hex: 16, dec: 10, oct: 8, bin: 2, gray: 2 };
  const BASE_NAME = { hex: 'hex', dec: 'decimal', oct: 'oktal', bin: 'binær', gray: 'Gray-kode' };

  // Read text typed in one base. In signed mode positive decimals must fit the signed range.
  function parse(text, base, bits, opts) {
    const signed = !!(opts && opts.signed);
    let s = String(text).replace(/[\s_]/g, '').toUpperCase().replace(MINUS, '-');
    let neg = false;
    if (base === 'dec' && s.startsWith('-')) {
      neg = true;
      s = s.slice(1);
    }
    s = s.replace(/^0X(?=.)/, base === 'hex' ? '' : '0X').replace(/^0B(?=.)/, base === 'bin' || base === 'gray' ? '' : '0B');
    if (!s) return { ok: true, value: 0n };
    if (!DIGITS[base] || !DIGITS[base].test(s)) return { ok: false, error: `Ugyldigt ${BASE_NAME[base] || base} tal` };
    let n = 0n;
    const r = BigInt(RADIX[base]);
    for (const ch of s) n = n * r + BigInt(parseInt(ch, 16));
    const big = `Passer ikke i ${bits} bit`;
    if (base === 'dec') {
      if (neg) {
        if (n > signBit(bits)) return { ok: false, error: big };
        return { ok: true, value: n === 0n ? 0n : (1n << BigInt(bits)) - n };
      }
      if (n > (signed ? signBit(bits) - 1n : mask(bits))) return { ok: false, error: big };
      return { ok: true, value: n };
    }
    if (n > mask(bits)) return { ok: false, error: big };
    return { ok: true, value: base === 'gray' ? fromGray(n) : n };
  }

  // Short text for a value in the steps: 0xF0 (240)
  function show(v, bits, signed) {
    const d = signed ? signedStr(toSigned(v, bits)) : v.toString(10);
    return `0x${pad(v.toString(16).toUpperCase(), bits / 4)} (${d})`;
  }
  const binOf = (v, bits) => group(pad(v.toString(2), bits), 4);
  const nz = (v, bits) => ({ N: v & signBit(bits) ? 1 : 0, Z: v === 0n ? 1 : 0 });

  const SYMBOL = { add: '+', sub: MINUS, mul: '×', div: '÷', mod: 'mod', and: 'AND', or: 'OR', xor: 'XOR', shl: '<<', shr: '>>' };

  // a op b in the given width. Returns { ok, value, flags, overflow, steps } or { ok:false, error }.
  function apply(op, a, b, opts) {
    const bits = opts.bits;
    const signed = !!opts.signed;
    const m = mask(bits);
    const M = m + 1n;
    const steps = [];
    let value;
    let flags;
    let overflow = false;
    const sa = toSigned(a, bits);
    const sb = toSigned(b, bits);
    const sgn = (v) => (v & signBit(bits) ? 1 : 0);
    if (op === 'add' || op === 'sub') {
      const raw = op === 'add' ? a + b : a - b;
      value = ((raw % M) + M) % M;
      const C = op === 'add' ? (raw > m ? 1 : 0) : a < b ? 1 : 0;
      const V = op === 'add' ? (sgn(a) === sgn(b) && sgn(value) !== sgn(a) ? 1 : 0) : sgn(a) !== sgn(b) && sgn(value) !== sgn(a) ? 1 : 0;
      flags = Object.assign({ C, V }, nz(value, bits));
      steps.push(`Unsigned: ${a} ${SYMBOL[op]} ${b} = ${signedStr(raw)}`);
      if (op === 'add') {
        steps.push(`Binært: \`${binOf(a, bits)}\` + \`${binOf(b, bits)}\` = \`${raw > m ? '1 ' : ''}${binOf(raw & m, bits)}\``);
        steps.push(C ? `${raw} > ${m}: der er mente ud af bit ${bits - 1} → C = 1. Resultatet er ${raw} − ${M} = ${value}` : `${raw} ≤ ${m}: ingen mente ud → C = 0`);
      } else {
        steps.push(C ? `${a} < ${b}: der skal lånes → C = 1. Resultatet er ${signedStr(raw)} + ${M} = ${value}` : `${a} ≥ ${b}: intet lån → C = 0`);
      }
      const sr = toSigned(value, bits);
      steps.push(`Signed: ${signedStr(sa)} ${SYMBOL[op]} ${signedStr(sb)} = ${signedStr(op === 'add' ? sa + sb : sa - sb)}${V ? `, men ${bits} bit signed går kun fra ${MINUS}${signBit(bits)} til ${signBit(bits) - 1n} → V = 1 (resultatet læses som ${signedStr(sr)})` : ' → passer, V = 0'}`);
    } else if (op === 'mul' || op === 'div' || op === 'mod') {
      const x = signed ? sa : a;
      const y = signed ? sb : b;
      if (op !== 'mul' && y === 0n) return { ok: false, error: 'Division med 0' };
      const raw = op === 'mul' ? x * y : op === 'div' ? x / y : x % y; // BigInt division truncates toward 0, as in C
      value = ((raw % M) + M) % M;
      const lo = signed ? -signBit(bits) : 0n;
      const hi = signed ? signBit(bits) - 1n : m;
      overflow = raw < lo || raw > hi;
      flags = nz(value, bits);
      steps.push(`${signed ? 'Signed' : 'Unsigned'}: ${signedStr(x)} ${SYMBOL[op]} ${signedStr(y)} = ${signedStr(raw)}${op === 'div' ? ' (heltalsdivision, resten smides væk)' : op === 'mod' ? ' (resten ved heltalsdivision)' : ''}`);
      if (overflow) steps.push(`${signedStr(raw)} passer ikke i ${bits} bit → kun de nederste ${bits} bit gemmes: ${show(value, bits, signed)}`);
    } else if (op === 'and' || op === 'or' || op === 'xor') {
      value = op === 'and' ? a & b : op === 'or' ? a | b : a ^ b;
      flags = Object.assign({ V: 0 }, nz(value, bits));
      const rule = { and: '1 kun hvis begge bits er 1', or: '1 hvis mindst én bit er 1', xor: '1 hvis bits er forskellige' }[op];
      steps.push(`Bit for bit (${rule}):`);
      steps.push(`\`${binOf(a, bits)}\` ${SYMBOL[op]} \`${binOf(b, bits)}\` = \`${binOf(value, bits)}\``);
    } else if (op === 'shl' || op === 'shr') {
      const k = Number(b);
      if (k < 0 || k > 64) return { ok: false, error: 'Skift skal være mellem 0 og 64' };
      const K = BigInt(k);
      let C = 0;
      if (op === 'shl') {
        value = (a << K) & m;
        if (k >= 1 && k <= bits) C = Number((a >> BigInt(bits - k)) & 1n);
        steps.push(`Flyt ${k} plads${k === 1 ? '' : 'er'} til venstre (×${1n << K}), nuller ind fra højre: \`${binOf(a, bits)}\` → \`${binOf(value, bits)}\``);
      } else {
        const arith = signed && sa < 0n;
        value = arith ? ((sa >> K) % M + M) % M : a >> K;
        if (k >= 1) C = Number((arith ? sa >> BigInt(k - 1) : a >> BigInt(k - 1)) & 1n);
        steps.push(`Flyt ${k} plads${k === 1 ? '' : 'er'} til højre (÷${1n << K}), ${arith ? 'fortegnsbitten (1) kopieres ind fra venstre (ASR)' : 'nuller ind fra venstre (LSR)'}: \`${binOf(a, bits)}\` → \`${binOf(value, bits)}\``);
      }
      if (k >= 1) steps.push(`Den sidste bit der blev skubbet ud er ${C} → C = ${C}`);
      flags = Object.assign({ C }, nz(value, bits));
    } else {
      return { ok: false, error: 'Ukendt operation: ' + op };
    }
    steps.push(`Resultat: ${show(value, bits, signed)}`);
    return { ok: true, value, flags, overflow, steps };
  }

  // NOT (1's complement) and negate (2's complement).
  function unary(op, a, opts) {
    const bits = opts.bits;
    const m = mask(bits);
    const inv = ~a & m;
    const steps = [`Vend alle bits: \`${binOf(a, bits)}\` → \`${binOf(inv, bits)}\``];
    let value = inv;
    if (op === 'neg') {
      value = (inv + 1n) & m;
      steps.push(`2-komplement: inverter og læg 1 til: \`${binOf(inv, bits)}\` + 1 = \`${binOf(value, bits)}\``);
      steps.push(`Signed: ${signedStr(toSigned(a, bits))} → ${signedStr(toSigned(value, bits))}`);
    } else if (op !== 'not') return { ok: false, error: 'Ukendt operation: ' + op };
    steps.push(`Resultat: ${show(value, bits, !!opts.signed)}`);
    return { ok: true, value, flags: nz(value, bits), overflow: false, steps };
  }

  // ---------- key-press state machine ----------
  function createCalc(init) {
    const st = {
      bits: (init && init.bits) || 8,
      base: (init && init.base) || 'dec',
      signed: !!(init && init.signed),
      value: 0n,
      entry: '',
      acc: null,
      op: null,
      expr: '',
      fresh: true,
      error: '',
      history: [],
    };
    const raw = (v) => {
      if (st.base === 'hex') return v.toString(16).toUpperCase();
      if (st.base === 'dec') return st.signed ? String(toSigned(v, st.bits)) : v.toString(10);
      if (st.base === 'oct') return v.toString(8);
      if (st.base === 'gray') return toGray(v).toString(2);
      return v.toString(2);
    };
    // How a value is written in an expression ("F0 + 20", "NOT 1010 1100")
    const fmt = (v) => {
      const w = views(v, st.bits);
      if (st.base === 'dec') return st.signed ? w.decSigned : w.dec;
      if (st.base === 'gray') return w.gray;
      return w[st.base];
    };
    const sync = () => (st.entry = raw(st.value));
    const record = (expr, r) => {
      st.history.unshift({ expr, result: fmt(r.value), value: r.value, flags: r.flags, overflow: r.overflow, steps: r.steps, base: st.base, bits: st.bits });
      if (st.history.length > 30) st.history.pop();
    };
    const run = () => {
      const a = st.acc;
      const r = apply(st.op, a, st.value, { bits: st.bits, signed: st.signed });
      if (!r.ok) {
        st.error = r.error;
        return false;
      }
      record(`${fmt(a)} ${SYMBOL[st.op]} ${fmt(st.value)}`, r);
      st.value = r.value;
      return true;
    };

    const api = {
      state: st,
      digit(k) {
        st.error = '';
        const start = st.fresh ? '' : st.entry;
        const cand = (start === '0' ? '' : start === '-0' ? '-' : start) + String(k).toUpperCase();
        const p = parse(cand, st.base, st.bits, { signed: st.signed });
        if (!p.ok) return false;
        st.entry = cand;
        st.value = p.value;
        st.fresh = false;
        return true;
      },
      backspace() {
        if (st.fresh) return;
        st.entry = st.entry.slice(0, -1);
        if (st.entry === '' || st.entry === '-') {
          st.entry = '';
          st.value = 0n;
          return;
        }
        st.value = parse(st.entry, st.base, st.bits, { signed: st.signed }).value;
      },
      op(name) {
        st.error = '';
        if (st.op && !st.fresh) {
          if (!run()) return;
        }
        st.acc = st.value;
        st.op = name;
        st.expr = `${fmt(st.acc)} ${SYMBOL[name]}`;
        st.fresh = true;
        sync();
      },
      equals() {
        st.error = '';
        if (!st.op) return;
        if (!run()) return;
        st.acc = null;
        st.op = null;
        st.expr = '';
        st.fresh = true;
        sync();
      },
      unary(name) {
        st.error = '';
        const before = st.value;
        const r = unary(name, before, { bits: st.bits, signed: st.signed });
        record(name === 'not' ? `NOT ${fmt(before)}` : `${MINUS}(${fmt(before)})`, r);
        st.value = r.value;
        st.fresh = true;
        sync();
      },
      clear() {
        Object.assign(st, { value: 0n, entry: '', acc: null, op: null, expr: '', fresh: true, error: '' });
      },
      clearEntry() {
        Object.assign(st, { value: 0n, entry: '', fresh: false, error: '' });
      },
      setBase(b) {
        st.base = b;
        sync();
        if (st.acc != null) st.expr = `${fmt(st.acc)} ${SYMBOL[st.op]}`;
      },
      setBits(b) {
        st.bits = b;
        st.value &= mask(b);
        if (st.acc != null) {
          st.acc &= mask(b);
          st.expr = `${fmt(st.acc)} ${SYMBOL[st.op]}`;
        }
        sync();
      },
      setSigned(s) {
        st.signed = !!s;
        sync();
        if (st.acc != null) st.expr = `${fmt(st.acc)} ${SYMBOL[st.op]}`;
      },
      toggleBit(i) {
        if (i < 0 || i >= st.bits) return;
        st.value ^= 1n << BigInt(i);
        st.fresh = false;
        sync();
      },
      fmt,
    };
    return api;
  }

  const api = { views, parse, apply, unary, toGray, fromGray, toSigned, createCalc, SYMBOL, BASE_NAME };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (g.MSYS = g.MSYS || {}).progcalc = api;
})(this);
