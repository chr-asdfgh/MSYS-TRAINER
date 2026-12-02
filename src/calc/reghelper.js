// Register helper (SPEC §4.7): timer + mode + prescaler + COM → TCCRnA/TCCRnB and C code.
(function (g) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const F = isNode ? require('./format.js') : g.MSYS.format;
  const T = isNode ? require('./timers.js') : g.MSYS.timers;

  function codeLine(reg, value, names) {
    if (value === 0) return `${reg} = 0;`;
    const parts = [];
    for (let bit = 7; bit >= 0; bit--) {
      if (value & (1 << bit)) parts.push(`(1<<${names[bit]})`);
    }
    return `${reg} = ${parts.join('|')};`;
  }

  function setBits(value, names) {
    const out = [];
    for (let bit = 7; bit >= 0; bit--) if (value & (1 << bit)) out.push(`${names[bit]} (bit ${bit})`);
    return out.length ? out.join(', ') : 'ingen';
  }

  function buildRegisters(p) {
    let t;
    try {
      t = T.timerInfo(p.timer);
    } catch (e) {
      return F.fail(e.message);
    }
    const n = t.n;
    const m = t.modes[p.mode];
    if (!m) return F.fail(`Mode ${p.mode} findes ikke for Timer ${n}.`);
    if (m.kind === 'reserved') return F.fail(`Mode ${p.mode} er reserveret for Timer ${n} og må ikke bruges.`);

    const csKey = p.cs === 'stop' || p.cs === 0 ? null : p.cs;
    const csIndex = t.cs.indexOf(csKey);
    if (csIndex < 0) {
      return F.fail(`Timer ${n} har ikke prescaler ${p.cs}. Mulige: ${t.prescalers.join(', ')}${n === 2 ? '' : ' (eller ekstern clock)'}.`);
    }

    const com = p.com || {};
    for (const ch of Object.keys(com)) {
      if (!t.channels.includes(ch) && com[ch]) return F.fail(`Timer ${n} har ingen kanal ${ch} (kun ${t.channels.join(', ')}).`);
      if (![0, 1, 2, 3].includes(com[ch] || 0)) return F.fail(`COM${n}${ch} skal være 0–3.`);
    }

    const wgm = m.mode;
    let a = wgm & 3;
    let b = ((wgm >> 2) << 3) | csIndex;
    const r = F.result();
    const v = r.values;
    const wgmBits = t.bits === 8 ? 3 : 4;
    const wgmLabel = t.bits === 8 ? `WGM${n}2:0` : `WGM${n}3:0`;
    const topText = typeof m.top === 'number' ? F.hex(m.top, t.bits === 8 ? 2 : 4) : m.top === 'OCRA' ? `OCR${n}A` : `ICR${n}`;
    r.steps.push(`Mode ${wgm} = ${m.name} (TOP = ${topText}): ${wgmLabel} = ${wgm.toString(2).padStart(wgmBits, '0')}`);
    r.steps.push(
      t.bits === 8
        ? `  WGM${n}1:0 → TCCR${n}A bit 1:0 = ${(wgm & 3).toString(2).padStart(2, '0')},  WGM${n}2 → TCCR${n}B bit 3 = ${(wgm >> 2) & 1}`
        : `  WGM${n}1:0 → TCCR${n}A bit 1:0 = ${(wgm & 3).toString(2).padStart(2, '0')},  WGM${n}3:2 → TCCR${n}B bit 4:3 = ${((wgm >> 2) & 3).toString(2).padStart(2, '0')}`
    );
    const csText = csKey === null ? 'ingen clock (stoppet)' : typeof csKey === 'number' ? `prescaler ${csKey}` : csKey === 'ext-fall' ? `ekstern clock på T${n}, faldende kant` : `ekstern clock på T${n}, stigende kant`;
    r.steps.push(`Clock: ${csText} → CS${n}2:0 = ${csIndex.toString(2).padStart(3, '0')} (TCCR${n}B bit 2:0)`);
    if (csKey === null) r.warnings.push('Uden clock (CS = 000) tæller timeren ikke.');

    for (const ch of t.channels) {
      const c = com[ch] || 0;
      if (!c) continue;
      a |= c << T.COM_SHIFT[ch];
      const meaning = T.comMeaning(m.kind, c, ch, wgm, t.bits, n);
      r.steps.push(`COM${n}${ch}1:0 = ${c.toString(2).padStart(2, '0')} → ${meaning.text} (TCCR${n}A bit ${T.COM_SHIFT[ch] + 1}:${T.COM_SHIFT[ch]})`);
      if ((m.kind === 'fast' || m.kind === 'phase') && c === 1 && !meaning.toggle) {
        r.warnings.push(`COM${n}${ch} = 01 i ${T.KIND_LABEL[m.kind]} mode ${wgm}: benet er frakoblet.`);
      }
      if (ch === 'A' && m.top === 'OCRA' && meaning.pwm) {
        r.warnings.push(`I mode ${wgm} bestemmer OCR${n}A TOP, så OC${n}A kan ikke give PWM. Brug OC${n}B.`);
      }
      r.notes.push(`Husk DDR: OC${n}${ch} = ${t.pins[ch]} skal være udgang.`);
    }
    if (m.top === 'OCRA') r.notes.push(`Husk at skrive OCR${n}A: den bestemmer TOP.`);
    if (m.top === 'ICR') r.notes.push(`Husk at skrive ICR${n}: den bestemmer TOP.`);

    const namesA = T.bitNamesA(n);
    const namesB = T.bitNamesB(n);
    v.tccrA = a;
    v.tccrB = b;
    v.setA = setBits(a, namesA);
    v.setB = setBits(b, namesB);
    r.steps.push(`TCCR${n}A = ${F.binGroup(a, 8)} = ${F.hex(a, 2)}  (sat: ${v.setA})`);
    r.steps.push(`TCCR${n}B = ${F.binGroup(b, 8)} = ${F.hex(b, 2)}  (sat: ${v.setB})`);
    v.code = codeLine(`TCCR${n}A`, a, namesA) + '\n' + codeLine(`TCCR${n}B`, b, namesB);
    v.codeBinary = `TCCR${n}A = ${F.binC(a, 8)};\nTCCR${n}B = ${F.binC(b, 8)};`;
    return r;
  }

  const api = { buildRegisters };
  if (isNode) module.exports = api;
  else (g.MSYS = g.MSYS || {}).reghelper = api;
})(this);
