// AVR C exercises: timer code → time/frequency/duty, loop counts with type wrap-around,
// and type overflow / integer promotion (notes L10 §1–3, L13–L15).
(function (g) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const F = isNode ? require('../calc/format.js') : g.MSYS.format;
  const T = isNode ? require('../calc/timers.js') : g.MSYS.timers;
  const RH = isNode ? require('../calc/reghelper.js') : g.MSYS.reghelper;
  const D = isNode ? require('../calc/decode.js') : g.MSYS.decode;
  const N = isNode ? require('../calc/normal.js') : g.MSYS.normal;
  const R = isNode ? require('./rng.js') : g.TRAIN.rng;

  const hz = (f) => F.si(f, 'Hz');
  const timeUnit = (t) => (t < 1e-3 ? 'µs' : t < 1 ? 'ms' : 's');
  const freqUnit = (f) => (f < 1000 ? 'Hz' : f < 1e6 ? 'kHz' : 'MHz');
  const ddrLine = (pin, label) => `DDR${pin[1]}  |= (1<<${pin[2]});        // ${label} = ${pin} som udgang`;

  // ---------- timer code ----------
  function timerCode(seed) {
    const rng = R.makeRng(seed);
    const variant = rng.pick(['normal-time', 'normal-time', 'normal-start', 'ctc-pin', 'ctc-pin', 'ctc-isr', 'pwm-f', 'pwm-duty']);
    const fcpu = rng.pick([16e6, 16e6, 16e6, 8e6]);
    const head = `// f_cpu = ${F.si(fcpu, 'Hz')}`;
    const ex = { kind: 'ctimer', seed, lang: 'c', notes: [] };

    if (variant === 'normal-time' || variant === 'normal-start') {
      const n = rng.pick([0, 1, 1, 2, 3]);
      const t = T.timerInfo(n);
      const top1 = t.max + 1;
      let Np = rng.pick(t.prescalers);
      let steps = rng.int(10, top1);
      let wanted = null;
      if (variant === 'normal-start') {
        const nice = [100e-6, 200e-6, 250e-6, 500e-6, 1e-3, 2e-3, 4e-3, 5e-3, 8e-3, 10e-3, 16e-3, 20e-3, 50e-3, 100e-3, 200e-3, 250e-3, 0.5, 1, 2, 3, 4];
        for (let tries = 0; tries < 300 && wanted == null; tries++) {
          const T0 = rng.pick(nice);
          const Ntry = rng.pick(t.prescalers);
          const s = (T0 * fcpu) / Ntry;
          if (Number.isInteger(Math.round(s * 1e9) / 1e9) && s >= 2 && s <= top1) {
            wanted = T0;
            Np = Ntry;
            steps = Math.round(s);
          }
        }
      }
      const x = top1 - steps;
      const regs = RH.buildRegisters({ timer: n, mode: 0, cs: Np, com: {} }).values;
      const tcntText = wanted != null ? '???' : rng.chance(0.3) ? F.hex(x, t.bits === 8 ? 2 : 4) : String(x);
      ex.code = [head, `TCNT${n}  = ${tcntText};`, `TCCR${n}A = 0b00000000;`, `TCCR${n}B = ${F.binC(regs.tccrB, 8)};`, `while ((TIFR${n} & (1<<TOV${n})) == 0) {}`, `TCCR${n}B = 0;`, `TIFR${n}  = (1<<TOV${n});`].join('\n');
      if (wanted != null) {
        const r = N.normalFromTime({ fcpu, N: Np, bits: t.bits, T: wanted });
        ex.prompt = `Delayet skal være ${F.si(wanted, 's')}. Hvilken værdi skal TCNT${n} have? (Timer ${n} er ${t.bits} bit)`;
        ex.fields = [{ id: 'x', label: `TCNT${n}`, type: 'int', expected: x }];
        ex.solution = [`TCCR${n}B = ${F.binC(regs.tccrB, 8)} → CS = ${(regs.tccrB & 7).toString(2).padStart(3, '0')} → prescaler ${Np}`].concat(r.steps);
      } else {
        const Tdelay = (steps * Np) / fcpu;
        const r = D.decodeTimer({ timer: n, tccrA: '0', tccrB: String(regs.tccrB), tcnt: String(x), fcpu });
        ex.prompt = `Hvor langt er delayet? (svar i ${timeUnit(Tdelay)}, 1 % afvigelse godkendes)`;
        ex.fields = [{ id: 't', label: 'Delay', type: 'quantity', unit: timeUnit(Tdelay), expected: Tdelay }];
        ex.solution = r.steps;
        ex.meta = { timer: n, tccrA: 0, tccrB: regs.tccrB, tcnt: x, fcpu };
      }
      ex.notes.push(`Timer ${n} er ${t.bits} bit: overflow efter ${top1 - 1} → 0, så antal trin = ${top1} − TCNT.`);
      return ex;
    }

    if (variant === 'ctc-pin' || variant === 'ctc-isr') {
      const n = rng.pick([0, 1, 1, 2, 3]);
      const t = T.timerInfo(n);
      const mode = t.bits === 8 ? 2 : 4;
      const Np = rng.pick(t.prescalers);
      const ocr = t.bits === 8 ? rng.int(4, 255) : rng.int(10, rng.chance(0.5) ? 2000 : 62499);
      const toggle = variant === 'ctc-pin';
      const regs = RH.buildRegisters({ timer: n, mode, cs: Np, com: toggle ? { A: 1 } : {} }).values;
      const lines = [head];
      if (toggle) lines.push(ddrLine(t.pins.A, `OC${n}A`));
      lines.push(`TCCR${n}A = ${F.binC(regs.tccrA, 8)};`, `TCCR${n}B = ${F.binC(regs.tccrB, 8)};`, `OCR${n}A  = ${ocr};`);
      if (!toggle) lines.push(`TIMSK${n} = (1<<OCIE${n}A);`, 'sei();', '', `ISR(TIMER${n}_COMPA_vect)`, '{', '    tick++;', '}');
      ex.code = lines.join('\n');
      const fMatch = fcpu / (Np * (1 + ocr));
      const expected = toggle ? fMatch / 2 : fMatch;
      const unit = freqUnit(expected);
      ex.prompt = toggle
        ? `Hvilken frekvens får firkantsignalet på OC${n}A (${t.pins.A})? (svar i ${unit}, 1 % afvigelse godkendes)`
        : `Hvor mange gange i sekundet kaldes ISR'en? (svar i ${unit}, 1 % afvigelse godkendes)`;
      ex.fields = [{ id: 'f', label: 'Frekvens', type: 'quantity', unit, expected }];
      ex.solution = D.decodeTimer({ timer: n, tccrA: String(regs.tccrA), tccrB: String(regs.tccrB), ocrA: String(ocr), fcpu }).steps;
      ex.notes.push(toggle ? 'Toggle-benet skifter ved hvert match, så en hel periode kræver to matches: faktor 2.' : 'Interruptet kommer ved hvert match: ingen faktor 2 (den hører kun til toggle-benet).');
      ex.meta = { timer: n, tccrA: regs.tccrA, tccrB: regs.tccrB, ocrA: ocr, fcpu };
      return ex;
    }

    // PWM
    const setup = rng.pick([
      { n: 0, mode: 3 }, { n: 0, mode: 1 }, { n: 2, mode: 3 }, { n: 1, mode: 5 }, { n: 1, mode: 7 }, { n: 1, mode: 3 }, { n: 1, mode: 14 },
    ]);
    const t = T.timerInfo(setup.n);
    const m = t.modes[setup.mode];
    const Np = rng.pick(t.prescalers);
    const top = m.top === 'ICR' ? rng.pick([255, 999, 1999, 4999, 19999, 39999]) : m.top;
    const ocr = rng.int(1, top - 1);
    const com = rng.chance(0.7) ? 2 : 3;
    const regs = RH.buildRegisters({ timer: setup.n, mode: setup.mode, cs: Np, com: { A: com } }).values;
    const lines = [head, ddrLine(t.pins.A, `OC${setup.n}A`), `TCCR${setup.n}A = ${F.binC(regs.tccrA, 8)};`, `TCCR${setup.n}B = ${F.binC(regs.tccrB, 8)};`];
    if (m.top === 'ICR') lines.push(`ICR${setup.n}   = ${top};`);
    lines.push(`OCR${setup.n}A  = ${ocr};`);
    ex.code = lines.join('\n');
    const f = m.kind === 'fast' ? fcpu / (Np * (top + 1)) : fcpu / (Np * 2 * (top + 1));
    const duty = com === 2 ? ocr / top : 1 - ocr / top;
    const dec = D.decodeTimer({ timer: setup.n, tccrA: String(regs.tccrA), tccrB: String(regs.tccrB), ocrA: String(ocr), icr: m.top === 'ICR' ? String(top) : '', fcpu });
    if (variant === 'pwm-f') {
      const unit = freqUnit(f);
      ex.prompt = `Hvilken PWM-frekvens får OC${setup.n}A? (slidens formel; svar i ${unit}, 1 % afvigelse godkendes)`;
      ex.fields = [{ id: 'f', label: 'Frekvens', type: 'quantity', unit, expected: f }];
    } else {
      ex.prompt = `Hvilken duty cycle får OC${setup.n}A? (svar i %, slidens formel OCR/TOP)`;
      ex.fields = [{ id: 'd', label: 'Duty', type: 'percent', expected: duty * 100 }];
    }
    ex.solution = dec.steps;
    ex.notes = dec.notes.slice();
    ex.meta = { timer: setup.n, tccrA: regs.tccrA, tccrB: regs.tccrB, ocrA: ocr, icr: top, fcpu, f, duty };
    return ex;
  }

  // ---------- loop counts ----------
  const TYPES = {
    uint8_t: { min: 0, max: 255, bits: 8, signed: false },
    int8_t: { min: -128, max: 127, bits: 8, signed: true },
    uint16_t: { min: 0, max: 65535, bits: 16, signed: false },
  };
  function wrap(v, type) {
    const t = TYPES[type];
    const m = 2 ** t.bits;
    let r = ((v % m) + m) % m;
    if (t.signed && r > t.max) r -= m;
    return r;
  }
  const CMP = { '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b, '!=': (a, b) => a !== b };

  // Runs for (type i = init; i cmp limit; i += step) and counts body executions.
  function runFor(type, init, cmp, limit, step, cap) {
    cap = cap || 200000;
    let i = wrap(init, type);
    let n = 0;
    while (CMP[cmp](i, limit)) {
      n++;
      if (n > cap) return Infinity;
      i = wrap(i + step, type);
    }
    return n;
  }

  function loops(seed) {
    const rng = R.makeRng(seed);
    const tpl = rng.pick(['up', 'up', 'down', 'le', 'step', 'nested', 'dowhile', 'unsigned-ge']);
    const ex = { kind: 'cloops', seed, lang: 'c', notes: [] };
    let count;
    let explain = [];
    const rangeLine = (type) => `${type} kan holde ${TYPES[type].min} … ${TYPES[type].max}. Næste værdi efter ${TYPES[type].max} er ${TYPES[type].min} (den ruller rundt).`;

    if (tpl === 'up' || tpl === 'le') {
      const type = rng.pick(['uint8_t', 'uint8_t', 'int8_t', 'uint16_t']);
      const t = TYPES[type];
      const trap = rng.chance(0.35);
      let limit;
      if (tpl === 'up') limit = trap ? (type === 'uint16_t' ? rng.pick([70000, 100000]) : rng.int(t.max + 1, t.max + 150)) : rng.int(5, type === 'uint16_t' ? 60000 : t.max);
      else limit = trap ? t.max : rng.int(5, t.max - 1);
      const op = tpl === 'up' ? '<' : '<=';
      ex.code = `for (${type} i = 0; i ${op} ${limit}; i++)\n{\n    x++;\n}`;
      count = runFor(type, 0, op, limit, 1);
      explain = [rangeLine(type)];
      if (count === Infinity) {
        explain.push(op === '<' ? `i skal nå ${limit} for at stoppe, men den største værdi er ${t.max}. Betingelsen i < ${limit} er altid sand → uendelig løkke.` : `i <= ${limit} er altid sand, fordi ${limit} er den største værdi typen kan have. Efter ${limit} kommer ${t.min} → uendelig løkke.`);
      } else explain.push(op === '<' ? `i går 0, 1, …, ${limit - 1}: det er ${limit} gennemløb.` : `i går 0, 1, …, ${limit}: det er ${limit} + 1 = ${limit + 1} gennemløb.`);
    } else if (tpl === 'down') {
      const type = rng.pick(['uint8_t', 'uint16_t', 'int8_t']);
      const start = rng.int(3, Math.min(TYPES[type].max, 5000));
      ex.code = `for (${type} i = ${start}; i > 0; i--)\n{\n    x++;\n}`;
      count = runFor(type, start, '>', 0, -1);
      explain = [`i går ${start}, ${start - 1}, …, 1 (stopper når i = 0): ${start} gennemløb.`];
    } else if (tpl === 'unsigned-ge') {
      const start = rng.int(3, 200);
      ex.code = `for (uint8_t i = ${start}; i >= 0; i--)\n{\n    x++;\n}`;
      count = runFor('uint8_t', start, '>=', 0, -1);
      explain = [rangeLine('uint8_t'), 'En unsigned variabel er altid ≥ 0. Efter 0 kommer 255, så i >= 0 er altid sand → uendelig løkke.'];
    } else if (tpl === 'step') {
      const type = rng.pick(['uint8_t', 'uint8_t', 'uint16_t']);
      const S = rng.int(2, 25);
      const limit = rng.int(20, TYPES[type].max === 255 ? 255 : 3000);
      ex.code = `for (${type} i = 0; i < ${limit}; i += ${S})\n{\n    x++;\n}`;
      count = runFor(type, 0, '<', limit, S);
      const simple = Math.ceil(limit / S);
      if (count === Infinity) explain = [rangeLine(type), `i springer ${S} ad gangen. Lige før ${limit} ruller den rundt over ${TYPES[type].max} uden at ramme en værdi ≥ ${limit} → uendelig løkke.`];
      else if (count === simple) explain = [`i = 0, ${S}, ${2 * S}, … så længe i < ${limit}. Antal = ⌈${limit} / ${S}⌉ = ${count}.`];
      else
        explain = [
          rangeLine(type),
          `Efter ${simple} gennemløb ville i være ${simple * S}, men det passer ikke i ${type}: den ruller rundt til ${simple * S - 256} og fortsætter.`,
          `i rammer først en værdi ≥ ${limit} efter ${count} gennemløb i alt.`,
        ];
    } else if (tpl === 'nested') {
      const A = rng.int(2, 50);
      const trap = rng.chance(0.25);
      const B = trap ? rng.int(256, 300) : rng.int(2, 200);
      ex.code = `for (uint8_t i = 0; i < ${A}; i++)\n{\n    for (uint8_t j = 0; j < ${B}; j++)\n    {\n        x++;\n    }\n}`;
      count = trap ? Infinity : A * B;
      explain = trap ? [rangeLine('uint8_t'), `j < ${B} er altid sand for en uint8_t → den indre løkke stopper aldrig.`] : [`Den indre løkke kører ${B} gange for hver af de ${A} ydre: ${A} · ${B} = ${A * B}.`];
    } else {
      const X = rng.pick([0, rng.int(1, 254), rng.int(200, 254)]);
      ex.code = `uint8_t i = ${X};\ndo\n{\n    x++;\n    i++;\n} while (i != 0);`;
      count = 256 - X;
      explain = [rangeLine('uint8_t'), `Kroppen kører først, så tælles i op fra ${X}. Den bliver 0 igen efter ${X === 0 ? '256' : `256 − ${X} = ${256 - X}`} gennemløb.`];
    }
    ex.prompt = 'Hvor mange gange udføres x++? (skriv "uendelig", hvis løkken aldrig stopper)';
    ex.fields = [{ id: 'n', label: 'Antal', type: 'count', expected: count }];
    ex.solution = explain;
    ex.notes.push('Sammenligningen sker i int (16 bit), så grænsen kan godt være større end typen. Det er tælleren, der ruller rundt.');
    ex.meta = { tpl };
    return ex;
  }

  // ---------- types and overflow ----------
  function types(seed) {
    const rng = R.makeRng(seed);
    const tpl = rng.pick(['u8add', 'u16to8', 'i8add', 'mul16', 'promo', 'neg', 'u8toi8', 'div']);
    const ex = { kind: 'ctypes', seed, lang: 'c', notes: [] };
    const field = (label, expected) => ({ id: label, label, type: 'int', expected });
    if (tpl === 'u8add') {
      const a = rng.int(100, 250);
      const b = rng.int(20, 200);
      const r = (a + b) & 0xff;
      ex.code = `uint8_t x = ${a};\nx = x + ${b};`;
      ex.prompt = 'Hvad er x bagefter?';
      ex.fields = [field('x', r)];
      ex.solution = [`${a} + ${b} = ${a + b}`, a + b > 255 ? `Større end 255: x = ${a + b} − 256 = ${r} (kun de 8 nederste bit gemmes)` : 'Passer i 8 bit.'];
    } else if (tpl === 'u16to8') {
      const v = rng.int(300, 65535);
      ex.code = `uint16_t x = ${v};\nuint8_t  y;\ny = x;`;
      ex.prompt = 'Hvad er y bagefter? (decimal eller hex)';
      ex.fields = [field('y', v & 0xff)];
      ex.solution = [`x = ${v} = ${F.hex(v, 4)}`, `Stor → lille: de mest betydende bits mistes. y = lav byte = ${F.hex(v & 0xff, 2)} = ${v & 0xff}`];
      ex.notes.push('Samme som notens eksempel: 12345 = 0x3039 → y = 0x39 = 57.');
    } else if (tpl === 'i8add') {
      const a = rng.int(60, 127);
      const b = rng.int(30, 120);
      const r = wrap(a + b, 'int8_t');
      ex.code = `int8_t x = ${a};\nx = x + ${b};`;
      ex.prompt = 'Hvad er x bagefter? (avr-gcc)';
      ex.fields = [field('x', r)];
      ex.solution = [`${a} + ${b} = ${a + b}`, a + b > 127 ? `int8_t kan højst være 127. Bitmønstret ${F.binGroup((a + b) & 0xff, 8)} læses som 2-komplement: ${a + b} − 256 = ${r}` : 'Passer i int8_t.'];
    } else if (tpl === 'mul16') {
      const y = rng.int(3000, 65000);
      const k = rng.int(2, 20);
      const r = (k * y) & 0xffff;
      ex.code = `uint16_t y = ${y};\nuint32_t z;\nz = ${k} * y;`;
      ex.prompt = 'Hvad er z bagefter?';
      ex.fields = [field('z', r)];
      ex.solution = [
        `${k} * y beregnes i y's type (16 bit, unsigned int), før resultatet gemmes i den store z.`,
        `${k} · ${y} = ${k * y}` + (k * y > 65535 ? ` > 65535 → ${k * y} mod 65536 = ${r}` : ' (passer i 16 bit)'),
        `Fix: z = ${k} * (uint32_t)y; giver ${k * y}.`,
      ];
      ex.notes.push('Notens fælde nr. 1 (L10 §3): mellemresultatet beregnes i den mindre type.');
    } else if (tpl === 'promo') {
      const a = rng.int(100, 255);
      const b = rng.int(100, 255);
      const mul = rng.chance(0.4);
      const r = mul ? a * b : a + b;
      ex.code = `uint8_t a = ${a}, b = ${b};\nuint16_t c;\nc = a ${mul ? '*' : '+'} b;`;
      ex.prompt = 'Hvad er c bagefter?';
      ex.fields = [field('c', r & 0xffff)];
      ex.solution = [
        'uint8_t-værdier forfremmes til int (16 bit) før regningen (integer promotion), så der regnes ikke i 8 bit.',
        `${a} ${mul ? '·' : '+'} ${b} = ${r}` + (r > 65535 ? ` → ${r & 0xffff} i 16 bit` : ', passer i uint16_t.'),
      ];
    } else if (tpl === 'neg') {
      const a = rng.int(1, 128);
      ex.code = `uint8_t x = -${a};`;
      ex.prompt = 'Hvad er x?';
      ex.fields = [field('x', 256 - a)];
      ex.solution = [`−${a} i 8-bit 2-komplement er ${F.binGroup(256 - a, 8)}.`, `Som unsigned læses det som 256 − ${a} = ${256 - a}.`];
    } else if (tpl === 'u8toi8') {
      const v = rng.int(128, 255);
      ex.code = `uint8_t u = ${v};\nint8_t  s = u;`;
      ex.prompt = 'Hvad er s? (avr-gcc)';
      ex.fields = [field('s', v - 256)];
      ex.solution = [`${v} = ${F.binGroup(v, 8)}: MSB = 1.`, `Samme bits læst som int8_t (2-komplement): ${v} − 256 = ${v - 256}.`];
    } else {
      const a = rng.int(20, 255);
      const b = rng.int(2, 12);
      ex.code = `uint8_t a = ${a};\nuint8_t q = a / ${b};\nuint8_t r = a % ${b};`;
      ex.prompt = 'Hvad er q og r?';
      ex.fields = [field('q', Math.floor(a / b)), field('r', a % b)];
      ex.solution = [`Heltalsdivision skærer decimalerne af: ${a} / ${b} = ${F.num(a / b)} → q = ${Math.floor(a / b)}`, `% er resten: ${a} − ${Math.floor(a / b)} · ${b} = ${a % b}`];
    }
    ex.meta = { tpl };
    return ex;
  }

  const KINDS = {
    ctimer: { title: 'Timerkode i C', desc: 'Læs TCCRnA/B, TCNTn og OCRn i C og find delay, startværdi, frekvens eller duty.', make: timerCode },
    cloops: { title: 'Løkker: hvor mange gange?', desc: 'for/while med uint8_t, int8_t og uint16_t, inkl. løkker der aldrig stopper.', make: loops },
    ctypes: { title: 'Typer og overløb', desc: 'Hvad står der i variablen? Overløb, stor → lille, integer promotion, division.', make: types },
  };

  const api = { KINDS, wrap, runFor };
  if (isNode) module.exports = api;
  else (g.TRAIN = g.TRAIN || {}).c = api;
})(this);
