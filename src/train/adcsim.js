// ADC simulator for the "Simulering" page: steps through the manual-start C code from L19 §4,
// shows the successive approximation bit for bit and the timing in ADC clocks.
// Result = round(V_in · 1023 / V_ref) (the lecture formula, L19 §2), max 1023.
// Timing (databog): first conversion 25 ADC clocks (sample & hold at 13,5), then 13 (S&H at 1,5).
(function (g) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const F = isNode ? require('../calc/format.js') : g.MSYS.format;

  const ADPS = [2, 2, 4, 8, 16, 32, 64, 128];
  const REFS = {
    aref: { bits: 0b00, name: 'AREF (ekstern pin)' },
    avcc: { bits: 0b01, name: 'AVCC (5 V)', v: 5 },
    '1v1': { bits: 0b10, name: 'intern 1,1 V', v: 1.1 },
    '2v56': { bits: 0b11, name: 'intern 2,56 V', v: 2.56 },
  };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const bin8 = (v) => '0b' + (v & 0xff).toString(2).padStart(8, '0');
  const bin10 = (v) => v.toString(2).padStart(10, '0').replace(/^(..)/, '$1 ').replace(/^(.. ....)/, '$1 ');

  function createAdcSim(cfg) {
    const ref = REFS[cfg.ref] ? cfg.ref : 'avcc';
    const vref = ref === 'aref' ? Number(cfg.aref) || 5 : REFS[ref].v;
    const vin = Math.max(0, Number(cfg.vin) || 0);
    const fcpu = cfg.fcpu || 16e6;
    const adps = cfg.adps == null ? 7 : Number(cfg.adps);
    const ps = ADPS[adps];
    const adlar = !!cfg.adlar;
    const fAdc = fcpu / ps;
    const exact = (vin * 1023) / vref;
    const result = Math.min(1023, Math.round(exact));
    const admux = (REFS[ref].bits << 6) | (adlar ? 1 << 5 : 0);
    const adcsra = 0b10000000 | adps;
    const v = (k) => F.si((k * vref) / 1023, 'V');
    const us = (clocks) => F.si(clocks / fAdc, 's');

    const warnings = [];
    if (fAdc < 50e3 || fAdc > 200e3) warnings.push(`ADC-clocken er ${F.si(fAdc, 'Hz')}: uden for 50–200 kHz, så de 10 bit er ikke fuldt nøjagtige. Ved ${F.si(fcpu, 'Hz')} passer ${ADPS.filter((p) => fcpu / p >= 50e3 && fcpu / p <= 200e3).filter((p, i, a) => a.indexOf(p) === i).join(', ') || 'ingen prescaler'}.`);
    if (vin > vref) warnings.push(`V_in (${F.si(vin, 'V')}) er større end V_ref (${F.si(vref, 'V')}): resultatet går i mætning på 1023.`);

    const lines = [];
    const L = (code, comment, exec) => {
      lines.push({ code, comment: comment || '', exec: !!exec, indent: 0 });
      return lines.length - 1;
    };
    L(`// f_cpu = ${F.si(fcpu, 'Hz')}, V_in = ${F.si(vin, 'V')} på ADC0 (PF0)`);
    const lMux = L(`ADMUX  = ${bin8(admux)};`, `REFS1:0 = ${REFS[ref].bits.toString(2).padStart(2, '0')} (${REFS[ref].name}), ADLAR = ${adlar ? 1 : 0}, kanal ADC0`, true);
    const lSra = L(`ADCSRA = ${bin8(adcsra)};`, `ADEN = 1, ADPS2:0 = ${adps.toString(2).padStart(3, '0')} (/${ps})`, true);
    L('');
    L('// konvertering 1');
    const s1 = L('ADCSRA |= (1<<ADSC);', 'start', true);
    const w1 = L('while (ADCSRA & (1<<ADSC)) {}', 'vent til ADSC = 0', true);
    const r1 = L(adlar ? 'x = ADCH;' : 'x = ADCW;', adlar ? 'de 8 øverste bit (ADLAR = 1)' : 'alle 10 bit (ADCH:ADCL)', true);
    L('');
    L('// konvertering 2 (samme kode igen)');
    const s2 = L('ADCSRA |= (1<<ADSC);', 'start', true);
    const w2 = L('while (ADCSRA & (1<<ADSC)) {}', 'vent til ADSC = 0', true);
    const r2 = L(adlar ? 'x = ADCH;' : 'x = ADCW;', '', true);
    const ops = [
      { op: 'admux', line: lMux }, { op: 'adcsra', line: lSra },
      { op: 'start', line: s1, conv: 1 }, { op: 'wait', line: w1, conv: 1 }, { op: 'read', line: r1, conv: 1 },
      { op: 'start', line: s2, conv: 2 }, { op: 'wait', line: w2, conv: 2 }, { op: 'read', line: r2, conv: 2 },
    ];

    let S = {
      pc: 0, line: null, conv: 0, phase: null, clocks: 0, waiting: false, done: false,
      regs: { admux: 0, adcsra: 0, adsc: 0, adif: 0, adch: 0, adcl: 0 },
      sar: null, x: null, conversions: [],
      desc: 'Klar. Tryk Næste for at køre første linje.', warn: false,
    };
    const hist = [];

    const info = { vin, vref, refName: REFS[ref].name, fcpu, ps, adps, fAdc, exact, result, adlar, admux, adcsra, lsb: vref / 1024, warnings };

    function snap() {
      const s = clone(S);
      s.result = result;
      s.fAdc = fAdc;
      s.warnings = warnings.slice();
      s.time = S.clocks / fAdc;
      return s;
    }

    // Sub-steps of one conversion: S&H, bit 9 … bit 0, done.
    function convStep() {
      const first = S.conv === 1;
      const sh = first ? 13.5 : 1.5;
      const total = first ? 25 : 13;
      if (S.phase == null) {
        S.phase = 'sh';
        S.clocks = sh;
        S.sar = { bit: null, value: 0, trial: null, keep: null, low: 0, high: 1023 };
        S.desc = `Sample & hold (ADC-clock ${F.num(sh)}${first ? ', første konvertering: ekstra opstart' : ''}): kondensatoren holder V_in = ${F.si(vin, 'V')} fast, mens tallet findes. Målt værdi efter formlen: V_in · 1023 / V_ref = ${F.num(exact)} → ${result}.`;
        return;
      }
      if (S.phase === 'sh' || typeof S.phase === 'number') {
        const bit = S.phase === 'sh' ? 9 : S.phase - 1;
        if (bit >= 0) {
          const trial = S.sar.value | (1 << bit);
          const keep = trial <= result;
          S.phase = bit;
          S.clocks = sh + (10 - bit);
          S.sar = { bit, trial, keep, value: keep ? trial : S.sar.value, low: keep ? trial : S.sar.low, high: keep ? S.sar.high : trial - 1 };
          S.desc = `Bit ${bit}: prøv at sætte den → prøvetal ${trial} (≈ ${v(trial)}). ${result} ≥ ${trial}? ${keep ? `Ja → bit ${bit} = 1 beholdes` : `Nej → bit ${bit} = 0`}. Indtil nu: ${bin10(S.sar.value)} = ${S.sar.value}.`;
          return;
        }
        // all bits decided
        S.phase = 'done';
        S.clocks = total;
        S.regs.adsc = 0;
        S.regs.adif = 1;
        S.regs.adcsra = adcsra | (1 << 4);
        if (adlar) {
          S.regs.adch = result >> 2;
          S.regs.adcl = (result & 3) << 6;
        } else {
          S.regs.adch = result >> 8;
          S.regs.adcl = result & 0xff;
        }
        S.conversions.push({ clocks: total, time: total / fAdc });
        S.waiting = false;
        S.desc = `Færdig efter ${total} ADC-clocks = ${total} / ${F.si(fAdc, 'Hz')} = ${us(total)}. Resultatet ${result} ligger i ADCH:ADCL, ADSC = 0 (løkken slutter) og ADIF = 1.`;
        S.pc++;
      }
    }

    function exec(o) {
      S.line = o.line;
      S.warn = false;
      switch (o.op) {
        case 'admux':
          S.regs.admux = admux;
          S.desc = `ADMUX: V_ref = ${REFS[ref].name}${ref === 'aref' ? ` = ${F.si(vref, 'V')}` : ''}, ADLAR = ${adlar ? '1 (venstrejusteret)' : '0 (højrejusteret)'}, kanal ADC0.`;
          break;
        case 'adcsra':
          S.regs.adcsra = adcsra;
          S.warn = warnings.some((w) => /clock/.test(w));
          S.desc = `ADCSRA: ADEN = 1 tænder ADC'en. ADPS2:0 = ${adps.toString(2).padStart(3, '0')} → ADC-clock = ${F.si(fcpu, 'Hz')} / ${ps} = ${F.si(fAdc, 'Hz')}${S.warn ? ' (uden for 50–200 kHz!)' : ' (inden for 50–200 kHz ✓)'}.`;
          break;
        case 'start':
          S.conv = o.conv;
          S.phase = null;
          S.clocks = 0;
          S.sar = null;
          S.regs.adsc = 1;
          S.regs.adif = 0;
          S.regs.adcsra = adcsra | (1 << 6);
          S.desc = `ADSC = 1: konvertering ${o.conv} starter. ${o.conv === 1 ? 'Den første konvertering efter ADEN tager 25 ADC-clocks.' : 'De næste konverteringer tager 13 ADC-clocks.'}`;
          break;
        case 'wait':
          S.waiting = true;
          convStep();
          return;
        case 'read':
          S.x = adlar ? S.regs.adch : result;
          S.desc = adlar
            ? `x = ADCH = ${S.x}: med ADLAR = 1 ligger de 8 øverste bit i ADCH (${result} / 4 = ${S.x}). De 2 nederste ligger i ADCL bit 7:6.`
            : `x = ADCW = ADCH · 256 + ADCL = ${S.regs.adch} · 256 + ${S.regs.adcl} = ${result}.`;
          break;
        default:
          break;
      }
      S.pc++;
      if (S.pc >= ops.length) {
        S.done = true;
        S.desc += ' Programmet er færdigt.';
      }
    }

    function next() {
      if (S.done) return;
      hist.push(clone(S));
      if (S.waiting) convStep();
      else exec(ops[S.pc]);
    }

    return {
      lines, info, snap, next,
      back: () => { if (hist.length) S = hist.pop(); },
      canBack: () => hist.length > 0,
      nextLine: () => (S.done ? null : ops[S.pc] ? ops[S.pc].line : null),
    };
  }

  const api = { createAdcSim, ADPS, REFS };
  if (isNode) module.exports = api;
  else (g.TRAIN = g.TRAIN || {}).adcsim = api;
})(this);
