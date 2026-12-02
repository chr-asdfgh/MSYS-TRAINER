// Number-system conversions with steps (notes L02 and L09): decimal, binary, hex, 2's complement,
// sign/magnitude, 1's complement and BCD (packed: one digit per nibble; unpacked: one digit per byte).
(function (g) {
  'use strict';
  const F = typeof module !== 'undefined' && module.exports ? require('./format.js') : g.MSYS.format;

  const nib = (n, bits) => F.binGroup(n, bits).slice(2);

  // "217 = 128 + 64 + 16 + 8 + 1"
  function powersOf2(n) {
    const parts = [];
    for (let p = 15; p >= 0; p--) if (n & (1 << p)) parts.push(1 << p);
    return parts;
  }
  function decToBinStep(n) {
    if (n === 0) return '0 = 0 → alle bits er 0';
    const parts = powersOf2(n);
    return `${n} = ${parts.join(' + ')}  (2-potenser: ${parts.map((p) => '2^' + Math.log2(p)).join(', ')})`;
  }
  function binToHexStep(n, bits) {
    const groups = nib(n, bits).split(' ');
    return `Del i nibbles (4 bit): ${groups.join(' ')} → ${groups.map((x) => parseInt(x, 2).toString(16).toUpperCase()).join(' ')} → ${F.hex(n, bits / 4)}`;
  }
  function hexToDecStep(n, bits) {
    const digits = n.toString(16).toUpperCase().padStart(bits / 4, '0').split('');
    const terms = digits.map((d, i) => {
      const w = 16 ** (digits.length - 1 - i);
      return `${parseInt(d, 16)}·${w}`;
    });
    return `${F.hex(n, bits / 4)} = ${terms.join(' + ')} = ${n}`;
  }

  function bcdPacked(n) {
    const digits = String(n).split('').map(Number);
    let v = 0;
    for (const d of digits) v = v * 16 + d;
    return { value: v, digits };
  }
  function bcdDecode(pattern, bits) {
    const nibbles = pattern.toString(16).padStart(bits / 4, '0').split('').map((h) => parseInt(h, 16));
    if (nibbles.some((x) => x > 9)) return { valid: false, nibbles };
    return { valid: true, nibbles, value: Number(nibbles.join('')) };
  }

  function parseInput(input, as) {
    const raw = String(input == null ? '' : input).trim();
    const s = raw.replace(/[\s_]/g, '');
    if (s === '') return { error: 'Feltet er tomt.' };
    if (as === 'dec' || (as === 'auto' && /^[-−]?\d+$/.test(s) && !/^[01]{8}$|^[01]{16}$/.test(s))) {
      if (!/^[-−]?\d+$/.test(s)) return { error: 'Skriv et decimaltal (fx 217 eller −5).' };
      return { kind: 'dec', value: parseInt(s.replace('−', '-'), 10) };
    }
    if (as === 'bin' || (as === 'auto' && (/^0b[01]+$/i.test(s) || /^[01]{8}$|^[01]{16}$/.test(s)))) {
      const t = s.replace(/^0b/i, '');
      if (!/^[01]+$/.test(t)) return { error: 'Skriv et binært tal (fx 0b1101 1001).' };
      return { kind: 'bin', value: parseInt(t, 2), digits: t.length };
    }
    if (as === 'hex' || as === 'bcd' || (as === 'auto' && /^(0x|\$)[0-9a-f]+$/i.test(s))) {
      const t = s.replace(/^(0x|\$)/i, '');
      if (/^0b[01]+$/i.test(s) && as === 'bcd') return { kind: 'bcd', value: parseInt(s.slice(2), 2) };
      if (!/^[0-9a-f]+$/i.test(t)) return { error: as === 'bcd' ? 'Skriv BCD som hex (fx 0x47) eller binært (0b0100 0111).' : 'Skriv et hex-tal (fx 0xD9).' };
      return { kind: as === 'bcd' ? 'bcd' : 'hex', value: parseInt(t, 16) };
    }
    return { error: 'Kunne ikke læse tallet. Brug 217, −5, 0b11011001, 0xD9 eller $D9.' };
  }

  function convert(p) {
    const bits = p.bits === 16 ? 16 : 8;
    const max = 2 ** bits - 1;
    const parsed = parseInput(p.input, p.as || 'auto');
    if (parsed.error) return F.fail(parsed.error);
    const r = F.result();
    const v = r.values;
    let pattern;

    if (parsed.kind === 'dec' && parsed.value < 0) {
      const a = -parsed.value;
      if (a > 2 ** (bits - 1)) return F.fail(`−${a} passer ikke i ${bits} bit 2-komplement (område −${2 ** (bits - 1)} … ${2 ** (bits - 1) - 1}).`);
      pattern = (2 ** bits - a) & max;
      r.steps.push(`Negativt tal → 2-komplement i ${bits} bit:`);
      r.steps.push(`  ${a} = ${nib(a, bits)}`);
      r.steps.push(`  Inverter alle bits: ${nib(~a & max, bits)}`);
      r.steps.push(`  Læg 1 til:          ${nib(pattern, bits)}`);
      if (a < 2 ** (bits - 1)) {
        v.signMagnitude = (1 << (bits - 1)) | a;
        v.onesComplement = ~a & max;
        r.notes.push(`Andre kodninger af −${a}: signed magnitude ${F.binGroup(v.signMagnitude, bits)}, 1-komplement ${F.binGroup(v.onesComplement, bits)}. 2-komplement er den, der bruges i praksis.`);
      }
    } else {
      if (parsed.kind === 'bcd') {
        pattern = parsed.value;
      } else pattern = parsed.value;
      if (pattern > max) return F.fail(`${pattern} er større end ${max} og passer ikke i ${bits} bit. Vælg 16 bit.`);
      if (parsed.kind === 'dec') {
        r.steps.push(`Decimal → binær: ${decToBinStep(pattern)}`);
        r.steps.push(`  → ${F.binGroup(pattern, bits)}`);
        r.steps.push(`Binær → hex: ${binToHexStep(pattern, bits)}`);
      } else if (parsed.kind === 'bin') {
        const parts = powersOf2(pattern);
        r.steps.push(`Binær → decimal: læg vægtene for 1-bits sammen: ${parts.length ? parts.join(' + ') : '0'} = ${pattern}`);
        r.steps.push(`Binær → hex: ${binToHexStep(pattern, bits)}`);
      } else if (parsed.kind === 'hex') {
        r.steps.push(`Hex → decimal: ${hexToDecStep(pattern, bits)}`);
        r.steps.push(`Hex → binær: hvert hex-ciffer = 4 bit: ${pattern.toString(16).toUpperCase().padStart(bits / 4, '0').split('').join(' ')} → ${nib(pattern, bits)}`);
      }
    }

    v.pattern = pattern;
    v.bits = bits;
    v.unsigned = pattern;
    v.signed = pattern >= 2 ** (bits - 1) ? pattern - 2 ** bits : pattern;
    v.bin = F.binGroup(pattern, bits);
    v.hex = F.hex(pattern, bits / 4);

    if (parsed.kind !== 'dec' || parsed.value >= 0) {
      if (pattern >= 2 ** (bits - 1)) {
        const inv = ~pattern & max;
        r.steps.push(`Som signed (2-komplement): MSB = 1 → negativt. Inverter: ${nib(inv, bits)}, læg 1 til: ${nib((inv + 1) & max, bits)} = ${(inv + 1) & max} → ${F.MINUS}${(inv + 1) & max}`);
      } else r.steps.push(`Som signed (2-komplement): MSB = 0 → samme værdi som unsigned: ${pattern}`);
    }

    // BCD
    const dec = bcdDecode(pattern, bits);
    v.bcdDecoded = dec.valid ? dec.value : null;
    if (parsed.kind === 'bcd') {
      r.steps.unshift(
        dec.valid
          ? `BCD → decimal: hver nibble er ét decimalt ciffer: ${nib(pattern, bits)} → ${dec.nibbles.join(' ')} → ${dec.value}`
          : `Ikke gyldig BCD: nibble${dec.nibbles.filter((x) => x > 9).length > 1 ? 'r' : ''} ${dec.nibbles.filter((x) => x > 9).map((x) => x.toString(16).toUpperCase()).join(', ')} er større end 9.`
      );
    }
    const maxBcd = bits === 8 ? 99 : 9999;
    if (parsed.kind !== 'bcd' && v.signed >= 0 && pattern <= maxBcd) {
      const b = bcdPacked(pattern);
      v.bcdPacked = b.value;
      v.bcdUnpacked = b.digits;
      r.steps.push(
        `Decimal → packed BCD: hvert ciffer i sin egen nibble: ${b.digits.map((d) => `${d} → ${d.toString(2).padStart(4, '0')}`).join(', ')} → ${F.binGroup(b.value, Math.max(8, b.digits.length * 4))} = ${F.hex(b.value, Math.max(2, b.digits.length))}`
      );
      r.steps.push(`Unpacked BCD: ét ciffer pr. byte: ${b.digits.map((d) => F.hex(d, 2)).join(' ')}`);
    } else if (parsed.kind !== 'bcd') {
      v.bcdPacked = null;
      if (v.signed >= 0) r.notes.push(`Packed BCD kan højst vise ${maxBcd} i ${bits} bit.`);
    }
    return r;
  }

  const api = { convert, parseInput, bcdPacked, bcdDecode, decToBinStep, binToHexStep, hexToDecStep, powersOf2 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (g.MSYS = g.MSYS || {}).numconv = api;
})(this);
