// ADC calculations (notes L19 §2–§3).
//   resolution (1 LSB) = V_ref / 2^n
//   N / (2^n − 1) = V_in / V_ref            (the notes' formula)
//   f_ADC = f_cpu / prescaler, must be 50–200 kHz; conversion = 13 ADC clocks (first 25)
(function (g) {
  'use strict';
  const F = typeof module !== 'undefined' && module.exports ? require('./format.js') : g.MSYS.format;

  const ADPS = [2, 2, 4, 8, 16, 32, 64, 128]; // ADPS2:0 = 000 … 111

  function checkBits(bits) {
    return Number.isInteger(bits) && bits >= 1 && bits <= 24 ? null : 'Antal bit skal være et helt tal (fx 10).';
  }

  function resolution(p) {
    const err = F.requirePositive(p.vref, 'V_ref') || checkBits(p.bits);
    if (err) return F.fail(err);
    const r = F.result();
    r.values.levels = 2 ** p.bits;
    r.values.lsb = p.vref / r.values.levels;
    r.steps.push(`Opløsning (1 LSB) = V_ref / 2^n = ${F.num(p.vref)}${F.NBSP}V / 2^${p.bits} = ${F.num(p.vref)}${F.NBSP}V / ${r.values.levels} = ${F.si(r.values.lsb, 'V')}`);
    return r;
  }

  function adcFromVoltage(p) {
    const err = F.requirePositive(p.vref, 'V_ref') || checkBits(p.bits);
    if (err) return F.fail(err);
    if (typeof p.vin !== 'number' || !Number.isFinite(p.vin) || p.vin < 0) return F.fail('V_in skal være et tal ≥ 0.');
    const r = F.result();
    const v = r.values;
    const max = 2 ** p.bits - 1;
    v.max = max;
    v.nExact = F.clean((p.vin * max) / p.vref);
    v.n = Math.min(max, Math.round(v.nExact));
    r.steps.push(`N / (2^n − 1) = V_in / V_ref  ⇒  N = V_in · ${max} / V_ref`);
    r.steps.push(`N = ${F.num(p.vin)}${F.NBSP}V · ${max} / ${F.num(p.vref)}${F.NBSP}V = ${F.num(v.nExact)}` + (v.n !== v.nExact ? ` → ${v.n}` : ''));
    v.hex = F.hex(v.n, max > 255 ? 3 : 2);
    if (p.vin > p.vref) r.warnings.push(`V_in er større end V_ref: ADC'en går i mætning og giver ${max}.`);
    return r;
  }

  function voltageFromAdc(p) {
    const err = F.requirePositive(p.vref, 'V_ref') || checkBits(p.bits);
    if (err) return F.fail(err);
    if (!Number.isInteger(p.n) || p.n < 0) return F.fail('ADC-værdien skal være et helt tal ≥ 0.');
    const r = F.result();
    const max = 2 ** p.bits - 1;
    r.values.vin = (p.n * p.vref) / max;
    r.steps.push(`V_in = N · V_ref / (2^n − 1) = ${p.n} · ${F.num(p.vref)}${F.NBSP}V / ${max} = ${F.si(r.values.vin, 'V')}`);
    if (p.n > max) r.warnings.push(`Største værdi for ${p.bits} bit er ${max}. ${p.n} kan ikke forekomme.`);
    return r;
  }

  function adcClock(p) {
    const err = F.requirePositive(p.fcpu, 'f_cpu') || F.requirePositive(p.prescaler, 'ADC-prescaler');
    if (err) return F.fail(err);
    const r = F.result();
    const v = r.values;
    const inRange = (f) => f >= 50e3 && f <= 200e3;
    v.fAdc = p.fcpu / p.prescaler;
    v.inRange = inRange(v.fAdc);
    v.tConv = 13 / v.fAdc;
    v.tFirst = 25 / v.fAdc;
    v.convPerSecond = v.fAdc / 13;
    r.steps.push(`f_ADC = f_cpu / prescaler = ${F.num(p.fcpu)}${F.NBSP}Hz / ${p.prescaler} = ${F.si(v.fAdc, 'Hz')}  → ${v.inRange ? 'OK (50–200 kHz)' : 'uden for 50–200 kHz'}`);
    r.steps.push(`Konverteringstid = 13 / f_ADC = 13 / ${F.si(v.fAdc, 'Hz')} = ${F.si(v.tConv, 's')}  (første konvertering: 25 / f_ADC = ${F.si(v.tFirst, 's')})`);
    r.steps.push(`Konverteringer pr. sekund ≈ f_ADC / 13 = ${F.num(v.convPerSecond)}`);
    v.table = ADPS.map((ps, i) => ({ adps: i.toString(2).padStart(3, '0'), prescaler: ps, fAdc: p.fcpu / ps, inRange: inRange(p.fcpu / ps) }));
    if (!v.inRange) {
      const ok = v.table.filter((row) => row.inRange).map((row) => row.prescaler);
      r.warnings.push(
        `ADC-clocken (${F.si(v.fAdc, 'Hz')}) skal være 50–200 kHz for fuld 10-bit nøjagtighed.` +
          (ok.length ? ` Prescaler der passer: ${[...new Set(ok)].join(', ')}.` : ' Ingen prescaler passer ved denne f_cpu.')
      );
    }
    return r;
  }

  const api = { ADPS, resolution, adcFromVoltage, voltageFromAdc, adcClock };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (g.MSYS = g.MSYS || {}).adc = api;
})(this);
