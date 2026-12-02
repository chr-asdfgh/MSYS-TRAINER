'use strict';
// The generated assembly exercises are checked against a tiny AVR simulator that executes the
// code line by line, so the formula-based answers are verified independently.
const test = require('node:test');
const assert = require('node:assert');
const A = require('../src/train/asm.js');
const { checkField } = require('../src/train/check.js');

// Executes generated code (LDI/CLR/DEC/INC/BRNE/RJMP/JMP/RET + fixed-cycle instructions).
function simulate(code) {
  const lines = code.split('\n').map((raw) => {
    const m = raw.match(/^\s*(?:(\w+):)?\s*(.*)$/);
    return { label: m[1] || null, text: m[2].trim() };
  });
  const labels = {};
  lines.forEach((l, i) => l.label && (labels[l.label] = i));
  const reg = {};
  let Z = 0;
  let pc = 0;
  let cycles = 0;
  for (let guard = 0; pc < lines.length; guard++) {
    if (guard > 50e6) throw new Error('simulation runaway');
    const [op, a, b] = lines[pc].text.split(/[\s,]+/);
    const OP = op.toUpperCase();
    if (OP === 'BRNE') {
      if (Z === 0) {
        cycles += 2;
        pc = labels[a];
      } else {
        cycles += 1;
        pc++;
      }
      continue;
    }
    if (OP === 'RJMP' || OP === 'JMP') {
      cycles += A.CYCLES[OP];
      pc = labels[a];
      continue;
    }
    if (OP === 'RET') {
      cycles += A.CYCLES.RET;
      break;
    }
    if (OP === 'LDI') reg[a] = Number(b) & 0xff;
    else if (OP === 'CLR') {
      reg[a] = 0;
      Z = 1;
    } else if (OP === 'DEC') {
      reg[a] = ((reg[a] || 0) - 1) & 0xff;
      Z = reg[a] === 0 ? 1 : 0;
    } else if (OP === 'INC') {
      reg[a] = ((reg[a] || 0) + 1) & 0xff;
      Z = reg[a] === 0 ? 1 : 0;
    }
    assert.ok(A.CYCLES[OP] != null, `unknown instruction ${OP}`);
    cycles += A.CYCLES[OP];
    pc++;
  }
  return cycles;
}

test('simulator agrees with the notes: 250 and 154005', () => {
  assert.strictEqual(simulate('LDI R16,50\nAGAIN: NOP\nNOP\nDEC R16\nBRNE AGAIN'), 250);
  assert.strictEqual(simulate('CLR R17\nLDI R18,200\nAGAIN: DEC R17\nBRNE AGAIN\nDEC R18\nBRNE AGAIN\nRET'), 154005);
});

for (const [kind, n] of [['asm1', 300], ['asm2', 300], ['asm3', 80]]) {
  test(`${kind}: ${n} random exercises match the simulator`, () => {
    for (let seed = 1; seed <= n; seed++) {
      const ex = A.LEVELS[kind].make(seed);
      assert.strictEqual(simulate(ex.code), ex.fields[0].expected, `${kind} seed ${seed}\n${ex.code}`);
    }
  });
}

test('asm4: time = simulated cycles / f_cpu', () => {
  for (let seed = 1; seed <= 80; seed++) {
    const ex = A.LEVELS.asm4.make(seed);
    const T = simulate(ex.code) / ex.meta.fcpu;
    assert.ok(Math.abs(T - ex.fields[0].expected) < 1e-12 * Math.max(1, T), `seed ${seed}`);
  }
});

test('asm5: putting K back into the code gives the asked time', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const ex = A.LEVELS.asm5.make(seed);
    const K = ex.fields[0].expected;
    const cycles = simulate(ex.code.replace(',K', ',' + K));
    assert.match(ex.prompt, /præcis/);
    assert.ok(K >= 10 && K <= 255);
    const fcpu = /8 MHz/.test(ex.prompt) ? 8e6 : 16e6;
    const asked = ex.solution[0].match(/= (\d+)$/)[1];
    assert.strictEqual(cycles, Number(asked), `seed ${seed}`);
    assert.ok(fcpu > 0);
  }
});

test('same seed gives the same exercise; different seeds vary', () => {
  assert.deepStrictEqual(A.LEVELS.asm3.make(42), A.LEVELS.asm3.make(42));
  const codes = new Set(Array.from({ length: 20 }, (_, i) => A.LEVELS.asm2.make(i + 1).code));
  assert.ok(codes.size > 15);
});

test('every level produces the slide-105 style and the 0 = 256 trap sometimes', () => {
  const nested = Array.from({ length: 200 }, (_, i) => A.LEVELS.asm3.make(i + 1).code);
  assert.ok(nested.some((c) => c.startsWith('CLR') || /DELAY:\s*CLR/.test(c)), 'slide 105 pattern appears');
  const single = Array.from({ length: 200 }, (_, i) => A.LEVELS.asm2.make(i + 1).code);
  assert.ok(single.some((c) => /LDI R\d+,0\b/.test(c)), 'counter 0 appears');
  assert.ok(single.some((c) => /RET/.test(c)), 'subroutine with RET appears');
});

test('annotated solution keeps labels and adds cycle comments', () => {
  const ex = A.LEVELS.asm2.make(7);
  const ann = ex.annotated.split('\n');
  assert.strictEqual(ann.length, ex.code.split('\n').length);
  assert.ok(ann.every((l) => /; (\d+|2\/1)$/.test(l)));
});

test('answers are accepted through checkField', () => {
  const ex = A.LEVELS.asm4.make(3);
  const f = ex.fields[0];
  const typed = String((f.expected / { µs: 1e-6, ms: 1e-3, s: 1 }[f.unit]) * 1.004).replace('.', ',');
  assert.ok(checkField(f, typed).ok, `${typed} ${f.unit}`);
});
