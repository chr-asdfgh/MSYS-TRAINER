// Normal mode delay calculations (notes L13 §5–§7).
//   T_tick  = N / f_cpu
//   T_delay = (MAX+1 − x) · N / f_cpu
//   x       = (MAX+1) − T_delay · f_cpu / N
(function (g) {
  'use strict';
  const F = typeof module !== 'undefined' && module.exports ? require('./format.js') : g.MSYS.format;

  const DEFAULT_PRESCALERS = [1, 8, 64, 256, 1024];

  function validate(p) {
    return (
      F.requirePositive(p.fcpu, 'f_cpu') ||
      F.requirePositive(p.N, 'Prescaler N') ||
      (p.bits === 8 || p.bits === 16 ? null : 'Timerbredde skal være 8 eller 16 bit.')
    );
  }

  function hz(f) {
    return `${F.num(f)}${F.NBSP}Hz`;
  }

  function normalFromTime(p) {
    const err = validate(p) || F.requirePositive(p.T, 'Ønsket tid T');
    if (err) return F.fail(err);
    const { fcpu, N, bits, T } = p;
    const top1 = bits === 8 ? 256 : 65536;
    const digits = bits === 8 ? 2 : 4;
    const r = F.result();
    const v = r.values;

    v.tick = N / fcpu;
    v.stepsExact = F.clean((T * fcpu) / N);
    v.steps = Math.round(v.stepsExact);
    v.maxT = (top1 * N) / fcpu;
    v.overflowFreq = fcpu / (N * top1);

    r.steps.push(`Tid pr. trin: T_tick = N / f_cpu = ${N} / ${hz(fcpu)} = ${F.si(v.tick, 's')}`);
    const rounded = v.steps !== v.stepsExact;
    r.steps.push(
      `Antal trin = T · f_cpu / N = ${F.si(T, 's')} · ${hz(fcpu)} / ${N} = ${F.num(v.stepsExact)}` +
        (rounded ? ` → afrundet ${v.steps}` : '')
    );

    const prescalers = p.prescalers || DEFAULT_PRESCALERS;
    v.prescalerTable = prescalers.map((n) => {
      const exact = F.clean((T * fcpu) / n);
      const steps = Math.round(exact);
      return { N: n, stepsExact: exact, steps, fits: steps >= 1 && steps <= top1, exact: steps === exact };
    });
    const smallest = v.prescalerTable.find((row) => row.fits);
    v.smallestN = smallest ? smallest.N : null;

    if (v.steps > top1) {
      v.x = null;
      r.warnings.push(
        `For stort til ${bits} bit: ${F.num(v.steps)} trin, men timeren kan højst tælle ${top1} trin (x ville blive negativ). ` +
          (v.smallestN ? `Vælg større prescaler (mindste der passer: N = ${v.smallestN}).` : 'Ingen prescaler passer; brug en 16-bit timer eller tæl flere overflows.')
      );
    } else if (v.steps < 1) {
      v.x = null;
      r.warnings.push(`Tiden er kortere end ét trin (${F.si(v.tick, 's')}). Vælg mindre prescaler.`);
    } else {
      v.x = top1 - v.steps;
      v.xHex = F.hex(v.x, digits);
      v.actualT = ((top1 - v.x) * N) / fcpu;
      v.errorPct = (v.actualT / T - 1) * 100;
      r.steps.push(`Startværdi: x = (MAX+1) − trin = ${top1} − ${v.steps} = ${v.x}  (= ${v.xHex})`);
      r.steps.push(`Tjek: T = (${top1} − ${v.x}) · ${N} / ${hz(fcpu)} = ${F.si(v.actualT, 's')}`);
      if (rounded) {
        r.steps.push(`Afvigelse fra ønsket tid: ${F.pct(v.errorPct / 100)}`);
        r.warnings.push(`Antal trin er ikke helt (${F.num(v.stepsExact)}), så tiden bliver ${F.si(v.actualT, 's')} i stedet for ${F.si(T, 's')}.`);
      }
    }
    r.steps.push(`Største tid (x = 0): ${top1} · ${N} / ${hz(fcpu)} = ${F.si(v.maxT, 's')}`);
    r.steps.push(`Overflow-frekvens uden forindlæsning: f_cpu / (N · ${top1}) = ${F.si(v.overflowFreq, 'Hz')}`);
    return r;
  }

  function normalFromStart(p) {
    const err = validate(p);
    if (err) return F.fail(err);
    const { fcpu, N, bits, x } = p;
    const top1 = bits === 8 ? 256 : 65536;
    if (!Number.isInteger(x) || x < 0 || x > top1 - 1) {
      return F.fail(`Startværdien skal være et helt tal mellem 0 og ${top1 - 1} for en ${bits}-bit timer.`);
    }
    const r = F.result();
    const v = r.values;
    v.tick = N / fcpu;
    v.steps = top1 - x;
    v.T = (v.steps * N) / fcpu;
    v.f = 1 / v.T;
    v.maxT = (top1 * N) / fcpu;
    r.steps.push(`Tid pr. trin: T_tick = N / f_cpu = ${N} / ${hz(fcpu)} = ${F.si(v.tick, 's')}`);
    r.steps.push(`Antal trin til overflow = (MAX+1) − x = ${top1} − ${x} = ${v.steps}`);
    r.steps.push(`T = ${v.steps} · ${F.si(v.tick, 's')} = ${F.si(v.T, 's')}  (svarer til ${F.si(v.f, 'Hz')} hvis den gentages)`);
    r.steps.push(`Største tid (x = 0): ${top1} · ${N} / ${hz(fcpu)} = ${F.si(v.maxT, 's')}`);
    return r;
  }

  const api = { normalFromTime, normalFromStart };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (g.MSYS = g.MSYS || {}).normal = api;
})(this);
