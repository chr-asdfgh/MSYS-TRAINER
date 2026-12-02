// CTC mode calculations (notes L14 §2).
//   f_match = f_cpu / (N · (1 + OCR))
//   f_pin   = f_cpu / (2 · N · (1 + OCR))        (toggle on compare match)
//   OCR     = f_cpu / (2 · N · f_pin) − 1         or  f_cpu / (N · f_match) − 1
(function (g) {
  'use strict';
  const F = typeof module !== 'undefined' && module.exports ? require('./format.js') : g.MSYS.format;

  const DEFAULT_PRESCALERS = [1, 8, 64, 256, 1024];

  function hz(f) {
    return `${F.num(f)}${F.NBSP}Hz`;
  }

  function rangeWarning(ocr, bits) {
    const max = bits === 8 ? 255 : 65535;
    if (ocr > max) return `OCR = ${F.num(ocr)} er større end ${max} og passer ikke i et ${bits}-bit register. Vælg større prescaler${bits === 8 ? ' eller en 16-bit timer' : ''}.`;
    if (ocr < 0) return 'OCR bliver negativ: frekvensen er for høj til denne prescaler. Vælg mindre prescaler.';
    return null;
  }

  function validate(p) {
    return (
      F.requirePositive(p.fcpu, 'f_cpu') ||
      F.requirePositive(p.N, 'Prescaler N') ||
      (p.bits === 8 || p.bits === 16 ? null : 'Timerbredde skal være 8 eller 16 bit.')
    );
  }

  function ctcFromOcr(p) {
    const err = validate(p);
    if (err) return F.fail(err);
    if (!Number.isInteger(p.ocr) || p.ocr < 0) return F.fail('OCR skal være et helt tal ≥ 0.');
    const { fcpu, N, ocr, bits } = p;
    const r = F.result();
    const v = r.values;
    v.fMatch = fcpu / (N * (1 + ocr));
    v.tMatch = 1 / v.fMatch;
    v.fPin = v.fMatch / 2;
    v.tPin = 1 / v.fPin;
    r.steps.push(`Trin pr. periode = 1 + OCR = 1 + ${ocr} = ${1 + ocr}  (tælleren går 0, 1, …, ${ocr})`);
    r.steps.push(`f_match = f_cpu / (N · (1 + OCR)) = ${hz(fcpu)} / (${N} · ${1 + ocr}) = ${F.si(v.fMatch, 'Hz')}`);
    r.steps.push(`Tid mellem matches (interrupt-periode) = 1 / f_match = ${F.si(v.tMatch, 's')}`);
    r.steps.push(`Toggle-ben: f_ben = f_match / 2 = ${hz(fcpu)} / (2 · ${N} · ${1 + ocr}) = ${F.si(v.fPin, 'Hz')}  (periode ${F.si(v.tPin, 's')})`);
    const w = rangeWarning(ocr, bits);
    if (w) r.warnings.push(w);
    return r;
  }

  function ocrFor(fcpu, N, f, k) {
    return F.clean(fcpu / (k * N * f) - 1);
  }

  function ctcOcrFromFrequency(p) {
    const err = validate(p) || F.requirePositive(p.f, 'Ønsket frekvens');
    if (err) return F.fail(err);
    const { fcpu, N, f, bits } = p;
    const target = p.target === 'match' ? 'match' : 'pin';
    const k = target === 'pin' ? 2 : 1;
    const max = bits === 8 ? 255 : 65535;
    const r = F.result();
    const v = r.values;

    v.ocrExact = ocrFor(fcpu, N, f, k);
    v.ocr = Math.round(v.ocrExact);
    const quotient = F.clean(fcpu / (k * N * f));
    if (target === 'pin') {
      r.steps.push('Ben-frekvens (toggle): OCR = f_cpu / (2 · N · f) − 1   (2 fordi én periode kræver to toggles)');
      r.steps.push(`OCR = ${hz(fcpu)} / (2 · ${N} · ${hz(f)}) − 1 = ${F.num(quotient)} − 1 = ${F.num(v.ocrExact)}`);
    } else {
      r.steps.push('Match-/interrupt-frekvens: OCR = f_cpu / (N · f) − 1');
      r.steps.push(`OCR = ${hz(fcpu)} / (${N} · ${hz(f)}) − 1 = ${F.num(quotient)} − 1 = ${F.num(v.ocrExact)}`);
    }
    if (v.ocr !== v.ocrExact) r.steps.push(`Afrundet: OCR = ${v.ocr}`);

    v.actualF = fcpu / (k * N * (1 + v.ocr));
    v.errorPct = (v.actualF / f - 1) * 100;
    r.steps.push(`Tjek: f = ${hz(fcpu)} / (${k === 2 ? '2 · ' : ''}${N} · (1 + ${v.ocr})) = ${F.si(v.actualF, 'Hz')}`);
    if (v.ocr !== v.ocrExact) {
      r.steps.push(`Afvigelse fra ønsket frekvens: ${F.pct(v.errorPct / 100)}`);
    }

    const prescalers = p.prescalers || DEFAULT_PRESCALERS;
    v.prescalerTable = prescalers.map((n) => {
      const exact = ocrFor(fcpu, n, f, k);
      const ocr = Math.round(exact);
      return { N: n, ocrExact: exact, ocr, fits: ocr >= 0 && ocr <= max, exact: ocr === exact };
    });
    const smallest = v.prescalerTable.find((row) => row.fits);
    v.smallestN = smallest ? smallest.N : null;
    if (v.smallestN != null) {
      r.steps.push(`Mindste prescaler hvor OCR passer i ${bits} bit (0–${max}): N = ${v.smallestN} → OCR = ${smallest.ocr}`);
    }

    const w = rangeWarning(v.ocr, bits);
    if (w) r.warnings.push(w);
    if (v.smallestN == null) r.warnings.push(`Ingen prescaler giver en OCR der passer i ${bits} bit.`);
    return r;
  }

  const api = { ctcFromOcr, ctcOcrFromFrequency };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (g.MSYS = g.MSYS || {}).ctc = api;
})(this);
