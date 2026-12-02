// PWM calculations using the formulas from the slides (notes L15 §2):
//   Fast:          f = f_cpu / (N · (TOP+1))
//   Phase Correct: f = f_cpu / (N · 2 · (TOP+1))   (datasheet: N · 2 · TOP)
//   Duty non-inverting = OCR / TOP, inverting = 1 − OCR / TOP
(function (g) {
  'use strict';
  const F = typeof module !== 'undefined' && module.exports ? require('./format.js') : g.MSYS.format;

  const NOTE_PHASE =
    'Phase Correct har to formler: slides bruger f_cpu / (N·2·(TOP+1)), Hargaards timer-note og databogen bruger f_cpu / (N·2·TOP). Forskellen er under 0,5 % ved 8 bit. Brug den formel opgaven angiver; ellers slidens, og vælg svaret nærmest.';
  const NOTE_FAST_DUTY = 'Databogen skriver Fast PWM-duty som (OCR+1)/(TOP+1). Slides bruger OCR/TOP. Forskellen er lille ved stor TOP.';

  function hz(f) {
    return `${F.num(f)}${F.NBSP}Hz`;
  }

  function pwm(p) {
    const err =
      F.requirePositive(p.fcpu, 'f_cpu') ||
      F.requirePositive(p.N, 'Prescaler N') ||
      (Number.isInteger(p.top) && p.top > 0 ? null : 'TOP skal være et helt tal > 0.') ||
      (p.kind === 'fast' || p.kind === 'phase' ? null : 'Vælg Fast PWM eller Phase Correct.');
    if (err) return F.fail(err);
    const { fcpu, N, top, kind } = p;
    const inverting = !!p.inverting;
    const vcc = p.vcc != null ? p.vcc : 5;
    const r = F.result();
    const v = r.values;

    if (top > 65535) r.warnings.push(`TOP = ${F.num(top)} er større end 65535 og passer ikke i et 16-bit register.`);
    else if (p.bits === 8 && top > 255) r.warnings.push(`TOP = ${top} er større end 255 og passer ikke i et 8-bit register.`);

    if (kind === 'fast') {
      v.f = fcpu / (N * (top + 1));
      r.steps.push(`Fast PWM: f = f_cpu / (N · (TOP+1)) = ${hz(fcpu)} / (${N} · ${top + 1}) = ${F.si(v.f, 'Hz')}`);
    } else {
      v.f = fcpu / (N * 2 * (top + 1));
      v.fDatasheet = fcpu / (N * 2 * top);
      r.steps.push(`Phase Correct: f = f_cpu / (N · 2 · (TOP+1)) = ${hz(fcpu)} / (${N} · 2 · ${top + 1}) = ${F.si(v.f, 'Hz')}`);
      r.steps.push(`Hargaard/databog: f = f_cpu / (N · 2 · TOP) = ${hz(fcpu)} / (${N} · 2 · ${top}) = ${F.si(v.fDatasheet, 'Hz')}`);
      r.notes.push(NOTE_PHASE);
    }
    v.period = 1 / v.f;
    r.steps.push(`Periode = 1 / f = ${F.si(v.period, 's')}`);

    if (p.ocr != null) {
      const ocr = p.ocr;
      if (!Number.isInteger(ocr) || ocr < 0) return F.fail('OCR skal være et helt tal ≥ 0.');
      if (p.bits === 8 && ocr > 255) r.warnings.push(`OCR = ${ocr} er større end 255 og passer ikke i et 8-bit register.`);
      if (ocr > 65535) r.warnings.push(`OCR = ${ocr} er større end 65535 og passer ikke i et 16-bit register.`);
      const ratio = Math.min(1, ocr / top);
      if (ocr > top) r.warnings.push(`OCR (${ocr}) > TOP (${top}): duty bliver ${inverting ? '0' : '100'}${F.NBSP}%, ikke en fejl.`);
      v.duty = inverting ? 1 - ratio : ratio;
      if (inverting) {
        r.steps.push(`Duty (inverting) = 1 − OCR / TOP = 1 − ${ocr} / ${top} = ${F.pct(v.duty)}`);
      } else {
        r.steps.push(`Duty (non-inverting) = OCR / TOP = ${ocr} / ${top} = ${F.pct(v.duty)}`);
      }
      v.tHigh = v.duty * v.period;
      v.vAvg = v.duty * vcc;
      r.steps.push(`Høj-tid = duty · periode = ${F.si(v.tHigh, 's')}`);
      r.steps.push(`Gennemsnitsspænding = duty · ${F.num(vcc)}${F.NBSP}V = ${F.si(v.vAvg, 'V')}`);
      if (kind === 'fast') {
        const d = Math.min(1, (ocr + 1) / (top + 1));
        v.dutyDatasheet = inverting ? 1 - d : d;
        r.notes.push(`${NOTE_FAST_DUTY} Her: ${F.pct(v.dutyDatasheet)}.`);
      }
    }
    return r;
  }

  // OCR for a wanted duty (0..1): OCR = duty · TOP (non-inverting) or (1 − duty) · TOP (inverting).
  function ocrForDuty(p) {
    if (!Number.isInteger(p.top) || p.top <= 0) return F.fail('TOP skal være et helt tal > 0.');
    if (typeof p.duty !== 'number' || p.duty < 0 || p.duty > 1) return F.fail('Duty skal være mellem 0 og 100 %.');
    const r = F.result();
    const share = p.inverting ? 1 - p.duty : p.duty;
    r.values.ocrExact = F.clean(share * p.top);
    r.values.ocr = Math.round(r.values.ocrExact);
    r.steps.push(
      p.inverting
        ? `Inverting: OCR = (1 − duty) · TOP = (1 − ${F.pct(p.duty)}) · ${p.top} = ${F.num(r.values.ocrExact)}`
        : `Non-inverting: OCR = duty · TOP = ${F.pct(p.duty)} · ${p.top} = ${F.num(r.values.ocrExact)}`
    );
    if (r.values.ocr !== r.values.ocrExact) r.steps.push(`Afrundet: OCR = ${r.values.ocr}`);
    return r;
  }

  const api = { pwm, ocrForDuty, NOTE_PHASE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (g.MSYS = g.MSYS || {}).pwm = api;
})(this);
