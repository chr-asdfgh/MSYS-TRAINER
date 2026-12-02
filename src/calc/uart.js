// UART calculations (notes L17-18 §2 and §6).
//   UBRR = f_cpu / (16 · baud) − 1        baud = f_cpu / (16 · (UBRR+1))
//   character time = bits per frame / baud
(function (g) {
  'use strict';
  const F = typeof module !== 'undefined' && module.exports ? require('./format.js') : g.MSYS.format;

  function hz(f) {
    return `${F.num(f)}${F.NBSP}Hz`;
  }

  function ubrrFromBaud(p) {
    const err = F.requirePositive(p.fcpu, 'f_cpu') || F.requirePositive(p.baud, 'Baud rate');
    if (err) return F.fail(err);
    const { fcpu, baud } = p;
    const r = F.result();
    const v = r.values;
    const q = F.clean(fcpu / (16 * baud));
    v.ubrrExact = F.clean(q - 1);
    v.ubrr = Math.max(0, Math.round(v.ubrrExact));
    r.steps.push(`UBRR = f_cpu / (16 · baud) − 1 = ${hz(fcpu)} / (16 · ${F.num(baud)}) − 1 = ${F.num(q)} − 1 = ${F.num(v.ubrrExact)}`);
    if (v.ubrr !== v.ubrrExact) r.steps.push(`Afrundet: UBRR = ${v.ubrr}`);
    v.actualBaud = fcpu / (16 * (v.ubrr + 1));
    v.errorPct = (v.actualBaud / baud - 1) * 100;
    r.steps.push(`Faktisk baud = f_cpu / (16 · (UBRR+1)) = ${hz(fcpu)} / (16 · ${v.ubrr + 1}) = ${F.num(v.actualBaud)} baud`);
    r.steps.push(`Baud-fejl = (faktisk / ønsket − 1) · 100 % = ${F.pct(v.errorPct / 100)}`);
    v.ubrrH = v.ubrr >> 8;
    v.ubrrL = v.ubrr & 0xff;
    r.steps.push(`UBRRnH = ${v.ubrrH} (${F.hex(v.ubrrH, 2)}), UBRRnL = ${v.ubrrL} (${F.hex(v.ubrrL, 2)})`);
    if (v.ubrr > 4095) r.warnings.push(`UBRR = ${v.ubrr} er større end 4095 (UBRR er 12 bit). Baud raten er for lav til denne f_cpu.`);
    if (Math.abs(v.errorPct) > 2) r.warnings.push(`Baud-fejlen er ${F.pct(v.errorPct / 100)}. Databogen anbefaler under ca. ±2 %, ellers risikerer du forkerte tegn.`);
    return r;
  }

  function baudFromUbrr(p) {
    const err = F.requirePositive(p.fcpu, 'f_cpu');
    if (err) return F.fail(err);
    const r = F.result();
    const v = r.values;
    let ubrr = p.ubrr;
    if (ubrr == null) {
      const { ubrrH, ubrrL } = p;
      if (![ubrrH, ubrrL].every((x) => Number.isInteger(x) && x >= 0 && x <= 255)) {
        return F.fail('UBRRH og UBRRL skal være hele tal mellem 0 og 255.');
      }
      ubrr = ubrrH * 256 + ubrrL;
      r.steps.push(`UBRR = UBRRH · 256 + UBRRL = ${ubrrH} · 256 + ${ubrrL} = ${ubrr}`);
    }
    if (!Number.isInteger(ubrr) || ubrr < 0) return F.fail('UBRR skal være et helt tal ≥ 0.');
    v.ubrr = ubrr;
    v.baud = p.fcpu / (16 * (ubrr + 1));
    r.steps.push(`baud = f_cpu / (16 · (UBRR+1)) = ${hz(p.fcpu)} / (16 · ${ubrr + 1}) = ${F.num(v.baud)} baud`);
    if (ubrr > 4095) r.warnings.push(`UBRR = ${ubrr} er større end 4095 (UBRR er 12 bit).`);
    return r;
  }

  function frameTime(p) {
    const err = F.requirePositive(p.baud, 'Baud rate');
    if (err) return F.fail(err);
    const dataBits = p.dataBits || 8;
    const stopBits = p.stopBits || 1;
    const parityBits = p.parity && p.parity !== 'none' ? 1 : 0;
    const r = F.result();
    const v = r.values;
    v.bitsPerChar = 1 + dataBits + parityBits + stopBits;
    v.bitTime = 1 / p.baud;
    v.charTime = v.bitsPerChar / p.baud;
    v.charsPerSecond = p.baud / v.bitsPerChar;
    r.steps.push(`Bit-tid = 1 / baud = 1 / ${F.num(p.baud)} = ${F.si(v.bitTime, 's')}`);
    r.steps.push(`Bits pr. tegn = 1 start + ${dataBits} data + ${parityBits} paritet + ${stopBits} stop = ${v.bitsPerChar}`);
    r.steps.push(`Tegn-tid = ${v.bitsPerChar} / ${F.num(p.baud)} = ${F.si(v.charTime, 's')}  (${F.num(v.charsPerSecond)} tegn/s)`);
    return r;
  }

  const api = { ubrrFromBaud, baudFromUbrr, frameTime };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (g.MSYS = g.MSYS || {}).uart = api;
})(this);
