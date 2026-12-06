// Timer drills built on the notes' method "regn antal trin først" (L13 §5b, L14 §2, L15 §2):
// step 1 = number of steps, step 2 = translate to the register or the answer asked for.
// Formulas are the lecture ones (PWM Phase Correct: f_cpu / (N · 2 · (TOP+1))).
(function (g) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const F = isNode ? require('../calc/format.js') : g.MSYS.format;
  const R = isNode ? require('./rng.js') : g.TRAIN.rng;

  const PRESC = { 0: [1, 8, 64, 256, 1024], 1: [1, 8, 64, 256, 1024], 2: [1, 8, 32, 64, 128, 256, 1024], 3: [1, 8, 64, 256, 1024] };
  const OC_PIN = { 0: 'PB7', 1: 'PB5', 2: 'PB4', 3: 'PE3' };
  const bitsOf = (n) => (n === 0 || n === 2 ? 8 : 16);
  const top1Of = (n) => (bitsOf(n) === 8 ? 256 : 65536);
  const isWhole = (x) => Math.abs(x - Math.round(x)) < 1e-6;
  const hz = (f) => F.si(f, 'Hz');
  const sec = (t) => F.si(t, 's');
  const timeUnit = (t) => (t >= 1 ? 's' : t >= 1e-3 ? 'ms' : t >= 1e-6 ? 'µs' : 'ns');
  const freqUnit = (f) => (f < 1000 ? 'Hz' : f < 1e6 ? 'kHz' : 'MHz');
  const presc = (n) => PRESC[n].join(', ');

  const TIMES = [50e-6, 100e-6, 128e-6, 200e-6, 250e-6, 256e-6, 400e-6, 500e-6, 1e-3, 2e-3, 4e-3, 5e-3, 8e-3, 10e-3, 16e-3, 20e-3, 25e-3, 32e-3, 40e-3, 50e-3, 100e-3, 125e-3, 200e-3, 250e-3, 500e-3, 1, 2, 3, 4];
  const OVF_FREQS = [50, 100, 125, 200, 250, 500, 1000, 2000, 2500, 4000, 5000, 8000, 10000, 20000, 25000, 40000, 50000, 62500, 100000];
  const CTC_FREQS = [1, 2, 5, 10, 20, 25, 50, 100, 125, 200, 250, 400, 500, 1000, 2000, 2500, 4000, 5000, 10000, 20000, 50000];
  const TONES = [262, 330, 392, 440, 523, 880];

  const pickFcpu = (rng) => rng.pick([16e6, 16e6, 16e6, 8e6]);
  const pickTimer = (rng) => rng.pick([0, 0, 1, 1, 2, 3]);
  const head = (n, fcpu) => `Timer ${n} (${bitsOf(n)} bit), f_cpu = ${hz(fcpu)}`;

  // Search for a combination that gives a whole number of steps in range.
  function search(rng, tries, make) {
    for (let i = 0; i < tries; i++) {
      const r = make();
      if (r) return r;
    }
    return null;
  }

  // ---------- 1. tick time and number of steps ----------
  function tsteps(seed) {
    const rng = R.makeRng(seed);
    const fcpu = pickFcpu(rng);
    if (rng.chance(0.35)) {
      const N = rng.pick([1, 8, 32, 64, 128, 256, 1024]);
      const tick = N / fcpu;
      return {
        kind: 'tsteps', seed,
        prompt: `f_cpu = ${hz(fcpu)} og prescaler N = ${N}. Hvor lang tid tager ét trin (én optælling af TCNT)?`,
        fields: [{ id: 't', label: 'Ét trin', type: 'quantity', unit: timeUnit(tick), expected: tick }],
        solution: [`Timerens clock: f_cpu / N = ${hz(fcpu)} / ${N} = ${hz(fcpu / N)}`, `Ét trin: N / f_cpu = ${N} / ${hz(fcpu)} = ${sec(tick)}`],
        notes: ['Ét trin = N / f_cpu. Ved 16 MHz: N = 64 giver 4 µs, N = 1024 giver 64 µs.'],
        meta: { fcpu, N, ask: 'tick' },
      };
    }
    const r = search(rng, 400, () => {
      const N = rng.pick([1, 8, 64, 256, 1024]);
      const T = rng.pick(TIMES);
      const s = (T * fcpu) / N;
      return isWhole(s) && s >= 2 && s <= 65536 ? { N, T, steps: Math.round(s) } : null;
    }) || { N: 64, T: 1e-3, steps: fcpu / 64 / 1000 };
    return {
      kind: 'tsteps', seed,
      prompt: `f_cpu = ${hz(fcpu)}, prescaler N = ${r.N}. Hvor mange trin skal timeren tælle for at der går ${sec(r.T)}?`,
      fields: [{ id: 'n', label: 'Antal trin', type: 'int', expected: r.steps }],
      solution: [
        `Ét trin: N / f_cpu = ${r.N} / ${hz(fcpu)} = ${sec(r.N / fcpu)}`,
        `Antal trin: T · f_cpu / N = ${sec(r.T)} · ${hz(fcpu)} / ${r.N} = ${r.steps}`,
        `Tjek: ${r.steps} · ${sec(r.N / fcpu)} = ${sec(r.T)}`,
      ],
      notes: ['Antal trin = tid / tid pr. trin = T · f_cpu / N. Det er skridt 1 i alle timer-opgaver.', r.steps > 256 ? `${r.steps} trin er mere end 256, så det kræver en 16-bit timer (eller en større prescaler).` : `${r.steps} trin ≤ 256, så det kan klares af en 8-bit timer.`],
      meta: { fcpu, N: r.N, T: r.T, ask: 'steps' },
    };
  }

  // ---------- 2. Normal mode: start value ----------
  function tnorm(seed) {
    const rng = R.makeRng(seed);
    const byFreq = rng.chance(0.35);
    const r = search(rng, 600, () => {
      const n = pickTimer(rng);
      const fcpu = pickFcpu(rng);
      const N = rng.pick(PRESC[n]);
      const T = byFreq ? null : rng.pick(TIMES);
      const f = byFreq ? rng.pick(OVF_FREQS) : null;
      const s = byFreq ? fcpu / (N * f) : (T * fcpu) / N;
      return isWhole(s) && s >= 2 && s <= top1Of(n) && (bitsOf(n) === 8 || s > 256) ? { n, fcpu, N, T, f, steps: Math.round(s) } : null;
    }) || { n: 0, fcpu: 16e6, N: 64, T: 1e-3, f: null, steps: 250 };
    const { n, fcpu, N, T, f, steps } = r;
    const top1 = top1Of(n);
    const x = top1 - steps;
    const prompt = byFreq
      ? `${head(n, fcpu)}, Normal mode, prescaler ${N}. Timeren skal lave overflow **${F.num(f)} gange i sekundet** (forindlæses hver gang). Hvilken værdi skal TCNT${n} forindlæses med?`
      : `${head(n, fcpu)}, Normal mode, prescaler ${N}. Delayet skal være **${sec(T)}**. Hvilken værdi skal TCNT${n} forindlæses med?`;
    const s1 = byFreq
      ? `Skridt 1, antal trin: f_cpu / (N · f) = ${hz(fcpu)} / (${N} · ${hz(f)}) = ${steps}`
      : `Skridt 1, antal trin: T · f_cpu / N = ${sec(T)} · ${hz(fcpu)} / ${N} = ${steps}`;
    return {
      kind: 'tnorm', seed, prompt,
      fields: [{ id: 'x', label: `TCNT${n}`, type: 'int', expected: x }],
      solution: [
        s1,
        `Skridt 2, startværdi: TCNT${n} = ${top1} − antal trin = ${top1} − ${steps} = ${x}`,
        `Tjek: (${top1} − ${x}) · ${N} / ${hz(fcpu)} = ${sec((steps * N) / fcpu)}`,
      ],
      notes: [`Timer ${n} er ${bitsOf(n)} bit, så den ruller over efter ${top1} trin fra 0. Startværdien er sat, så der er præcis "antal trin" tilbage til overflow.`],
      meta: { timer: n, bits: bitsOf(n), fcpu, N, T, f },
      sim: { mode: 'normal', timer: n, fcpu, N, tcnt: x },
    };
  }

  // ---------- 3. Normal mode backwards ----------
  function tnormback(seed) {
    const rng = R.makeRng(seed);
    const n = pickTimer(rng);
    const fcpu = pickFcpu(rng);
    const N = rng.pick(PRESC[n]);
    const top1 = top1Of(n);
    const x = rng.chance(0.15) ? 0 : bitsOf(n) === 8 ? rng.int(0, 250) : rng.pick([rng.int(0, 65000), 65536 - rng.pick([1000, 2000, 5000, 10000, 15625, 25000, 31250, 50000, 62500])]);
    const steps = top1 - x;
    const T = (steps * N) / fcpu;
    const ask = rng.chance(0.5) ? 'T' : 'f';
    const field = ask === 'T'
      ? { id: 't', label: 'Delay', type: 'quantity', unit: timeUnit(T), expected: T }
      : { id: 'f', label: 'Overflow-frekvens', type: 'quantity', unit: freqUnit(1 / T), expected: 1 / T };
    const start = x === 0 ? `TCNT${n} forindlæses ikke (starter i 0)` : `TCNT${n} forindlæses med ${x}`;
    return {
      kind: 'tnormback', seed,
      prompt: `${head(n, fcpu)}, Normal mode, prescaler ${N}. ${start}. ${ask === 'T' ? 'Hvor lang tid går der til overflow?' : 'Hvor mange overflows bliver det pr. sekund, hvis det gentages?'} (1 % afvigelse godkendes)`,
      fields: [field],
      solution: [
        `Skridt 1, antal trin: ${top1} − TCNT${n} = ${top1} − ${x} = ${steps}`,
        ask === 'T'
          ? `Skridt 2, tid: antal trin · N / f_cpu = ${steps} · ${N} / ${hz(fcpu)} = ${sec(T)}`
          : `Skridt 2, frekvens: f_cpu / (N · antal trin) = ${hz(fcpu)} / (${N} · ${steps}) = ${hz(1 / T)}`,
      ],
      notes: ['Baglæns: register → antal trin → svar. Frekvens og tid er hinandens omvendte: f = 1 / T.'],
      meta: { timer: n, bits: bitsOf(n), fcpu, N, x, ask },
      sim: { mode: 'normal', timer: n, fcpu, N, tcnt: x },
    };
  }

  // ---------- 4. CTC: OCR from a frequency ----------
  function tctc(seed) {
    const rng = R.makeRng(seed);
    const target = rng.chance(0.6) ? 'pin' : 'match';
    const tone = target === 'pin' && rng.chance(0.2);
    const r = search(rng, 800, () => {
      const n = pickTimer(rng);
      const fcpu = pickFcpu(rng);
      const N = rng.pick(PRESC[n]);
      const f = tone ? rng.pick(TONES) : rng.pick(CTC_FREQS);
      const k = target === 'pin' ? 2 : 1;
      const s = fcpu / (k * N * f);
      const steps = Math.round(s);
      if (!tone && !isWhole(s)) return null;
      return steps >= 2 && steps <= top1Of(n) && (bitsOf(n) === 8 || steps > 256) ? { n, fcpu, N, f, k, s, steps } : null;
    }) || { n: 0, fcpu: 16e6, N: 64, f: 1000, k: 2, s: 125, steps: 125 };
    const { n, fcpu, N, f, k, s, steps } = r;
    const ocr = steps - 1;
    const what = target === 'pin'
      ? `et firkantsignal på **${hz(f)}** på OC${n}A (${OC_PIN[n]}) med *toggle on compare match*`
      : `et compare match-interrupt **${F.num(f)} gange i sekundet** (TIMER${n}_COMPA_vect)`;
    const s1 = target === 'pin'
      ? `Skridt 1, antal trin: f_cpu / (2 · N · f) = ${hz(fcpu)} / (2 · ${N} · ${hz(f)}) = ${F.num(s)}`
      : `Skridt 1, antal trin: f_cpu / (N · f) = ${hz(fcpu)} / (${N} · ${hz(f)}) = ${F.num(s)}`;
    const sol = [s1];
    if (!isWhole(s)) sol.push(`Afrundet: antal trin ≈ ${steps}`);
    sol.push(`Skridt 2, OCR: OCR${n}A = antal trin − 1 = ${steps} − 1 = ${ocr}`);
    sol.push(`Tjek: ${hz(fcpu)} / (${k === 2 ? '2 · ' : ''}${N} · (1 + ${ocr})) = ${hz(fcpu / (k * N * steps))}`);
    return {
      kind: 'tctc', seed,
      prompt: `${head(n, fcpu)}, CTC mode, prescaler ${N}. Du vil have ${what}. Hvilken værdi skal OCR${n}A have?${isWhole(s) ? '' : ' (nærmeste hele tal)'}`,
      fields: [{ id: 'ocr', label: `OCR${n}A`, type: 'int', expected: ocr }],
      solution: sol,
      notes: [target === 'pin' ? 'Toggle-ben: faktor 2, fordi én periode på benet kræver to matches (op og ned).' : 'Interrupt/match: ingen faktor 2. Der kommer ét interrupt pr. match.', '−1 fordi tælleren går 0, 1, …, OCR: det er OCR + 1 trin.'],
      meta: { timer: n, bits: bitsOf(n), fcpu, N, f, target },
      sim: { mode: 'ctc', timer: n, fcpu, N, ocr },
    };
  }

  // ---------- 5. CTC backwards: toggle or not ----------
  function tctcback(seed) {
    const rng = R.makeRng(seed);
    const n = pickTimer(rng);
    const fcpu = rng.pick([16e6, 16e6, 8e6, 3.6864e6]);
    const N = rng.pick(PRESC[n]);
    const ocr = bitsOf(n) === 8 ? rng.pick([rng.int(9, 255), 99, 124, 199, 249]) : rng.pick([rng.int(300, 65535), 249, 999, 1999, 4999, 15624, 62499]);
    const steps = ocr + 1;
    const fMatch = fcpu / (N * steps);
    const ask = rng.pick(['pin', 'pin', 'match', 'period']);
    let field, q, s2;
    if (ask === 'pin') {
      field = { id: 'f', label: 'Frekvens på benet', type: 'quantity', unit: freqUnit(fMatch / 2), expected: fMatch / 2 };
      q = `Hvilken frekvens måles på OC${n}A (${OC_PIN[n]}) med *toggle on compare match*?`;
      s2 = `Skridt 2, frekvens på benet: f_cpu / (2 · N · antal trin) = ${hz(fcpu)} / (2 · ${N} · ${steps}) = ${hz(fMatch / 2)}`;
    } else if (ask === 'match') {
      field = { id: 'f', label: 'ISR-frekvens', type: 'quantity', unit: freqUnit(fMatch), expected: fMatch };
      q = `TIMER${n}_COMPA_vect er enabled. Hvor mange gange i sekundet kaldes ISR'en?`;
      s2 = `Skridt 2, matches pr. sekund: f_cpu / (N · antal trin) = ${hz(fcpu)} / (${N} · ${steps}) = ${hz(fMatch)}`;
    } else {
      field = { id: 't', label: 'Tid mellem interrupts', type: 'quantity', unit: timeUnit(1 / fMatch), expected: 1 / fMatch };
      q = `TIMER${n}_COMPA_vect er enabled. Hvor lang tid går der mellem to interrupts?`;
      s2 = `Skridt 2, tid: antal trin · N / f_cpu = ${steps} · ${N} / ${hz(fcpu)} = ${sec(1 / fMatch)}`;
    }
    return {
      kind: 'tctcback', seed,
      prompt: `${head(n, fcpu)}, CTC mode (TOP = OCR${n}A), prescaler ${N}, OCR${n}A = ${ocr}. ${q} (1 % afvigelse godkendes)`,
      fields: [field],
      solution: [`Skridt 1, antal trin: OCR${n}A + 1 = ${ocr} + 1 = ${steps}`, s2],
      notes: [ask === 'pin' ? 'Spørges der om benet med toggle: del med 2 (to matches pr. periode).' : 'Spørges der om matches eller interrupts: ingen deling med 2. Kun benet har faktor 2.'],
      meta: { timer: n, fcpu, N, ocr, ask },
      sim: { mode: 'ctc', timer: n, fcpu, N, ocr },
    };
  }

  // ---------- 6. smallest prescaler ----------
  function tpresc(seed) {
    const rng = R.makeRng(seed);
    const n = rng.pick([0, 0, 1, 2, 2, 3]);
    const fcpu = rng.pick([16e6, 16e6, 8e6]);
    const mode = rng.chance(0.6) ? 'normal' : 'ctc';
    const list = PRESC[n];
    const top1 = top1Of(n);
    // Pick the answer first, then a target that needs exactly that prescaler.
    const idx = rng.int(1, list.length - 1);
    const lo = list[idx - 1];
    const hi = list[idx];
    const u = 0.15 + 0.7 * rng.next();
    let T = null;
    let f = null;
    const round2 = (v) => {
      const p = 10 ** (Math.floor(Math.log10(v)) - 1);
      return Math.round(v / p) * p;
    };
    if (mode === 'normal') {
      const tLo = (top1 * lo) / fcpu;
      const tHi = (top1 * hi) / fcpu;
      T = F.clean(round2(tLo + u * (tHi - tLo)));
    } else {
      const fHi = fcpu / (2 * lo * top1); // lowest pin frequency with the smaller prescaler
      const fLo = fcpu / (2 * hi * top1);
      f = F.clean(round2(fLo + u * (fHi - fLo)));
    }
    const stepsFor = (N) => (mode === 'normal' ? (T * fcpu) / N : fcpu / (2 * N * f));
    const answer = list.find((N) => stepsFor(N) <= top1) || list[list.length - 1];
    const rows = list.map((N) => {
      const s = stepsFor(N);
      return `N = ${N}: antal trin = ${F.num(s, { maxDecimals: 1 })} ${s <= top1 ? `≤ ${top1}` : `> ${top1}`}`;
    });
    const firstOk = list.indexOf(answer);
    const sol = [mode === 'normal' ? `Antal trin: T · f_cpu / N skal være højst ${top1} (Timer ${n} er ${bitsOf(n)} bit)` : `Antal trin: f_cpu / (2 · N · f) skal være højst ${top1} (Timer ${n} er ${bitsOf(n)} bit, OCR højst ${top1 - 1})`]
      .concat(rows.slice(0, firstOk + 1).map((r, i) => `${r}${i === firstOk ? ' → passer' : ' → for mange'}`));
    sol.push(`Mindste prescaler: N = ${answer}`);
    return {
      kind: 'tpresc', seed,
      prompt: `${head(n, fcpu)}. ${mode === 'normal' ? `Normal mode: du skal lave et delay på **${sec(T)}** med én overflow.` : `CTC mode: du skal lave **${hz(f)}** på OC${n}A med toggle.`} Hvad er den **mindste** prescaler, der kan klare det?`,
      fields: [{ id: 'N', label: 'Prescaler', type: 'int', expected: answer }],
      solution: sol,
      notes: [n === 2 ? 'Timer 2 har sin egen liste: 1, 8, **32**, 64, **128**, 256, 1024.' : `Timer ${n}: 1, 8, 64, 256, 1024 (32 og 128 findes kun på Timer 2).`, 'Prøv prescalerne fra den mindste, og tag den første, hvor antal trin passer.'],
      meta: { timer: n, bits: bitsOf(n), fcpu, mode, T, f },
    };
  }

  // ---------- 7. PWM ----------
  function tpwm(seed) {
    const rng = R.makeRng(seed);
    const ask = rng.pick(['f', 'f', 'duty', 'ocr']);
    const fcpu = rng.pick([16e6, 16e6, 8e6]);
    const cfg = rng.pick([
      { n: 0, top: 255, label: 'Timer 0, 8 bit (TOP = 255)' },
      { n: 2, top: 255, label: 'Timer 2, 8 bit (TOP = 255)' },
      { n: 1, top: 255, label: 'Timer 1, 8 bit (TOP = 0x00FF = 255)' },
      { n: 1, top: 511, label: 'Timer 1, 9 bit (TOP = 0x01FF = 511)' },
      { n: 1, top: 1023, label: 'Timer 1, 10 bit (TOP = 0x03FF = 1023)' },
    ]);
    const type = rng.chance(0.55) ? 'fast' : 'phase';
    const typeName = type === 'fast' ? 'Fast PWM' : 'Phase Correct PWM';
    const N = rng.pick(PRESC[cfg.n]);
    const base = { kind: 'tpwm', seed };
    if (ask === 'f') {
      const steps = type === 'fast' ? cfg.top + 1 : 2 * (cfg.top + 1);
      const f = fcpu / (N * steps);
      return Object.assign(base, {
        prompt: `${typeName}, ${cfg.label}, f_cpu = ${hz(fcpu)}, prescaler ${N}. Hvilken PWM-frekvens? (1 % afvigelse godkendes)`,
        fields: [{ id: 'f', label: 'PWM-frekvens', type: 'quantity', unit: freqUnit(f), expected: f }],
        solution: [
          type === 'fast' ? `Skridt 1, antal trin pr. periode: TOP + 1 = ${cfg.top} + 1 = ${steps}` : `Skridt 1, antal trin pr. periode: 2 · (TOP + 1) = 2 · ${cfg.top + 1} = ${steps}  (op og ned)`,
          `Skridt 2, frekvens: f_cpu / (N · antal trin) = ${hz(fcpu)} / (${N} · ${steps}) = ${hz(f)}`,
        ],
        notes: ['Phase Correct tæller op og ned, så en periode tager dobbelt så mange trin: halv frekvens.', 'Slidens formel for Phase Correct bruger 2 · (TOP + 1). Databogen bruger 2 · TOP; forskellen er under 1 %.'],
        meta: { timer: cfg.n, fcpu, N, top: cfg.top, type, ask },
      });
    }
    if (ask === 'duty') {
      const ocr = rng.int(1, cfg.top - 1);
      const inverting = rng.chance(0.35);
      const d = ocr / cfg.top;
      const duty = (inverting ? 1 - d : d) * 100;
      return Object.assign(base, {
        prompt: `${typeName}, ${cfg.label}, ${inverting ? '**inverting** (COM = 11)' : 'non-inverting (COM = 10)'}, OCR${cfg.n}A = ${ocr}. Hvilken duty cycle?`,
        fields: [{ id: 'd', label: 'Duty', type: 'percent', expected: duty }],
        solution: inverting
          ? [`Duty (inverting): 1 − OCR / TOP = 1 − ${ocr} / ${cfg.top} = ${F.pct(1 - d)}`]
              .concat([`Kontrol: non-inverting ville give ${ocr} / ${cfg.top} = ${F.pct(d)}`])
          : [`Duty (non-inverting): OCR / TOP = ${ocr} / ${cfg.top} = ${F.pct(d)}`, `Gennemsnitsspænding ved 5 V: ${F.num(d)} · 5 V = ${F.si(d * 5, 'V')}`],
        notes: ['Duty afhænger kun af OCR og TOP, ikke af prescaleren eller f_cpu.', 'Inverting vender signalet: duty = 1 − OCR / TOP.'],
        meta: { timer: cfg.n, fcpu, N, top: cfg.top, type, ask, ocr, inverting },
      });
    }
    const duty = rng.pick([0.1, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.75, 0.8, 0.9]);
    const exact = duty * cfg.top;
    const ocr = Math.round(exact);
    return Object.assign(base, {
      prompt: `${typeName}, ${cfg.label}, non-inverting. Hvilken værdi skal OCR${cfg.n}A have for **${F.num(duty * 100)} %** duty cycle? (±1 godkendes)`,
      fields: [{ id: 'ocr', label: `OCR${cfg.n}A`, type: 'int', expected: ocr, tol: 1 }],
      solution: [`TOP: ${cfg.label.match(/\d+ bit/)[0]} giver TOP = ${cfg.top}`, `OCR: duty · TOP = ${F.num(duty)} · ${cfg.top} = ${F.num(exact)}`].concat(isWhole(exact) ? [] : [`Afrundet: OCR = ${ocr}`]),
      notes: ['Find TOP først (8 bit = 255, 9 bit = 511, 10 bit = 1023). OCR = duty · TOP.'],
      meta: { timer: cfg.n, fcpu, N, top: cfg.top, type, ask, duty },
    });
  }

  const KINDS = {
    tsteps: { title: 'Ét trin og antal trin', desc: 'Skridt 1 i alle timer-opgaver: hvor lang tid tager ét trin, og hvor mange trin skal der til?', make: tsteps },
    tnorm: { title: 'Normal mode → TCNT', desc: 'Tid eller overflow-frekvens er givet. Find antal trin, og træk fra 256 eller 65536.', make: tnorm },
    tnormback: { title: 'Normal mode baglæns', desc: 'TCNT er givet. Find antal trin, og regn tid eller overflow-frekvens.', make: tnormback },
    tctc: { title: 'CTC → OCR', desc: 'Frekvens på et toggle-ben eller et interrupt er givet. Antal trin, og OCR = antal trin − 1.', make: tctc },
    tctcback: { title: 'CTC baglæns: toggle eller ej?', desc: 'OCR er givet. Frekvens på benet (÷ 2) eller på interruptet (ingen ÷ 2).', make: tctcback },
    tpresc: { title: 'Mindste prescaler', desc: 'Prøv prescalerne fra den mindste. Husk Timer 2s egen liste og 8 mod 16 bit.', make: tpresc },
    tpwm: { title: 'PWM: frekvens, duty og OCR', desc: 'Fast og Phase Correct PWM med slidens formler, duty ud fra OCR og omvendt.', make: tpwm },
  };

  const api = { KINDS, PRESC };
  if (isNode) module.exports = api;
  else (g.TRAIN = g.TRAIN || {}).timer = api;
})(this);
