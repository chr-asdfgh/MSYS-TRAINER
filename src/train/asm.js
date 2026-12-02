// Assembly cycle-counting exercises (5 levels) and the cycle table they use.
// Cycle values follow the slides (notes L05-06 §5: RET = 4); the real ATmega2560 values
// (22-bit PC) are kept in REAL and shown as a note where they differ.
(function (g) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const F = isNode ? require('../calc/format.js') : g.MSYS.format;
  const C = isNode ? require('../calc/cycles.js') : g.MSYS.cycles;
  const R = isNode ? require('./rng.js') : g.TRAIN.rng;

  // Fixed-cycle instructions (slide values). Branches/skips are handled separately.
  const CYCLES = {
    LDI: 1, CLR: 1, SER: 1, MOV: 1, ADD: 1, ADC: 1, SUB: 1, SUBI: 1, INC: 1, DEC: 1, AND: 1, ANDI: 1, OR: 1, ORI: 1, EOR: 1,
    COM: 1, NEG: 1, LSL: 1, LSR: 1, ASR: 1, ROL: 1, ROR: 1, SWAP: 1, CP: 1, CPI: 1, NOP: 1, IN: 1, OUT: 1, SEI: 1, CLI: 1,
    LDS: 2, STS: 2, PUSH: 2, POP: 2, SBI: 2, CBI: 2, SBIW: 2, ADIW: 2, RJMP: 2, JMP: 3, RCALL: 3, CALL: 4, RET: 4, RETI: 4,
  };
  const REAL = { RCALL: 4, CALL: 5, RET: 5, RETI: 5 };

  function cyclesOf(text) {
    const op = text.trim().split(/[\s,]+/)[0].toUpperCase();
    return CYCLES[op];
  }

  // A code line: label (or null), instruction text, cycles shown in the annotated solution.
  const L = (label, text, cyc) => ({ label, text, cyc: cyc != null ? cyc : cyclesOf(text) });

  function formatCode(lines, annotate) {
    const hasLabels = lines.some((l) => l.label);
    const w = hasLabels ? Math.max(...lines.map((l) => (l.label ? l.label.length + 2 : 0))) : 0;
    const body = lines.map((l) => (l.label ? (l.label + ':').padEnd(w) : ' '.repeat(w)) + l.text);
    if (!annotate) return body.join('\n');
    const cw = Math.max(...body.map((b) => b.length)) + 3;
    return body.map((b, i) => (lines[i].cyc != null ? b.padEnd(cw) + '; ' + lines[i].cyc : b)).join('\n');
  }

  // Instructions that can sit inside a loop body (fixed cycle counts).
  const BODY_POOL = ['NOP', 'NOP', 'NOP', 'INC R20', 'OUT PORTB,R20', 'ADD R20,R21', 'MOV R21,R20', 'STS PORTH,R20', 'LDS R20,PINH'];
  const LABELS = ['AGAIN', 'LOOP', 'L1', 'DLY', 'WAIT', 'HERE'];

  function realNote(lines) {
    const used = [...new Set(lines.map((l) => l.text.trim().split(/[\s,]+/)[0].toUpperCase()).filter((op) => REAL[op]))];
    if (!used.length) return [];
    return [
      `Cyklustal som på slides (${used.map((op) => `${op} = ${CYCLES[op]}`).join(', ')}). En rigtig ATmega2560 (22-bit PC) bruger ${used
        .map((op) => `${op} = ${REAL[op]}`)
        .join(', ')}. Brug slidens tal til eksamen.`,
    ];
  }

  function describeBody(items) {
    return items.map((t) => `${t.split(/[\s,]+/)[0]} (${cyclesOf(t)})`).join(' + ');
  }

  // ---------- builders (shared by several levels) ----------
  function buildSingle(rng, opts) {
    opts = opts || {};
    const K = opts.K != null ? opts.K : rng.chance(0.12) ? 0 : rng.int(2, 255);
    const reg = rng.pick(['R16', 'R17', 'R18', 'R20']).replace('R20', 'R19');
    const label = rng.pick(LABELS);
    const body = opts.body || Array.from({ length: rng.int(0, 3) }, () => rng.pick(BODY_POOL));
    const sub = opts.sub != null ? opts.sub : rng.chance(0.3);
    const lines = [L(sub ? 'DELAY' : null, `LDI ${reg},${K}`)];
    const inner = body.concat([`DEC ${reg}`]);
    inner.forEach((t, i) => lines.push(L(i === 0 ? label : null, t)));
    lines.push(L(null, `BRNE ${label}`, '2/1'));
    if (sub) lines.push(L(null, 'RET'));
    const bodyCycles = inner.reduce((s, t) => s + cyclesOf(t), 0);
    const calc = { setup: 1, loops: [{ count: K, body: bodyCycles }], tail: sub ? CYCLES.RET : 0 };
    const explain = [
      `Før løkken: LDI = 1 cyklus.`,
      `Pr. gennemløb: ${describeBody(inner)} = ${bodyCycles}, plus BRNE = 2 når den hopper (1 sidste gang).`,
    ];
    if (sub) explain.push(`Efter løkken: RET = ${CYCLES.RET} (slides).`);
    return { lines, calc, explain, sub };
  }

  function buildNested(rng, opts) {
    opts = opts || {};
    const levels = opts.levels || (rng.chance(0.3) ? 3 : 2);
    const sub = rng.chance(0.25);
    // Slide-105 pattern: inner counter starts at 0 and is not reloaded (shared label).
    if (levels === 2 && rng.chance(0.25)) {
      const K2 = rng.int(2, 255);
      const label = rng.pick(LABELS);
      const lines = [L(sub ? 'DELAY' : null, 'CLR R17'), L(null, `LDI R18,${K2}`), L(label, 'DEC R17'), L(null, `BRNE ${label}`, '2/1'), L(null, 'DEC R18'), L(null, `BRNE ${label}`, '2/1')];
      if (sub) lines.push(L(null, 'RET'));
      return {
        lines,
        calc: { setup: 2, loops: [{ count: 0, body: 1 }, { count: K2, pre: 0, post: 1 }], tail: sub ? CYCLES.RET : 0 },
        explain: [
          'Før løkkerne: CLR + LDI = 2 cyklusser.',
          'R17 starter på 0, så den indre løkke kører 256 gange. Den genindlæses ikke, men står på 0 igen efter hver indre løkke, så den kører 256 gange hver gang.',
          'Begge BRNE hopper til samme label: den ydre løkke har intet "før indre" (pre = 0), og DEC R18 (1) kommer efter.',
        ].concat(sub ? [`Efter løkkerne: RET = ${CYCLES.RET} (slides).`] : []),
        sub,
      };
    }
    const regs = ['R16', 'R17', 'R18'];
    const labels = levels === 3 ? ['L0', 'L1', 'L2'] : ['L1', 'L2'];
    const Ks = Array.from({ length: levels }, () => rng.int(2, levels === 3 ? 100 : 255));
    const body = Array.from({ length: rng.int(0, 2) }, () => rng.pick(BODY_POOL));
    const extraPost = rng.chance(0.3) ? ['NOP'] : [];
    // outermost first
    const lines = [L(sub ? 'DELAY' : null, `LDI ${regs[levels - 1]},${Ks[levels - 1]}`)];
    for (let k = levels - 2; k >= 0; k--) lines.push(L(labels[levels - 2 - k], `LDI ${regs[k]},${Ks[k]}`));
    const innerLabel = labels[levels - 1];
    const innerInstr = body.concat([`DEC ${regs[0]}`]);
    innerInstr.forEach((t, i) => lines.push(L(i === 0 ? innerLabel : null, t)));
    lines.push(L(null, `BRNE ${innerLabel}`, '2/1'));
    for (let k = 1; k < levels; k++) {
      const post = (k === 1 ? extraPost : []).concat([`DEC ${regs[k]}`]);
      post.forEach((t) => lines.push(L(null, t)));
      lines.push(L(null, `BRNE ${labels[levels - 1 - k]}`, '2/1'));
    }
    if (sub) lines.push(L(null, 'RET'));
    const loops = [{ count: Ks[0], body: innerInstr.reduce((s, t) => s + cyclesOf(t), 0) }];
    for (let k = 1; k < levels; k++) loops.push({ count: Ks[k], pre: 1, post: (k === 1 ? extraPost.length : 0) + 1 });
    const explain = [
      `Før løkkerne: LDI ${regs[levels - 1]} = 1 cyklus.`,
      `Indre løkke pr. gennemløb: ${describeBody(innerInstr)} = ${loops[0].body}, plus BRNE 2 (1 sidste gang).`,
      `Hver ydre løkke genindlæser tælleren indenfor med LDI (1) før, og har ${extraPost.length ? 'NOP + ' : ''}DEC (${(extraPost.length ? 1 : 0) + 1}) efter, plus sin egen BRNE.`,
    ];
    if (sub) explain.push(`Efter løkkerne: RET = ${CYCLES.RET} (slides).`);
    return { lines, calc: { setup: 1, loops, tail: sub ? CYCLES.RET : 0 }, explain, sub };
  }

  function solve(calc, fcpu) {
    return C.countCycles(Object.assign({ fcpu: fcpu || 16e6 }, calc));
  }

  const SUB_PROMPT = ' (fra første instruktion i DELAY til og med RET)';

  // ---------- levels ----------
  function level1(seed) {
    const rng = R.makeRng(seed);
    const pool = ['LDI R16,0xFF', 'LDI R17,25', 'OUT DDRB,R16', 'OUT PORTB,R17', 'IN R18,PINA', 'LDS R19,TCCR1B', 'STS TCCR1B,R16', 'NOP', 'ADD R16,R17', 'MOV R20,R16', 'INC R20', 'DEC R17', 'PUSH R16', 'POP R16', 'SBI PORTB,5', 'CBI PORTB,5', 'CLR R21', 'JMP NEXT'];
    const n = rng.int(4, 8);
    const lines = [];
    for (let i = 0; i < n; i++) {
      let t = rng.pick(pool);
      if (t === 'JMP NEXT') t = rng.pick(['RJMP NEXT', 'JMP NEXT']);
      if (/NEXT/.test(t) && lines.some((l) => /NEXT/.test(l.text))) t = 'NOP';
      lines.push(L(null, t));
      if (/NEXT/.test(t)) lines.push(L('NEXT', rng.pick(['NOP', 'INC R20', 'OUT PORTB,R16'])));
    }
    const total = lines.reduce((s, l) => s + l.cyc, 0);
    return {
      kind: 'asm1',
      seed,
      prompt: 'Hvor mange clock-cyklusser tager koden? (ingen løkker, ingen hop tilbage)',
      code: formatCode(lines),
      lang: 'asm',
      fields: [{ id: 'cyc', label: 'Cyklusser', type: 'int', expected: total }],
      solution: lines.map((l) => `${l.text.padEnd(16)} ${l.cyc}`).concat([`Total = ${lines.map((l) => l.cyc).join(' + ')} = ${total} cyklusser`]),
      annotated: formatCode(lines, true),
      notes: ['LDS/STS, PUSH/POP, SBI/CBI og RJMP tager 2 cyklusser, JMP 3. Resten her tager 1.'].concat(realNote(lines)),
    };
  }

  function loopExercise(kind, seed, nested) {
    const rng = R.makeRng(seed);
    const b = nested ? buildNested(rng) : buildSingle(rng);
    const r = solve(b.calc);
    return {
      kind,
      seed,
      prompt: 'Hvor mange clock-cyklusser tager koden i alt' + (b.sub ? SUB_PROMPT : '') + '?',
      code: formatCode(b.lines),
      lang: 'asm',
      fields: [{ id: 'cyc', label: 'Cyklusser', type: 'int', expected: r.values.total }],
      solution: b.explain.concat(r.steps.filter((s) => !s.startsWith('Tid'))),
      annotated: formatCode(b.lines, true),
      notes: realNote(b.lines),
      meta: { lines: b.lines },
    };
  }

  const FCPUS = [16e6, 16e6, 8e6, 1e6, 3686400];

  function level4(seed) {
    const rng = R.makeRng(seed);
    const nested = rng.chance(0.5);
    const b = nested ? buildNested(rng) : buildSingle(rng);
    const fcpu = rng.pick(FCPUS);
    const r = solve(b.calc, fcpu);
    const T = r.values.total / fcpu;
    const unit = T < 1e-3 ? 'µs' : T < 1 ? 'ms' : 's';
    return {
      kind: 'asm4',
      seed,
      prompt: `f_cpu = ${F.si(fcpu, 'Hz')}. Hvor lang tid tager koden${b.sub ? SUB_PROMPT : ''}? (svar i ${unit}, 1 % afvigelse godkendes)`,
      code: formatCode(b.lines),
      lang: 'asm',
      fields: [{ id: 't', label: 'Tid', type: 'quantity', unit, expected: T }],
      solution: b.explain.concat(r.steps),
      annotated: formatCode(b.lines, true),
      notes: [`Én cyklus ved ${F.si(fcpu, 'Hz')} varer 1 / f_cpu = ${F.si(1 / fcpu, 's')}.`].concat(realNote(b.lines)),
      meta: { lines: b.lines, fcpu },
    };
  }

  function level5(seed) {
    const rng = R.makeRng(seed);
    const nops = rng.int(0, 3);
    const body = Array.from({ length: nops }, () => 'NOP');
    const K = rng.int(10, 255);
    const fcpu = rng.pick([16e6, 16e6, 8e6]);
    const b = buildSingle(rng, { K, body, sub: false });
    const per = nops + 1 + 2;
    const total = solve(b.calc, fcpu).values.total;
    const T = total / fcpu;
    const lines = b.lines.map((l) => (l.text.startsWith('LDI') ? L(l.label, l.text.replace(/,\d+$/, ',K'), 1) : l));
    return {
      kind: 'asm5',
      seed,
      prompt: `f_cpu = ${F.si(fcpu, 'Hz')}. Hvilken værdi K skal i LDI, for at koden tager præcis ${F.si(T, 's', { maxDecimals: 4, maxSig: 8 })}?`,
      code: formatCode(lines),
      lang: 'asm',
      fields: [{ id: 'k', label: 'K', type: 'int', expected: K }],
      solution: [
        `Cyklusser i alt = T · f_cpu = ${F.si(T, 's', { maxDecimals: 4, maxSig: 8 })} · ${F.si(fcpu, 'Hz')} = ${total}`,
        `Pr. gennemløb: ${nops ? nops + ' × NOP + ' : ''}DEC + BRNE(2) = ${per} cyklusser. Sidste gang er BRNE 1, men LDI (1) før løkken udligner det.`,
        `Total = 1 + (K − 1) · ${per} + ${per - 1} = K · ${per}`,
        `K = ${total} / ${per} = ${K}`,
      ],
      annotated: formatCode(b.lines, true),
      notes: [],
    };
  }

  const LEVELS = {
    asm1: { title: 'Niveau 1: Lige kode', desc: 'Læg cyklusser sammen for kode uden løkker.', make: level1 },
    asm2: { title: 'Niveau 2: Én løkke', desc: 'LDI + DEC/BRNE-løkke. Husk: BRNE 2 når den hopper, 1 sidste gang, og 0 = 256 gange.', make: (s) => loopExercise('asm2', s, false) },
    asm3: { title: 'Niveau 3: Indlejrede løkker', desc: '2–3 løkker inden i hinanden, også slide 105-mønstret.', make: (s) => loopExercise('asm3', s, true) },
    asm4: { title: 'Niveau 4: Tid', desc: 'Cyklusser → tid ved en given f_cpu.', make: level4 },
    asm5: { title: 'Niveau 5: Baglæns', desc: 'Hvilken LDI-værdi giver en bestemt tid?', make: level5 },
  };

  const api = { CYCLES, REAL, cyclesOf, formatCode, LEVELS, buildSingle, buildNested };
  if (isNode) module.exports = api;
  else (g.TRAIN = g.TRAIN || {}).asm = api;
})(this);
