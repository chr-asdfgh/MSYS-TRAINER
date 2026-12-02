// Stack exercises (5 levels). Every answer is computed by running the code in the stack simulator,
// and the solution shows each step plus a picture of the stack at the moment that is asked about.
// Return addresses use the slide convention (2 bytes per CALL); the 3-byte Mega2560 value is a note.
(function (g) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const S = isNode ? require('./stacksim.js') : g.TRAIN.stacksim;
  const R = isNode ? require('./rng.js') : g.TRAIN.rng;
  const hex = S.hex;

  const INIT = ['LDI R16,HIGH(RAMEND)', 'OUT SPH,R16', 'LDI R16,LOW(RAMEND)', 'OUT SPL,R16'].map((t) => [null, t]);
  const MARK = '; ◀ HER';

  // lines: [label, text, comment?]
  function code(lines) {
    return lines
      .map(([label, text, comment]) => {
        if (label === '.') return text;
        const l = label ? (label + ':').padEnd(7) : ' '.repeat(7);
        return (l + text).padEnd(30) + (comment ? ' ' + comment : '');
      })
      .join('\n')
      .replace(/ +$/gm, '');
  }

  const REGS = ['R16', 'R17', 'R18', 'R19', 'R20', 'R21', 'R22', 'R24', 'R25'];
  const byteVal = (rng) => rng.pick([rng.int(1, 255), rng.int(1, 15) * 0x11, rng.int(1, 15) << 4]);

  // The step descriptions from the simulator, from snapshot `from` up to and including `to`.
  function walk(res, from, to) {
    const out = [];
    for (let i = from; i <= to; i++) {
      const t = res.trace[i];
      if (t.idx == null) continue;
      const line = res.prog.lines[t.idx].text.replace(/^[A-Za-z_][A-Za-z0-9_]*:\s*/, '');
      out.push(`${line}: ${t.desc}`);
    }
    return out;
  }
  const fromFirstPush = (st) => st.slice(Math.max(0, st.findIndex((x) => /^PUSH/.test(x))));
  const initSteps = (res) => res.trace.findIndex((t) => t.idx === 3); // after OUT SPL

  function runOrThrow(src, opts) {
    const r = S.run(src, opts);
    return r;
  }

  const RET_NOTE = 'Slides regner 2 bytes returadresse pr. CALL (det bruges her og til eksamen). En rigtig ATmega2560 har 22-bit PC og gemmer 3 bytes.';

  // ---------- level 1: PUSH and POP ----------
  function level1(seed) {
    const rng = R.makeRng(seed);
    const regs = rng.shuffle(REGS).slice(0, rng.int(2, 4));
    const lines = [...INIT];
    const vals = {};
    regs.forEach((r) => {
      vals[r] = byteVal(rng);
      lines.push([null, `LDI ${r},${hex(vals[r])}`]);
    });
    regs.forEach((r) => lines.push([null, `PUSH ${r}`]));
    const nPop = rng.int(1, regs.length);
    const popTo = rng.shuffle(REGS.concat(['R0', 'R1', 'R2'])).slice(0, nPop);
    popTo.forEach((r) => lines.push([null, `POP ${r}`]));
    const src = code(lines);
    const res = runOrThrow(src);
    const end = S.last(res);
    const ask = rng.pick(popTo);
    const n = Number(ask.slice(1));
    return {
      kind: 'stack1',
      seed,
      prompt: `Hvad er SP, og hvad står der i **${ask}**, når koden er kørt? (RAMEND = 0x21FF)`,
      code: src,
      lang: 'asm',
      plainSolution: true,
      fields: [
        { id: 'sp', label: 'SP', type: 'hex', digits: 4, expected: end.sp },
        { id: 'r', label: ask, type: 'hex', expected: end.regs[n] },
      ],
      solution: [
        'Efter opsætningen er SP = RAMEND = 0x21FF (næste ledige plads).',
        ...walk(res, initSteps(res) + 1, res.trace.length - 1).filter((s) => /^(PUSH|POP)/.test(s)),
        `${regs.length} PUSH og ${nPop} POP: SP = 0x21FF − ${regs.length} + ${nPop} = ${hex(end.sp, 4)}`,
      ],
      figures: [{ title: 'Stacken når koden er kørt', snap: end }],
      notes: ['PUSH: skriv på SP, derefter SP − 1. POP: SP + 1, derefter læs. Sidst ind = først ud.'],
    };
  }

  // ---------- level 2: what is where? ----------
  function level2(seed) {
    const rng = R.makeRng(seed);
    const regs = rng.shuffle(REGS).slice(0, rng.int(3, 4));
    const lines = [...INIT];
    regs.forEach((r) => lines.push([null, `LDI ${r},${hex(byteVal(rng))}`]));
    regs.forEach((r) => lines.push([null, `PUSH ${r}`]));
    // sometimes: POP one, change the register and PUSH again (overwrites the same cell)
    let twist = false;
    if (rng.chance(0.5)) {
      twist = true;
      const r = rng.pick(REGS.filter((x) => !regs.includes(x)));
      lines.push([null, `POP ${r}`]);
      lines.push([null, rng.pick([`INC ${r}`, `DEC ${r}`, `LDI ${r},${hex(byteVal(rng))}`])]);
      lines.push([null, `PUSH ${r}`]);
    }
    const src = code(lines);
    const res = runOrThrow(src);
    const end = S.last(res);
    const addrs = Object.keys(end.mem).map(Number).filter((a) => a > end.sp);
    const addr = twist && rng.chance(0.6) ? end.sp + 1 : rng.pick(addrs);
    return {
      kind: 'stack2',
      seed,
      prompt: `Hvilken byte ligger på adresse **${hex(addr, 4)}**, og hvilken adresse peger SP på bagefter? (RAMEND = 0x21FF)`,
      code: src,
      lang: 'asm',
      plainSolution: true,
      fields: [
        { id: 'b', label: `Byte på ${hex(addr, 4)}`, type: 'hex', expected: end.mem[addr] },
        { id: 'sp', label: 'SP', type: 'hex', digits: 4, expected: end.sp },
      ],
      solution: [
        'Første PUSH skriver på 0x21FF, næste på 0x21FE osv. (stacken vokser nedad).',
        ...fromFirstPush(walk(res, initSteps(res) + 1, res.trace.length - 1)),
        `Adresse ${hex(addr, 4)} indeholder ${hex(end.mem[addr])} (lagt der af ${end.tags[addr]}).`,
      ],
      figures: [{ title: 'Stacken når koden er kørt', snap: end }],
      notes: twist ? ['POP fjerner ikke byten fra RAM: den bliver bare "fri". Næste PUSH skriver oven i den samme adresse.'] : [],
    };
  }

  // ---------- level 3: CALL and RET ----------
  function level3(seed) {
    const rng = R.makeRng(seed);
    const org = rng.chance(0.35) ? rng.pick([0x0100, 0x0200, 0x0040]) : null;
    const lines = org != null ? [['.', `.ORG ${hex(org, 4)}`]] : [];
    lines.push(...INIT);
    const pre = rng.int(0, 3);
    for (let i = 0; i < pre; i++) lines.push([null, rng.pick(['LDI R20,0x0F', 'NOP', 'LDI R17,0x80', 'MOV R18,R16', 'STS 0x0200,R16', 'LDS R21,0x0200'])]);
    const callOp = rng.chance(0.75) ? 'CALL' : 'RCALL';
    lines.push([null, `${callOp} SUB`]);
    lines.push(['HERE', 'RJMP HERE']);
    const pushes = rng.shuffle(['R16', 'R17', 'R20', 'R21']).slice(0, rng.int(0, 2));
    const sub = pushes.map((r) => `PUSH ${r}`).concat(['LDI R20,0xFF']);
    const markAt = rng.int(0, sub.length - 1);
    sub.forEach((t, i) => lines.push([i === 0 ? 'SUB' : null, t, i === markAt ? MARK : '']));
    pushes.slice().reverse().forEach((r) => lines.push([null, `POP ${r}`]));
    lines.push([null, 'RET']);
    const src = code(lines);
    const res = runOrThrow(src);
    const markIdx = res.prog.lines.findIndex((l) => l.label === 'SUB') + markAt;
    const at = res.trace.find((t) => t.idx === markIdx);
    const callLine = res.prog.lines.find((l) => l.op === callOp);
    const ret = callLine.addr + callLine.size;
    const callStep = res.trace.find((t) => t.idx === res.prog.lines.indexOf(callLine));
    const pushed = Math.min(markAt + 1, pushes.length);
    const sizes = res.prog.lines.filter((l) => l.addr < callLine.addr || l === callLine);
    return {
      kind: 'stack3',
      seed,
      prompt: `Koden starter på adresse ${hex(org || 0, 4)} (ord-adresser; CALL, STS og LDS fylder 2 ord, RCALL og de andre 1 ord). Hvilken returadresse gemmer ${callOp}, og hvad er SP, når linjen markeret ◀ HER er udført? (2 bytes returadresse som på slides)`,
      code: src,
      lang: 'asm',
      plainSolution: true,
      fields: [
        { id: 'ret', label: 'Returadresse', type: 'hex', digits: 4, expected: ret },
        { id: 'sp', label: 'SP ved ◀ HER', type: 'hex', digits: 4, expected: at.sp },
      ],
      solution: [
        `Adresser: ${sizes.map((l) => `${l.text.replace(/\s+/g, ' ')} @ ${hex(l.addr, 4)}${l.size === 2 ? ' (2 ord)' : ''}`).join(', ')}.`,
        `Returadresse = adressen på instruktionen efter ${callOp} = ${hex(callLine.addr, 4)} + ${callLine.size} = ${hex(ret, 4)}.`,
        `${callOp}: ${callStep.desc}`,
        ...walk(res, res.trace.indexOf(callStep) + 1, res.trace.indexOf(at)),
        `Ved ◀ HER: SP = 0x21FF − 2 (returadresse)${pushed ? ` − ${pushed} (PUSH)` : ''} = ${hex(at.sp, 4)}.`,
      ],
      figures: [{ title: 'Stacken ved ◀ HER', snap: at }],
      notes: [RET_NOTE, 'Returbytes: lav byte lægges først (på den højeste adresse), derefter høj byte.'],
    };
  }

  // ---------- level 4: nested calls ----------
  function level4(seed) {
    const rng = R.makeRng(seed);
    const lines = [...INIT];
    lines.push([null, 'CALL A']);
    lines.push(['HERE', 'RJMP HERE']);
    const pa = rng.shuffle(['R16', 'R17', 'R18']).slice(0, rng.int(0, 2));
    const pb = rng.shuffle(['R20', 'R21', 'R22']).slice(0, rng.int(0, 2));
    const three = rng.chance(0.35);
    // A
    pa.forEach((r, i) => lines.push([i === 0 ? 'A' : null, `PUSH ${r}`]));
    lines.push([pa.length ? null : 'A', 'CALL B']);
    pa.slice().reverse().forEach((r) => lines.push([null, `POP ${r}`]));
    lines.push([null, 'RET']);
    // B
    pb.forEach((r, i) => lines.push([i === 0 ? 'B' : null, `PUSH ${r}`]));
    if (three) lines.push([pb.length ? null : 'B', 'CALL C']);
    else lines.push([pb.length ? null : 'B', 'NOP', MARK]);
    pb.slice().reverse().forEach((r) => lines.push([null, `POP ${r}`]));
    lines.push([null, 'RET']);
    if (three) {
      lines.push(['C', 'NOP', MARK]);
      lines.push([null, 'RET']);
    }
    const src = code(lines);
    const res = runOrThrow(src);
    const markLine = res.prog.lines.findIndex((l, i) => l.op === 'NOP' && /HER/.test(src.split('\n')[l.n] || ''));
    const at = res.trace.find((t) => t.idx === markLine);
    const maxUsed = Math.max(...res.trace.filter((t) => t.sp != null).map((t) => S.RAMEND - t.sp));
    const depth = three ? 3 : 2;
    return {
      kind: 'stack4',
      seed,
      prompt: `Hvad er SP, når linjen markeret ◀ HER er udført, og hvor mange bytes stack bruger programmet højst? (2 bytes pr. CALL som på slides)`,
      code: src,
      lang: 'asm',
      plainSolution: true,
      fields: [
        { id: 'sp', label: 'SP ved ◀ HER', type: 'hex', digits: 4, expected: at.sp },
        { id: 'max', label: 'Højst brugt stack (bytes)', type: 'int', expected: maxUsed },
      ],
      solution: [
        `Kaldkæde: MAIN → A → B${three ? ' → C' : ''} = ${depth} returadresser à 2 bytes = ${depth * 2} bytes.`,
        `PUSH undervejs: A gemmer ${pa.length}, B gemmer ${pb.length} = ${pa.length + pb.length} bytes.`,
        `Ved ◀ HER er alt det på stacken: ${depth * 2} + ${pa.length + pb.length} = ${S.RAMEND - at.sp} bytes, så SP = 0x21FF − ${S.RAMEND - at.sp} = ${hex(at.sp, 4)}.`,
        `Det er også det dybeste punkt, så programmet bruger højst ${maxUsed} bytes stack.`,
      ],
      figures: [{ title: 'Stacken ved ◀ HER', snap: at }],
      notes: [RET_NOTE, `Med 3 bytes pr. CALL ville det være ${depth * 3 + pa.length + pb.length} bytes.`],
    };
  }

  // ---------- level 5: find the error ----------
  function level5(seed) {
    const rng = R.makeRng(seed);
    if (rng.chance(0.5)) {
      // PUSH without POP before RET: where does RET jump?
      const r = rng.pick(['R17', 'R18', 'R20', 'R21']);
      const v = byteVal(rng);
      const lines = [...INIT, [null, `LDI ${r},${hex(v)}`], [null, 'CALL SUB'], ['HERE', 'RJMP HERE'], ['SUB', `PUSH ${r}`], [null, 'NOP'], [null, 'RET', '; POP mangler!']];
      const src = code(lines);
      const res = runOrThrow(src);
      const retStep = res.trace.find((t) => t.warn);
      const before = res.trace[res.trace.indexOf(retStep) - 1];
      const callLine = res.prog.lines.find((l) => l.op === 'CALL');
      const ra = callLine.addr + callLine.size;
      return {
        kind: 'stack5',
        seed,
        prompt: `Subrutinen glemmer POP. Hvilken adresse hopper RET til? (2 bytes returadresse som på slides; RET henter høj byte først, så lav byte)`,
        code: src,
        lang: 'asm',
      plainSolution: true,
        fields: [{ id: 'pc', label: 'RET hopper til', type: 'hex', digits: 4, expected: retStep.pc }],
        solution: [
          `CALL står på ${hex(callLine.addr, 4)} og fylder 2 ord, så returadressen er ${hex(ra, 4)}: lav byte ${hex(ra & 0xff)} på 0x21FF, høj byte ${hex(ra >> 8)} på 0x21FE. SP = 0x21FD.`,
          `PUSH ${r} lægger ${hex(v)} på 0x21FD. SP = 0x21FC.`,
          `RET tager de 2 øverste bytes: først 0x21FD (= ${hex(v)}) som HØJ byte, så 0x21FE (= ${hex(ra >> 8)}) som LAV byte (0x21FF med ${hex(ra & 0xff)} bliver liggende).`,
          `Returadresse = ${hex(v)} · 256 + ${hex(ra >> 8)} = ${hex(retStep.pc, 4)}. Programmet hopper et forkert sted hen (det rigtige ville være ${hex(ra, 4)}).`,
        ],
        figures: [{ title: 'Stacken lige før RET', snap: before }],
        notes: ['Hver PUSH i en subrutine skal have en POP før RET, ellers tager RET forkerte bytes som returadresse.'],
      };
    }
    // POP in the same order as PUSH: values are swapped
    const [a, b] = rng.shuffle(['R16', 'R17', 'R18', 'R19', 'R20']).slice(0, 2);
    const va = byteVal(rng);
    let vb = byteVal(rng);
    if (vb === va) vb = (va + 0x11) & 0xff;
    const lines = [...INIT, [null, `LDI ${a},${hex(va)}`], [null, `LDI ${b},${hex(vb)}`], [null, `PUSH ${a}`], [null, `PUSH ${b}`], [null, `LDI ${a},0x00`], [null, `LDI ${b},0x00`], [null, `POP ${a}`, '; fejl: samme rækkefølge'], [null, `POP ${b}`]];
    const src = code(lines);
    const res = runOrThrow(src);
    const end = S.last(res);
    return {
      kind: 'stack5',
      seed,
      prompt: `Meningen var at gendanne ${a} og ${b}, men POP står i samme rækkefølge som PUSH. Hvad står der i ${a} og ${b} til sidst?`,
      code: src,
      lang: 'asm',
      plainSolution: true,
      fields: [
        { id: 'a', label: a, type: 'hex', expected: end.regs[Number(a.slice(1))] },
        { id: 'b', label: b, type: 'hex', expected: end.regs[Number(b.slice(1))] },
      ],
      solution: [
        `PUSH ${a} lægger ${hex(va)} på 0x21FF, PUSH ${b} lægger ${hex(vb)} på 0x21FE. SP = 0x21FD.`,
        `POP ${a} henter den ØVERSTE (sidst lagt) = 0x21FE = ${hex(vb)}.`,
        `POP ${b} henter 0x21FF = ${hex(va)}.`,
        `Registrene er byttet: ${a} = ${hex(vb)}, ${b} = ${hex(va)}. Rigtigt ville være POP ${b} først, så POP ${a}.`,
      ],
      figures: [{ title: 'Stacken efter de to PUSH', snap: res.trace.find((t) => t.idx === 7) }],
      notes: ['POP i omvendt rækkefølge af PUSH. (Slide 119 bruger netop dette trick med vilje til at bytte R30 og R31.)'],
    };
  }

  const KINDS = {
    stack1: { title: 'Niveau 1: PUSH og POP', desc: 'SP og registre efter en række PUSH og POP.', make: level1 },
    stack2: { title: 'Niveau 2: Hvad ligger hvor?', desc: 'Find byten på en bestemt adresse i stacken.', make: level2 },
    stack3: { title: 'Niveau 3: CALL og RET', desc: 'Returadresse (ord-adresser) og SP inde i en subrutine.', make: level3 },
    stack4: { title: 'Niveau 4: Indlejrede kald', desc: 'SP i dybeste kald og hvor meget stack programmet bruger.', make: level4 },
    stack5: { title: 'Niveau 5: Find fejlen', desc: 'PUSH uden POP og POP i forkert rækkefølge: hvad sker der?', make: level5 },
  };

  const api = { KINDS, code };
  if (isNode) module.exports = api;
  else (g.TRAIN = g.TRAIN || {}).stack = api;
})(this);
