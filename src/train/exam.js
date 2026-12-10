// Practice exam ("Prøveeksamen"): 22 multiple-choice questions with the same topics and points as
// the F23 exam, but written in our own words and with new numbers every time (seeded).
// Each question: { id, points, title, prompt, code?, options: [{ text, code?, ok, why }], solution, link }.
// Wrong options are built from typical mistakes, so the "why" can say what went wrong.
(function (g) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const F = isNode ? require('../calc/format.js') : g.MSYS.format;
  const R = isNode ? require('./rng.js') : g.TRAIN.rng;

  const hz = (f) => F.si(f, 'Hz');
  const approx = (x) => F.num(x, { maxSig: 3 });
  const bin = (v) => '0b' + (v & 0xff).toString(2).padStart(8, '0');
  const isWhole = (x) => Math.abs(x - Math.round(x)) < 1e-9;

  // Build the 4 options: the correct one + the first 3 distinct wrong ones (fallbacks fill up).
  function mc(rng, correct, wrongs, fallbacks) {
    const seen = new Set([correct.text]);
    const out = [Object.assign({ ok: true }, correct)];
    for (const w of wrongs.concat(fallbacks || [])) {
      if (out.length === 4) break;
      if (!w || seen.has(w.text)) continue;
      seen.add(w.text);
      out.push(Object.assign({ ok: false }, w));
    }
    if (out.length < 4) throw new Error('for få svarmuligheder: ' + correct.text);
    return rng.shuffle(out);
  }

  // ---------- 1. Phase Correct PWM frequency ----------
  function q1(rng) {
    let bits, fcpu, N, f;
    do {
      bits = rng.pick([8, 9, 10]);
      fcpu = rng.pick([8e6, 16e6]);
      N = rng.pick([1, 8, 64, 256]);
      f = fcpu / (N * 2 * 2 ** bits);
    } while (f < 5 || f > 40000);
    const top = 2 ** bits - 1;
    const o = (x) => ({ text: `Cirka ${approx(x)} Hz` });
    return {
      prompt: `Timer 1 i en ATmega2560 kører i **${bits} bit Phase Correct PWM**. CPU-clocken er **${hz(fcpu)}**, og prescaleren er **${N}**. Hvad er PWM-signalets frekvens?`,
      options: mc(rng, o(f), [
        Object.assign(o(2 * f), { why: 'Det er Fast PWM-formlen. Phase Correct tæller både op og ned, så frekvensen halveres.' }),
        Object.assign(o(4 * f), { why: 'Både faktor 2 og bit-antallet er regnet forkert.' }),
        Object.assign(o(f / 2), { why: 'Faktor 2 er taget med to gange.' }),
      ]),
      solution: [`${bits} bit: TOP = 2^${bits} − 1 = ${top}`, `Phase Correct: f = f_cpu / (N · 2 · (TOP + 1)) = ${hz(fcpu)} / (${N} · 2 · ${top + 1}) = ${hz(f)}`],
      meta: { bits, fcpu, N, f },
      link: { href: '#/lektion/L15/noter', label: 'L15 PWM' },
    };
  }

  // ---------- 2. ADC prescaler ----------
  const ADPS = [2, 2, 4, 8, 16, 32, 64, 128];
  function q2(rng) {
    let fcpu, valid, invalid;
    do {
      fcpu = rng.pick([1e6, 2e6, 4e6, 6e6, 8e6, 12e6, 16e6]);
      valid = [1, 2, 3, 4, 5, 6, 7].filter((c) => fcpu / ADPS[c] >= 50e3 && fcpu / ADPS[c] <= 200e3);
      invalid = [1, 2, 3, 4, 5, 6, 7].filter((c) => !valid.includes(c));
    } while (!valid.length || invalid.length < 3);
    const c = rng.pick(valid);
    const t = (code) => ({ text: `ADCSRA = ${bin(0x80 | code)};`, code: true });
    const wrong = rng.shuffle(invalid).map((x) => Object.assign(t(x), { why: `ADPS = ${x.toString(2).padStart(3, '0')} giver /${ADPS[x]} → ${hz(fcpu / ADPS[x])}: uden for 50–200 kHz.` }));
    return {
      prompt: `ADC'en i en ATmega2560 skal have en clock **mellem 50 kHz og 200 kHz**. CPU-clocken er **${hz(fcpu)}**. Hvilken opsætning af ADCSRA er korrekt (ADC enabled, ingen start endnu)?`,
      options: mc(rng, t(c), wrong),
      solution: [`ADC-clock: f_ADC = f_cpu / prescaler, ADPS2:0 er de 3 nederste bit i ADCSRA, ADEN er bit 7`].concat(
        [1, 2, 3, 4, 5, 6, 7].map((x) => `ADPS = ${x.toString(2).padStart(3, '0')}: ${hz(fcpu)} / ${ADPS[x]} = ${hz(fcpu / ADPS[x])}${valid.includes(x) ? ' ✓' : ''}`)
      ),
      meta: { fcpu, code: c },
      link: { href: '#/simulering/adc', label: 'ADC-simulator' },
    };
  }

  // ---------- 3. CTC OCR for a pin frequency ----------
  function q3(rng) {
    let fcpu, N, f, ocr;
    do {
      fcpu = rng.pick([8e6, 16e6]);
      N = rng.pick([1, 8, 64, 256, 1024]);
      f = rng.pick([1, 2, 4, 5, 8, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000]);
      ocr = fcpu / (2 * N * f) - 1;
    } while (!isWhole(ocr) || ocr < 99 || ocr > 65535);
    const t = (v) => ({ text: `OCR1A = ${v};`, code: true });
    return {
      prompt: `Timer 1 kører i **CTC mode** (mode 4) med *toggle OC1A on compare match*. CPU-clocken er **${hz(fcpu)}**, prescaleren er **${N}**. Hvilken værdi skal OCR1A have, for at signalet på benet OC1A får frekvensen **${hz(f)}**?`,
      options: mc(rng, t(ocr), [
        fcpu / (N * f) - 1 <= 65535 ? Object.assign(t(fcpu / (N * f) - 1), { why: 'Faktor 2 mangler: benet toggler, så én periode kræver to matches.' }) : null,
        Object.assign(t(ocr + 1), { why: '−1 mangler: tælleren går 0 … OCR, det er OCR + 1 trin.' }),
        isWhole((ocr + 1) / 2) ? Object.assign(t((ocr + 1) / 2 - 1), { why: 'Faktor 2 er brugt to gange.' }) : null,
      ], [Object.assign(t(ocr - 1), { why: '−1 er trukket fra to gange.' }), Object.assign(t(2 * ocr + 1), { why: 'Forkert faktor.' })]),
      solution: [`Toggle-ben: antal trin = f_cpu / (2 · N · f) = ${hz(fcpu)} / (2 · ${N} · ${hz(f)}) = ${ocr + 1}`, `OCR1A = antal trin − 1 = ${ocr}`],
      meta: { fcpu, N, f, ocr },
      link: { href: '#/simulering/ctc', label: 'CTC-simulator' },
    };
  }

  // ---------- 4. two's complement ----------
  function q4(rng) {
    const n = rng.int(3, 127);
    const t = (v) => ({ text: bin(v), code: true });
    return {
      prompt: `Hvordan gemmes tallet **−${n}** i 2-komplement i 8 bit?`,
      options: mc(rng, t(256 - n), [
        Object.assign(t(255 - n), { why: 'Det er 1-komplement: du har inverteret, men glemt at lægge 1 til.' }),
        Object.assign(t(128 + n), { why: 'Det er signed magnitude (fortegnsbit + størrelse).' }),
        Object.assign(t(n), { why: `Det er +${n}.` }),
      ], [Object.assign(t((256 - n) ^ 1), { why: 'Sidste bit er forkert.' })]),
      solution: [`+${n} = ${bin(n)}`, `Invertér alle bit: ${bin(255 - n)}`, `Læg 1 til: ${bin(256 - n)}`],
      meta: { n },
      link: { href: '#/traening/nsigned', label: 'Træning: 2-komplement' },
    };
  }

  // ---------- 5. Fast PWM duty ----------
  function q5(rng) {
    const n = rng.pick([0, 2]);
    const inv = rng.chance(0.5);
    const d = rng.pick([10, 20, 25, 30, 40, 60, 70, 75, 80, 90]);
    const ocr = Math.round(((inv ? 100 - d : d) / 100) * 255);
    const real = (inv ? 1 - ocr / 255 : ocr / 255) * 100;
    const o = (x) => ({ text: `Cirka ${x} %` });
    const others = rng.shuffle([10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90].filter((x) => x !== d && x !== 100 - d));
    return {
      prompt: `Timer ${n} kører i **Fast PWM** (mode 3, TOP = 255). Benet er sat til *"${inv ? `Set OC${n}A on compare match, clear OC${n}A at BOTTOM` : `Clear OC${n}A on compare match, set OC${n}A at BOTTOM`}"*. Hvad er duty cycle på OC${n}A, når **OCR${n}A = ${ocr}**?`,
      options: mc(rng, o(d), [
        d !== 50 ? Object.assign(o(100 - d), { why: inv ? 'Det er non-inverting. "Set on compare match" er inverting: 1 − OCR/TOP.' : 'Det er inverting. "Clear on compare match" er non-inverting: OCR/TOP.' } ) : null,
        Object.assign(o(others[0]), { why: 'Regn duty = OCR / TOP (eller 1 − OCR / TOP ved inverting).' }),
        Object.assign(o(others[1]), { why: 'Regn duty = OCR / TOP (eller 1 − OCR / TOP ved inverting).' }),
      ], [Object.assign(o(others[2]), { why: 'Regn duty = OCR / TOP.' })]),
      solution: [inv ? `"Set on compare match, clear at BOTTOM" = inverting` : `"Clear on compare match, set at BOTTOM" = non-inverting`, inv ? `Duty = 1 − OCR / TOP = 1 − ${ocr} / 255 = ${F.pct(real / 100)}` : `Duty = OCR / TOP = ${ocr} / 255 = ${F.pct(real / 100)}`],
      meta: { ocr, inv, real },
      link: { href: '#/simulering/pwm', label: 'PWM-simulator' },
    };
  }

  // ---------- 6. nested loop time ----------
  function q6(rng) {
    const A = rng.int(10, 60);
    const B = rng.int(10, 90);
    const fcpu = rng.pick([1e6, 2e6, 4e6, 8e6]);
    const cyc = A * (3 * B + 3);
    const us = (c) => ({ text: `${F.num((c / fcpu) * 1e6, { maxDecimals: 2 })} mikrosekunder` });
    return {
      prompt: `En ATmega2560 kører med **${hz(fcpu)}**. Hvor lang tid tager koden?`,
      code: `        LDI  R18,${A}\nYDRE:   LDI  R19,${B}\nINDRE:  DEC  R19\n        BRNE INDRE\n        DEC  R18\n        BRNE YDRE`,
      options: mc(rng, us(cyc), [
        Object.assign(us(cyc / 2), { why: 'Halvdelen: cyklusser er regnet om med den dobbelte frekvens.' }),
        Object.assign(us(A * (3 * B - 1)), { why: 'Kun den indre løkke er talt med, ikke LDI/DEC/BRNE i den ydre.' }),
        Object.assign(us(cyc + 2 * A), { why: 'BRNE er regnet med 2 cyklusser hver gang, også når den ikke hopper.' }),
      ]),
      solution: [
        `Indre løkke: ${B} · DEC (1) + ${B - 1} · BRNE (2) + 1 · BRNE (1) = ${3 * B - 1} cyklusser`,
        `Én ydre runde: LDI (1) + ${3 * B - 1} + DEC (1) + BRNE (2) = ${3 * B + 3}, sidste runde: ${3 * B + 2}`,
        `I alt: LDI (1) + ${A} · ${3 * B + 3} − 1 = ${cyc} cyklusser`,
        `Tid: ${cyc} / ${hz(fcpu)} = ${F.si(cyc / fcpu, 's')}`,
      ],
      meta: { A, B, fcpu, cyc },
      link: { href: '#/lommeregner/cykler', label: 'Cyklustæller' },
    };
  }

  // ---------- 7. UART send time ----------
  function q7(rng) {
    const n = rng.pick([10, 20, 25, 40, 50, 100]);
    const baud = rng.pick([2400, 4800, 9600, 19200]);
    const data = rng.pick([7, 8]);
    const par = rng.pick(['none', 'even', 'odd']);
    const stop = rng.pick([1, 2]);
    const bits = 1 + data + (par === 'none' ? 0 : 1) + stop;
    const ms = (b) => ({ text: `${F.num((n * b) / baud * 1000, { maxDecimals: 2 })} millisekunder` });
    const parName = { none: 'Ingen paritet', even: 'Lige paritet', odd: 'Ulige paritet' }[par];
    return {
      prompt: `En UART er sat op til **${baud} baud**, **${data} databit**, **${parName.toLowerCase()}** og **${stop} stopbit**. Hvad er den korteste tid, det tager at sende **${n} tegn**? (Hvert tegn starter med 1 startbit.)`,
      options: mc(rng, ms(bits), [
        Object.assign(ms(bits - 1), { why: 'Startbitten mangler.' }),
        Object.assign(ms(10), { why: 'Det er 8N1 (10 bit). Tæl databit, paritet og stopbit med.' }),
        Object.assign(ms(bits + 1), { why: par === 'none' ? 'Der er ingen paritetsbit.' : 'Der er talt én bit for meget.' }),
      ], [Object.assign(ms(bits - 2), { why: 'Der mangler bit (start og paritet/stop).' }), Object.assign(ms(bits + 2), { why: 'Der er talt for mange bit.' })]),
      solution: [`Bit pr. tegn: 1 start + ${data} data + ${par === 'none' ? 0 : 1} paritet + ${stop} stop = ${bits}`, `Tid: ${n} · ${bits} / ${baud} = ${F.si((n * bits) / baud, 's')}`],
      meta: { n, baud, bits },
      link: { href: '#/simulering/uart', label: 'UART-simulator' },
    };
  }

  // ---------- 8. single loop cycles ----------
  function q8(rng) {
    const reg = rng.pick(['R16', 'R20', 'R24', 'R31']);
    const useSer = rng.chance(0.35);
    const K = useSer ? 255 : rng.pick([0, rng.int(5, 200)]);
    const iter = K === 0 ? 256 : K;
    const cyc = 3 * iter;
    const t = (v) => ({ text: String(v) });
    return {
      prompt: 'Hvor mange clock-cyklusser tager koden på en ATmega2560?',
      code: `        ${useSer ? `SER  ${reg}` : `LDI  ${reg},${K}`}\nLOOP:   DEC  ${reg}\n        BRNE LOOP`,
      options: mc(rng, t(cyc), [
        Object.assign(t(cyc + 1), { why: 'Sidste BRNE hopper ikke og tager kun 1 cyklus.' }),
        Object.assign(t(2 * iter), { why: 'DEC er glemt (eller BRNE regnet som 1).' }),
        K === 0 ? Object.assign(t(1), { why: 'LDI med 0 giver 256 gennemløb: DEC 0 → 255.' }) : Object.assign(t(3 * iter + 3), { why: 'Der er talt et gennemløb for meget.' }),
      ], [Object.assign(t(3 * iter - 3), { why: 'Der mangler et gennemløb.' })]),
      solution: [`${useSer ? 'SER' : 'LDI'} = 1 cyklus, ${iter} gennemløb${K === 0 ? ' (0 → 255 → … → 0 er 256)' : ''}`, `${iter} · DEC (1) + ${iter - 1} · BRNE (2) + 1 · BRNE (1) = ${3 * iter - 1}`, `I alt: 1 + ${3 * iter - 1} = ${cyc}`],
      meta: { iter, cyc },
      link: { href: '#/traening/asm2', label: 'Træning: én løkke' },
    };
  }

  // ---------- 9. buttons and LEDs (SBIS) ----------
  function q9(rng) {
    const [a, b] = rng.shuffle([0, 1, 2, 3, 4, 5, 6, 7]).slice(0, 2);
    const firstOn = rng.chance(0.5);
    const rOn = 'R21';
    const rOff = 'R22';
    const act = (on) => (on ? 'tænder' : 'slukker');
    const s = (x, y) => ({ text: `Når der trykkes på SW${a}, ${act(x)} alle lysdioder. Når der trykkes på SW${b}, ${act(y)} alle lysdioder.` });
    return {
      prompt: 'Programmet kører på Mega2560 med I/O-shieldet: knapperne SW0–SW7 sidder på PORTA, lysdioderne på PORTB. En knap giver **0**, når den er trykket, og en lysdiode **tænder** ved 1. Hvad gør programmet?',
      code: `        LDI  ${rOn},0xFF\n        CLR  ${rOff}\n        OUT  DDRA,${rOff}\n        OUT  DDRB,${rOn}\nIGEN:   SBIS PINA,${a}\n        OUT  PORTB,${firstOn ? rOn : rOff}\n        SBIS PINA,${b}\n        OUT  PORTB,${firstOn ? rOff : rOn}\n        JMP  IGEN`,
      options: mc(rng, s(firstOn, !firstOn), [
        Object.assign(s(!firstOn, firstOn), { why: 'SBIS springer over, når bitten er 1 (ikke trykket). Så OUT udføres netop, når knappen er trykket.' }),
        Object.assign({ text: `Når der trykkes på SW${a} eller SW${b}, slukker alle lysdioder.` }, { why: 'De to knapper skriver forskellige registre til PORTB.' }),
        Object.assign({ text: `Når der trykkes på SW${a} eller SW${b}, tænder alle lysdioder.` }, { why: 'De to knapper skriver forskellige registre til PORTB.' }),
      ]),
      solution: [`SBIS PINA,${a}: springer næste linje over, hvis bit ${a} = 1 (knappen er IKKE trykket)`, `Trykkes SW${a} (bit = 0), udføres OUT PORTB,${firstOn ? rOn : rOff} → lysdioderne ${act(firstOn)}`, `Trykkes SW${b}, udføres OUT PORTB,${firstOn ? rOff : rOn} → lysdioderne ${act(!firstOn)}`],
      meta: { a, b, firstOn },
      link: { href: '#/lektion/L08/noter', label: 'L08 SBIC/SBIS' },
    };
  }

  // ---------- 10. after RESET ----------
  function q10(rng) {
    const right = rng.pick([
      'Programtælleren er 0, og I/O-registrene har kendte startværdier.',
      'Alle digitale ben er indgange (DDRx = 0).',
      'Alle timere står stille (ingen clock valgt).',
      'Interrupts er slået fra globalt (I = 0).',
    ]);
    const wrong = rng.shuffle([
      { text: 'Programmet fortsætter, hvor det var lige før RESET.', why: 'Efter RESET starter programmet forfra fra adresse 0.' },
      { text: 'Alle digitale porte er udgange.', why: 'DDRx = 0 efter reset: alle ben er indgange.' },
      { text: 'Alle timere kører i PWM mode.', why: 'Timerne står i Normal mode uden clock.' },
      { text: 'Interrupts er slået til globalt (I = 1).', why: 'SREG = 0 efter reset, så I = 0.' },
      { text: 'Alle ben har intern pull-up slået til.', why: 'PORTx = 0 efter reset: ingen pull-up.' },
      { text: 'SRAM er nulstillet, så alle variabler er 0.', why: 'SRAM nulstilles ikke af RESET.' },
    ]);
    return {
      prompt: 'Hvad gælder lige efter RESET af en ATmega2560?',
      options: mc(rng, { text: right }, wrong),
      solution: ['Efter RESET: PC = 0x0000, I/O-registrene får deres startværdier: DDRx = 0 (indgange), PORTx = 0, TCCRnB = 0 (timere stoppet), SREG = 0 (I = 0).', 'SRAM og R0–R31 nulstilles ikke, og programmet starter forfra.'],
      meta: { right },
      link: { href: '#/lektion/L11-12/noter', label: 'L11-12 Reset' },
    };
  }

  // ---------- 11. Normal mode TCNT ----------
  function q11(rng) {
    let fcpu, N, T, S;
    do {
      fcpu = rng.pick([4e6, 8e6, 16e6]);
      N = rng.pick([64, 256, 1024]);
      T = rng.pick([0.1, 0.2, 0.25, 0.5, 1, 2, 3, 4]);
      S = (T * fcpu) / N;
    } while (!isWhole(S) || S > 65536 || S < 1000 || 2 * S > 65536);
    const t = (s) => ({ text: s, code: true });
    return {
      prompt: `Timer 1 kører i **Normal mode** med prescaler **${N}**, og CPU-clocken er **${hz(fcpu)}**. Hvad skal skrives til TCNT1 for at få en forsinkelse på **${F.si(T, 's')}** fra TCNT1 skrives til overflow?`,
      options: mc(rng, t(`TCNT1 = (65536-${S});`), [
        Object.assign(t(`TCNT1 = ${S};`), { why: 'Det er antal trin. Timeren tæller OP til overflow, så startværdien er 65536 − antal trin.' }),
        Object.assign(t(`TCNT1 = (65536-${2 * S});`), { why: 'Antal trin er regnet dobbelt så stort.' }),
        Object.assign(t(`TCNT1 = ${2 * S};`), { why: 'Både antal trin og 65536 − er forkert.' }),
      ]),
      solution: [`Antal trin: T · f_cpu / N = ${F.si(T, 's')} · ${hz(fcpu)} / ${N} = ${S}`, `TCNT1 = 65536 − ${S} = ${65536 - S}`],
      meta: { S },
      link: { href: '#/simulering/normal', label: 'Normal mode-simulator' },
    };
  }

  // ---------- 12. PUSH / POP ----------
  function q12(rng) {
    const a = rng.int(10, 90);
    const b = rng.int(10, 90);
    const d1 = rng.pick(['INC', 'DEC']);
    const d2 = rng.pick(['INC', 'DEC']);
    const v1 = a + (d1 === 'INC' ? 1 : -1);
    const res = v1 + (d2 === 'INC' ? 1 : -1);
    const t = (v) => ({ text: String(v) });
    return {
      prompt: 'Stack pointeren er sat korrekt op. Hvad indeholder R16 efter koden?',
      code: `LDI  R16,${a}\n${d1}  R16\nPUSH R16\nLDI  R16,${b}\nPOP  R16\n${d2}  R16`,
      options: mc(rng, t(res), [
        Object.assign(t(b + (d2 === 'INC' ? 1 : -1)), { why: 'POP henter den gemte værdi tilbage, så LDI-værdien efter PUSH forsvinder.' }),
        Object.assign(t(v1), { why: `Den sidste ${d2} er glemt.` }),
        Object.assign(t(a), { why: 'Begge INC/DEC er glemt.' }),
      ], [Object.assign(t(res + 2), { why: 'Forkert retning på INC/DEC.' }), Object.assign(t(res - 2), { why: 'Forkert retning på INC/DEC.' })]),
      solution: [`${a} → ${d1} → ${v1}, gemmes med PUSH`, `LDI R16,${b} overskrives af POP: R16 = ${v1}`, `${d2} → ${res}`],
      meta: { res },
      link: { href: '#/simulering/stak', label: 'Stack-simulator' },
    };
  }

  // ---------- 13. LED code ----------
  function q13(rng) {
    const k = rng.int(0, 7);
    const on = rng.chance(0.6);
    const m = 1 << k;
    const pat = on ? m : 0xff ^ m;
    const opt = (ddr, port) => ({ text: `DDRB  = ${bin(ddr)};\nPORTB = ${bin(port)};`, code: true });
    return {
      prompt: `Lysdioderne LED7–LED0 på I/O-shieldet sidder på PB7–PB0 (1 = tændt). Hvilken kode **${on ? `tænder LED${k} og slukker alle andre` : `slukker LED${k} og tænder alle andre`}**?`,
      options: mc(rng, opt(0xff, pat), [
        Object.assign(opt(0x00, pat), { why: 'DDRB = 0 gør benene til indgange, så lysdioderne ikke styres.' }),
        Object.assign(opt(0xff, 0xff ^ pat), { why: 'Mønsteret er vendt om.' }),
        Object.assign(opt(0x00, 0xff ^ pat), { why: 'Både DDRB og mønsteret er forkert.' }),
      ]),
      solution: ['DDRB = 0xFF: alle PB-ben er udgange', `LED${k} = bit ${k}: PORTB = ${bin(pat)}`],
      meta: { k, on },
      link: { href: '#/lektion/L08/noter', label: 'L08 Porte' },
    };
  }

  // ---------- 14. longest time between overflows ----------
  function q14(rng) {
    const n = rng.pick([0, 1, 2, 3, 4, 5]);
    const fcpu = rng.pick([2e6, 4e6, 8e6, 16e6]);
    const top1 = n === 0 || n === 2 ? 256 : 65536;
    const other = top1 === 256 ? 65536 : 256;
    const o = (x) => ({ text: F.si(x, 's', { maxSig: 3 }) });
    return {
      prompt: `CPU-clocken er **${hz(fcpu)}**, og **Timer ${n}** kører i Normal mode. Hvad er den længste tid, der kan gå mellem to overflows?`,
      options: mc(rng, o((top1 * 1024) / fcpu), [
        Object.assign(o((other * 1024) / fcpu), { why: `Timer ${n} er ${top1 === 256 ? 8 : 16} bit, ikke ${top1 === 256 ? 16 : 8} bit.` }),
        Object.assign(o((top1 * 256) / fcpu), { why: 'Største prescaler er 1024, ikke 256.' }),
        Object.assign(o((other * 256) / fcpu), { why: 'Både bit-antal og prescaler er forkert.' }),
      ]),
      solution: [`Timer ${n} er ${top1 === 256 ? 8 : 16} bit: ${top1} trin fra 0 til overflow`, `Længst med største prescaler 1024: ${top1} · 1024 / ${hz(fcpu)} = ${F.si((top1 * 1024) / fcpu, 's')}`],
      meta: { n, fcpu, top1 },
      link: { href: '#/lektion/L13/noter', label: 'L13 Normal mode' },
    };
  }

  // ---------- 15. ADC trigger ----------
  const TRIG = {
    manual: 'Programmøren skal selv starte hver konvertering ved at sætte ADSC.',
    0: 'ADC\'en er i "free running mode" og starter igen efter hver konvertering.',
    2: 'Hver konvertering startes af det eksterne interrupt INT0.',
    4: 'Hver konvertering startes automatisk af Timer 0 overflow.',
    5: 'Hver konvertering startes automatisk af Timer 1 compare match B.',
    6: 'Hver konvertering startes automatisk af Timer 1 overflow.',
  };
  function q15(rng) {
    const auto = rng.chance(0.8);
    const ts = rng.pick([0, 2, 4, 5, 6]);
    const key = auto ? ts : 'manual';
    const others = rng.shuffle(Object.keys(TRIG).filter((k) => String(k) !== String(key)));
    return {
      prompt: 'ADC\'en sættes op med koden herunder. Hvad gælder for start af hver ny A/D-konvertering?',
      code: `ADMUX  = 0b01000000;\nADCSRA = ${bin(auto ? 0b10100111 : 0b10000111)};\nADCSRB = ${bin(ts)};`,
      options: mc(rng, { text: TRIG[key] }, others.map((k) => ({ text: TRIG[k], why: auto ? `ADATE = 1 og ADTS = ${ts.toString(2).padStart(3, '0')}: se ADTS-tabellen i L19.` : 'ADATE (bit 5 i ADCSRA) = 0, så ADTS bruges ikke.' }))),
      solution: [`ADCSRA = ${bin(auto ? 0b10100111 : 0b10000111)}: ADEN = 1, ADATE = ${auto ? 1 : 0}, prescaler /128`, auto ? `ADCSRB: ADTS2:0 = ${ts.toString(2).padStart(3, '0')} → ${TRIG[ts]}` : 'Uden auto-trigger starter hver konvertering først, når ADSC sættes. ADCSRB er ligegyldig.'],
      meta: { key },
      link: { href: '#/lektion/L19/noter', label: 'L19 ADTS-tabellen' },
    };
  }

  // ---------- 16. C to assembly ----------
  const CEXPR = [
    { c: (p, q) => `${p} = (~${q}) - 1;`, ops: ['COM', 'DEC'] },
    { c: (p, q) => `${p} = ~(${q} - 1);`, ops: ['DEC', 'COM'] },
    { c: (p, q) => `${p} = (~${q}) + 1;`, ops: ['COM', 'INC'] },
    { c: (p, q) => `${p} = ~(${q} + 1);`, ops: ['INC', 'COM'] },
  ];
  function q16(rng) {
    const e = rng.pick(CEXPR);
    const out = rng.pick(['PORTB', 'PORTC']);
    const inp = rng.pick(['PINA', 'PIND']);
    const R = 'R24';
    const code = (o1, o2, rev) => (rev ? `OUT  ${inp},${R}\n${o1}  ${R}\n${o2}  ${R}\nIN   ${R},${out}` : `IN   ${R},${inp}\n${o1}  ${R}\n${o2}  ${R}\nOUT  ${out},${R}`);
    const [a, b] = e.ops;
    return {
      prompt: `En C-compiler oversætter linjen herunder til AVR-assembly. Hvilken assembly-kode er korrekt?`,
      code: e.c(out, inp),
      options: mc(rng, { text: code(a, b, false), code: true }, [
        { text: code(b, a, false), code: true, why: 'Rækkefølgen er vendt: parenteserne bestemmer, hvad der sker først.' },
        { text: code(a, b, true), code: true, why: `IN og OUT er byttet om: man læser fra ${inp} med IN og skriver til ${out} med OUT.` },
        { text: code(b, a, true), code: true, why: 'Både rækkefølge og IN/OUT er forkert.' },
      ]),
      solution: [`Læs: IN ${R},${inp}`, `${e.ops[0] === 'COM' ? '~ (COM)' : e.ops[0] === 'DEC' ? '− 1 (DEC)' : '+ 1 (INC)'} først, fordi det står inderst`, `Derefter ${e.ops[1]}`, `Skriv: OUT ${out},${R}`],
      meta: { ops: e.ops },
      link: { href: '#/lektion/L10/noter', label: 'L10 C' },
    };
  }

  // ---------- 17. flags after ADD ----------
  function q17(rng) {
    const kind = rng.pick(['under', 'exact', 'over']);
    let a, b;
    if (kind === 'exact') {
      a = rng.int(60, 200);
      b = 256 - a;
    } else if (kind === 'over') {
      a = rng.int(130, 250);
      b = rng.int(260 - a, 255);
    } else {
      a = rng.int(10, 150);
      b = rng.int(5, 255 - a);
    }
    const sum = a + b;
    const Z = (sum & 0xff) === 0 ? 1 : 0;
    const C = sum > 255 ? 1 : 0;
    const t = (z, c) => ({ text: `Z = ${z} og C = ${c}` });
    const all = [[0, 1], [1, 1], [0, 0], [1, 0]].filter(([z, c]) => !(z === Z && c === C));
    return {
      prompt: 'Hvad er Zero-flaget (Z) og Carry-flaget (C) efter koden?',
      code: `LDI  R20,${a}\nLDI  R21,${b}\nADD  R20,R21\nLDI  R20,${rng.int(1, 255)}`,
      options: mc(rng, t(Z, C), all.map(([z, c]) => Object.assign(t(z, c), { why: `${a} + ${b} = ${sum}: ${sum > 255 ? `større end 255, så C = 1, og resultatet i R20 er ${sum & 0xff}` : 'mindre end 256, så C = 0'}. Sidste LDI ændrer ingen flag.` }))),
      solution: [`${a} + ${b} = ${sum}${sum > 255 ? ` → ${sum & 0xff} med mente` : ''}`, `C = ${C} (${C ? 'mente ud af bit 7' : 'ingen mente'}), Z = ${Z} (${Z ? 'resultatet er 0' : 'resultatet er ikke 0'})`, 'LDI ændrer ingen flag'],
      meta: { a, b, Z, C },
      link: { href: '#/traening/nadd', label: 'Træning: addition med flag' },
    };
  }

  // ---------- 18. interrupt priority ----------
  const VEC = [
    ['det eksterne interrupt INT0', 0x0002],
    ['det eksterne interrupt INT4', 0x000a],
    ['Timer 2 overflow', 0x001e],
    ['Timer 1 compare match A', 0x0022],
    ['Timer 1 overflow', 0x0028],
    ['Timer 0 overflow', 0x002e],
    ['USART0 modtaget tegn (RX)', 0x0032],
    ['ADC færdig', 0x003a],
  ];
  function q18(rng) {
    const [x, y] = rng.shuffle(VEC).slice(0, 2);
    const first = x[1] < y[1] ? x : y;
    const second = first === x ? y : x;
    const cap = (s) => s[0].toUpperCase() + s.slice(1);
    return {
      prompt: `Interrupts er enabled (globalt og lokalt) for **${x[0]}** og **${y[0]}**. Begge sker på præcis samme tid. Hvad sker der?`,
      options: mc(rng, { text: `${cap(first[0])} betjenes først.` }, [
        { text: `${cap(second[0])} betjenes først.`, why: `Laveste vektoradresse har højest prioritet: ${F.hex(first[1], 4)} < ${F.hex(second[1], 4)}.` },
        { text: 'Ingen af ISR\'erne udføres.', why: 'Begge flag er sat. De betjenes efter tur.' },
        { text: 'De to ISR\'er udføres samtidigt.', why: 'CPU\'en kan kun køre én ISR ad gangen.' },
      ]),
      solution: [`Vektoradresser: ${x[0]} = ${F.hex(x[1], 4)}, ${y[0]} = ${F.hex(y[1], 4)}`, `Laveste adresse har højest prioritet → ${first[0]} først, derefter ${second[0]}`],
      meta: { first: first[0] },
      link: { href: '#/simulering/interrupt', label: 'Interrupt-simulator' },
    };
  }

  // ---------- 19. clear a flag ----------
  function q19(rng) {
    const useExt = rng.chance(0.6);
    let reg, bit, name;
    if (useExt) {
      bit = rng.int(1, 7);
      reg = 'EIFR';
      name = `det eksterne interrupt INT${bit} (INTF${bit})`;
    } else {
      const n = rng.int(0, 5);
      bit = rng.pick([1, 2]);
      reg = `TIFR${n}`;
      name = `compare match ${bit === 1 ? 'A' : 'B'} på Timer ${n} (OCF${n}${bit === 1 ? 'A' : 'B'})`;
    }
    const m = 1 << bit;
    const t = (s) => ({ text: s, code: true });
    return {
      prompt: `Du vil selv nulstille flaget for ${name}. Hvilken linje er korrekt?`,
      options: mc(rng, t(`${reg} = ${bin(m)};`), [
        Object.assign(t(`${reg} &= ${bin(0xff ^ m)};`), { why: 'At skrive 0 til et flag gør ingenting, og &= skriver 1 tilbage til andre flag, der er sat.' }),
        Object.assign(t(`${reg} = 0;`), { why: 'At skrive 0 til et flag ændrer det ikke.' }),
        Object.assign(t(`${reg} = 1;`), { why: 'Det rammer bit 0, ikke den rigtige bit.' }),
      ]),
      solution: [`Flag nulstilles ved at skrive 1 til bitten`, `Bit ${bit}: ${reg} = ${bin(m)}`],
      meta: { reg, bit },
      link: { href: '#/lektion/L16/noter', label: 'L16 Flag' },
    };
  }

  // ---------- 20. UART polling ----------
  function q20(rng) {
    const n = rng.int(0, 3);
    const send = rng.chance(0.65);
    const ch = rng.pick(['A', 'K', 'M', 'x', '7']);
    const bit = send ? 5 : 7;
    const other = send ? 7 : 5;
    const body = send ? `UDR${n} = '${ch}';` : `c = UDR${n};`;
    const code = (op, b, cmp) => ({ text: `while ((UCSR${n}A ${op} ${bin(1 << b)}) ${cmp} 0)\n{ }\n${body}`, code: true });
    return {
      prompt: send ? `Hvilken kode sender tegnet '${ch}' korrekt via USART${n}?` : `Hvilken kode venter korrekt på, at USART${n} har modtaget et tegn, og læser det?`,
      options: mc(rng, code('&', bit, '=='), [
        Object.assign(code('&', bit, '!='), { why: 'Løkken skal vente, MENS bitten er 0. Med != venter den forkert.' }),
        Object.assign(code('&&', bit, '=='), { why: '&& er logisk AND (giver 0 eller 1), ikke bitvis maske.' }),
        Object.assign(code('&', other, '=='), { why: send ? 'Bit 7 er RXC (modtaget). Før afsendelse skal man vente på UDRE (bit 5).' : 'Bit 5 er UDRE (klar til at sende). Ved modtagelse skal man vente på RXC (bit 7).' }),
      ]),
      solution: [send ? `UDRE${n} = bit 5 i UCSR${n}A: 1 når UDR${n} er klar til et nyt tegn` : `RXC${n} = bit 7 i UCSR${n}A: 1 når et tegn er modtaget`, `Vent mens bitten er 0: while ((UCSR${n}A & ${bin(1 << bit)}) == 0) { }`],
      meta: { send, n },
      link: { href: '#/simulering/uart', label: 'UART-simulator' },
    };
  }

  // ---------- 21. subroutine that crashes ----------
  function q21(rng) {
    const [r1, r2] = rng.shuffle(['R16', 'R17', 'R18', 'R19', 'R20']).slice(0, 2);
    const op = rng.pick(['ADD', 'SUB', 'AND', 'OR']);
    const t = (lines) => ({ text: `L1:   ${lines.join('\n      ')}`, code: true });
    return {
      prompt: 'Stack pointeren er sat korrekt op. Hvilken af de fire subrutiner får programmet til at "gå ned" (køre et tilfældigt sted hen), når den kaldes med CALL L1?',
      options: mc(rng, t([`PUSH ${r1}`, `${op}  ${r1},${r2}`, 'RET']), [
        Object.assign(t([`PUSH ${r1}`, `PUSH ${r2}`, `${op}  ${r1},${r2}`, `POP  ${r2}`, `POP  ${r1}`, 'RET']), { why: 'PUSH og POP passer sammen, så RET finder returadressen.' }),
        Object.assign(t([`PUSH ${r1}`, `${op}  ${r1},${r2}`, `POP  ${r1}`, 'RET']), { why: 'PUSH og POP passer sammen.' }),
        Object.assign(t(['RET']), { why: 'En tom subrutine vender bare tilbage.' }),
      ]),
      solution: ['CALL lægger returadressen på stacken. RET henter de øverste bytes som returadresse.', `I den fejlagtige subrutine ligger ${r1} øverst på stacken, når RET kører, så RET hopper til en tilfældig adresse.`],
      meta: {},
      link: { href: '#/simulering/stak', label: 'Stack-simulator' },
    };
  }

  // ---------- 22. simplex / duplex ----------
  function q22(rng) {
    const v = rng.pick([
      ['tovejs-kommunikation, der kan foregå **samtidigt i begge retninger**', 'Full duplex'],
      ['tovejs-kommunikation, hvor der kun sendes **én vej ad gangen**', 'Half duplex'],
      ['kommunikation, der kun går **én vej** (fx til en printer)', 'Simplex'],
    ]);
    const all = ['Full duplex', 'Half duplex', 'Simplex', 'Full simplex'];
    return {
      prompt: `Hvad kaldes ${v[0]}?`,
      options: mc(rng, { text: v[1] }, all.filter((x) => x !== v[1]).map((x) => ({ text: x, why: x === 'Full simplex' ? 'Findes ikke.' : 'Simplex = én vej, half duplex = begge veje, men ikke samtidig, full duplex = begge veje samtidig.' }))),
      solution: ['Simplex: én vej', 'Half duplex: begge veje, men ikke samtidig', 'Full duplex: begge veje samtidig (som UART med TX og RX)'],
      meta: { answer: v[1] },
      link: { href: '#/lektion/L17-18/noter', label: 'L17-18' },
    };
  }

  const QUESTIONS = [
    ['pwm-phase', 'PWM: Phase Correct frekvens', 10, q1],
    ['adc-prescaler', 'ADC: prescaler', 10, q2],
    ['ctc-ocr', 'CTC: OCR for en frekvens', 10, q3],
    ['twos', '2-komplement', 8, q4],
    ['pwm-duty', 'PWM: duty cycle', 10, q5],
    ['nested-loop', 'Assembly: tid for indlejret løkke', 11, q6],
    ['uart-time', 'UART: sendetid', 10, q7],
    ['loop-cycles', 'Assembly: cyklusser i en løkke', 8, q8],
    ['buttons', 'Porte: knapper og lysdioder', 12, q9],
    ['reset', 'RESET', 8, q10],
    ['normal-tcnt', 'Timer: Normal mode TCNT', 12, q11],
    ['push-pop', 'Stack: PUSH og POP', 10, q12],
    ['led-code', 'Porte: tænd en lysdiode', 9, q13],
    ['max-time', 'Timer: længste tid', 11, q14],
    ['adc-trigger', 'ADC: start af konvertering', 11, q15],
    ['c-asm', 'C → assembly', 10, q16],
    ['flags', 'Flag efter ADD', 9, q17],
    ['priority', 'Interrupt-prioritet', 9, q18],
    ['clear-flag', 'Nulstil et flag', 8, q19],
    ['uart-poll', 'UART: polling', 10, q20],
    ['subroutine', 'Stack: subrutine der går ned', 10, q21],
    ['duplex', 'Simplex og duplex', 8, q22],
  ].map(([id, title, points, make]) => ({ id, title, points, make }));

  function makeExam(seed) {
    const questions = QUESTIONS.map((q, i) => {
      const rng = R.makeRng((seed * 31 + i * 7919) >>> 0);
      return Object.assign({ id: q.id, n: i + 1, title: q.title, points: q.points }, q.make(rng));
    });
    return { seed, questions, maxPoints: questions.reduce((s, q) => s + q.points, 0) };
  }

  const api = { QUESTIONS, makeExam };
  if (isNode) module.exports = api;
  else (g.TRAIN = g.TRAIN || {}).exam = api;
})(this);
