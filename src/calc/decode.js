// "Læs timerkode" (SPEC §8): decode TCCRnA/TCCRnB (+ OCRnx, TCNTn, ICRn, f_cpu)
// into mode (WGM), prescaler (CS) and COM per channel, then compute time/frequency/duty
// with the same formulas as the Normal/CTC/PWM calculators.
(function (g) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const F = isNode ? require('./format.js') : g.MSYS.format;
  const T = isNode ? require('./timers.js') : g.MSYS.timers;
  const normal = isNode ? require('./normal.js') : g.MSYS.normal;
  const ctc = isNode ? require('./ctc.js') : g.MSYS.ctc;
  const pwmCalc = isNode ? require('./pwm.js') : g.MSYS.pwm;

  function isEmpty(x) {
    return x == null || String(x).trim() === '';
  }

  // Parse an optional register field. Returns { value } (null when empty) or { error }.
  function parseOptional(raw, label) {
    if (isEmpty(raw)) return { value: null };
    const p = F.parseRegister(String(raw));
    if (!p.ok) return { error: `${label}: ${p.error}` };
    return { value: p.value };
  }

  function bitList(value, names) {
    const out = [];
    for (let bit = 7; bit >= 0; bit--) out.push({ bit, name: names[bit], value: (value >> bit) & 1 });
    return out;
  }

  function setNames(value, names) {
    const out = [];
    for (let bit = 7; bit >= 0; bit--) if ((value >> bit) & 1) out.push(names[bit] ? `${names[bit]} (bit ${bit})` : `bit ${bit} (ubrugt)`);
    return out.length ? out.join(', ') : 'ingen bits sat';
  }

  function decodeTimer(p) {
    let t;
    try {
      t = T.timerInfo(p.timer);
    } catch (e) {
      return F.fail(e.message);
    }
    const n = t.n;
    const fErr = F.requirePositive(p.fcpu, 'f_cpu');
    if (fErr) return F.fail(fErr);

    const regA = F.parseRegister(isEmpty(p.tccrA) ? '0' : String(p.tccrA));
    if (!regA.ok) return F.fail(`TCCR${n}A: ${regA.error}`);
    const regB = F.parseRegister(isEmpty(p.tccrB) ? '0' : String(p.tccrB));
    if (!regB.ok) return F.fail(`TCCR${n}B: ${regB.error}`);
    const a = regA.value;
    const b = regB.value;
    if (a > 255) return F.fail(`TCCR${n}A er et 8-bit register (0–255), men værdien er ${a}.`);
    if (b > 255) return F.fail(`TCCR${n}B er et 8-bit register (0–255), men værdien er ${b}.`);

    const opt = {};
    const labels = { ocrA: `OCR${n}A`, ocrB: `OCR${n}B`, ocrC: `OCR${n}C`, tcnt: `TCNT${n}`, icr: `ICR${n}` };
    for (const key of Object.keys(labels)) {
      const parsed = parseOptional(p[key], labels[key]);
      if (parsed.error) return F.fail(parsed.error);
      opt[key] = parsed.value;
    }

    const r = F.result();
    const v = r.values;
    const fcpu = p.fcpu;
    const namesA = T.bitNamesA(n);
    const namesB = T.bitNamesB(n);
    v.bitsA = bitList(a, namesA);
    v.bitsB = bitList(b, namesB);

    for (const key of Object.keys(labels)) {
      if (opt[key] != null && opt[key] > t.max) {
        r.warnings.push(`${labels[key]} = ${opt[key]} er større end ${t.max} og passer ikke i Timer ${n}s ${t.bits}-bit register.`);
      }
    }
    if (n === 0 || n === 2) {
      if (opt.icr != null) r.warnings.push(`Timer ${n} har ikke noget ICR-register; værdien ignoreres.`);
      if (opt.ocrC != null) r.warnings.push(`Timer ${n} har ingen kanal C; OCR${n}C ignoreres.`);
    }

    // 1. Registers bit by bit
    r.steps.push(`TCCR${n}A = ${F.binGroup(a, 8)} = ${F.hex(a, 2)} = ${a}  → sat: ${setNames(a, namesA)}`);
    r.steps.push(`TCCR${n}B = ${F.binGroup(b, 8)} = ${F.hex(b, 2)} = ${b}  → sat: ${setNames(b, namesB)}`);

    // 2. Mode
    const wgm = T.wgmFromRegs(t.bits, a, b);
    const m = t.modes[wgm];
    v.wgm = wgm;
    v.kind = m.kind;
    v.modeName = m.name;
    if (t.bits === 8) {
      r.steps.push(`WGM${n}2:0 = WGM${n}2 (TCCR${n}B bit 3) + WGM${n}1:0 (TCCR${n}A bit 1:0) = ${wgm.toString(2).padStart(3, '0')} → mode ${wgm}: ${m.name}`);
    } else {
      r.steps.push(`WGM${n}3:0 = WGM${n}3:2 (TCCR${n}B bit 4:3) + WGM${n}1:0 (TCCR${n}A bit 1:0) = ${wgm.toString(2).padStart(4, '0')} → mode ${wgm}: ${m.name}`);
    }
    if (m.kind === 'reserved') {
      r.warnings.push(`Mode ${wgm} er reserveret for Timer ${n}. Koden er sandsynligvis forkert.`);
      return r;
    }

    // 3. Clock
    const csIndex = b & 7;
    const cs = t.cs[csIndex];
    const csBits = csIndex.toString(2).padStart(3, '0');
    v.N = typeof cs === 'number' ? cs : null;
    if (cs === null) {
      r.steps.push(`Clock: CS = ${csBits} (CS${n}2:0) → ingen clock`);
      r.warnings.push(`Timeren er stoppet: CS${n}2:0 = 000 (ingen clock), så den tæller ikke.`);
    } else if (typeof cs === 'string') {
      r.steps.push(`Clock: CS = ${csBits} (CS${n}2:0) → ekstern clock på T${n}-benet, ${cs === 'ext-fall' ? 'faldende' : 'stigende'} kant`);
      r.warnings.push('Ekstern clock: tiden afhænger af signalet på T-benet og kan ikke beregnes ud fra f_cpu.');
    } else {
      r.steps.push(`Clock: CS = ${csBits} (CS${n}2:0) → prescaler N = ${cs}${n === 2 ? ' (Timer 2-tabellen)' : ''}`);
      r.steps.push(`Tid pr. trin = N / f_cpu = ${cs} / ${F.num(fcpu)}${F.NBSP}Hz = ${F.si(cs / fcpu, 's')}`);
    }

    // 4. COM per channel
    v.channels = {};
    for (const ch of t.channels) {
      const com = (a >> T.COM_SHIFT[ch]) & 3;
      const meaning = T.comMeaning(m.kind, com, ch, wgm, t.bits, n);
      v.channels[ch] = { com, meaning: meaning.text, pin: t.pins[ch], pwm: !!meaning.pwm, toggle: !!meaning.toggle, inverting: !!meaning.inverting };
      r.steps.push(`COM${n}${ch}1:0 = ${com.toString(2).padStart(2, '0')} → ${meaning.text}${com ? ` (OC${n}${ch} = ${t.pins[ch]}, husk DDR)` : ''}`);
    }

    // 5. TOP
    let top = null;
    if (typeof m.top === 'number') {
      top = m.top;
      if (m.kind !== 'normal') r.steps.push(`TOP er fast i mode ${wgm}: ${F.hex(top, t.bits === 8 ? 2 : 4)} = ${top}`);
    } else if (m.top === 'OCRA') {
      if (opt.ocrA == null) r.warnings.push(`Angiv OCR${n}A: den bestemmer TOP i mode ${wgm}.`);
      else {
        top = opt.ocrA;
        r.steps.push(`TOP = OCR${n}A = ${top}`);
      }
    } else if (m.top === 'ICR') {
      if (opt.icr == null) r.warnings.push(`Angiv ICR${n}: den bestemmer TOP i mode ${wgm}.`);
      else {
        top = opt.icr;
        r.steps.push(`TOP = ICR${n} = ${top}`);
      }
    }
    v.top = top;

    if (v.N == null) return r;
    const N = v.N;
    const append = (sub) => {
      for (const s of sub.steps) r.steps.push(s);
      for (const w of sub.warnings) if (!r.warnings.includes(w)) r.warnings.push(w);
      for (const x of sub.notes) if (!r.notes.includes(x)) r.notes.push(x);
    };

    // 6. Calculation
    if (m.kind === 'normal') {
      const x = opt.tcnt != null ? opt.tcnt : 0;
      if (opt.tcnt == null) r.notes.push(`TCNT${n} er ikke angivet, så der regnes fra 0 (største tid).`);
      if (x > t.max) return r;
      const sub = normal.normalFromStart({ fcpu, N, bits: t.bits, x });
      if (!sub.ok) {
        r.warnings.push(sub.error);
        return r;
      }
      r.steps.push(`Normal mode: tæl fra TCNT${n} = ${x} til overflow`);
      append(sub);
      v.tOverflow = sub.values.T;
      v.fOverflow = 1 / sub.values.T;
    } else if (m.kind === 'ctc') {
      if (top == null) return r;
      const sub = ctc.ctcFromOcr({ fcpu, N, ocr: top, bits: t.bits });
      append(sub);
      v.fMatch = sub.values.fMatch;
      v.tMatch = sub.values.tMatch;
      v.fPin = sub.values.fPin;
    } else {
      if (top == null) return r;
      const base = pwmCalc.pwm({ fcpu, N, top, kind: m.kind, bits: t.bits });
      if (!base.ok) {
        r.warnings.push(base.error);
        return r;
      }
      append(base);
      v.f = base.values.f;
      v.fDatasheet = base.values.fDatasheet;
      v.period = base.values.period;
      for (const ch of t.channels) {
        const c = v.channels[ch];
        if (!c.pwm) continue;
        if (ch === 'A' && m.top === 'OCRA') {
          r.warnings.push(`OCR${n}A er TOP i mode ${wgm}, så OC${n}A kan ikke give PWM (brug OC${n}B).`);
          continue;
        }
        const ocr = opt['ocr' + ch];
        if (ocr == null) {
          r.notes.push(`Angiv OCR${n}${ch} for at beregne duty cycle på OC${n}${ch}.`);
          continue;
        }
        const sub = pwmCalc.pwm({ fcpu, N, top, ocr, kind: m.kind, inverting: c.inverting, bits: t.bits });
        if (!sub.ok) {
          r.warnings.push(sub.error);
          continue;
        }
        const dutyStep = sub.steps.find((s) => s.startsWith('Duty'));
        r.steps.push(`OC${n}${ch}: ${dutyStep}`);
        for (const w of sub.warnings) if (!r.warnings.includes(w)) r.warnings.push(w);
        c.duty = sub.values.duty;
        c.ocr = ocr;
      }
    }
    return r;
  }

  const api = { decodeTimer };
  if (isNode) module.exports = api;
  else (g.MSYS = g.MSYS || {}).decode = api;
})(this);
