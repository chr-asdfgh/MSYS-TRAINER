// Number and bit exercises: conversions, 2's complement, 8-bit addition with C/V, BCD,
// C bit operators and assembly shift/rotate (notes L02, L09, L10 §6–7).
(function (g) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const F = isNode ? require('../calc/format.js') : g.MSYS.format;
  const NC = isNode ? require('../calc/numconv.js') : g.MSYS.numconv;
  const R = isNode ? require('./rng.js') : g.TRAIN.rng;

  const nib = (n, bits) => F.binGroup(n, bits || 8).slice(2);
  const show = (n, fmt, bits) => (fmt === 'bin' ? F.binGroup(n, bits || 8) : fmt === 'hex' ? F.hex(n, (bits || 8) / 4) : String(n));

  // ---------- conversions ----------
  function conv(seed) {
    const rng = R.makeRng(seed);
    const bits = rng.chance(0.15) ? 16 : 8;
    const n = bits === 8 ? rng.int(1, 255) : rng.int(256, 65535);
    const [from, to] = rng.pick([['dec', 'bin'], ['dec', 'hex'], ['bin', 'dec'], ['hex', 'dec'], ['bin', 'hex'], ['hex', 'bin']]);
    const name = { dec: 'decimal', bin: 'binær', hex: 'hex' };
    const r = NC.convert({ input: from === 'dec' ? String(n) : from === 'bin' ? F.binC(n, bits) : F.hex(n, bits / 4), bits, as: from });
    return {
      kind: 'nconv',
      seed,
      prompt: `Omregn ${show(n, from, bits)} fra ${name[from]} til ${name[to]}.`,
      code: null,
      fields: [{ id: 'v', label: name[to][0].toUpperCase() + name[to].slice(1), type: to === 'dec' ? 'int' : to, expected: n, bits, digits: bits / 4 }],
      solution: r.steps.filter((s) => !/signed|BCD/.test(s)),
      notes: ['Huskeregel: 8 4 2 1 over hver nibble. 1101 = 8+4+1 = 13 = D.'],
    };
  }

  // ---------- 2's complement ----------
  function signed(seed) {
    const rng = R.makeRng(seed);
    const variant = rng.pick(['read', 'read', 'write']);
    if (variant === 'read') {
      const p = rng.int(128, 255);
      const fmt = rng.pick(['bin', 'hex']);
      const r = NC.convert({ input: F.binC(p, 8), bits: 8, as: 'bin' });
      return {
        kind: 'nsigned',
        seed,
        prompt: `Bitmønstret ${show(p, fmt)} er et 8-bit 2-komplement tal (int8_t). Hvilken decimal værdi har det?`,
        code: null,
        fields: [{ id: 'v', label: 'Værdi', type: 'int', expected: p - 256 }],
        solution: [r.steps.find((s) => s.startsWith('Som signed')), `Genvej: ${p} − 256 = ${p - 256}`],
        notes: [`Som unsigned ville det være ${p}. Samme bits, anden fortolkning (L09 §1).`],
      };
    }
    const a = rng.int(1, 128);
    const r = NC.convert({ input: String(-a), bits: 8, as: 'dec' });
    return {
      kind: 'nsigned',
      seed,
      prompt: `Skriv −${a} som 8-bit 2-komplement (binært).`,
      code: null,
      fields: [{ id: 'v', label: 'Binært', type: 'bin', expected: 256 - a, bits: 8 }],
      solution: r.steps.concat([`Kontrol: 256 − ${a} = ${256 - a} = ${F.hex(256 - a, 2)}`]),
      notes: r.notes,
    };
  }

  // ---------- 8-bit addition with flags ----------
  function add(seed) {
    const rng = R.makeRng(seed);
    const a = rng.int(0, 255);
    const b = rng.int(0, 255);
    const fmt = rng.pick(['hex', 'bin']);
    const sum = a + b;
    const res = sum & 0xff;
    const C = sum > 255 ? 1 : 0;
    const sa = a >= 128 ? a - 256 : a;
    const sb = b >= 128 ? b - 256 : b;
    const ss = sa + sb;
    const V = ss > 127 || ss < -128 ? 1 : 0;
    const sr = res >= 128 ? res - 256 : res;
    return {
      kind: 'nadd',
      seed,
      prompt: `ADD R16,R17 med R16 = ${show(a, fmt)} og R17 = ${show(b, fmt)}. Hvad står der i R16 bagefter, og hvad er C- og V-flaget?`,
      code: `LDI R16,${show(a, fmt).replace(' ', '')}\nLDI R17,${show(b, fmt).replace(' ', '')}\nADD R16,R17`,
      lang: 'asm',
      fields: [
        { id: 'r', label: 'R16 (hex)', type: 'hex', expected: res, digits: 2 },
        { id: 'c', label: 'C (carry)', type: 'flag', expected: C },
        { id: 'v', label: 'V (overflow)', type: 'flag', expected: V },
      ],
      solution: [
        `  ${nib(a)}   (${a}, signed ${sa})`,
        `+ ${nib(b)}   (${b}, signed ${sb})`,
        `= ${C ? '1 ' : ''}${nib(res)}   (${sum}${sum > 255 ? ` → ${res} i 8 bit` : ''})`,
        `C = ${C}: ${C ? 'der er mente ud af bit 7 (unsigned resultat > 255).' : 'ingen mente ud af bit 7 (unsigned resultat ≤ 255).'}`,
        `V = ${V}: signed ${sa} + ${sb} = ${ss}${V ? `, uden for −128…127 → overflow (resultatet læses som ${sr}).` : ', passer i −128…127.'}`,
        'Huskeregel: V = 1 når to tal med samme fortegn giver et resultat med modsat fortegn.',
      ],
      notes: ['C bruges for unsigned, V for signed (L09 §3).'],
    };
  }

  // ---------- BCD ----------
  function bcd(seed) {
    const rng = R.makeRng(seed);
    const variant = rng.pick(['enc', 'enc', 'dec', 'enc16']);
    if (variant === 'dec') {
      const n = rng.int(10, 99);
      const p = NC.bcdPacked(n).value;
      return {
        kind: 'nbcd',
        seed,
        prompt: `Registeret indeholder ${F.binGroup(p, 8)} (${F.hex(p, 2)}) i packed BCD. Hvilket decimaltal er det?`,
        code: null,
        fields: [{ id: 'v', label: 'Decimal', type: 'int', expected: n }],
        solution: [`Packed BCD: hver nibble er ét decimalt ciffer.`, `${nib(p)} → ${Math.floor(n / 10)} og ${n % 10} → ${n}`, `(Som almindeligt binært tal ville det være ${p}: pas på ikke at forveksle.)`],
        notes: [],
      };
    }
    const n = variant === 'enc16' ? rng.int(100, 9999) : rng.int(10, 99);
    const b = NC.bcdPacked(n);
    const digits = Math.max(2, b.digits.length);
    return {
      kind: 'nbcd',
      seed,
      prompt: `Skriv ${n} i packed BCD (${variant === 'enc16' ? '16 bit, ' : ''}svar i hex).`,
      code: null,
      fields: [{ id: 'v', label: 'BCD (hex)', type: 'hex', expected: b.value, digits }],
      solution: [
        `Hvert ciffer får sin egen nibble: ${b.digits.map((d) => `${d} → ${d.toString(2).padStart(4, '0')}`).join(', ')}`,
        `→ ${F.binGroup(b.value, digits * 4)} = ${F.hex(b.value, digits)}`,
        `Bemærk: BCD-hex-cifrene er de samme som de decimale cifre. Binært ville ${n} være ${F.hex(n, n > 255 ? 4 : 2)}.`,
      ],
      notes: [`Unpacked BCD bruger én byte pr. ciffer: ${b.digits.map((d) => F.hex(d, 2)).join(' ')}.`],
    };
  }

  // ---------- C bit operators ----------
  function bitops(seed) {
    const rng = R.makeRng(seed);
    const x = rng.int(0, 255);
    const n = rng.int(0, 7);
    const s = rng.int(1, 4);
    const mask = rng.int(1, 255);
    const ops = [
      { expr: `x & ${F.binC(mask, 8)}`, val: x & mask, how: 'AND: 1 kun hvor begge bits er 1.', b: mask, sym: '&' },
      { expr: `x | ${F.binC(mask, 8)}`, val: x | mask, how: 'OR: 1 hvor mindst én bit er 1.', b: mask, sym: '|' },
      { expr: `x ^ ${F.binC(mask, 8)}`, val: x ^ mask, how: 'XOR: 1 hvor bits er forskellige (toggler).', b: mask, sym: '^' },
      { expr: `x | (1<<${n})`, val: x | (1 << n), how: `Sæt bit ${n}: 1<<${n} = ${F.binGroup(1 << n, 8)}.`, b: 1 << n, sym: '|' },
      { expr: `x & ~(1<<${n})`, val: x & ~(1 << n) & 0xff, how: `Nulstil bit ${n}: ~(1<<${n}) = ${F.binGroup(~(1 << n) & 0xff, 8)}.`, b: ~(1 << n) & 0xff, sym: '&' },
      { expr: `x ^ (1<<${n})`, val: x ^ (1 << n), how: `Toggle bit ${n}: 1<<${n} = ${F.binGroup(1 << n, 8)}.`, b: 1 << n, sym: '^' },
      { expr: `x >> ${s}`, val: x >> s, how: `Skift ${s} til højre: nuller ind fra venstre, de ${s} laveste bits forsvinder (÷ ${2 ** s}).` },
      { expr: `x << ${s}`, val: (x << s) & 0xff, how: `Skift ${s} til venstre: nuller ind fra højre. uint8_t gemmer kun 8 bit, så de øverste ${s} forsvinder (× ${2 ** s} mod 256).` },
      { expr: '~x', val: ~x & 0xff, how: 'NOT: alle bits vendes.' },
    ];
    const op = rng.pick(ops);
    const fmt = rng.pick(['bin', 'hex']);
    const sol = [`x = ${nib(x)}`];
    if (op.b != null) {
      sol.push(`${op.sym} ${nib(op.b)}`);
      sol.push(`= ${nib(op.val)}`);
    } else sol.push(`${op.expr.replace('x', '')} → ${nib(op.val)}`);
    sol.push(op.how, `Resultat: ${F.binGroup(op.val, 8)} = ${F.hex(op.val, 2)} = ${op.val}`);
    return {
      kind: 'nbitops',
      seed,
      prompt: `Hvad er y? (svar ${fmt === 'bin' ? 'binært' : 'i hex'})`,
      code: `uint8_t x = ${F.binC(x, 8)};\nuint8_t y = ${op.expr};`,
      lang: 'c',
      fields: [{ id: 'y', label: 'y', type: fmt, expected: op.val, bits: 8, digits: 2 }],
      solution: sol,
      notes: ['& og | er bitvise; && og || er logiske (L10 §6).'],
    };
  }

  // ---------- assembly shift / rotate ----------
  const SHIFT = {
    LSL: (r, c) => [(r << 1) & 0xff, (r >> 7) & 1, 'skift venstre, 0 ind i bit 0, bit 7 → C'],
    LSR: (r, c) => [r >> 1, r & 1, 'skift højre, 0 ind i bit 7, bit 0 → C'],
    ASR: (r, c) => [(r >> 1) | (r & 0x80), r & 1, 'skift højre, bit 7 bevares, bit 0 → C'],
    ROL: (r, c) => [((r << 1) | c) & 0xff, (r >> 7) & 1, 'rotér venstre gennem C: C → bit 0, bit 7 → C'],
    ROR: (r, c) => [(r >> 1) | (c << 7), r & 1, 'rotér højre gennem C: C → bit 7, bit 0 → C'],
    SWAP: (r, c) => [((r << 4) | (r >> 4)) & 0xff, c, 'byt nibbles, C uændret'],
    INC: (r, c) => [(r + 1) & 0xff, c, '+1, C påvirkes ikke'],
    DEC: (r, c) => [(r - 1) & 0xff, c, '−1, C påvirkes ikke'],
    COM: (r, c) => [~r & 0xff, 1, '1-komplement (inverter alle bits)'],
    NEG: (r, c) => [-r & 0xff, r !== 0 ? 1 : 0, '2-komplement (−x)'],
  };
  function shift(seed) {
    const rng = R.makeRng(seed);
    const regOnly = rng.chance(0.25);
    const pool = regOnly ? ['COM', 'NEG', 'LSL', 'LSR', 'SWAP'] : ['LSL', 'LSR', 'ASR', 'ROL', 'ROR', 'ROR', 'SWAP', 'INC', 'DEC'];
    const seq = Array.from({ length: rng.int(1, 3) }, () => rng.pick(pool));
    const start = rng.int(0, 255);
    const c0 = regOnly ? 0 : rng.int(0, 1);
    let r = start;
    let c = c0;
    const sol = [`Start: R16 = ${nib(r)} (${F.hex(r, 2)}), C = ${c}`];
    for (const op of seq) {
      const [nr, nc, how] = SHIFT[op](r, c);
      r = nr;
      c = nc;
      sol.push(`${op.padEnd(4)} R16: ${nib(r)} (${F.hex(r, 2)})${regOnly ? '' : `, C = ${c}`}   ← ${how}`);
    }
    const fields = [{ id: 'r', label: 'R16 (hex)', type: 'hex', expected: r, digits: 2 }];
    if (!regOnly) fields.push({ id: 'c', label: 'C', type: 'flag', expected: c });
    return {
      kind: 'nshift',
      seed,
      prompt: regOnly ? 'Hvad står der i R16 bagefter? (svar i hex)' : `C-flaget er ${c0} før koden. Hvad står der i R16, og hvad er C bagefter?`,
      code: [`LDI R16,${F.binC(start, 8)}`].concat(seq.map((op) => `${op} R16`)).join('\n'),
      lang: 'asm',
      fields,
      solution: sol,
      notes: ['LSL = × 2, LSR = ÷ 2 (unsigned), ASR = ÷ 2 (signed). ROL/ROR går gennem C (L09 §6).'],
      meta: { start, c0, seq },
    };
  }

  const KINDS = {
    nconv: { title: 'Binær ↔ hex ↔ decimal', desc: 'Omregn mellem talsystemerne, 8 og 16 bit.', make: conv },
    nsigned: { title: '2-komplement', desc: 'Læs og skriv negative tal i 8 bit.', make: signed },
    nadd: { title: 'Addition med C og V', desc: 'ADD i 8 bit: resultat, carry og overflow.', make: add },
    nbcd: { title: 'BCD', desc: 'Packed BCD: decimal ↔ BCD i hex.', make: bcd },
    nbitops: { title: 'Bitoperatorer i C', desc: '&, |, ^, ~, << og >> på uint8_t.', make: bitops },
    nshift: { title: 'Skift og rotation (assembly)', desc: 'LSL, LSR, ASR, ROL, ROR, SWAP, COM, NEG: register og C-flag.', make: shift },
  };

  const api = { KINDS, SHIFT };
  if (isNode) module.exports = api;
  else (g.TRAIN = g.TRAIN || {}).num = api;
})(this);
