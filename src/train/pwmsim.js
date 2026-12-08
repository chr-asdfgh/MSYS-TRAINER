// PWM simulator (L15): Fast PWM (saw tooth) and Phase Correct (triangle) on Timer 0/1/2.
// Uses the slide formulas: Fast f = f_cpu / (N · (TOP+1)), Phase Correct f = f_cpu / (N · 2 · (TOP+1)),
// duty = OCR / TOP (inverting 1 − OCR / TOP). The counter model matches them: Phase Correct holds
// TOP and BOTTOM for one step each, so a period is 2 · (TOP+1) steps.
// Pin (non-inverting): high while TCNT < OCR, i.e. cleared at the compare match on the way up
// and set again at the match on the way down (Phase Correct) or at BOTTOM (Fast).
(function (g) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const F = isNode ? require('../calc/format.js') : g.MSYS.format;
  const RH = isNode ? require('../calc/reghelper.js') : g.MSYS.reghelper;
  const T = isNode ? require('../calc/timers.js') : g.MSYS.timers;

  const clone = (o) => JSON.parse(JSON.stringify(o));
  const bin8 = (v) => '0b' + (v & 0xff).toString(2).padStart(8, '0');

  function createPwmSim(cfg) {
    const n = Number(cfg.timer);
    const t = T.timerInfo(n);
    const mode = Number(cfg.mode);
    const m = t.modes[mode];
    if (!m || !/PWM/.test(m.name)) throw new Error(`Mode ${mode} er ikke en PWM-mode for Timer ${n}.`);
    const kind = /Fast/.test(m.name) ? 'fast' : 'phase';
    const topIsOcrA = m.top === 'OCRA';
    const pinCh = topIsOcrA ? cfg.pin || 'B' : cfg.pin || 'A';
    const com = Number(cfg.com) === 3 ? 3 : 2;
    const fcpu = cfg.fcpu;
    const N = cfg.N;
    const tick = N / fcpu;
    let ocr = Number(cfg.ocr);
    const topOcr = topIsOcrA ? Number(cfg.topOcr) : null;
    const top = topIsOcrA ? topOcr : m.top;
    const regs = RH.buildRegisters({ timer: n, mode, cs: N, com: { [pinCh]: com } });
    if (!regs.ok) throw new Error(regs.error);
    const R = regs.values;
    const pinName = t.pins[pinCh];
    const port = pinName[1];
    const bit = Number(pinName[2]);
    const steps = kind === 'fast' ? top + 1 : 2 * (top + 1);
    const period = steps;
    const hz = (f) => F.si(f, 'Hz');
    const ts = (k) => F.si(k * tick, 's');
    // OC_nA in a mode where OCR_nA is TOP: the duty cannot be set (always "high" with COM = 10).
    const deadPin = topIsOcrA && pinCh === 'A';

    const info = {};
    function computeInfo() {
      const d = Math.min(1, Math.max(0, ocr / top));
      Object.assign(info, {
        timer: n, mode, modeName: m.name, kind, top, topIsOcrA, fcpu, N, tick, com, pin: pinCh, pinName,
        ocr, topOcr, stepsPerPeriod: steps,
        f: fcpu / (N * steps),
        period: (steps * N) / fcpu,
        duty: com === 3 ? 1 - d : d,
        warn: deadPin ? `I mode ${mode} er OCR${n}A = TOP, så OC${n}A kan ikke lave PWM med en duty, du styrer. Brug OC${n}B (${t.pins.B}) og OCR${n}B.` : null,
      });
      info.tHigh = info.duty * info.period;
      info.vAvg = info.duty * 5;
    }
    computeInfo();

    function tcntAt(k) {
      const c = ((k % period) + period) % period;
      if (kind === 'fast') return c;
      return c <= top ? c : 2 * top + 1 - c;
    }
    function pinAt(k) {
      if (deadPin) return 1;
      const high = tcntAt(k) < ocr;
      return com === 3 ? (high ? 0 : 1) : high ? 1 : 0;
    }

    // ---------- program ----------
    const lines = [];
    const L = (code, comment, exec) => {
      lines.push({ code, comment: comment || '', exec: !!exec, indent: 0 });
      return lines.length - 1;
    };
    const ocrName = `OCR${n}${pinCh}`;
    L(`// Timer ${n}, ${m.name} (mode ${mode}), f_cpu = ${hz(fcpu)}, prescaler ${N}`);
    const lDdr = L(`DDR${port}  |= (1<<${bit});`, `OC${n}${pinCh} = ${pinName} som udgang`, true);
    const comText = com === 2 ? 'non-inverting' : 'inverting';
    const lA = L(`TCCR${n}A = ${bin8(R.tccrA)};`, `COM${n}${pinCh} = ${com.toString(2)} (${comText}), WGM${n}1:0 = ${(mode & 3).toString(2).padStart(2, '0')}`, true);
    const lTop = topIsOcrA ? L(`OCR${n}A  = ${topOcr};`, `TOP = ${topOcr}`, true) : null;
    const lOcr = L('', '', true);
    const setOcrLine = () => {
      lines[lOcr].code = `${ocrName}  = ${ocr};`;
      lines[lOcr].comment = `duty = ${com === 3 ? `1 − ${ocr} / ${top}` : `${ocr} / ${top}`} = ${F.pct(info.duty)}`;
    };
    setOcrLine();
    const lB = L(`TCCR${n}B = ${bin8(R.tccrB)};`, `WGM${n}${t.bits === 8 ? '2' : '3:2'} + prescaler ${N}: timeren starter`, true);
    const lLoop = L('while (1) {}', 'CPU\'en laver intet: hardwaren laver PWM-signalet', true);
    const ops = [{ op: 'ddr', line: lDdr }, { op: 'tccrA', line: lA }];
    if (lTop != null) ops.push({ op: 'top', line: lTop });
    ops.push({ op: 'ocr', line: lOcr }, { op: 'start', line: lB });

    let S = { pc: 0, line: null, running: false, ticks: 0, tcnt: 0, pin: 0, event: null, desc: 'Klar. Tryk Næste for at køre første linje.', warn: false, regs: { ddr: 0, tccrA: 0, tccrB: 0, ocr: 0, topOcr: 0 } };
    const hist = [];

    function exec(o) {
      S.line = o.line;
      S.event = null;
      S.warn = false;
      switch (o.op) {
        case 'ddr':
          S.regs.ddr = 1;
          S.desc = `${pinName} er udgang. Uden det kommer PWM-signalet ikke ud på benet.`;
          break;
        case 'tccrA':
          S.regs.tccrA = R.tccrA;
          S.desc = `TCCR${n}A: COM${n}${pinCh} = ${com.toString(2)} = ${com === 2 ? 'non-inverting: clear ved match, set ved BOTTOM' : 'inverting: set ved match, clear ved BOTTOM'}${kind === 'phase' ? ' (Phase Correct: clear ved match op, set ved match ned)' : ''}.`;
          break;
        case 'top':
          S.regs.topOcr = topOcr;
          S.desc = `OCR${n}A = ${topOcr} er TOP i mode ${mode}. Den bestemmer frekvensen, så OC${n}A er "optaget".`;
          break;
        case 'ocr':
          S.regs.ocr = ocr;
          S.desc = `${ocrName} = ${ocr} bestemmer, hvor i perioden benet skifter: duty = ${ocr} / ${top}${com === 3 ? ' (inverteret)' : ''}.`;
          break;
        case 'start':
          S.regs.tccrB = R.tccrB;
          S.running = true;
          S.pin = pinAt(0);
          S.desc = `TCCR${n}B: ${m.name}, prescaler ${N}. Timeren kører, og fra nu af laver hardwaren signalet uden CPU'en. Næste hopper til næste hændelse (match, TOP eller BOTTOM).`;
          S.warn = !!info.warn;
          if (info.warn) S.desc += ' ' + info.warn;
          S.line = lB;
          S.pc = ops.length;
          return;
        default:
          break;
      }
      S.pc++;
    }

    function nextEventTick(from) {
      const base = Math.floor(from / period) * period;
      const c = [];
      for (const b of [base, base + period]) {
        if (kind === 'fast') {
          if (ocr > 0 && ocr <= top) c.push([b + ocr, 'match-up']);
          c.push([b + top, 'top'], [b + period, 'bottom']);
        } else {
          if (ocr > 0 && ocr <= top) c.push([b + ocr, 'match-up'], [b + 2 * top + 2 - ocr, 'match-down']);
          c.push([b + top, 'top'], [b + 2 * top + 1, 'bottom']);
        }
      }
      return c.filter((e) => e[0] > from).sort((a, b) => a[0] - b[0])[0];
    }

    function describe(ev) {
      const v = S.tcnt;
      const p = S.pin ? 'høj' : 'lav';
      const at = `efter ${S.ticks} trin = ${ts(S.ticks)}`;
      if (ev === 'match-up') return `TCNT${n} = ${v} = ${ocrName}: compare match på vej op. Benet ${com === 2 ? 'cleares' : 'sættes'} → ${p} (${at}).`;
      if (ev === 'match-down') return `TCNT${n} er under ${ocrName} igen på vej ned: compare match. Benet ${com === 2 ? 'sættes' : 'cleares'} → ${p}. Pulsen ligger symmetrisk om BOTTOM (${at}).`;
      if (ev === 'top') return kind === 'fast' ? `TCNT${n} = TOP = ${top}. Næste trin starter den forfra fra 0 (${at}).` : `TCNT${n} = TOP = ${top}: timeren vender og tæller ned (${at}).`;
      return kind === 'fast'
        ? `BOTTOM: TCNT${n} = 0, ny periode. Benet ${com === 2 ? 'sættes' : 'cleares'} → ${p}. Én periode = ${steps} trin = ${ts(steps)} (${at}).`
        : `BOTTOM: TCNT${n} = 0, timeren vender og tæller op. Én periode = 2 · (${top} + 1) = ${steps} trin = ${ts(steps)} (${at}).`;
    }

    function advanceTo(k, ev) {
      S.ticks = k;
      S.tcnt = tcntAt(k);
      S.pin = pinAt(k);
      S.event = ev || null;
      S.line = lLoop;
      S.warn = !!info.warn;
      S.desc = ev ? describe(ev) : `TCNT${n} = ${S.tcnt}, benet er ${S.pin ? 'høj' : 'lav'} (${S.ticks} trin = ${ts(S.ticks)}).`;
    }

    function next() {
      hist.push(clone(S));
      if (!S.running) exec(ops[S.pc]);
      else {
        const e = nextEventTick(S.ticks);
        advanceTo(e[0], e[1]);
      }
    }
    function tickBy(k) {
      if (!S.running) return;
      hist.push(clone(S));
      advanceTo(S.ticks + k, null);
    }
    function setOcr(v) {
      ocr = Math.max(0, Math.min(top, Math.round(v)));
      computeInfo();
      setOcrLine();
      if (S.regs.ocr || S.running) S.regs.ocr = ocr;
      if (S.running) {
        S.pin = pinAt(S.ticks);
        S.desc = `${ocrName} = ${ocr}: duty = ${F.pct(info.duty)}. Frekvensen er den samme, kun pulsbredden ændres. (I hardwaren slår den nye OCR-værdi først igennem ved TOP/BOTTOM: dobbeltbuffer.)`;
      }
    }

    return {
      lines, info, tcntAt, pinAt, next, tick: tickBy, setOcr,
      snap: () => clone(S),
      back: () => { if (hist.length) S = hist.pop(); },
      canBack: () => hist.length > 0,
      canTick: () => S.running,
      nextLine: () => (S.running ? lLoop : ops[S.pc] ? ops[S.pc].line : null),
    };
  }

  const api = { createPwmSim };
  if (isNode) module.exports = api;
  else (g.TRAIN = g.TRAIN || {}).pwmsim = api;
})(this);
