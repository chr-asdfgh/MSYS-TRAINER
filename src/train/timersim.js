// Timer simulator for the "Simulering" pages: steps through the C code from the notes
// (L13 §6 delay method in 5 steps, L14 CTC with toggle and compare interrupt) and keeps
// TCNT, the flags, the OC pin and a graph of TCNT over time.
// The time the C lines themselves take is ignored (the timer is the only clock).
(function (g) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const F = isNode ? require('../calc/format.js') : g.MSYS.format;
  const RH = isNode ? require('../calc/reghelper.js') : g.MSYS.reghelper;

  const OC_PIN = { 0: ['B', 7], 1: ['B', 5], 2: ['B', 4], 3: ['E', 3], 4: ['H', 3], 5: ['L', 3] };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const bin8 = (v) => '0b' + (v & 0xff).toString(2).padStart(8, '0');

  function createTimerSim(cfg) {
    const n = Number(cfg.timer);
    const bits = n === 0 || n === 2 ? 8 : 16;
    const top1 = bits === 8 ? 256 : 65536;
    const mode = cfg.mode === 'ctc' ? 'ctc' : 'normal';
    const fcpu = cfg.fcpu;
    const N = cfg.N;
    const tick = N / fcpu;
    const regsOut = RH.buildRegisters({ timer: n, mode: mode === 'normal' ? 0 : bits === 8 ? 2 : 4, cs: N, com: mode === 'ctc' ? { A: 1 } : {} });
    if (!regsOut.ok) throw new Error(regsOut.error);
    const R = regsOut.values;
    const x = mode === 'normal' ? Number(cfg.tcnt) : null;
    const ocr = mode === 'ctc' ? Number(cfg.ocr) : null;
    const clearFlag = cfg.clearFlag !== false;
    const ddr = cfg.ddr !== false;
    const [port, pinBit] = OC_PIN[n];
    const t = (steps) => F.si(steps * tick, 's');
    const hz = (f) => F.si(f, 'Hz');

    // ---------- program text ----------
    const lines = [];
    const ops = []; // schedule: { op, line }
    const L = (code, comment, exec, indent, forgotten) => {
      lines.push({ code, comment: comment || '', exec: !!exec, indent: indent || 0, forgotten: !!forgotten });
      return lines.length - 1;
    };
    if (mode === 'normal') {
      L(`// Timer ${n} (${bits} bit), f_cpu = ${hz(fcpu)}, prescaler ${N}`);
      L('for (uint8_t k = 0; k < 2; k++)', 'to delays lige efter hinanden');
      L('{');
      const load = L(`TCNT${n}  = ${x};`, `1. forindlæs: ${top1} − ${x} = ${top1 - x} trin`, true, 1);
      const a = L(`TCCR${n}A = ${bin8(R.tccrA)};`, 'Normal mode', true, 1);
      const start = L(`TCCR${n}B = ${bin8(R.tccrB)};`, `2. start clock: prescaler ${N}`, true, 1);
      const wait = L(`while ((TIFR${n} & (1<<TOV${n})) == 0) {}`, '3. vent på overflow', true, 1);
      const stop = L(`TCCR${n}B = 0;`, '4. stop clock', true, 1);
      const clear = clearFlag ? L(`TIFR${n}  = (1<<TOV${n});`, '5. nulstil flag (skriv 1)', true, 1) : L(`// TIFR${n}  = (1<<TOV${n});`, '5. GLEMT: flaget nulstilles ikke', false, 1, true);
      L('}');
      for (let r = 1; r <= 2; r++) {
        ops.push({ op: 'load', line: load, round: r }, { op: 'tccrA', line: a, round: r }, { op: 'start', line: start, round: r }, { op: 'wait', line: wait, round: r }, { op: 'stop', line: stop, round: r });
        if (clearFlag) ops.push({ op: 'clear', line: clear, round: r });
      }
    } else {
      L(`// Timer ${n} (${bits} bit), f_cpu = ${hz(fcpu)}, prescaler ${N}, CTC`);
      const d = ddr ? L(`DDR${port}  |= (1<<${pinBit});`, `OC${n}A = P${port}${pinBit} som udgang`, true) : L(`// DDR${port}  |= (1<<${pinBit});`, `GLEMT: P${port}${pinBit} er stadig input`, false, 0, true);
      const a = L(`TCCR${n}A = ${bin8(R.tccrA)};`, bits === 8 ? `COM${n}A = 01 (toggle), WGM${n}1 = 1 (CTC)` : `COM${n}A = 01 (toggle), WGM${n}1:0 = 00`, true);
      const o = L(`OCR${n}A  = ${ocr};`, `TOP: antal trin = OCR + 1 = ${ocr + 1}`, true);
      const m = L(`TIMSK${n} = (1<<OCIE${n}A);`, 'interrupt ved compare match', true);
      const s = L('sei();', 'globalt interrupt enable', true);
      const start = L(`TCCR${n}B = ${bin8(R.tccrB)};`, bits === 8 ? `start clock: prescaler ${N}` : `WGM${n}2 = 1 (CTC mode 4) + prescaler ${N}`, true);
      const loop = L('while (1) {}', 'CPU\'en laver ingenting, hardwaren klarer resten', true);
      L('');
      L(`ISR(TIMER${n}_COMPA_vect)`, 'kaldes ved hvert match');
      L('{');
      L('matches++;', 'ISR\x27en nulstiller OCF-flaget automatisk', false, 1);
      L('}');
      if (ddr) ops.push({ op: 'ddr', line: d });
      ops.push({ op: 'tccrA', line: a }, { op: 'ocr', line: o }, { op: 'timsk', line: m }, { op: 'sei', line: s }, { op: 'start', line: start }, { op: 'loop', line: loop });
    }

    // ---------- state ----------
    let S = {
      pc: 0,
      line: null,
      round: mode === 'normal' ? 1 : null,
      regs: { tcnt: 0, tccrA: 0, tccrB: 0, ocr: 0, tov: 0, ocf: 0, timsk: 0, I: 0, ddr: 0 },
      running: false,
      waiting: false,
      ticks: 0,
      count: 0,
      countTime: 0,
      points: [],
      delays: [],
      matches: 0,
      isr: 0,
      pin: 0,
      pinEdges: [],
      event: null,
      desc: mode === 'normal' ? 'Klar. Tryk Næste for at køre første linje.' : 'Klar. Efter reset er TCNT 0, og timeren står stille. Tryk Næste.',
      warn: false,
      done: false,
    };
    const hist = [];
    const all = [];
    const record = () => all.push(snap());

    const info = {
      mode, timer: n, bits, top1, fcpu, N, tick,
      steps: mode === 'normal' ? top1 - x : ocr + 1,
      tcnt: x, ocr,
      pin: `OC${n}A (P${port}${pinBit})`,
      fMatch: mode === 'ctc' ? fcpu / (N * (ocr + 1)) : null,
      fPin: mode === 'ctc' ? fcpu / (2 * N * (ocr + 1)) : null,
    };

    function snap() {
      const s = clone(S);
      s.countTime = s.count * tick;
      s.time = s.ticks * tick;
      if (mode === 'ctc') {
        s.fMatch = info.fMatch;
        s.fPin = info.fPin;
      }
      return s;
    }

    function finishWait() {
      S.waiting = false;
      S.delays.push({ steps: S.count, time: S.count * tick });
      S.pc++;
    }

    // Let the timer count k steps; stops at the next overflow / match.
    function advance(k) {
      if (!S.running) return;
      const limit = mode === 'normal' ? top1 : ocr + 1;
      const step = Math.min(k, limit - S.regs.tcnt);
      S.ticks += step;
      S.count += step;
      S.regs.tcnt += step;
      S.event = null;
      S.warn = false;
      if (S.regs.tcnt < limit) {
        S.points.push([S.ticks, S.regs.tcnt]);
        S.desc = `Timeren tæller: TCNT${n} = ${S.regs.tcnt}. ${mode === 'normal' ? `${S.count} af ${top1 - x} trin talt (${t(S.count)}).` : `${S.count} af ${ocr + 1} trin til næste match.`}`;
        return;
      }
      S.points.push([S.ticks, limit], [S.ticks, 0]);
      S.regs.tcnt = 0;
      if (mode === 'normal') {
        S.regs.tov = 1;
        S.event = 'ovf';
        S.desc = `Overflow! TCNT${n} gik fra ${top1 - 1} til 0, og TOV${n} = 1. Timeren talte ${S.count} trin · ${t(1)} = ${t(S.count)}. Flaget er 1, så while-løkken slutter.`;
        if (S.waiting) finishWait();
      } else {
        S.matches++;
        S.event = 'match';
        S.isr++;
        let pinText;
        if (ddr) {
          S.pin ^= 1;
          S.pinEdges.push(S.ticks);
          pinText = `OC${n}A toggler: benet går ${S.pin ? 'lav → høj' : 'høj → lav'}.`;
        } else {
          S.warn = true;
          pinText = `Hardwaren vil toggle OC${n}A, men DDR${port} bit ${pinBit} er 0 (input), så der kommer intet signal ud på P${port}${pinBit}.`;
        }
        S.desc = `Match nr. ${S.matches}: TCNT${n} nåede OCR${n}A = ${ocr} og startede forfra fra 0 (${ocr + 1} trin = ${t(ocr + 1)}). OCF${n}A sættes, ISR'en kaldes (${S.isr} gange) og nulstiller flaget. ${pinText}`;
        S.count = 0;
      }
    }

    function exec(o) {
      S.line = o.line;
      S.event = null;
      S.warn = false;
      switch (o.op) {
        case 'load':
          S.round = o.round;
          S.regs.tcnt = x;
          S.count = 0;
          S.desc = `Delay ${o.round}: TCNT${n} = ${x}. Der er ${top1} − ${x} = ${top1 - x} trin til overflow (${top1 - x} · ${t(1)} = ${t(top1 - x)}).`;
          break;
        case 'tccrA':
          S.regs.tccrA = R.tccrA;
          S.desc = mode === 'normal' ? `TCCR${n}A = 0: alle WGM-bits 0 = Normal mode.` : `TCCR${n}A = ${bin8(R.tccrA)}: COM${n}A = 01 betyder toggle OC${n}A ved hvert match.${bits === 8 ? ` WGM${n}1 = 1 vælger CTC.` : ''}`;
          break;
        case 'start':
          S.regs.tccrB = R.tccrB;
          S.running = true;
          if (!S.points.length || S.points[S.points.length - 1][0] !== S.ticks) S.points.push([S.ticks, S.regs.tcnt]);
          else S.points[S.points.length - 1][1] = S.regs.tcnt;
          S.desc = `TCCR${n}B = ${bin8(R.tccrB)}: CS-bits = prescaler ${N}. Timeren kører nu: ét trin = N / f_cpu = ${N} / ${hz(fcpu)} = ${t(1)}.`;
          break;
        case 'wait':
          if (S.regs.tov) {
            S.warn = true;
            S.desc = `TOV${n} er allerede 1 (den blev ikke nulstillet efter sidste delay), så while-løkken slutter med det samme. Delay ${o.round} bliver 0 trin!`;
            finishWait();
            return;
          }
          S.waiting = true;
          S.desc = `TOV${n} = 0, så CPU'en venter i løkken. Timeren tæller: brug +1 / +10 trin, eller Næste for at hoppe til overflow.`;
          return; // pc stays on the wait line
        case 'stop':
          S.regs.tccrB = 0;
          S.running = false;
          S.desc = `TCCR${n}B = 0: CS = 000, timeren står stille igen.`;
          break;
        case 'clear':
          S.regs.tov = 0;
          S.desc = `TIFR${n} = (1<<TOV${n}): at skrive 1 til flaget nulstiller det. TOV${n} = 0, klar til næste delay.`;
          break;
        case 'ddr':
          S.regs.ddr = 1;
          S.desc = `P${port}${pinBit} er nu udgang, så OC${n}A-signalet kan komme ud på benet.`;
          break;
        case 'ocr':
          S.regs.ocr = ocr;
          S.desc = `OCR${n}A = ${ocr}: timeren tæller 0, 1, …, ${ocr} og starter forfra. Det er ${ocr} + 1 = ${ocr + 1} trin pr. match.`;
          break;
        case 'timsk':
          S.regs.timsk = 1;
          S.desc = `OCIE${n}A = 1: lokal enable af compare match-interruptet.`;
          break;
        case 'sei':
          S.regs.I = 1;
          S.desc = 'sei(): I-flaget = 1, interrupts er tilladt globalt.';
          break;
        case 'loop':
          S.waiting = true;
          S.desc = `CPU'en kører rundt i while (1). Timeren tæller af sig selv. Næste hopper til næste match (${ocr + 1} trin = ${t(ocr + 1)}).${ddr ? '' : ` Bemærk: DDR${port} er ikke sat.`}`;
          S.warn = !ddr;
          S.pc++;
          return;
        default:
          break;
      }
      S.pc++;
      if (S.pc >= ops.length) {
        S.done = true;
        const d = S.delays.map((x, i) => `delay ${i + 1}: ${x.steps} trin = ${t(x.steps)}`).join(', ');
        S.desc += ` Programmet er færdigt (${d}).`;
      }
    }

    function next() {
      if (S.done) return;
      hist.push(clone(S));
      if (S.waiting) advance(Infinity);
      else exec(ops[S.pc]);
      record();
    }

    function tickBy(k) {
      if (!canTick()) return;
      hist.push(clone(S));
      advance(k);
      record();
    }

    function canTick() {
      return S.running && S.waiting && !S.done;
    }

    function back() {
      if (hist.length) S = hist.pop();
    }

    function nextLine() {
      if (S.done) return null;
      if (S.waiting) return mode === 'normal' ? ops[S.pc].line : ops[ops.length - 1].line;
      return ops[S.pc] ? ops[S.pc].line : null;
    }

    record();
    return {
      lines,
      info,
      snap,
      next,
      tick: tickBy,
      canTick,
      back,
      canBack: () => hist.length > 0,
      nextLine,
      history: () => all.slice(),
    };
  }

  const api = { createTimerSim, OC_PIN };
  if (isNode) module.exports = api;
  else (g.TRAIN = g.TRAIN || {}).timersim = api;
})(this);
