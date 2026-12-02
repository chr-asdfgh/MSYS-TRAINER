// A small AVR stack simulator (ATmega2560 data space): PUSH/POP, CALL/RCALL/RET/RETI, a pseudo
// "INT label" (hardware interrupt) and SP set-up via OUT SPH/SPL. It records a snapshot after every
// instruction so the visualiser can step forwards/backwards and the drills can compute their answers.
//
// Conventions:
// - SP points at the next FREE byte. PUSH: write at SP, then SP − 1. POP: SP + 1, then read.
// - CALL pushes the return address low byte first (so it ends at the higher address), then the
//   high byte. Slides count 2 bytes per call; a real ATmega2560 (22-bit PC) pushes 3 bytes.
// - Program addresses are word addresses; CALL/JMP/LDS/STS are 2 words, everything else 1 word.
(function (g) {
  'use strict';

  const RAMEND = 0x21ff;
  const SRAM_START = 0x0200;
  const TWO_WORDS = { CALL: 1, JMP: 1, LDS: 1, STS: 1 };
  const MAX_STEPS = 400;

  const hex = (v, d) => '0x' + v.toString(16).toUpperCase().padStart(d || 2, '0');

  // ---------- parsing ----------
  function parse(src) {
    const lines = [];
    const labels = {};
    const errors = [];
    let addr = 0;
    let pending = [];
    String(src)
      .split('\n')
      .forEach((raw, n) => {
        let t = raw.replace(/;.*$/, '').replace(/\/\/.*$/, '').trim();
        if (!t) return;
        let m;
        while ((m = t.match(/^([A-Za-z_][A-Za-z0-9_]*):\s*/))) {
          pending.push(m[1]);
          t = t.slice(m[0].length);
        }
        if (!t) return;
        if ((m = t.match(/^\.ORG\s+(.+)$/i))) {
          const v = numberOf(m[1].trim(), {});
          if (v == null) errors.push({ n, msg: `Forstår ikke adressen i "${raw.trim()}".` });
          else addr = v;
          return;
        }
        if (/^\./.test(t)) return; // other directives (.INCLUDE, .DEF …) are ignored
        const sp = t.search(/\s/);
        const op = (sp < 0 ? t : t.slice(0, sp)).toUpperCase();
        const args = sp < 0 ? [] : t.slice(sp).split(',').map((a) => a.trim()).filter((a) => a !== '');
        const size = op === 'INT' ? 0 : TWO_WORDS[op] ? 2 : 1;
        for (const l of pending) {
          if (labels[l] != null) errors.push({ n, msg: `Label "${l}" findes to gange.` });
          labels[l] = addr;
        }
        lines.push({ n, label: pending[0] || null, op, args, text: raw.replace(/;.*$/, '').trim(), addr, size });
        pending = [];
        addr += size;
      });
    return { lines, labels, errors };
  }

  // Number or simple expression: 0x.., $.., 0b.., decimal, RAMEND, HIGH(..), LOW(..), label names.
  function numberOf(s, labels) {
    const t = String(s).trim();
    let m;
    if ((m = t.match(/^(HIGH|LOW)\s*\((.+)\)$/i))) {
      const v = numberOf(m[2], labels);
      return v == null ? null : m[1].toUpperCase() === 'HIGH' ? (v >> 8) & 0xff : v & 0xff;
    }
    if (/^RAMEND$/i.test(t)) return RAMEND;
    if (/^0x[0-9a-f]+$/i.test(t)) return parseInt(t.slice(2), 16);
    if (/^\$[0-9a-f]+$/i.test(t)) return parseInt(t.slice(1), 16);
    if (/^0b[01]+$/i.test(t)) return parseInt(t.slice(2), 2);
    if (/^\d+$/.test(t)) return parseInt(t, 10);
    if (labels && labels[t] != null) return labels[t];
    return null;
  }

  function regOf(s) {
    const m = String(s).trim().match(/^R(\d{1,2})$/i);
    if (!m) return null;
    const r = Number(m[1]);
    return r <= 31 ? r : null;
  }

  // ---------- execution ----------
  function run(src, opts) {
    opts = opts || {};
    const retBytes = opts.retBytes === 3 ? 3 : 2;
    const prog = parse(src);
    const byAddr = {};
    prog.lines.forEach((l, i) => {
      if (byAddr[l.addr] == null) byAddr[l.addr] = i;
    });
    const s = {
      regs: Array(32).fill(null),
      sph: opts.sp != null ? (opts.sp >> 8) & 0xff : null,
      spl: opts.sp != null ? opts.sp & 0xff : null,
      mem: {},
      tags: {},
      I: 0,
      depth: 0,
      pc: prog.lines.length ? prog.lines[0].addr : 0,
    };
    const spOf = () => (s.sph == null || s.spl == null ? null : (s.sph << 8) | s.spl);
    const setSp = (v) => {
      s.sph = (v >> 8) & 0xff;
      s.spl = v & 0xff;
    };
    const trace = [];
    const snap = (idx, desc, changed, extra) =>
      trace.push(
        Object.assign(
          {
            idx,
            desc,
            pc: s.pc,
            sp: spOf(),
            sph: s.sph,
            spl: s.spl,
            regs: s.regs.slice(),
            mem: Object.assign({}, s.mem),
            tags: Object.assign({}, s.tags),
            I: s.I,
            depth: s.depth,
            changed: Object.assign({ regs: [], mem: [], sp: false }, changed || {}),
          },
          extra || {}
        )
      );

    if (prog.errors.length) return { ok: false, error: prog.errors[0].msg, prog, trace, retBytes };
    snap(null, opts.sp != null ? `Start. SP = ${hex(opts.sp, 4)}.` : 'Start. SP er ikke sat op endnu.', null);

    let error = null;
    let halted = null;
    const fail = (idx, msg) => {
      error = msg;
      snap(idx, msg, null, { error: true });
    };
    const needSp = (idx, what) => {
      if (spOf() == null) {
        fail(idx, `${what}: SP er ikke sat op (SPH:SPL er aldrig skrevet), så det er uvist, hvor i RAM der skrives.`);
        return false;
      }
      return true;
    };
    const push = (v, tag) => {
      const sp = spOf();
      s.mem[sp] = v;
      s.tags[sp] = tag;
      setSp(sp - 1);
      return sp;
    };
    const popByte = () => {
      const sp = spOf() + 1;
      setSp(sp);
      return { addr: sp, v: s.mem[sp] == null ? null : s.mem[sp], tag: s.tags[sp] };
    };

    const fired = new Set(); // an "INT" line fires once; after RETI execution continues with the next line
    for (let steps = 0; steps < MAX_STEPS; steps++) {
      let idx = byAddr[s.pc];
      while (idx != null && prog.lines[idx].op === 'INT' && fired.has(idx)) idx = prog.lines[idx + 1] && prog.lines[idx + 1].addr === s.pc ? idx + 1 : null;
      if (idx == null) {
        const end = prog.lines.length ? prog.lines[prog.lines.length - 1].addr + prog.lines[prog.lines.length - 1].size : 0;
        if (s.pc === end) halted = 'Programmet er slut.';
        else fail(null, `PC = ${hex(s.pc, 4)}: der ligger ingen instruktion på den adresse. Programmet kører vildt.`);
        break;
      }
      const L = prog.lines[idx];
      const a = L.args;
      const next = L.addr + L.size;
      s.pc = next;
      const op = L.op;
      const rd = regOf(a[0]);
      const val = (x) => numberOf(x, prog.labels);

      if (op === 'LDI') {
        const k = val(a[1]);
        if (rd == null || k == null) return finish(fail(idx, `Forstår ikke "${L.text}".`));
        if (rd < 16) return finish(fail(idx, `LDI virker kun på R16–R31, ikke R${rd}.`));
        s.regs[rd] = k & 0xff;
        snap(idx, `R${rd} = ${hex(k & 0xff)}.`, { regs: [rd] });
      } else if (op === 'MOV') {
        const rr = regOf(a[1]);
        if (rd == null || rr == null) return finish(fail(idx, `Forstår ikke "${L.text}".`));
        s.regs[rd] = s.regs[rr];
        snap(idx, `R${rd} = R${rr} = ${fmt(s.regs[rd])}.`, { regs: [rd] });
      } else if (op === 'CLR' || op === 'SER' || op === 'INC' || op === 'DEC') {
        if (rd == null) return finish(fail(idx, `Forstår ikke "${L.text}".`));
        const old = s.regs[rd];
        s.regs[rd] = op === 'CLR' ? 0 : op === 'SER' ? 0xff : old == null ? null : (old + (op === 'INC' ? 1 : -1)) & 0xff;
        snap(idx, `R${rd} = ${fmt(s.regs[rd])}.`, { regs: [rd] });
      } else if (op === 'OUT') {
        const port = String(a[0] || '').toUpperCase();
        const rr = regOf(a[1]);
        if (rr == null) return finish(fail(idx, `Forstår ikke "${L.text}".`));
        if (port === 'SPH' || port === 'SPL') {
          if (s.regs[rr] == null) return finish(fail(idx, `R${rr} har ingen kendt værdi.`));
          if (port === 'SPH') s.sph = s.regs[rr];
          else s.spl = s.regs[rr];
          const sp = spOf();
          snap(idx, `${port} = ${hex(s.regs[rr])}.` + (sp != null ? ` Nu er SP = ${hex(sp, 4)}.` : ' (den anden halvdel mangler stadig)'), { sp: true });
        } else snap(idx, `${port} = ${fmt(s.regs[rr])} (påvirker ikke stacken).`, null);
      } else if (op === 'IN') {
        const port = String(a[1] || '').toUpperCase();
        if (rd == null) return finish(fail(idx, `Forstår ikke "${L.text}".`));
        if (port === 'SPH' || port === 'SPL') s.regs[rd] = port === 'SPH' ? s.sph : s.spl;
        snap(idx, `R${rd} = ${port} = ${fmt(s.regs[rd])}.`, { regs: [rd] });
      } else if (op === 'PUSH') {
        if (rd == null) return finish(fail(idx, `Forstår ikke "${L.text}".`));
        if (!needSp(idx, 'PUSH')) return finish();
        if (spOf() < SRAM_START) return finish(fail(idx, `Stack overflow: SP = ${hex(spOf(), 4)} er under SRAM (0x0200).`));
        const at = push(s.regs[rd], `R${rd}`);
        snap(idx, `Skriv R${rd} (${fmt(s.regs[rd])}) på adresse ${hex(at, 4)}. Derefter SP = ${hex(at, 4)} − 1 = ${hex(spOf(), 4)}.`, { mem: [at], sp: true });
      } else if (op === 'POP') {
        if (rd == null) return finish(fail(idx, `Forstår ikke "${L.text}".`));
        if (!needSp(idx, 'POP')) return finish();
        if (spOf() >= RAMEND) return finish(fail(idx, `POP med tom stack: SP = ${hex(spOf(), 4)} = RAMEND, der er intet at hente.`));
        const sp0 = spOf();
        const b = popByte();
        s.regs[rd] = b.v;
        snap(idx, `SP = ${hex(sp0, 4)} + 1 = ${hex(b.addr, 4)}. Læs adresse ${hex(b.addr, 4)} (${fmt(b.v)}${b.tag ? `, lagt der af ${b.tag}` : ''}) ind i R${rd}.`, { regs: [rd], sp: true, read: [b.addr] });
      } else if (op === 'CALL' || op === 'RCALL' || op === 'INT') {
        const target = prog.labels[a[0]];
        if (target == null) return finish(fail(idx, `Label "${a[0] || ''}" findes ikke.`));
        if (!needSp(idx, op === 'INT' ? 'Interrupt' : op)) return finish();
        const sp0 = spOf();
        const bytes = [next & 0xff, (next >> 8) & 0xff, (next >> 16) & 0xff].slice(0, retBytes);
        const names = retBytes === 3 ? ['lav', 'midt', 'høj'] : ['lav', 'høj'];
        const at = bytes.map((b, i) => push(b, `retur ${names[i]} (${hex(next, 4)})`));
        s.depth++;
        s.pc = target;
        let desc;
        if (op === 'INT') {
          fired.add(idx);
          s.I = 0;
          desc = `Interrupt! Hardware gemmer returadressen ${hex(next, 4)} (næste instruktion) på stacken: ${retBytes} bytes, SP = ${hex(sp0, 4)} − ${retBytes} = ${hex(spOf(), 4)}. I-flaget slås fra, og der hoppes til ${a[0]}.`;
        } else desc = `Returadressen = adressen på næste instruktion = ${hex(next, 4)}. Den lægges på stacken (${retBytes} bytes, lav byte først): SP = ${hex(sp0, 4)} − ${retBytes} = ${hex(spOf(), 4)}. Hop til ${a[0]} (${hex(target, 4)}).`;
        snap(idx, desc, { mem: at, sp: true });
      } else if (op === 'RET' || op === 'RETI') {
        if (!needSp(idx, op)) return finish();
        if (spOf() + retBytes > RAMEND) return finish(fail(idx, `${op} med tom stack: der ligger ingen returadresse (SP = ${hex(spOf(), 4)}).`));
        const sp0 = spOf();
        const got = [];
        for (let i = 0; i < retBytes; i++) got.push(popByte());
        if (got.some((b) => b.v == null)) return finish(fail(idx, `${op} læser bytes, der aldrig er skrevet. Returadressen er tilfældig.`));
        // popped in reverse: (high [mid]) then low
        const rev = got.slice().reverse();
        const ret = rev.reduce((acc, b, i) => acc | (b.v << (8 * i)), 0);
        const wrong = got.some((b) => !/^retur/.test(b.tag || ''));
        s.depth = Math.max(0, s.depth - 1);
        s.pc = ret;
        if (op === 'RETI') s.I = 1;
        const desc =
          `${op} henter ${retBytes} bytes: SP = ${hex(sp0, 4)} + ${retBytes} = ${hex(spOf(), 4)}. Returadresse = ${hex(ret, 4)}` +
          (wrong ? ` (ADVARSEL: bytes lagt der af ${[...new Set(got.map((b) => b.tag || '?'))].join(' og ')}, ikke af CALL. RET hopper forkert!)` : '') +
          `.${op === 'RETI' ? ' I-flaget slås til igen.' : ''}`;
        snap(idx, desc, { sp: true, read: got.map((b) => b.addr) }, wrong ? { warn: true } : null);
      } else if (op === 'RJMP' || op === 'JMP') {
        const target = prog.labels[a[0]];
        if (target == null) return finish(fail(idx, `Label "${a[0] || ''}" findes ikke.`));
        s.pc = target;
        if (target === L.addr) {
          snap(idx, `${L.text}: hopper til sig selv. Programmet står stille her.`, null);
          halted = 'Programmet står stille (hop til sig selv).';
          break;
        }
        snap(idx, `Hop til ${a[0]} (${hex(target, 4)}).`, null);
      } else if (op === 'STS' || op === 'LDS') {
        // plain data memory access; shown, but it does not touch SP
        const addr = val(op === 'STS' ? a[0] : a[1]);
        const r = regOf(op === 'STS' ? a[1] : a[0]);
        if (addr == null || r == null) return finish(fail(idx, `Forstår ikke "${L.text}".`));
        if (op === 'STS') {
          s.mem[addr] = s.regs[r];
          s.tags[addr] = `STS (variabel)`;
          snap(idx, `Skriv R${r} (${fmt(s.regs[r])}) til adresse ${hex(addr, 4)}. SP ændres ikke.`, { mem: [addr] });
        } else {
          s.regs[r] = s.mem[addr] == null ? null : s.mem[addr];
          snap(idx, `R${r} = indholdet af ${hex(addr, 4)} = ${fmt(s.regs[r])}. SP ændres ikke.`, { regs: [r] });
        }
      } else if (op === 'NOP') {
        snap(idx, 'Ingenting.', null);
      } else if (op === 'SEI' || op === 'CLI') {
        s.I = op === 'SEI' ? 1 : 0;
        snap(idx, `I-flaget = ${s.I}.`, null);
      } else return finish(fail(idx, `Simulatoren kender ikke "${op}". Brug LDI, MOV, CLR, INC, DEC, PUSH, POP, CALL, RCALL, RET, RETI, RJMP, OUT/IN SPH/SPL, NOP, SEI, CLI (og INT label for et interrupt).`));
    }
    if (!error && !halted) halted = `Stoppet efter ${MAX_STEPS} trin (uendelig løkke?).`;
    return finish();

    function finish() {
      return { ok: !error, error, halted, prog, trace, retBytes };
    }
  }

  function fmt(v) {
    return v == null ? '?' : hex(v);
  }

  // Final state helpers for drills/tests.
  const last = (r) => r.trace[r.trace.length - 1];

  const api = { RAMEND, SRAM_START, parse, run, numberOf, hex, last };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (g.TRAIN = g.TRAIN || {}).stacksim = api;
})(this);
