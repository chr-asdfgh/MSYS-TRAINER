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

  // =====================================================================================
  // Set 2: like the 2026 test exam (same topics and points), new numbers each time.
  // =====================================================================================

  // 1. which number format?
  function t1(rng) {
    const n = rng.int(3, 120);
    const fmts = [
      ['Signed magnitude', 128 + n],
      ['1-komplement', 255 - n],
      ['2-komplement', 256 - n],
    ];
    const [name, v] = rng.pick(fmts);
    return {
      prompt: `Det negative tal **−${n}** er gemt i 8 bit som **${bin(v)}**. Hvilket talformat er brugt?`,
      options: mc(rng, { text: name }, fmts.filter((f) => f[0] !== name).map((f) => ({ text: f[0], why: `${f[0]} ville give ${bin(f[1])}.` })).concat([{ text: 'BCD (Binary Coded Decimal)', why: 'BCD gemmer decimale cifre i nibbles og har intet fortegn.' }])),
      solution: [`+${n} = ${bin(n)}`, `Signed magnitude: fortegnsbit + størrelse = ${bin(128 + n)}`, `1-komplement: invertér = ${bin(255 - n)}`, `2-komplement: invertér + 1 = ${bin(256 - n)}`],
      meta: { n, name },
      link: { href: '#/lektion/L09/noter', label: 'L09 Fortegn' },
    };
  }

  // 2. type casting
  function t2(rng) {
    const v = rng.pick([
      ['Hvad sker der, når man bruger *type casting* i C?', 'En variabels værdi konverteres midlertidigt til den type, programmøren skriver i parentesen.', [
        ['Variablen skifter type permanent resten af programmet.', 'Castet gælder kun i udtrykket, hvor det står.'],
        ['Værdien konverteres til den type, der er mest optimal for compileren.', 'Det er programmøren, der vælger typen.'],
        ['Negative tal gemmes i 2-komplement.', 'Det gør de altid på AVR, uanset cast.'],
        ['Værdien konverteres altid til unsigned int.', 'Typen er den, der står i parentesen.'],
      ]],
      ['`y` er `unsigned int`. Hvorfor skriver man `z = x + (10 * (unsigned long)y);` i stedet for `z = x + (10 * y);`?', '10 · y beregnes så i 32 bit, så resultatet ikke løber over i 16 bit.', [
        ['Det gør koden hurtigere.', 'En 32-bit beregning er langsommere. Formålet er at undgå overløb.'],
        ['Fordi y ellers ville blive negativ.', 'y er unsigned. Problemet er overløb i 16 bit.'],
        ['Det er ligegyldigt: resultatet bliver det samme.', 'Uden cast løber 10 · y over 65535 og bliver forkert.'],
        ['Fordi z ellers bliver 16 bit.', 'z har sin egen type. Det er mellemresultatet, der løber over.'],
      ]],
    ]);
    return {
      prompt: v[0],
      options: mc(rng, { text: v[1] }, rng.shuffle(v[2]).map(([text, why]) => ({ text, why }))),
      solution: ['`(type)udtryk` konverterer midlertidigt værdien til typen i parentesen', 'Cast *før* en beregning, der kan løbe over (L10 §3)'],
      meta: {},
      link: { href: '#/lektion/L10/noter', label: 'L10 Mellemresultater' },
    };
  }

  // 3. assembly → C
  function t3(rng) {
    const K = rng.pick([0x0f, 0x3f, 0x07, 0x1f, 0x70, 0xf0]);
    const inc = rng.chance(0.6);
    const and = rng.chance(0.6);
    const pin = rng.pick(['PINB', 'PINA', 'PIND']);
    const port = rng.pick(['PORTC', 'PORTB']);
    const op = and ? '&' : '|';
    const pm = inc ? '+ 1' : '- 1';
    const t = (s) => ({ text: s, code: true });
    return {
      prompt: 'Hvilken C-sætning svarer til assembly-koden?',
      code: `LDI  R22,${bin(K)}\nIN   R21,${pin}\n${inc ? 'INC' : 'DEC'}  R22\n${and ? 'AND' : 'OR '}  R21,R22\nOUT  ${port},R21`,
      options: mc(rng, t(`${port} = ${pin} ${op} (${bin(K)} ${pm});`), [
        Object.assign(t(`${port} = ${pin} ${op}${op} (${bin(K)} ${pm});`), { why: `${op}${op} er logisk, ikke bitvis.` }),
        Object.assign(t(`${port} = (${pin} ${pm}) ${op} ${bin(K)};`), { why: `${inc ? 'INC' : 'DEC'} virker på R22 (konstanten), ikke på R21 (${pin}).` }),
        Object.assign(t(`${port} = (${pin} ${pm}) ${and ? '|' : '&'} ${bin(K)};`), { why: 'Både rækkefølge og operator er forkert.' }),
      ]),
      solution: [`R22 = ${bin(K)}, ${inc ? 'INC' : 'DEC'} → ${bin(K)} ${pm}`, `R21 = ${pin}`, `${and ? 'AND' : 'OR'} → ${pin} ${op} (${bin(K)} ${pm}), som skrives til ${port}`],
      meta: {},
      link: { href: '#/lektion/L10/noter', label: 'L10 Operatorer' },
    };
  }

  // 4. C → assembly with "− k"
  function t4(rng) {
    const k = rng.pick([1, 2]);
    const inner = rng.chance(0.5); // ~(PIN - k) vs (~PIN) - k
    const pin = rng.pick(['PINB', 'PINA']);
    const port = rng.pick(['PORTC', 'PORTB']);
    const decs = Array(k).fill('DEC  R24');
    const body = inner ? decs.concat(['COM  R24']) : ['COM  R24'].concat(decs);
    const other = inner ? ['COM  R24'].concat(decs) : decs.concat(['COM  R24']);
    const blk = (first, ops, last) => ({ text: [first].concat(ops, [last]).join('\n'), code: true });
    return {
      prompt: 'Hvilken assembly-kode svarer til C-sætningen?',
      code: inner ? `${port} = ~(${pin} - ${k});` : `${port} = (~${pin}) - ${k};`,
      options: mc(rng, blk(`IN   R24,${pin}`, body, `OUT  ${port},R24`), [
        Object.assign(blk(`IN   R24,${pin}`, other, `OUT  ${port},R24`), { why: 'Rækkefølgen er vendt: parenteserne bestemmer, hvad der sker først.' }),
        Object.assign(blk(`IN   R24,${port}`, body, `OUT  ${pin},R24`), { why: `Porten er byttet: der læses fra ${pin} og skrives til ${port}.` }),
        Object.assign(blk(`OUT  R24,${pin}`, other, `IN   ${port},R24`), { why: 'IN/OUT er brugt forkert: IN Rd,port og OUT port,Rr.' }),
      ]),
      solution: [`IN R24,${pin}`, inner ? `Først − ${k} (${k}× DEC), derefter ~ (COM)` : `Først ~ (COM), derefter − ${k} (${k}× DEC)`, `OUT ${port},R24`],
      meta: {},
      link: { href: '#/lektion/L10/noter', label: 'L10 C' },
    };
  }

  // 5. PUSH/POP with two registers
  function t5(rng) {
    const [ra, rb] = rng.pick([['R25', 'R26'], ['R20', 'R21'], ['R17', 'R18']]);
    const m = rng.int(1, 3);
    const lines = [`CLR  ${ra}`, `CLR  ${rb}`].concat(Array(m).fill(`INC  ${rb}`), [`PUSH ${ra}`, `INC  ${ra}`, `ADD  ${ra},${rb}`, `PUSH ${ra}`, `ADD  ${ra},${rb}`]);
    const swap = rng.chance(0.5);
    lines.push(`POP  ${swap ? ra : rb}`, `POP  ${swap ? rb : ra}`);
    const R = { [ra]: 0, [rb]: 0 };
    const st = [];
    const seen = new Set();
    for (const l of lines) {
      const [op, args] = l.split(/\s+/);
      const [d, s] = args.split(',');
      if (op === 'CLR') R[d] = 0;
      if (op === 'INC') R[d]++;
      if (op === 'ADD') R[d] += R[s];
      if (op === 'PUSH') st.push(R[d]);
      if (op === 'POP') R[d] = st.pop();
      seen.add(R[ra]);
      seen.add(R[rb]);
    }
    const ask = rng.pick([ra, rb]);
    const ans = R[ask];
    const cands = [...seen, ans + 1, ans + 2, ans + 3].filter((v) => v !== ans);
    return {
      prompt: `Stack pointeren er sat korrekt op. Hvad indeholder **${ask}** efter koden?`,
      code: lines.join('\n'),
      options: mc(rng, { text: String(ans) }, cands.map((v) => ({ text: String(v), why: 'Følg værdierne linje for linje. POP henter i omvendt rækkefølge (LIFO).' }))),
      solution: [`Efter koden: ${ra} = ${R[ra]}, ${rb} = ${R[rb]}`, 'Sidste PUSH kommer først ud (LIFO)'],
      meta: { ans },
      link: { href: '#/simulering/stak', label: 'Stack-simulator' },
    };
  }

  // 6. illegal instruction
  function t6(rng) {
    const r = rng.int(0, 15);
    const bad = rng.pick([
      [`LDI  R${r},${rng.int(1, 200)}`, 'LDI virker kun på R16–R31.'],
      [`SUBI R${r},${rng.int(1, 9)}`, 'SUBI virker kun på R16–R31.'],
      [`ANDI R${r},0x0F`, 'ANDI virker kun på R16–R31.'],
      [`CPI  R${r},${rng.int(1, 99)}`, 'CPI virker kun på R16–R31.'],
      [`SER  R${r}`, 'SER virker kun på R16–R31.'],
    ]);
    const good = rng.shuffle([`DEC  R${r}`, `PUSH R${r}`, `IN   R${r},PINB`, `MOV  R${r},R20`, `LDI  R${16 + r},${rng.int(1, 200)}`, `OUT  PORTB,R${r}`, `CLR  R${r}`]);
    return {
      prompt: 'Hvilken instruktion er ulovlig (giver assemblerfejl)?',
      options: mc(rng, { text: bad[0], code: true }, good.map((x) => ({ text: x, code: true, why: 'Den er lovlig: denne instruktion virker på alle R0–R31 (LDI her bruger R16–R31).' }))),
      solution: [bad[1], 'Instruktioner med en konstant (LDI, SER, SUBI, SBCI, ANDI, ORI, CPI) virker kun på R16–R31.'],
      meta: { bad: bad[0] },
      link: { href: '#/lektion/L05-06/noter', label: 'L05-06 Instruktioner' },
    };
  }

  // 7. change one LED without touching the others
  function t7(rng) {
    const k = rng.int(0, 7);
    const what = rng.pick(['on', 'off', 'toggle']);
    const t = (s) => ({ text: s, code: true });
    const forms = {
      and: `PORTB = PINB & (1<<${k});`,
      or: `PORTB = PINB | (1<<${k});`,
      andn: `PORTB = PINB & (~(1<<${k}));`,
      orn: `PORTB = PINB | (~(1<<${k}));`,
      xor: `PORTB = PINB ^ (1<<${k});`,
    };
    const right = what === 'on' ? 'or' : what === 'off' ? 'andn' : 'xor';
    const why = { and: 'AND med kun bit k = 1 slukker alle de andre lysdioder.', or: 'OR sætter bitten (tænder), den slukker ikke.', andn: 'AND med ~maske slukker bitten.', orn: 'OR med ~maske tænder alle de andre lysdioder.', xor: 'XOR skifter bitten, den sætter den ikke fast.' };
    const goal = what === 'on' ? `**tænder LED${k}**` : what === 'off' ? `**slukker LED${k}**` : `**skifter (toggler) LED${k}**`;
    return {
      prompt: `Alle PB-ben er udgange (lysdioderne på shieldet). Hvilken linje ${goal} uden at ændre de andre lysdioder?`,
      options: mc(rng, t(forms[right]), rng.shuffle(Object.keys(forms).filter((x) => x !== right)).map((x) => Object.assign(t(forms[x]), { why: why[x] }))),
      solution: ['Sæt bit: `| (1<<k)`. Nulstil bit: `& ~(1<<k)`. Skift bit: `^ (1<<k)`.', 'PINB læser benenes nuværende værdi, så de andre bit skrives tilbage uændret.'],
      meta: { k, what },
      link: { href: '#/lektion/L10/noter', label: 'L10 Bit-idiomer' },
    };
  }

  // 8. what does AND/OR/EOR with a mask do?
  function t8(rng) {
    const bits = rng.shuffle([0, 1, 2, 3, 4, 5, 6, 7]).slice(0, 2).sort((a, b) => b - a);
    const mask = (1 << bits[0]) | (1 << bits[1]);
    const op = rng.pick(['EOR', 'OR', 'AND']);
    const bl = `bit ${bits[0]} og bit ${bits[1]}`;
    const Bl = 'B' + bl.slice(1);
    const st = {
      EOR: `${Bl} på PORTB inverteres (toggles).`,
      OR: `${Bl} på PORTB sættes høje.`,
      ANDlow: `${Bl} på PORTB sættes lave.`,
      AND: `Alle bit på PORTB undtagen ${bl} sættes lave.`,
      EORother: `Alle bit på PORTB undtagen ${bl} inverteres.`,
    };
    return {
      prompt: 'PB-benene er udgange. Hvad gør koden?',
      code: `IN   R20,PINB\nLDI  R21,${bin(mask)}\n${op === 'OR' ? 'OR ' : op}  R20,R21\nOUT  PORTB,R20`,
      options: mc(rng, { text: st[op] }, rng.shuffle(Object.keys(st).filter((x) => x !== op)).map((x) => ({ text: st[x], why: 'AND nulstiller, hvor masken er 0. OR sætter, hvor masken er 1. EOR inverterer, hvor masken er 1.' }))),
      solution: [`Masken ${bin(mask)} har 1 i ${bl}`, op === 'AND' ? 'AND beholder bit med 1 i masken og nulstiller resten' : op === 'OR' ? 'OR sætter de bit, der er 1 i masken' : 'EOR inverterer de bit, der er 1 i masken'],
      meta: { op },
      link: { href: '#/lektion/L09/noter', label: 'L09 AND/OR/EOR' },
    };
  }

  // 9. nested loop with a NOP: cycles
  function t9(rng) {
    const A = rng.int(20, 120);
    const B = rng.int(10, 90);
    const cyc = A * (3 * B + 4);
    const t = (v) => ({ text: String(v) });
    return {
      prompt: 'Hvor mange clock-cyklusser tager koden?',
      code: `        LDI  R17,${A}\nYDRE:   LDI  R16,${B}\nINDRE:  DEC  R16\n        BRNE INDRE\n        NOP\n        DEC  R17\n        BRNE YDRE`,
      options: mc(rng, t(cyc), [
        Object.assign(t(A * (3 * B + 3)), { why: 'NOP er glemt (1 cyklus pr. ydre runde).' }),
        Object.assign(t(A * B), { why: 'Det er kun antal gange, DEC R16 udføres.' }),
        Object.assign(t(cyc + A), { why: 'BRNE er regnet med 2 cyklusser, også sidste gang.' }),
      ]),
      solution: [`Indre: ${B} · DEC + ${B - 1} · BRNE (2) + 1 · BRNE (1) = ${3 * B - 1}`, `Ydre runde: LDI (1) + ${3 * B - 1} + NOP (1) + DEC (1) + BRNE (2) = ${3 * B + 4}`, `I alt: 1 + ${A} · ${3 * B + 4} − 1 = ${cyc}`],
      meta: { A, B, cyc },
      link: { href: '#/lommeregner/cykler', label: 'Cyklustæller' },
    };
  }

  // 10. how many times does the innermost DEC run?
  function t10(rng) {
    const depth = rng.pick([2, 3, 4]);
    const counts = Array.from({ length: depth }, () => rng.pick([5, 10, 20, 25, 50]));
    const regs = ['R17', 'R18', 'R19', 'R20'].slice(0, depth);
    const lab = (i) => `L${i + 1}`;
    const lines = [];
    counts.forEach((c, i) => lines.push(`${i ? (lab(i) + ':').padEnd(5) : '     '} LDI  ${regs[i]},${c}`));
    lines.push(`${(lab(depth) + ':').padEnd(5)} DEC  ${regs[depth - 1]}`, `      BRNE ${lab(depth)}`);
    for (let i = depth - 2; i >= 0; i--) lines.push(`      DEC  ${regs[i]}`, `      BRNE ${lab(i + 1)}`);
    const prod = counts.reduce((a, b) => a * b, 1);
    const t = (v) => ({ text: `${v} gange` });
    return {
      prompt: `Hvor mange gange udføres **DEC ${regs[depth - 1]}**?`,
      code: lines.join('\n'),
      options: mc(rng, t(prod), [
        Object.assign(t(prod / counts[0]), { why: 'Den yderste løkke er glemt.' }),
        Object.assign(t(counts.reduce((a, b) => a + b, 0)), { why: 'Løkkerne ganges, de lægges ikke sammen.' }),
        Object.assign(t(counts[depth - 1]), { why: 'Det er kun én gang gennem den inderste løkke.' }),
      ], [Object.assign(t(prod * 2), { why: 'For mange.' }), Object.assign(t(prod * 10), { why: 'For mange.' })]),
      solution: [`Hver løkke gentager alt indeni: ${counts.join(' · ')} = ${prod}`],
      meta: { counts, prod },
      link: { href: '#/traening/asm3', label: 'Træning: indlejrede løkker' },
    };
  }

  // 11. Timer 0 delay from C code
  function t11(rng) {
    let x, cs, N, fcpu, T;
    do {
      x = rng.int(6, 250);
      cs = rng.pick([1, 2, 3, 4, 5]);
      N = [0, 1, 8, 64, 256, 1024][cs];
      fcpu = rng.pick([8e6, 16e6]);
      T = ((256 - x) * N) / fcpu;
    } while (T < 2e-6 || x * 2 === 256);
    const o = (s) => ({ text: F.si(s, 's', { maxSig: 3 }) });
    return {
      prompt: `CPU-clocken er **${hz(fcpu)}**. Hvor lang er forsinkelsen i funktionen?`,
      code: `void T0Delay(void)\n{\n  TCNT0  = ${x};\n  TCCR0A = 0b00000000;\n  TCCR0B = ${bin(cs)};\n  while ((TIFR0 & (1<<0)) == 0) {}\n  TCCR0B = 0b00000000;\n  TIFR0  = 0b00000001;\n}`,
      options: mc(rng, o(T), [
        Object.assign(o((x * N) / fcpu), { why: 'Det er x · N / f_cpu. Timeren tæller fra x OP til 256.' }),
        Object.assign(o(2 * T), { why: 'Dobbelt så lang: prescaleren eller clocken er aflæst forkert.' }),
        Object.assign(o((256 - x) / fcpu), { why: 'Prescaleren er glemt.' }),
      ], [Object.assign(o(T / 2), { why: 'Halvdelen.' }), Object.assign(o(4 * T), { why: 'Forkert prescaler.' })]),
      solution: [`TCCR0B = ${bin(cs)}: CS = ${cs.toString(2).padStart(3, '0')} → prescaler ${N}`, `Antal trin: 256 − ${x} = ${256 - x}`, `Tid: ${256 - x} · ${N} / ${hz(fcpu)} = ${F.si(T, 's')}`],
      meta: { x, N, fcpu, T },
      link: { href: '#/simulering/normal', label: 'Normal mode-simulator' },
    };
  }

  // 12. CTC frequency from register values
  function t12(rng) {
    let cs, N, ocr, f;
    const fcpu = 16e6;
    do {
      cs = rng.pick([1, 2, 3, 4, 5]);
      N = [0, 1, 8, 64, 256, 1024][cs];
      ocr = rng.pick([99, 124, 199, 249, 499, 999, 1249, 2499, 4999, 9999, 15624, 24999, 31249]);
      f = fcpu / (2 * N * (ocr + 1));
    } while (!isWhole(f * 100) || f < 1);
    const o = (x) => ({ text: `${F.num(x, { maxDecimals: 2 })} Hz` });
    return {
      prompt: 'CPU-clocken er **16 MHz**. Timer 1 sættes op som herunder. Hvilken frekvens kan måles på benet OC1A?',
      code: `DDRB   = 0xFF;\nTCCR1A = 0b01000000;\nTCCR1B = ${bin(0b1000 | cs)};\nOCR1A  = ${ocr};`,
      options: mc(rng, o(f), [
        Object.assign(o(2 * f), { why: 'Faktor 2 mangler: benet toggler ved hvert match.' }),
        Object.assign(o(f / 2), { why: 'Faktor 2 er brugt to gange.' }),
        Object.assign(o(ocr), { why: 'OCR1A er ikke frekvensen. Regn f = f_cpu / (2 · N · (1 + OCR)).' }),
      ], [Object.assign(o(fcpu / (2 * N * ocr)), { why: '+1 mangler.' }), Object.assign(o(4 * f), { why: 'For stor.' })]),
      solution: ['TCCR1A = 0b01000000: COM1A = 01, toggle OC1A', `TCCR1B = ${bin(0b1000 | cs)}: WGM12 = 1 (CTC mode 4), CS = ${cs.toString(2).padStart(3, '0')} → prescaler ${N}`, `f = 16 MHz / (2 · ${N} · (1 + ${ocr})) = ${hz(f)}`],
      meta: { N, ocr, f },
      link: { href: '#/simulering/ctc', label: 'CTC-simulator' },
    };
  }

  // 13. CTC OCR, Timer 0 (8 bit)
  function t13(rng) {
    let fcpu, N, f, ocr;
    do {
      fcpu = rng.pick([8e6, 16e6]);
      N = rng.pick([1, 8, 64, 256]);
      f = rng.pick([500, 1000, 2000, 2500, 4000, 5000, 10000, 20000, 25000, 40000, 50000]);
      ocr = fcpu / (2 * N * f) - 1;
    } while (!isWhole(ocr) || ocr < 9 || ocr > 254);
    const t = (v) => ({ text: `OCR0A = ${v};`, code: true });
    return {
      prompt: `CPU-clocken er **${hz(fcpu)}**. Timer 0 kører i CTC mode med *toggle OC0A on compare match* og prescaler **${N}**. Benet OC0A skal have frekvensen **${hz(f)}**. Hvilken kode er rigtig?`,
      options: mc(rng, t(ocr), [
        Object.assign(t(ocr + 1), { why: '−1 mangler.' }),
        2 * (ocr + 1) - 1 <= 255 ? Object.assign(t(2 * (ocr + 1) - 1), { why: 'Faktor 2 mangler (benet toggler).' }) : null,
        2 * (ocr + 1) <= 255 ? Object.assign(t(2 * (ocr + 1)), { why: 'Både faktor 2 og −1 mangler.' }) : null,
      ], [Object.assign(t(ocr - 1), { why: '−1 er trukket fra to gange.' }), isWhole((ocr + 1) / 2) ? Object.assign(t((ocr + 1) / 2), { why: 'Faktor 2 er brugt to gange.' }) : null, Object.assign(t(ocr + 2), { why: 'Forkert.' })]),
      solution: [`Antal trin: f_cpu / (2 · N · f) = ${hz(fcpu)} / (2 · ${N} · ${hz(f)}) = ${ocr + 1}`, `OCR0A = ${ocr + 1} − 1 = ${ocr}`],
      meta: { fcpu, N, f, ocr },
      link: { href: '#/traening/tctc', label: 'Træning: CTC → OCR' },
    };
  }

  // 14. Phase Correct vs Fast (concept)
  function t14(rng) {
    const v = rng.pick([
      ['Du skifter fra Fast PWM til Phase Correct PWM med samme prescaler, TOP og OCR. Hvad sker der med frekvensen?', 'Frekvensen halveres.', [['Frekvensen fordobles.', 'Phase Correct tæller både op og ned, så en periode tager dobbelt så lang tid.'], ['Frekvensen er den samme, men opløsningen øges.', 'TOP er den samme, så opløsningen er den samme.'], ['Duty cycle kan ikke længere blive 0 %.', 'Det har ikke med valget af mode at gøre.']]],
      ['Hvorfor kaldes Phase Correct PWM "phase correct"?', 'Timeren tæller op og ned, så pulsen ligger symmetrisk i perioden.', [['Den har dobbelt så høj frekvens som Fast PWM.', 'Den har halv frekvens.'], ['Den bruger altid ICRn som TOP.', 'Både Fast og Phase Correct kan have forskellige TOP.'], ['Den kan kun lave 50 % duty cycle.', 'Duty styres af OCR som i Fast PWM.']]],
    ]);
    return {
      prompt: v[0],
      options: mc(rng, { text: v[1] }, v[2].map(([text, why]) => ({ text, why }))),
      solution: ['Fast PWM: 0 → TOP, så forfra (savtand). Phase Correct: 0 → TOP → 0 (trekant): dobbelt så mange trin pr. periode, halv frekvens.'],
      meta: {},
      link: { href: '#/simulering/pwm', label: 'PWM-simulator' },
    };
  }

  // 15. OCR for a duty
  function t15(rng) {
    const n = rng.pick([0, 2]);
    const inv = rng.chance(0.6);
    const d = rng.pick([10, 20, 25, 30, 40, 60, 70, 75, 80, 90]);
    const ocr = Math.round(((inv ? 100 - d : d) / 100) * 255);
    const alt = Math.round(((inv ? d : 100 - d) / 100) * 255);
    const t = (v) => ({ text: `OCR${n}A = ${v};`, code: true });
    return {
      prompt: `Timer ${n} kører i Fast PWM (mode 3, TOP = 255) med *"${inv ? `Set OC${n}A on compare match, clear OC${n}A at BOTTOM` : `Clear OC${n}A on compare match, set OC${n}A at BOTTOM`}"*. Hvilken værdi giver cirka **${d} %** duty cycle?`,
      options: mc(rng, t(ocr), [
        Object.assign(t(alt), { why: inv ? 'Det er non-inverting. "Set on compare match" er inverting: duty = 1 − OCR / TOP.' : 'Det er inverting. "Clear on compare match" er non-inverting: duty = OCR / TOP.' }),
        Object.assign(t(128), { why: 'Det giver 50 %.' }),
        Object.assign(t(d), { why: 'OCR er ikke procent. Gang med TOP = 255.' }),
      ], [Object.assign(t(255 - d), { why: 'Forkert.' }), Object.assign(t(64), { why: 'Det giver 25 % non-inverting.' })]),
      solution: [inv ? `Inverting: duty = 1 − OCR / 255 → OCR = (1 − ${F.num(d / 100)}) · 255 ≈ ${ocr}` : `Non-inverting: duty = OCR / 255 → OCR = ${F.num(d / 100)} · 255 ≈ ${ocr}`],
      meta: { inv, d, ocr },
      link: { href: '#/simulering/pwm', label: 'PWM-simulator' },
    };
  }

  // 16. how does the program continue after an ISR?
  function t16(rng) {
    const a = "Programtælleren gemmes automatisk på stacken og hentes automatisk tilbage, når ISR'en slutter (RETI).";
    return {
      prompt: 'Efter en interrupt service rutine skal programmet fortsætte, hvor det blev afbrudt. Hvordan sker det?',
      options: mc(rng, { text: a }, [
        { text: "Programmøren skal PUSH'e programtælleren, når interruptet kommer, og den hentes automatisk tilbage.", why: 'PC gemmes af hardwaren, ikke af programmøren.' },
        { text: "Programmøren skal PUSH'e programtælleren ved start og POP'e den før RETI.", why: 'PC gemmes og hentes automatisk.' },
        { text: "Programtælleren gemmes automatisk, men programmøren skal POP'e den, når ISR'en slutter.", why: 'RETI henter PC automatisk.' },
      ]),
      solution: ['Interrupt: hardwaren gemmer PC på stacken (slide 403)', 'RETI: PC hentes fra stacken, og I sættes igen'],
      meta: {},
      link: { href: '#/simulering/interrupt', label: 'Interrupt-simulator' },
    };
  }

  // 17. decode EICRA/EICRB + EIMSK
  function t17(rng) {
    const n = rng.int(0, 7);
    const mode = rng.pick([1, 2, 3]); // 01 any, 10 falling, 11 rising
    const pos = (n % 4) * 2;
    const val = mode << pos;
    const reg = n < 4 ? 'EICRA' : 'EICRB';
    const otherReg = n < 4 ? 'EICRB' : 'EICRA';
    const txt = { 1: 'når signalet skifter (både lav → høj og høj → lav)', 2: 'når signalet går fra højt til lavt (faldende kant)', 3: 'når signalet går fra lavt til højt (stigende kant)' };
    const s = (k, md) => ({ text: `Det eksterne interrupt INT${k} er enabled. ISR'en kører, ${txt[md]}.` });
    const nb = n % 4 === 3 ? n - 1 : n + 1;
    const other = mode === 3 ? 2 : 3;
    return {
      prompt: 'Hvad betyder koden?',
      code: `${reg} = ${bin(val)};\n${otherReg} = 0;\nEIMSK = ${bin(1 << n)};\nsei();`,
      options: mc(rng, s(n, mode), [
        Object.assign(s(n, other), { why: `ISC${n}1:0 = ${mode.toString(2).padStart(2, '0')}: se ISC-tabellen (00 lavt niveau, 01 ændring, 10 faldende, 11 stigende).` }),
        Object.assign(s(nb, mode), { why: `EIMSK bit ${n} = INT${n}, og ISC-bittene for INT${n} ligger i ${reg} bit ${pos + 1}:${pos}.` }),
        Object.assign(s(nb, other), { why: 'Både interrupt-nummer og kant er forkert.' }),
      ]),
      solution: [`EIMSK = ${bin(1 << n)}: bit ${n} → INT${n} enabled`, `${reg} bit ${pos + 1}:${pos} = ISC${n}1:0 = ${mode.toString(2).padStart(2, '0')} → ${txt[mode]}`],
      meta: { n, mode },
      link: { href: '#/lektion/L16/noter', label: 'L16 EICRA/EIMSK' },
    };
  }

  // 18. characters per second
  function t18(rng) {
    const baud = rng.pick([2400, 4800, 9600, 19200, 38400, 57600]);
    const data = rng.pick([7, 8]);
    const par = rng.pick(['none', 'even', 'odd']);
    const stop = rng.pick([1, 2]);
    const bits = 1 + data + (par === 'none' ? 0 : 1) + stop;
    const o = (b) => ({ text: F.num(baud / b, { maxDecimals: 1 }) });
    const pn = { none: 'ingen paritet', even: 'lige paritet', odd: 'ulige paritet' }[par];
    return {
      prompt: `En UART er sat op til **${baud} baud**, **${data} databit**, **${pn}** og **${stop} stopbit**. Hvor mange tegn kan der højst sendes på 1 sekund?`,
      options: mc(rng, o(bits), [
        Object.assign(o(bits - 1), { why: 'Startbitten mangler.' }),
        Object.assign(o(data), { why: 'Kun databit er talt med.' }),
        Object.assign({ text: F.num(baud, { maxDecimals: 1 }) }, { why: 'Baud er bit pr. sekund, ikke tegn.' }),
      ], [Object.assign(o(bits + 1), { why: 'Én bit for meget.' })]),
      solution: [`Bit pr. tegn: 1 + ${data} + ${par === 'none' ? 0 : 1} + ${stop} = ${bits}`, `Tegn pr. sekund: ${baud} / ${bits} = ${F.num(baud / bits, { maxDecimals: 1 })}`],
      meta: { bits, baud },
      link: { href: '#/simulering/uart', label: 'UART-simulator' },
    };
  }

  // 19. parity error
  function t19(rng) {
    const odd = rng.chance(0.5);
    const ones = (v) => v.toString(2).split('').filter((c) => c === '1').length;
    const okParity = (d) => (odd ? (ones(d) % 2 === 0 ? 1 : 0) : ones(d) % 2);
    const used = new Set();
    const pick = () => {
      let d;
      do d = rng.int(0, 255);
      while (used.has(d));
      used.add(d);
      return d;
    };
    const t = (d, p) => ({ text: `Data = ${bin(d)} og paritetsbit = ${p}` });
    const bad = pick();
    const goods = [pick(), pick(), pick(), pick()];
    const pb = 1 - okParity(bad);
    return {
      prompt: `En UART bruger 8 databit og **${odd ? 'ulige (odd)' : 'lige (even)'} paritet**. I hvilket tilfælde er der **paritetsfejl**?`,
      options: mc(rng, t(bad, pb), goods.map((d) => Object.assign(t(d, okParity(d)), { why: `${ones(d)} ettere i data + paritet ${okParity(d)} = ${ones(d) + okParity(d)}: ${odd ? 'ulige' : 'lige'}, som det skal være.` }))),
      solution: [`${odd ? 'Ulige' : 'Lige'} paritet: antal 1-taller i data + paritetsbit skal være ${odd ? 'ulige' : 'lige'}`, `${bin(bad)} har ${ones(bad)} ettere, paritetsbit ${pb} → ${ones(bad) + pb} i alt: ${(ones(bad) + pb) % 2 ? 'ulige' : 'lige'} → fejl`],
      meta: { odd, bad, pb },
      link: { href: '#/lektion/L17-18/noter', label: 'L17-18 Paritet' },
    };
  }

  // 21. ADC resolution
  function t21(rng) {
    const n = rng.int(8, 16);
    const vref = rng.pick([5, 2.56, 3.3, 1.1]);
    const o = (b) => ({ text: F.si(vref / 2 ** b, 'V', { maxSig: 3 }) });
    return {
      prompt: `En **${n} bit** A/D-konverter måler en spænding fra 0 V til ${F.num(vref)} V (0 V giver 0, ${F.num(vref)} V giver det største resultat). Hvad er opløsningen?`,
      options: mc(rng, o(n), [
        Object.assign(o(n - 1), { why: `Det svarer til ${n - 1} bit.` }),
        Object.assign(o(n + 1), { why: `Det svarer til ${n + 1} bit.` }),
        Object.assign(o(n === 10 ? 8 : 10), { why: `Det er ${n === 10 ? 8 : 10} bit.` }),
      ], [Object.assign(o(n - 2), { why: `Det svarer til ${n - 2} bit.` })]),
      solution: [`Opløsning (1 LSB) = V_ref / 2^n = ${F.num(vref)} V / 2^${n} = ${F.num(vref)} V / ${2 ** n} = ${F.si(vref / 2 ** n, 'V')}`],
      meta: { n, vref },
      link: { href: '#/lektion/L19/noter', label: 'L19 Grundformler' },
    };
  }

  // 22. ADC value from code
  function t22(rng) {
    const refs = [[0b01, 5, 'AVCC = 5 V'], [0b10, 1.1, 'intern 1,1 V'], [0b11, 2.56, 'intern 2,56 V']];
    const [bits, vref, name] = rng.pick(refs);
    let vin;
    do vin = rng.int(1, 49) / 10;
    while (vin >= vref);
    const x = Math.round((vin * 1023) / vref);
    const t = (v) => ({ text: String(v) });
    const others = refs.filter((r) => r[1] !== vref).map((r) => Math.min(1023, Math.round((vin * 1023) / r[1])));
    return {
      prompt: `ADC'en sættes op og aflæses som herunder. Hvilken værdi får x, når der er **${F.num(vin)} V** på ADC0? Brug formlen fra forelæsningen.`,
      code: `unsigned int x;\nADMUX  = ${bin(bits << 6)};\nADCSRA = 0b10000111;\nADCSRB = 0b00000000;\nADCSRA |= 0b01000000;\nwhile ((ADCSRA & 0b01000000) != 0) {}\nx = ADCW;`,
      options: mc(rng, t(x), others.map((v) => Object.assign(t(v), { why: `REFS1:0 = ${bits.toString(2).padStart(2, '0')} er ${name}. Det tal svarer til en anden V_ref.` })).concat([Object.assign(t(1023), { why: "V_in er mindre end V_ref, så ADC'en er ikke i mætning." }), Object.assign(t(x + 1), { why: 'Afrundet forkert.' }), Object.assign(t(Math.max(0, x - 1)), { why: 'Afrundet forkert.' })])),
      solution: [`ADMUX = ${bin(bits << 6)}: REFS1:0 = ${bits.toString(2).padStart(2, '0')} → V_ref = ${name}`, `x = V_in · 1023 / V_ref = ${F.num(vin)} · 1023 / ${F.num(vref)} = ${F.num((vin * 1023) / vref)} → ${x}`],
      meta: { vin, vref, x },
      link: { href: '#/simulering/adc', label: 'ADC-simulator' },
    };
  }

  const QUESTIONS_T26 = [
    ['t-format', 'Talformater', 8, t1],
    ['t-cast', 'C: type casting', 8, t2],
    ['t-asm-c', 'Assembly → C', 10, t3],
    ['t-c-asm', 'C → assembly', 11, t4],
    ['t-pushpop', 'Stack: PUSH og POP', 10, t5],
    ['t-illegal', 'Ulovlig instruktion', 8, t6],
    ['t-led', 'Porte: én lysdiode', 10, t7],
    ['t-mask', 'AND/OR/EOR med maske', 9, t8],
    ['t-cycles', 'Assembly: cyklusser med NOP', 12, t9],
    ['t-count', 'Assembly: antal gennemløb', 10, t10],
    ['t-t0delay', 'Timer 0: delay fra kode', 12, t11],
    ['t-ctc-f', 'CTC: frekvens fra registre', 11, t12],
    ['t-ctc-ocr', 'CTC: OCR0A', 10, t13],
    ['t-phase', 'PWM: Phase Correct mod Fast', 8, t14],
    ['t-duty-ocr', 'PWM: OCR for en duty cycle', 10, t15],
    ['t-isr-pc', 'Interrupt: tilbage efter ISR', 9, t16],
    ['t-eicra', 'Eksterne interrupts: EICRA/EIMSK', 10, t17],
    ['t-uart-rate', 'UART: tegn pr. sekund', 10, t18],
    ['t-parity', 'UART: paritetsfejl', 8, t19],
    ['t-uart-poll', 'UART: polling', 10, q20],
    ['t-adc-res', 'ADC: opløsning', 11, t21],
    ['t-adc-x', 'ADC: værdi fra kode', 11, t22],
  ].map(([id, title, points, make]) => ({ id, title, points, make }));

  // =====================================================================================
  // Set 3: "Genererede spørgsmål": question types written for the app (AI-generated from the
  // notes) on topics the two exam sets do not cover. New numbers each time.
  // =====================================================================================
  const T0N = [0, 1, 8, 64, 256, 1024]; // CS code → prescaler, Timer 0/1/3/4/5 (6, 7 = external clock)
  const T2N = [0, 1, 8, 32, 64, 128, 256, 1024]; // CS code → prescaler, Timer 2
  const cs3 = (c) => c.toString(2).padStart(3, '0');
  const sig = (x) => F.num(x, { maxSig: 3 });
  const sec = (x) => F.si(x, 's', { maxSig: 3 });
  const pct1 = (x) => `${x < 0 ? '−' : '+'}${Math.abs(x).toFixed(1).replace('.', ',')} %`;

  // 1. Fast PWM frequency from the registers
  function g1(rng) {
    const fcpu = rng.pick([8e6, 16e6]);
    const c = rng.int(1, 5);
    const N = T0N[c];
    const f = fcpu / (N * 256);
    const o = (x) => ({ text: `Cirka ${sig(x)} Hz` });
    const wrongT2 = T2N[c] !== N ? Object.assign(o(fcpu / (T2N[c] * 256)), { why: `/${T2N[c]} er Timer 2's prescaler for CS = ${cs3(c)}. Timer 0 har /${N}.` }) : null;
    return {
      prompt: `Timer 0 sættes op med koden herunder. CPU-clocken er **${hz(fcpu)}**. Hvad er PWM-frekvensen på OC0A?`,
      code: `TCCR0A = 0b10000011;   // COM0A = 10, WGM01:00 = 11\nTCCR0B = 0b00000${cs3(c)};   // WGM02 = 0, CS02:00 = ${cs3(c)}`,
      options: mc(rng, o(f), [
        Object.assign(o(f / 2), { why: 'Det er Phase Correct-formlen (faktor 2). WGM = 011 er Fast PWM.' }),
        wrongT2,
        Object.assign(o(fcpu / 256), { why: 'Prescaleren er glemt.' }),
      ], [Object.assign(o(fcpu / (N * 65536)), { why: 'Timer 0 er 8 bit: TOP + 1 = 256, ikke 65536.' }), Object.assign(o(fcpu / (N * 255)), { why: 'Formlen bruger TOP + 1 = 256, ikke 255.' })]),
      solution: ['WGM02:00 = 011: Fast PWM med TOP = 0xFF = 255', `CS02:00 = ${cs3(c)} → N = ${N}`, `f = f_cpu / (N · (TOP + 1)) = ${hz(fcpu)} / (${N} · 256) = ${hz(f)}`],
      meta: { fcpu, N, f },
      link: { href: '#/lektion/L15/noter', label: 'L15 PWM' },
    };
  }

  // 2. Timer 2 has its own prescaler list
  function g2(rng) {
    const fcpu = rng.pick([8e6, 16e6]);
    const c = rng.int(3, 5);
    const N = T2N[c];
    let x = rng.int(6, 250);
    if (x === 128) x = 100; // 128 would make "x steps" and "256 − x steps" the same
    const t = ((256 - x) * N) / fcpu;
    return {
      prompt: `Timer 2 kører i **Normal mode**. CPU-clocken er **${hz(fcpu)}**. Hvor lang tid går der, fra timeren startes, til TOV2 sættes?`,
      code: `TCNT2  = ${x};\nTCCR2A = 0;\nTCCR2B = 0b00000${cs3(c)};   // CS22:20 = ${cs3(c)}`,
      options: mc(rng, { text: sec(t) }, [
        { text: sec(((256 - x) * T0N[c]) / fcpu), why: `/${T0N[c]} er Timer 0's prescaler for CS = ${cs3(c)}. Timer 2 har sin egen tabel: ${cs3(c)} = /${N}.` },
        { text: sec((x * N) / fcpu), why: `Timeren tæller fra ${x} op til 256, så antal trin er 256 − ${x}, ikke ${x}.` },
        { text: sec(((255 - x) * N) / fcpu), why: 'Overflow sker ved skiftet 255 → 0, så antal trin er 256 − TCNT2.' },
      ], [{ text: sec((256 * N) / fcpu), why: `Timeren starter fra TCNT2 = ${x}, ikke fra 0.` }, { text: sec(((256 - x) * N * 2) / fcpu), why: 'Der er ingen faktor 2 i Normal mode.' }]),
      solution: [`Timer 2: CS22:20 = ${cs3(c)} → N = ${N} (Timer 2-kolonnen i CS-tabellen)`, `Antal trin: 256 − ${x} = ${256 - x}`, `t = ${256 - x} · ${N} / ${hz(fcpu)} = ${sec(t)}`],
      meta: { fcpu, N, x, t },
      link: { href: '#/lektion/L13/noter', label: 'L13 prescaler-tabel' },
    };
  }

  // 3. smallest prescaler that fits
  function g3(rng) {
    const fcpu = 16e6;
    let timer, T, max, fit;
    do {
      timer = rng.pick([0, 1]);
      max = timer === 0 ? 256 : 65536;
      T = rng.pick(timer === 0 ? [0.2e-3, 0.5e-3, 1e-3, 2e-3, 4e-3, 5e-3, 10e-3, 15e-3] : [5e-3, 10e-3, 20e-3, 50e-3, 100e-3, 250e-3, 500e-3, 1, 2, 4]);
      fit = [1, 8, 64, 256, 1024].find((N) => (T * fcpu) / N <= max);
    } while (!fit);
    const steps = (N) => (T * fcpu) / N;
    const others = rng.shuffle([1, 8, 64, 256, 1024].filter((N) => N !== fit));
    return {
      prompt: `Timer ${timer} (${timer === 0 ? 8 : 16} bit) skal lave et delay på **${sec(T)}** med ét overflow. CPU-clocken er **16 MHz**. Hvilken prescaler er den **mindste**, der kan bruges?`,
      options: mc(rng, { text: `N = ${fit}` }, others.map((N) => ({ text: `N = ${N}`, why: N < fit ? `${sec(T)} · 16 MHz / ${N} = ${sig(steps(N))} trin: mere end ${max}, så timeren når ikke.` : `Det virker (${sig(steps(N))} trin), men /${fit} er mindre og giver finere opløsning.` }))),
      solution: [`Antal trin = t · f_cpu / N, og det skal være højst ${max}`].concat([1, 8, 64, 256, 1024].map((N) => `N = ${N}: ${sig(steps(N))} trin${N === fit ? ' ✓ første der passer' : steps(N) > max ? ' (for mange)' : ''}`)),
      meta: { timer, T, fit },
      link: { href: '#/lektion/L13/noter', label: 'L13 Sådan vælger du prescaler' },
    };
  }

  // 4. number of overflows in one second
  function g4(rng) {
    const fcpu = rng.pick([8e6, 16e6]);
    const timer = rng.pick([0, 0, 1]);
    const N = rng.pick(timer === 0 ? [8, 64, 256, 1024] : [8, 64]);
    const top1 = timer === 0 ? 256 : 65536;
    const n = fcpu / (N * top1);
    const o = (x) => ({ text: `Cirka ${sig(x)}` });
    return {
      prompt: `Timer ${timer} kører i **Normal mode** fra 0 uden at blive forindlæst. CPU-clocken er **${hz(fcpu)}**, og prescaleren er **${N}**. Hvor mange overflows kommer der pr. sekund?`,
      options: mc(rng, o(n), [
        Object.assign(o(fcpu / (N * (timer === 0 ? 65536 : 256))), { why: `Timer ${timer} er ${timer === 0 ? 8 : 16} bit, så der er ${top1} trin pr. overflow.` }),
        Object.assign(o(fcpu / top1), { why: 'Prescaleren er glemt.' }),
        Object.assign(o(((top1 * N) / fcpu) * 1000), { why: 'Det er tiden for ét overflow i ms, ikke antal pr. sekund.' }),
      ], [Object.assign(o(n / 2), { why: 'Faktor 2 hører til Phase Correct PWM, ikke Normal mode.' })]),
      solution: [`Ét overflow: ${top1} trin · ${N} / ${hz(fcpu)} = ${sec((top1 * N) / fcpu)}`, `Overflows pr. sekund: f_cpu / (N · ${top1}) = ${sig(n)}`],
      meta: { fcpu, N, top1, n },
      link: { href: '#/lektion/L13/noter', label: 'L13 overflow-frekvens' },
    };
  }

  // 5. UBRR from the baud rate (sometimes with U2X)
  function g5(rng) {
    let fcpu, baud, u2x, div, ubrr;
    do {
      fcpu = rng.pick([8e6, 16e6, 3.6864e6]);
      baud = rng.pick([2400, 4800, 9600, 19200, 38400]);
      u2x = rng.chance(0.3);
      div = u2x ? 8 : 16;
      ubrr = Math.round(fcpu / (div * baud) - 1);
    } while (ubrr < 3);
    const t = (v) => ({ text: `UBRR0 = ${v};`, code: true });
    return {
      prompt: `USART0 skal køre **${baud} baud** med **U2X0 = ${u2x ? 1 : 0}**. CPU-clocken er **${hz(fcpu)}**. Hvad skal der stå i UBRR0?`,
      options: mc(rng, t(ubrr), [
        Object.assign(t(Math.round(fcpu / (div * baud))), { why: 'Husk − 1 i formlen.' }),
        Object.assign(t(Math.round(fcpu / ((u2x ? 16 : 8) * baud) - 1)), { why: u2x ? 'Med U2X = 1 er faktoren 8, ikke 16.' : 'Faktoren 8 gælder kun med U2X = 1. Her er U2X = 0, så det er 16.' }),
        Object.assign(t(Math.round(fcpu / baud - 1)), { why: `Faktoren ${div} er glemt.` }),
      ], [Object.assign(t(ubrr + 1), { why: 'Afrundet forkert.' })]),
      solution: [`U2X = ${u2x ? 1 : 0} → UBRR = f_cpu / (${div} · baud) − 1`, `${hz(fcpu)} / (${div} · ${baud}) − 1 = ${sig(fcpu / (div * baud) - 1)} → ${ubrr}`],
      meta: { fcpu, baud, div, ubrr },
      link: { href: '#/lektion/L17-18/noter', label: 'L17-18 baud rate' },
    };
  }

  // 6. baud error
  function g6(rng) {
    let fcpu, baud, ubrr, real, err;
    do {
      fcpu = rng.pick([8e6, 16e6]);
      baud = rng.pick([9600, 14400, 19200, 38400, 57600, 115200]);
      ubrr = Math.round(fcpu / (16 * baud) - 1);
      real = fcpu / (16 * (ubrr + 1));
      err = (real / baud - 1) * 100;
    } while (ubrr < 1 || Math.abs(err) < 0.1);
    const errNo1 = (fcpu / (16 * ubrr) / baud - 1) * 100;
    return {
      prompt: `USART0 skal køre **${baud} baud** ved **${hz(fcpu)}** (U2X0 = 0). UBRR0 sættes til **${ubrr}**. Hvor stor er baud-fejlen?`,
      options: mc(rng, { text: pct1(err) }, [
        { text: pct1(-err), why: `Fortegnet er vendt: den rigtige baud er ${sig(real)}, som er ${real > baud ? 'højere' : 'lavere'} end ${baud}.` },
        { text: pct1(errNo1), why: 'Formlen er baud = f_cpu / (16 · (UBRR + 1)). + 1 er glemt.' },
        { text: pct1((fcpu / (8 * (ubrr + 1)) / baud - 1) * 100), why: 'Faktoren 8 gælder kun med U2X = 1.' },
      ], [{ text: pct1(0), why: 'UBRR er rundet af, så den rigtige baud rammer ikke præcist.' }]),
      solution: [`Rigtig baud = f_cpu / (16 · (UBRR + 1)) = ${hz(fcpu)} / (16 · ${ubrr + 1}) = ${sig(real)} baud`, `Fejl = (${sig(real)} / ${baud} − 1) · 100 % = ${pct1(err)}`],
      meta: { fcpu, baud, ubrr, err },
      link: { href: '#/lektion/L17-18/noter', label: 'L17-18 baud rate' },
    };
  }

  // 7. inverting PWM duty cycle
  function g7(rng) {
    const ocr = rng.int(20, 235);
    const inv = (255 - ocr) / 255;
    const o = (x) => ({ text: `${(x * 100).toFixed(1).replace('.', ',')} %` });
    return {
      prompt: 'Timer 0 kører Fast PWM med **inverterende** udgang på OC0A. Hvor stor er duty cycle (andelen af tiden, hvor benet er højt)?',
      code: `TCCR0A = 0b11000011;   // COM0A1:0 = 11 (inverterende), WGM01:00 = 11\nTCCR0B = 0b00000011;   // /64\nOCR0A  = ${ocr};`,
      options: mc(rng, o(inv), [
        Object.assign(o(ocr / 255), { why: 'Det er duty cycle for ikke-inverterende (COM = 10). COM = 11 vender signalet.' }),
        Object.assign(o((255 - ocr) / 256), { why: 'TOP er 255 i Fast PWM 8 bit, så formlen er (TOP − OCR) / TOP.' }),
        Object.assign(o(1 - ocr / 128), { why: 'TOP er 255, ikke 128.' }),
      ], [Object.assign(o(ocr / 256), { why: 'Ikke-inverterende og forkert TOP.' })]),
      solution: ['COM0A1:0 = 11: inverterende. Benet går lavt ved match og højt ved BOTTOM', `Duty = (TOP − OCR) / TOP = (255 − ${ocr}) / 255 = ${(inv * 100).toFixed(1).replace('.', ',')} %`],
      meta: { ocr, inv },
      link: { href: '#/lektion/L15/noter', label: 'L15 PWM' },
    };
  }

  // 8. UCSRnC for a frame like 7E2
  function g8(rng) {
    const data = rng.int(5, 8);
    const par = rng.pick(['N', 'E', 'O']);
    const stop = rng.pick([1, 2]);
    const upm = { N: 0, E: 2, O: 3 }[par];
    const ucsz = data - 5;
    const val = (upm << 4) | ((stop - 1) << 3) | (ucsz << 1);
    const name = { N: 'ingen paritet', E: 'even paritet', O: 'odd paritet' }[par];
    const t = (v) => ({ text: `UCSR0C = ${bin(v)};`, code: true });
    return {
      prompt: `USART0 skal sende rammer med **${data} databit, ${name} og ${stop} stopbit** (${data}${par}${stop}), asynkront. Hvad skal der stå i UCSR0C?`,
      options: mc(rng, t(val), [
        Object.assign(t((upm << 4) | ((stop - 1) << 3) | ucsz), { why: 'UCSZ01:00 ligger i bit 2:1, ikke bit 1:0. Bit 0 er UCPOL.' }),
        Object.assign(t((({ N: 2, E: 3, O: 2 })[par] << 4) | ((stop - 1) << 3) | (ucsz << 1)), { why: 'UPM01:00: 00 = ingen, 10 = even, 11 = odd.' }),
        Object.assign(t((upm << 4) | ((2 - stop) << 3) | (ucsz << 1)), { why: 'USBS0 (bit 3): 0 = 1 stopbit, 1 = 2 stopbit.' }),
      ], [Object.assign(t((upm << 4) | ((stop - 1) << 3) | (((data - 4) & 3) << 1)), { why: 'UCSZ: 5 databit = 00, 6 = 01, 7 = 10, 8 = 11.' })]),
      solution: ['UCSR0C: UMSEL01:00 (bit 7:6) · UPM01:00 (bit 5:4) · USBS0 (bit 3) · UCSZ01:00 (bit 2:1) · UCPOL0 (bit 0)', `Asynkron: UMSEL = 00. ${name}: UPM = ${upm.toString(2).padStart(2, '0')}. ${stop} stopbit: USBS = ${stop - 1}. ${data} databit: UCSZ = ${ucsz.toString(2).padStart(2, '0')}`, `UCSR0C = ${bin(val)}`],
      meta: { data, par, stop, val },
      link: { href: '#/lektion/L17-18/noter', label: 'L17-18 UCSRnC' },
    };
  }

  // 9. ADMUX
  const REFS = [
    [0, 'AREF (ekstern)'],
    [1, 'AVCC'],
    [2, 'intern 1,1 V'],
    [3, 'intern 2,56 V'],
  ];
  function g9(rng) {
    const [ref, rname] = rng.pick(REFS.slice(1));
    const ch = rng.int(1, 7);
    const adlar = rng.int(0, 1);
    const v = (r, a, c) => (r << 6) | (a << 5) | c;
    const t = (x) => ({ text: `ADMUX = ${bin(x)};`, code: true });
    const swapped = ((ref & 1) << 1) | (ref >> 1);
    return {
      prompt: `ADC'en skal måle på **ADC${ch}** med **${rname}** som reference, og resultatet skal være **${adlar ? 'venstrejusteret (8 bit i ADCH)' : 'højrejusteret'}**. Hvad skal der stå i ADMUX?`,
      options: mc(rng, t(v(ref, adlar, ch)), [
        Object.assign(t(v(ref, 1 - adlar, ch)), { why: `ADLAR (bit 5) skal være ${adlar}: ${adlar ? '1 = venstrejusteret' : '0 = højrejusteret'}.` }),
        Object.assign(t(v(swapped !== ref ? swapped : 0, adlar, ch)), { why: 'REFS1:0: 00 = AREF, 01 = AVCC, 10 = 1,1 V, 11 = 2,56 V.' }),
        Object.assign(t(v(ref, adlar, (1 << ch) & 0x1f)), { why: `MUX4:0 er kanalens nummer i binær (${ch} = ${ch.toString(2).padStart(5, '0')}), ikke en bitmaske.` }),
      ], [Object.assign(t(v(ref, adlar, ch) ^ 0x1), { why: `Kanal ${ch} er ${ch.toString(2).padStart(5, '0')} i MUX4:0.` })]),
      solution: ['ADMUX: REFS1:0 (bit 7:6) · ADLAR (bit 5) · MUX4:0 (bit 4:0)', `${rname}: REFS = ${ref.toString(2).padStart(2, '0')}. ADLAR = ${adlar}. ADC${ch}: MUX = ${ch.toString(2).padStart(5, '0')}`, `ADMUX = ${bin(v(ref, adlar, ch))}`],
      meta: { ref, ch, adlar },
      link: { href: '#/lektion/L19/noter', label: 'L19 ADMUX' },
    };
  }

  // 10. ADC value → voltage
  function g10(rng) {
    const [vref, rname] = rng.pick([[5, 'AVCC = 5 V'], [2.56, 'den interne 2,56 V'], [1.1, 'den interne 1,1 V']]);
    const x = rng.int(40, 1000);
    const vin = (x * vref) / 1023;
    const o = (v) => ({ text: F.si(v, 'V', { maxSig: 3 }) });
    return {
      prompt: `ADC'en bruger **${rname}** som reference og giver resultatet **${x}** (10 bit, ADLAR = 0). Hvilken spænding blev målt?`,
      options: mc(rng, o(vin), [
        Object.assign(o((x * (vref === 5 ? 2.56 : 5)) / 1023), { why: `Referencen er ${rname}.` }),
        Object.assign(o((x * vref) / 255), { why: 'Resultatet er 10 bit (0–1023), ikke 8 bit.' }),
        Object.assign(o((x / 1023) * vref * 2), { why: 'Der er ingen faktor 2.' }),
      ], [Object.assign(o((x * 1023) / vref / 1000), { why: 'Formlen er vendt forkert: V_in = x · V_ref / 1023.' }), Object.assign(o(x / 1023), { why: 'V_ref er glemt.' })]),
      solution: ['Forelæsningens formel: x = V_in · 1023 / V_ref', `Baglæns: V_in = x · V_ref / 1023 = ${x} · ${F.num(vref)} / 1023 = ${F.si(vin, 'V', { maxSig: 3 })}`],
      meta: { vref, x, vin },
      link: { href: '#/lektion/L19/noter', label: 'L19 ADC' },
    };
  }

  // 11. ADLAR = 1, read only ADCH
  function g11(rng) {
    const vin = rng.int(5, 49) / 10;
    const N = Math.round((vin * 1023) / 5);
    const h = N >> 2;
    return {
      prompt: `ADC'en har **AVCC = 5 V** som reference og **ADLAR = 1**. Indgangen er **${F.num(vin)} V**. Programmet læser kun ADCH. Hvad står der i ADCH?`,
      code: 'ADCSRA |= (1<<ADSC);\nwhile (ADCSRA & (1<<ADSC));\nuint8_t v = ADCH;',
      options: mc(rng, { text: String(h) }, [
        { text: String(N), why: `${N} er hele 10-bit resultatet. ADCH har kun plads til de 8 øverste bit.` },
        { text: String(N & 0xff), why: 'Det er de nederste 8 bit (ADCL med ADLAR = 0).' },
        { text: String(N >> 8), why: 'Det er ADCH med ADLAR = 0 (kun bit 9:8).' },
      ], [{ text: String(h + 1), why: 'Skift 2 pladser til højre: 10-bit tallet divideret med 4, rundet ned.' }]),
      solution: [`x = ${F.num(vin)} · 1023 / 5 = ${N} = ${N.toString(2).padStart(10, '0')}`, `ADLAR = 1: ADCH = bit 9:2 = ${N} >> 2 = ${h}`],
      meta: { vin, N, h },
      link: { href: '#/lektion/L19/noter', label: 'L19 Left adjust' },
    };
  }

  // 12. ADC conversion time
  function g12(rng) {
    let fcpu, div, fadc;
    do {
      fcpu = rng.pick([8e6, 16e6, 4e6]);
      div = rng.pick([32, 64, 128]);
      fadc = fcpu / div;
    } while (fadc < 50e3 || fadc > 200e3);
    const kind = rng.pick(['first', 'normal', 'k']);
    const k = rng.int(3, 10);
    const clocks = kind === 'first' ? 25 : kind === 'normal' ? 13 : 25 + 13 * (k - 1);
    const t = clocks / fadc;
    const q = kind === 'first' ? 'den **første** konvertering efter ADEN' : kind === 'normal' ? 'en **almindelig** konvertering (ikke den første)' : `**${k} konverteringer i træk**, hvor den første er den første efter ADEN`;
    const wrongClocks = kind === 'first' ? 13 : kind === 'normal' ? 25 : 13 * k;
    return {
      prompt: `CPU-clocken er **${hz(fcpu)}**, og ADC-prescaleren er **/${div}**. Hvor lang tid tager ${q}?`,
      options: mc(rng, { text: sec(t) }, [
        { text: sec(wrongClocks / fadc), why: 'Den første konvertering tager 25 ADC-clocks, de følgende 13.' },
        { text: sec(clocks / fcpu), why: `Regnet med CPU-clocken. ADC-clocken er ${hz(fcpu)} / ${div} = ${hz(fadc)}.` },
        { text: sec(((kind === 'k' ? 10 * k : 10) / fadc)), why: 'En konvertering tager ikke én clock pr. bit (10), men 13 (første: 25).' },
      ], [{ text: sec((2 * clocks) / fadc), why: 'Der er ingen faktor 2.' }, { text: sec((clocks * div) / fadc), why: 'Prescaleren er regnet med to gange.' }]),
      solution: [`f_ADC = ${hz(fcpu)} / ${div} = ${hz(fadc)}`, kind === 'k' ? `Clocks: 25 + 13 · ${k - 1} = ${clocks}` : `Clocks: ${clocks}`, `t = ${clocks} / ${hz(fadc)} = ${sec(t)}`],
      meta: { fadc, clocks, t },
      link: { href: '#/lektion/L19/noter', label: 'L19 Konverteringstid' },
    };
  }

  // 13. flags after CP / SUB
  function g13(rng) {
    const kind = rng.pick(['lt', 'eq', 'gt']);
    const a = rng.int(10, 240);
    const b = kind === 'eq' ? a : kind === 'lt' ? rng.int(a + 1, 255) : rng.int(0, a - 1);
    const op = rng.pick(['CP ', 'SUB']);
    const Z = a === b ? 1 : 0;
    const C = a < b ? 1 : 0;
    const t = (z, c) => ({ text: `Z = ${z} og C = ${c}` });
    const all = [[0, 1], [1, 1], [0, 0], [1, 0]].filter(([z, c]) => !(z === Z && c === C));
    return {
      prompt: 'Hvad er Zero-flaget (Z) og Carry-flaget (C) efter koden?',
      code: `LDI  R20,${a}\nLDI  R21,${b}\n${op}  R20,R21`,
      options: mc(rng, t(Z, C), all.map(([z, c]) => Object.assign(t(z, c), { why: `${a} − ${b}${a < b ? ` er negativt: der skal lånes, så C = 1` : a === b ? ' = 0, så Z = 1 og intet lån (C = 0)' : ` = ${a - b}: intet lån, så C = 0`}.` }))),
      solution: [`${op.trim()} regner ${a} − ${b}${op === 'CP ' ? ' uden at gemme resultatet' : ''}`, `C = 1, hvis der skal lånes (R20 < R21 unsigned): C = ${C}`, `Z = 1, hvis resultatet er 0: Z = ${Z}`],
      meta: { a, b, Z, C },
      link: { href: '#/lektion/L09/noter', label: 'L09 Flag' },
    };
  }

  // 14. signed or unsigned branch
  function g14(rng) {
    const hi = rng.int(0x81, 0xf0);
    const lo = rng.int(0x05, 0x70);
    const swap = rng.chance(0.5);
    const a = swap ? lo : hi;
    const b = swap ? hi : lo;
    const s8 = (v) => (v > 127 ? v - 256 : v);
    const sn = (v) => String(s8(v)).replace('-', '−');
    const lt = a < b ? 1 : 0;
    const slt = s8(a) < s8(b) ? 1 : 0;
    const t = (u, s) => ({ text: `BRLO ${u ? 'hopper' : 'hopper ikke'}, BRLT ${s ? 'hopper' : 'hopper ikke'}` });
    const all = [[1, 1], [1, 0], [0, 1], [0, 0]].filter(([u, s]) => !(u === lt && s === slt));
    const why = `Unsigned: ${a} ${lt ? '<' : '≥'} ${b}, så BRLO ${lt ? 'hopper' : 'hopper ikke'}. Signed: ${sn(a)} ${slt ? '<' : '≥'} ${sn(b)}, så BRLT ${slt ? 'hopper' : 'hopper ikke'}.`;
    return {
      prompt: 'Begge branches står lige efter CP (i hver sit program). Hvad gør de?',
      code: `LDI  R16,0x${a.toString(16).toUpperCase()}\nLDI  R17,0x${b.toString(16).toUpperCase()}\nCP   R16,R17\nBRLO MINDRE     ; eller BRLT MINDRE`,
      options: mc(rng, t(lt, slt), all.map(([u, s]) => Object.assign(t(u, s), { why }))),
      solution: ['BRLO (= BRCS) ser på C: unsigned sammenligning. BRLT ser på S = N ⊕ V: signed', `0x${a.toString(16).toUpperCase()} = ${a} unsigned = ${sn(a)} signed. 0x${b.toString(16).toUpperCase()} = ${b} unsigned = ${sn(b)} signed`, why],
      meta: { a, b, lt, slt },
      link: { href: '#/lektion/L09/noter', label: 'L09 signed/unsigned branches' },
    };
  }

  // 15. return address after CALL / RCALL
  function g15(rng) {
    const op = rng.pick(['CALL', 'RCALL']);
    const A = rng.int(0x40, 0x3f0) & ~1;
    const size = op === 'CALL' ? 2 : 1;
    const h = (v) => F.hex(v, 4);
    return {
      prompt: `Instruktionen **${op} SUB** ligger på ord-adresse **${h(A)}** i programhukommelsen. Hvilken returadresse lægger den på stacken?`,
      options: mc(rng, { text: h(A + size) }, [
        { text: h(A + (op === 'CALL' ? 1 : 2)), why: `${op} fylder ${size} ord${op === 'CALL' ? ' (adressen er 22 bit)' : ''}.` },
        { text: h(A), why: 'Returadressen er adressen på den NÆSTE instruktion, ellers ville RET køre CALL igen.' },
        { text: h((A + size) * 2), why: 'Det er byte-adressen. Programhukommelsen adresseres i ord (2 bytes).' },
      ]),
      solution: [`${op} fylder ${size} ord`, `Returadresse = ${h(A)} + ${size} = ${h(A + size)} (næste instruktion)`],
      meta: { op, A, ret: A + size },
      link: { href: '#/lektion/L07/noter', label: 'L07 Stacken' },
    };
  }

  // 16. SP after CALL and PUSH
  function g16(rng) {
    const p = rng.int(1, 4);
    const pops = rng.int(0, p - 1);
    const regs = rng.shuffle([16, 17, 18, 19, 20, 21]).slice(0, p);
    const sp = 0x21ff - 2 - p + pops;
    const h = (v) => F.hex(v, 4);
    const body = regs.map((r) => `      PUSH R${r}`).concat(regs.slice(p - pops).reverse().map((r) => `      POP  R${r}`));
    return {
      prompt: 'SP starter på RAMEND = 0x21FF. Hvad er SP, når programmet når linjen markeret med **◀**? (Regn med 2 bytes returadresse som på slides.)',
      code: ['      LDI  R16,HIGH(RAMEND)', '      OUT  SPH,R16', '      LDI  R16,LOW(RAMEND)', '      OUT  SPL,R16', '      CALL SUB', '      ...', 'SUB:'].concat(body, ['      NOP          ; ◀']).join('\n'),
      options: mc(rng, { text: h(sp) }, [
        { text: h(sp + 2), why: 'CALL lægger returadressen (2 bytes) på stacken og tæller også SP ned.' },
        { text: h(0x21ff - 2 - p), why: pops ? `Hver POP tæller SP én op igen (${pops} POP).` : 'Talt forkert.' },
        { text: h(0x21ff + 2 + p - pops), why: 'Stacken vokser nedad: PUSH og CALL gør SP mindre.' },
      ], [{ text: h(sp - 1), why: 'SP peger på næste ledige byte: 1 byte ned pr. PUSH, 2 pr. CALL.' }]),
      solution: ['CALL: −2. PUSH: −1. POP: +1', `0x21FF − 2 − ${p}${pops ? ` + ${pops}` : ''} = ${h(sp)}`],
      meta: { p, pops, sp },
      link: { href: '#/simulering/stak', label: 'Stack-simulator' },
    };
  }

  // 17. interrupt cycles (slide 403 sequence)
  function g17(rng) {
    const pool = [
      ['PUSH R16', 2],
      ['IN   R16,PINB', 1],
      ['INC  R17', 1],
      ['OUT  PORTC,R17', 1],
      ['LDI  R18,0x0F', 1],
      ['EOR  R16,R18', 1],
    ];
    const mid = rng.shuffle(pool.slice(1)).slice(0, rng.int(2, 4));
    const body = [pool[0]].concat(mid, [['POP  R16', 2]]);
    const k = body.reduce((s, x) => s + x[1], 0);
    const total = 4 + 3 + k + 4;
    const kAll1 = body.length;
    return {
      prompt: 'Den igangværende instruktion er færdig, og interruptet accepteres. Hvor mange clock-cyklusser går der, til hovedprogrammet fortsætter? Brug sekvensen fra slide 403 (PC på stacken: 4, hop til vektoren: 3, RETI: 4).',
      code: ['ISR:  ' + body[0][0]].concat(body.slice(1).map((x) => '      ' + x[0]), ['      RETI']).join('\n'),
      options: mc(rng, { text: String(total) }, [
        { text: String(4 + 3 + k), why: 'RETI tager også 4 cyklusser.' },
        { text: String(4 + 3 + kAll1 + 4), why: 'PUSH og POP tager 2 cyklusser hver.' },
        { text: String(k + 4), why: 'Det tager 4 + 3 cyklusser at gemme PC og hoppe til vektoren.' },
      ], [{ text: String(total + 1), why: 'Tæl efter: 4 + 3 + ISR-kroppen + 4.' }]),
      solution: [`ISR-kroppen: ${body.map((x) => `${x[0].split(' ')[0]} ${x[1]}`).join(' + ')} = ${k} cyklusser`, `I alt: 4 (PC på stacken) + 3 (hop) + ${k} + 4 (RETI) = ${total}`],
      meta: { k, total },
      link: { href: '#/lektion/L16/noter', label: 'L16 Sekvensen' },
    };
  }

  // 18. EICRB (INT4–INT7)
  function g18(rng) {
    const n = rng.int(4, 7);
    const [code, name] = rng.pick([[1, 'enhver ændring'], [2, 'faldende kant'], [3, 'stigende kant']]);
    const pos = 2 * (n - 4);
    const t = (v) => ({ text: `EICRB = ${bin(v)};`, code: true });
    const other = code === 2 ? 3 : 2;
    return {
      prompt: `**INT${n}** skal give interrupt ved **${name}**. Hvad skal der stå i EICRB?`,
      options: mc(rng, t(code << pos), [
        Object.assign(t(other << pos), { why: 'ISCn1:0: 00 = lavt niveau, 01 = enhver ændring, 10 = faldende, 11 = stigende.' }),
        Object.assign(t(code << (n - 4)), { why: `Hvert interrupt har 2 bit. INT${n} bruger bit ${pos + 1}:${pos} i EICRB.` }),
        Object.assign(t((code << (pos + 2)) & 0xff || code << ((pos + 6) % 8)), { why: `INT4 = bit 1:0, INT5 = 3:2, INT6 = 5:4, INT7 = 7:6. INT${n} er bit ${pos + 1}:${pos}.` }),
      ], [Object.assign(t(((code & 1) << 1 | (code >> 1)) << pos), { why: 'ISCn1 er den høje bit, ISCn0 den lave.' }), Object.assign(t(1 << n), { why: 'Det er INT-bitten i EIMSK, ikke ISC-bittene i EICRB.' })]),
      solution: [`INT${n} ligger i EICRB, bit ${pos + 1}:${pos} (ISC${n}1:ISC${n}0)`, `${name}: ISC${n}1:0 = ${code.toString(2).padStart(2, '0')}`, `EICRB = ${bin(code << pos)}`],
      meta: { n, code, val: code << pos },
      link: { href: '#/lektion/L16/noter', label: 'L16 EICRA og EICRB' },
    };
  }

  // 19. TIMSK bit and ISR name
  function g19(rng) {
    const n = rng.int(0, 5);
    const ev = rng.pick(['OVF', 'COMPA', 'COMPB']);
    const bit = { OVF: `TOIE${n}`, COMPA: `OCIE${n}A`, COMPB: `OCIE${n}B` };
    const name = { OVF: 'overflow', COMPA: 'compare match A', COMPB: 'compare match B' }[ev];
    const t = (reg, b, vec) => ({ text: `${reg} |= (1<<${b});  ISR(TIMER${n}_${vec}_vect)`, code: true });
    const otherEv = ev === 'OVF' ? 'COMPA' : 'OVF';
    return {
      prompt: `Timer ${n} skal give interrupt ved **${name}** (sei() er kaldt). Hvilken linje enabler det lokalt, og hvad hedder ISR'en?`,
      options: mc(rng, t(`TIMSK${n}`, bit[ev], ev), [
        Object.assign(t(`TIMSK${n}`, bit[ev], otherEv), { why: `${otherEv === 'OVF' ? 'OVF er overflow' : 'COMPA er compare match A'}. ISR-navnet skal passe til hændelsen.` }),
        Object.assign(t(`TIFR${n}`, bit[ev], ev), { why: 'TIFR er flagene. Enable-bittene ligger i TIMSK.' }),
        Object.assign(t(`TIMSK${n}`, bit[otherEv], ev), { why: `${bit[otherEv]} enabler ${otherEv === 'OVF' ? 'overflow' : 'compare match A'}, ikke ${name}.` }),
      ]),
      solution: [`Lokal enable: ${bit[ev]} i TIMSK${n}`, `ISR-navn: TIMER${n}_${ev}_vect`, 'Global enable: sei()'],
      meta: { n, ev },
      link: { href: '#/lektion/L16/noter', label: 'L16 Timer-interrupts' },
    };
  }

  // 20. volatile
  function g20(rng) {
    const v = rng.pick(['count', 'flag', 'ticks', 'ready']);
    const isFlag = v === 'flag' || v === 'ready';
    return {
      prompt: `Programmet bliver hængende i while-løkken, selv om ISR'en kører. Hvad er fejlen?`,
      code: `${isFlag ? 'uint8_t' : 'uint16_t'} ${v} = 0;\n\nISR(INT0_vect) { ${isFlag ? `${v} = 1;` : `${v}++;`} }\n\nint main(void) {\n    // ... opsætning og sei()\n    while (${isFlag ? `${v} == 0` : `${v} < 10`}) { }\n    PORTB = 0xFF;\n}`,
      options: mc(rng, { text: `${v} skal erklæres volatile, så main læser den fra RAM hver gang.` }, [
        { text: `${v} skal erklæres const.`, why: 'const betyder, at værdien ikke må ændres. ISR\'en skal netop ændre den.' },
        { text: `${v} skal erklæres static inde i main.`, why: 'Så kan ISR\'en ikke se variablen. Problemet er, at compileren antager, at den ikke ændrer sig.' },
        { text: 'Der skal stå cli() før while-løkken.', why: 'cli() slår alle interrupts fra, så ISR\'en kører slet ikke.' },
      ], [{ text: `${v} skal være en lokal variabel i main.`, why: 'ISR\'en skal kunne nå den, så den skal være global.' }]),
      solution: ['Compileren ser, at main aldrig selv ændrer variablen, og kan derfor læse den én gang og gemme den i et register', 'volatile tvinger den til at læse variablen fra RAM hver gang', `Rettelse: volatile ${isFlag ? 'uint8_t' : 'uint16_t'} ${v} = 0;`],
      meta: { v },
      link: { href: '#/lektion/L16/noter', label: 'L16 Fælder' },
    };
  }

  // 21. bit expressions in C
  function g21(rng) {
    let x = rng.int(1, 254);
    const a = rng.int(1, 6);
    const kind = rng.pick(['clr', 'test', 'not', 'shift']);
    const W = (v, why) => ({ text: bin(v & 0xff), why });
    let expr, val, how, wrongs;
    if (kind === 'clr') {
      x |= 1 << a; // the bit is set, so clearing it changes something
      expr = `x & ~(1<<${a})`;
      val = x & ~(1 << a);
      how = `~(1<<${a}) = ${bin(~(1 << a))}, AND nulstiller bit ${a}`;
      wrongs = [W(x | (1 << a), 'Det er OR med bitten: den sætter bitten.'), W(x ^ (1 << a), 'Det er EOR med bitten: den vender bitten.'), W(x & (1 << a), 'Uden ~ beholder AND kun bit ' + a + '.'), W(~x & ~(1 << a), '~ gælder kun (1<<' + a + '), ikke x.')];
    } else if (kind === 'test') {
      expr = `(x >> ${a}) & 1`;
      val = (x >> a) & 1;
      how = `x >> ${a} = ${bin(x >> a)}, & 1 giver bit ${a} af x`;
      wrongs = [W(x >> a, '& 1 er glemt: uden den kommer de højere bit med.'), W(x & (1 << a), 'Det er bitten på sin plads. >> flytter den ned til bit 0.'), W(x & 1, 'Det er bit 0 af x, ikke bit ' + a + '.'), W(1 - val, `Bit ${a} i x er ${val}.`), W((x >> (a + 1)) & 1, `Det er bit ${a + 1}.`), W(1 << a, 'Det er masken (1<<' + a + '), ikke resultatet.'), W(x, 'Udtrykket giver kun én bit (0 eller 1).')];
    } else if (kind === 'not') {
      expr = '~x';
      val = ~x;
      how = 'Alle 8 bit vendes';
      wrongs = [W(-x, '−x er 2-komplement (vend og læg 1 til). ~x vender kun.'), W(x, '~ ændrer x.'), W(~x & 0x7f, '~ vender alle 8 bit, også bit 7.'), W(x ^ 0x0f, '~ vender alle 8 bit, ikke kun de nederste 4.')];
    } else {
      expr = `(x << ${a}) | (1<<0)`;
      val = (x << a) | 1;
      how = `x << ${a} = ${bin((x << a) & 0xff)} (bit ud over bit 7 forsvinder), | 1 sætter bit 0`;
      wrongs = [W(x << a, '| (1<<0) er glemt: bit 0 skal sættes.'), W((x >> a) | 1, '<< skifter til venstre, ikke højre.'), W(x | 1, 'Skiftet er glemt.'), W((x << (a - 1)) | 1, `Skiftet ${a - 1} pladser i stedet for ${a}.`), W((x << (a + 1)) | 1, `Skiftet ${a + 1} pladser i stedet for ${a}.`)];
    }
    val &= 0xff;
    wrongs.push(W(val ^ 0x80, 'Tjek bit 7.'), W(val ^ 0x02, 'Tjek bit 1.'));
    const t = (v) => ({ text: bin(v) });
    return {
      prompt: `Hvad er y efter koden? (y og x er \`uint8_t\`.)`,
      code: `uint8_t x = ${bin(x)};\nuint8_t y = ${expr};`,
      options: mc(rng, t(val), wrongs),
      solution: [`x = ${bin(x)}`, how, `y = ${bin(val)}`],
      meta: { x, a, kind, val },
      link: { href: '#/lektion/L10/noter', label: 'L10 Bitoperationer' },
    };
  }

  // 22. inputs with pull-up
  function g22(rng) {
    let ddr, port;
    do {
      ddr = rng.int(1, 254);
      port = rng.int(1, 254);
    } while ((~ddr & port & 0xff) === 0 || (ddr & port) === 0);
    const want = ~ddr & port & 0xff;
    const t = (v) => ({ text: bin(v) });
    return {
      prompt: 'Hvilke ben på port B er **indgange med intern pull-up**? (1 = ja, bit 7 til venstre.)',
      code: `DDRB  = ${bin(ddr)};\nPORTB = ${bin(port)};`,
      options: mc(rng, t(want), [
        Object.assign(t(ddr & port), { why: 'Det er udgangene, der er sat høje. Indgang = DDR-bit 0.' }),
        Object.assign(t(~ddr & 0xff), { why: 'Det er alle indgange. Pull-up kræver også PORT-bit = 1.' }),
        Object.assign(t(port), { why: 'PORT = 1 er kun pull-up, når DDR-bitten er 0 (indgang).' }),
      ], [Object.assign(t(~port & 0xff), { why: 'Indgang = DDR 0, pull-up = PORT 1.' }), Object.assign(t(~ddr & ~port & 0xff), { why: 'Det er indgange UDEN pull-up.' })]),
      solution: ['Indgang: DDR-bit = 0. Pull-up: PORT-bit = 1 på en indgang', `~DDRB & PORTB = ${bin(~ddr & 0xff)} & ${bin(port)} = ${bin(want)}`],
      meta: { ddr, port, want },
      link: { href: '#/lektion/L08/noter', label: 'L08 Porte' },
    };
  }

  const QUESTIONS_GEN = [
    ['g-fastpwm', 'PWM: Fast PWM-frekvens fra registre', 10, g1],
    ['g-timer2', 'Timer 2: egen prescaler-tabel', 10, g2],
    ['g-presc', 'Timer: mindste prescaler der passer', 11, g3],
    ['g-ovf', 'Timer: overflows pr. sekund', 10, g4],
    ['g-ubrr', 'UART: UBRR ud fra baud', 10, g5],
    ['g-bauderr', 'UART: baud-fejl', 10, g6],
    ['g-invpwm', 'PWM: inverterende duty cycle', 10, g7],
    ['g-frame', 'UART: UCSRnC for en ramme', 10, g8],
    ['g-admux', 'ADC: ADMUX', 10, g9],
    ['g-adcback', 'ADC: fra værdi til spænding', 10, g10],
    ['g-adlar', 'ADC: ADLAR og ADCH', 10, g11],
    ['g-adctime', 'ADC: konverteringstid', 10, g12],
    ['g-cpflags', 'Flag efter CP/SUB', 9, g13],
    ['g-branch', 'Signed eller unsigned branch', 10, g14],
    ['g-retaddr', 'Returadresse efter CALL/RCALL', 9, g15],
    ['g-sp', 'Stack: SP efter CALL og PUSH', 10, g16],
    ['g-latency', 'Interrupt: cyklusser', 9, g17],
    ['g-eicrb', 'Eksterne interrupts: EICRB', 10, g18],
    ['g-timsk', 'Timer-interrupts: TIMSK og ISR-navn', 9, g19],
    ['g-volatile', 'C: volatile', 8, g20],
    ['g-bitexpr', 'C: bit-udtryk', 9, g21],
    ['g-pullup', 'Porte: pull-up', 10, g22],
  ].map(([id, title, points, make]) => ({ id, title, points, make }));

  // =====================================================================================
  // Set 4: "Genererede spørgsmål 2": 22 more question types (AI-generated from the notes) on
  // topics the other sets do not cover. New numbers each time.
  // =====================================================================================
  const hx2 = (v) => '0x' + (v & 0xff).toString(16).toUpperCase().padStart(2, '0');
  const hx4 = (v) => '0x' + (v & 0xffff).toString(16).toUpperCase().padStart(4, '0');
  const sgn8 = (v) => (v & 0x80 ? v - 256 : v);
  const neg = (x) => (x < 0 ? F.MINUS + Math.abs(x) : String(x));
  const nib = (v) => { const s = (v & 0xff).toString(2).padStart(8, '0'); return s.slice(0, 4) + ' ' + s.slice(4); };
  const pick1 = (rng, variants) => {
    const v = rng.pick(variants);
    const opts = mc(rng, { text: v.ok }, v.wrong.map(([text, why]) => ({ text, why })));
    return { v, opts };
  };

  // 1. hex, binary and decimal
  function h1(rng) {
    const FMT = { bin: [bin, 'binært'], hex: [hx2, 'i hex'], dec: [(v) => String(v), 'decimalt'] };
    let v;
    do v = rng.int(17, 254); while (v % 17 === 0);
    const [from, to] = rng.shuffle(['bin', 'hex', 'dec']).slice(0, 2);
    const f = FMT[to][0];
    const top = 7 - Math.clz32(v) + 24;
    const hi = v >> 4, lo = v & 15;
    const wrongs = [{ text: f(((v << 4) | (v >> 4)) & 0xff), why: 'De to nibbles er byttet om. Den høje nibble (bit 7–4) er det første hex-ciffer.' }, { text: f(v ^ (1 << top)), why: `Bit ${top} (værdi ${1 << top}) er regnet forkert.` }];
    if (from === 'hex' && to === 'dec' && hi < 10 && lo < 10) wrongs.unshift({ text: String(hi * 10 + lo), why: `Hex-cifrene er læst som decimal. ${hx2(v)} = ${hi} · 16 + ${lo} = ${v}.` });
    const powers = [7, 6, 5, 4, 3, 2, 1, 0].filter((k) => v & (1 << k)).map((k) => 1 << k);
    return {
      prompt: `Hvilket tal er det samme som **${FMT[from][0](v)}**? Svarene er skrevet ${FMT[to][1]}.`,
      options: mc(rng, { text: f(v) }, wrongs, [{ text: f(v ^ 0x10), why: 'Bit 4 (værdi 16) er regnet forkert.' }, { text: f(v ^ 0x01), why: 'Bit 0 (værdi 1) er regnet forkert.' }]),
      solution: [`Hex: hver gruppe på 4 bit er ét ciffer: ${nib(v)} → ${hx2(v).slice(2)}`, `Decimal: ${powers.join(' + ')} = ${v}`, `${bin(v)} = ${hx2(v)} = ${v}`],
      meta: { v, from, to },
      link: { href: '#/lektion/L02/noter', label: 'L02 Talsystemer' },
    };
  }

  // 2. 16-bit addition with ADD and ADC
  function h2(rng) {
    if (rng.chance(0.5)) {
      const t = (s, why) => ({ text: s, code: true, why });
      return {
        prompt: 'Det 16-bit tal i **R23:R22** skal lægges til **R21:R20** (høj byte i R21 og R23). Hvilken kode er korrekt?',
        options: mc(rng, t('ADD R20,R22\nADC R21,R23'), [
          t('ADD R20,R22\nADD R21,R23', 'Menten fra den lave byte skal med ind i den høje byte. Derfor ADC på den høje byte.'),
          t('ADC R20,R22\nADD R21,R23', 'Byttet om. Den lave byte tages med ADD (der må ikke komme en gammel mente med), den høje med ADC.'),
          t('ADD R21,R23\nADC R20,R22', 'Den lave byte skal lægges sammen først, så menten er klar til den høje byte.'),
        ]),
        solution: ['ADD R20,R22: lav byte. Giver C = 1, hvis resultatet ikke kan være i 8 bit', 'ADC R21,R23: høj byte + C fra den lave byte'],
        meta: { kind: 'code' },
        link: { href: '#/lektion/L09/noter/4', label: 'L09 16 bit addition' },
      };
    }
    let a, b;
    do { a = rng.int(0x0100, 0xfeff); b = rng.int(0x0100, 0xfeff); } while ((a & 0xff) + (b & 0xff) < 256 || (a & 0xff) === 0 || (b & 0xff) === 0);
    const sum = (a + b) & 0xffff;
    const noCarry = (((a >> 8) + (b >> 8)) & 0xff) * 256 + ((a + b) & 0xff);
    return {
      prompt: `Før koden er **R21:R20 = ${hx4(a)}** og **R23:R22 = ${hx4(b)}** (høj byte i R21 og R23). Hvad står der i R21:R20 bagefter?`,
      code: 'ADD R20,R22\nADC R21,R23',
      options: mc(rng, { text: hx4(sum) }, [
        { text: hx4(noCarry), why: `ADC lægger menten fra den lave byte til: ${hx2(a)} + ${hx2(b)} giver mente, så den høje byte bliver 1 større.` },
        a + b > 0xffff
          ? { text: '0x' + (a + b).toString(16).toUpperCase(), why: 'R21:R20 er kun 16 bit. Menten ud af den høje byte ender i C, ikke i registrene.' }
          : { text: hx4((a & 0xff00) | ((a + b) & 0xff)), why: `ADC R21,R23 ændrer også R21: den høje byte bliver ${hx2(a >> 8)} + ${hx2(b >> 8)} + C.` },
        { text: hx4(((b & 0xff00) | ((a + b) & 0xff)) & 0xffff), why: 'R21 får summen af de to høje bytes (plus mente), ikke kun R23.' },
      ], [{ text: hx4((sum + 0x100) & 0xffff), why: 'Menten er lagt til to gange.' }, { text: hx4((sum - 0x200) & 0xffff), why: 'Den høje byte er regnet forkert.' }]),
      solution: [`Lav byte: ${hx2(a)} + ${hx2(b)} = ${hx4((a & 0xff) + (b & 0xff))} → R20 = ${hx2(a + b)}, C = 1`, `Høj byte: ${hx2(a >> 8)} + ${hx2(b >> 8)} + 1 = ${hx2(((a >> 8) + (b >> 8) + 1) & 0xff)}${(a >> 8) + (b >> 8) + 1 > 255 ? ' (C = 1 ud af den høje byte)' : ''}`, `R21:R20 = ${hx4(sum)}`],
      meta: { kind: 'value', a, b },
      link: { href: '#/lektion/L09/noter/4', label: 'L09 16 bit addition' },
    };
  }

  // 3. V and C after ADD
  function h3(rng) {
    const want = rng.pick([[0, 0], [0, 1], [1, 0], [1, 1]]);
    let a, b, r, V, C;
    do {
      a = rng.int(1, 255);
      b = rng.int(1, 255);
      r = (a + b) & 0xff;
      C = a + b > 255 ? 1 : 0;
      V = (a ^ r) & (b ^ r) & 0x80 ? 1 : 0;
    } while (V !== want[0] || C !== want[1] || r === 0);
    const sa = sgn8(a), sb = sgn8(b);
    const txt = (v, c) => `V = ${v} og C = ${c}`;
    const why = (v, c) => [
      c !== C ? `C = ${C}: ${a} + ${b} = ${a + b}, ${C ? 'mere end 255, så der kommer mente ud' : 'højst 255, så ingen mente'}.` : '',
      v !== V ? `V = ${V}: som signed er det ${neg(sa)} + ${neg(sb)} = ${neg(sa + sb)}, ${V ? 'uden for' : 'inden for'} −128…127.` : '',
    ].filter(Boolean).join(' ');
    const combos = [[0, 0], [0, 1], [1, 0], [1, 1]].filter(([v, c]) => v !== V || c !== C);
    return {
      prompt: 'Hvad bliver **V-flaget** (overflow for signed) og **C-flaget** (carry) efter koden?',
      code: `LDI R16,${a}\nLDI R17,${b}\nADD R16,R17`,
      options: mc(rng, { text: txt(V, C) }, combos.map(([v, c]) => ({ text: txt(v, c), why: why(v, c) }))),
      solution: [`Unsigned: ${a} + ${b} = ${a + b} → R16 = ${r}, C = ${C}`, `Signed: ${a} = ${bin(a)} læses som ${neg(sa)}, og ${b} = ${bin(b)} som ${neg(sb)}`, `${neg(sa)} + ${neg(sb)} = ${neg(sa + sb)} → V = ${V}`, 'C er overflow for unsigned, V er overflow for signed'],
      meta: { a, b, V, C },
      link: { href: '#/lektion/L09/noter/3', label: 'L09 Overflow' },
    };
  }

  // 4. shift and rotate
  const SHIFTS = {
    LSL: [(x) => (x << 1) & 0xff, 'skifter til venstre med 0 ind i bit 0'],
    LSR: [(x) => x >> 1, 'skifter til højre med 0 ind i bit 7'],
    ASR: [(x) => (x >> 1) | (x & 0x80), 'skifter til højre og beholder bit 7 (fortegnet)'],
    ROL: [(x, c) => ((x << 1) | c) & 0xff, 'roterer til venstre gennem carry: C kommer ind i bit 0'],
    ROR: [(x, c) => (x >> 1) | (c << 7), 'roterer til højre gennem carry: C kommer ind i bit 7'],
    SWAP: [(x) => ((x << 4) | (x >> 4)) & 0xff, 'bytter de to nibbles'],
  };
  function h4(rng) {
    const op = rng.pick(Object.keys(SHIFTS));
    let x;
    do x = rng.int(1, 254); while (x % 17 === 0);
    const c = rng.int(0, 1);
    const res = (o) => SHIFTS[o][0](x, c);
    return {
      prompt: `Før instruktionen er **R16 = ${bin(x)}** og **C = ${c}**. Hvad står der i R16 bagefter?`,
      code: `${op} R16`,
      options: mc(rng, { text: bin(res(op)) }, rng.shuffle(Object.keys(SHIFTS).filter((o) => o !== op)).map((o) => ({ text: bin(res(o)), why: `Det er ${o}, som ${SHIFTS[o][1]}. ${op} ${SHIFTS[op][1]}.` })), [{ text: bin(x), why: `${op} ændrer R16.` }]),
      solution: [`${op} ${SHIFTS[op][1]}`, `${bin(x)} → ${bin(res(op))}`],
      meta: { op, x, c },
      link: { href: '#/lektion/L09/noter/6', label: 'L09 Skift og rotation' },
    };
  }

  // 5. a byte read as int8_t
  function h5(rng) {
    let b;
    do b = rng.int(129, 254); while (b === 192);
    const v = b - 256;
    return {
      prompt: `En byte indeholder **${rng.chance(0.5) ? bin(b) : hx2(b)}**. Hvilken værdi har den, når den læses som **int8_t** (signed, 2-komplement)?`,
      options: mc(rng, { text: neg(v) }, [
        { text: String(b), why: 'Det er værdien som unsigned (uint8_t). Som signed betyder MSB = 1, at tallet er negativt.' },
        { text: neg(-(b & 0x7f)), why: 'Det er signed magnitude (MSB som fortegn). AVR og C bruger 2-komplement.' },
        { text: neg(-(255 - b)), why: 'Det er 1-komplement: der er inverteret, men glemt at lægge 1 til.' },
      ]),
      solution: [`${bin(b)}: MSB = 1, så tallet er negativt`, `2-komplement: ${b} − 256 = ${neg(v)}`, `Eller: inverter og læg 1 til: ${bin(~b)} + 1 = ${256 - b}, altså ${neg(v)}`],
      meta: { b, v },
      link: { href: '#/lektion/L09/noter/2', label: 'L09 Fortegnskodninger' },
    };
  }

  // 6. intermediate result in a too small type
  function h6(rng) {
    let x, y, k, full;
    do {
      x = rng.int(1, 60) * 500;
      k = rng.pick([3, 4, 5, 10, 20, 100]);
      y = rng.int(20, 600) * 100;
      full = k * y;
    } while (full <= 65535 || full > 2e6);
    const wrap = full % 65536;
    const code = `unsigned long z, x = ${x};\nunsigned int  y = ${y};\nz = x + (${k} * y);`;
    if (rng.chance(0.35)) {
      const t = (s, why) => ({ text: s, code: true, why });
      return {
        prompt: `Koden herunder giver et forkert resultat på en ATmega2560. Hvilken rettelse giver det rigtige z = ${x + full}?`,
        code,
        options: mc(rng, t(`z = x + (${k} * (unsigned long)y);`), [
          t(`z = x + (unsigned long)(${k} * y);`, 'Castet står efter gangen. Gangen er allerede regnet i 16 bit, så tabet er sket.'),
          t(`z = (unsigned long)(x + ${k} * y);`, `${k} * y regnes stadig i 16 bit, før der lægges til og castes.`),
          t(`z = (unsigned int)x + ${k} * y;`, 'Det gør det værre: nu regnes det hele i 16 bit.'),
        ]),
        solution: [`${k} * y regnes i y's type (unsigned int = 16 bit på AVR): ${full} passer ikke`, 'Cast y til unsigned long FØR gangen, så gangen regnes i 32 bit', `z = ${x} + ${full} = ${x + full}`],
        meta: { kind: 'fix', x, y, k },
        link: { href: '#/lektion/L10/noter/3', label: 'L10 Mellemresultater' },
      };
    }
    return {
      prompt: 'Hvad bliver **z** efter koden på en ATmega2560 (int er 16 bit)?',
      code,
      options: mc(rng, { text: `z = ${x + wrap}` }, [
        { text: `z = ${x + full}`, why: `${k} * y regnes i y's type (16 bit), før det lægges til x. ${full} passer ikke i 16 bit.` },
        { text: `z = ${(x + full) % 65536}`, why: 'Kun gangen regnes i 16 bit. Bagefter regnes summen som unsigned long (x er unsigned long), så den kan godt blive over 65535.' },
        { text: `z = ${wrap}`, why: 'x skal også lægges til.' },
      ], [{ text: `z = ${x + (full % 256)}`, why: 'unsigned int er 16 bit på AVR, ikke 8 bit.' }, { text: `z = ${x + (full % 32768)}`, why: 'unsigned int går fra 0 til 65535, så der regnes mod 65536, ikke 32768.' }, { text: `z = ${k * (x + y)}`, why: 'Parentesen betyder, at kun y ganges med ' + k + '.' }]),
      solution: [`${k} * y = ${full} regnes i 16 bit: ${full} mod 65536 = ${wrap}`, `z = ${x} + ${wrap} = ${x + wrap}`, `Rettelse: z = x + (${k} * (unsigned long)y); giver ${x + full}`],
      meta: { kind: 'value', x, y, k },
      link: { href: '#/lektion/L10/noter/3', label: 'L10 Mellemresultater' },
    };
  }

  // 7. big type to small type
  function h7(rng) {
    let x;
    do x = rng.int(300, 65000); while ((x & 0xff) === x >> 8 || (x & 0xff) === 255);
    const lo = x & 0xff;
    return {
      prompt: 'Hvad står der i **y** efter koden?',
      code: `unsigned int  x = ${x};   // = ${hx4(x)}\nunsigned char y;\ny = x;`,
      options: mc(rng, { text: `y = ${lo}` }, [
        { text: `y = ${x >> 8}`, why: `${x >> 8} er den høje byte. Ved stor → lille mistes de mest betydende bits, så den lave byte bliver tilbage.` },
        { text: 'y = 255', why: 'C mætter ikke ved 255. De øverste 8 bit skæres bare væk.' },
        { text: 'Compileren giver en fejl', why: 'C konverterer uden fejl (højst en advarsel), og de øverste bits mistes.' },
      ]),
      solution: [`x = ${x} = ${hx4(x)}`, `y er 8 bit: kun den lave byte ${hx2(lo)} bliver tilbage`, `y = ${lo}`],
      meta: { x, lo },
      link: { href: '#/lektion/L10/noter/2', label: 'L10 Konvertering' },
    };
  }

  // 8. OUT or STS (standard or extended I/O)
  const PORT_IO = { A: 0x02, B: 0x05, C: 0x08, D: 0x0b, E: 0x0e, F: 0x11, G: 0x14 };
  const PORT_EXT = { H: 0x102, J: 0x105, K: 0x108, L: 0x10b };
  function h8(rng) {
    const ext = rng.chance(0.5);
    const p = rng.pick(Object.keys(ext ? PORT_EXT : PORT_IO));
    const reg = `PORT${p}`;
    const t = (s, why) => ({ text: s, code: true, why });
    const io = PORT_IO[p];
    return {
      prompt: `I assembly (med m2560def.inc) skal indholdet af R16 skrives til **${reg}**. Hvilken instruktion er korrekt?`,
      options: ext
        ? mc(rng, t(`STS ${reg},R16`), [
            t(`OUT ${reg},R16`, `${reg} ligger i udvidet I/O (data-adresse ${hx4(PORT_EXT[p])}). OUT kan kun nå I/O-adresse 0x00–0x3F, så her skal bruges STS.`),
            t(`LDS R16,${reg}`, 'LDS læser fra adressen ind i R16. Den skriver ikke.'),
            t(`STS R16,${reg}`, 'Rækkefølgen er STS adresse,register.'),
          ])
        : mc(rng, t(`OUT ${reg},R16`), [
            t(`STS ${reg},R16`, `I m2560def.inc er ${reg} I/O-adressen ${hx2(io)}. STS bruger data-adresser, så det skriver til register R${io}, ikke til porten. (STS ${reg}+0x20,R16 ville virke.)`),
            t(`IN R16,${reg}`, `IN læser ${reg} ind i R16. Den skriver ikke.`),
            t(`OUT R16,${reg}`, 'Rækkefølgen er OUT port,register.'),
          ]),
      solution: ext
        ? [`${reg} har data-adresse ${hx4(PORT_EXT[p])}: over 0x5F, så den har ingen I/O-adresse`, 'Derfor kun LDS/STS (2 cyklusser)', `STS ${reg},R16`]
        : [`${reg} har I/O-adresse ${hx2(io)} (data-adresse ${hx4(io + 0x20)})`, 'IN/OUT virker på I/O-adresse 0x00–0x3F (1 cyklus)', `OUT ${reg},R16`],
      meta: { reg, ext },
      link: { href: '#/lektion/L08/noter/3', label: 'L08 IN/OUT og LDS/STS' },
    };
  }

  // 9. SBI/CBI only reach I/O addresses 0x00–0x1F
  const IO_BASE = { A: 0x00, B: 0x03, C: 0x06, D: 0x09, E: 0x0c, F: 0x0f, G: 0x12 };
  function h9(rng) {
    const ins = rng.pick(['SBI', 'CBI']);
    const p = rng.pick(Object.keys(IO_BASE));
    const kind = rng.pick(['PORT', 'DDR']);
    const okReg = kind + p;
    const okIo = IO_BASE[p] + (kind === 'PORT' ? 2 : 1);
    const [hiReg, hiIo] = rng.pick([['TCCR0B', 0x25], ['TCNT0', 0x26], ['OCR0A', 0x27]]);
    const e = rng.pick(Object.keys(PORT_EXT));
    const b = () => rng.int(0, 7);
    const t = (s, why) => ({ text: s, code: true, why });
    return {
      prompt: 'Hvilken af instruktionerne er **lovlig** på en ATmega2560?',
      options: mc(rng, t(`${ins} ${okReg},${b()}`), [
        t(`${ins} ${hiReg},${b()}`, `${hiReg} har I/O-adresse ${hx2(hiIo)}. IN/OUT kan nå den, men SBI/CBI virker kun på I/O-adresse 0x00–0x1F.`),
        t(`${ins} PORT${e},${b()}`, `PORT${e} ligger i udvidet I/O og har ingen I/O-adresse. Der skal læses med LDS, ændres og skrives med STS.`),
        t(`${ins} R16,${b()}`, 'SBI/CBI virker på I/O-registre, ikke på R0–R31. Til et register bruges ORI/ANDI (eller SBR/CBR).'),
      ]),
      solution: ['SBI/CBI (og SBIC/SBIS) virker kun på I/O-adresse 0x00–0x1F', `${okReg} har I/O-adresse ${hx2(okIo)}: OK`, `${hiReg} har ${hx2(hiIo)} (for høj), PORT${e} har ingen I/O-adresse, og R16 er et arbejdsregister`],
      meta: { okReg },
      link: { href: '#/lektion/L08/noter/4', label: 'L08 Enkelt-bit instruktioner' },
    };
  }

  // 10. loop count for a given number of cycles
  function h10(rng) {
    const k = rng.int(0, 3);
    const n = rng.int(20, 250);
    const per = k + 3;
    const C = n * per;
    const t = (v, why) => (v > 0 && v <= 255 ? { text: `LDI R16,${v}`, code: true, why } : null);
    return {
      prompt: `Løkken herunder skal tage præcis **${C} cyklusser** i alt (LDI medregnet). Hvilken værdi skal stå i stedet for **?**`,
      code: `      LDI  R16,?\nLOOP: ${'NOP\n      '.repeat(k)}DEC  R16\n      BRNE LOOP`,
      options: mc(rng, t(n), [
        t(Math.round(C / (k + 2)), 'BRNE tager 2 cyklusser, når den hopper. Én gang rundt koster derfor ' + (k ? 'NOP-erne + ' : '') + `DEC + 2 = ${per}.`),
        k ? t(Math.round(C / 3), 'NOP-erne er glemt. Hver NOP tager 1 cyklus.') : null,
        t(n - 1, `LDI (1) og den sidste BRNE (1 i stedet for 2) går lige op, så total = n · ${per}.`),
        t(n + 1, `Total = 1 (LDI) + (n − 1) · ${per} + ${per - 1} = n · ${per}. Derfor er n = ${C} / ${per}.`),
      ].filter(Boolean), [
        t(Math.round(C / (per + 1)), `Én gang rundt koster ${per} cyklusser (${k ? 'NOP-erne + ' : ''}DEC + BRNE), ikke ${per + 1}.`),
        t(Math.round(C / (per + 2)), `Én gang rundt koster ${per} cyklusser, ikke ${per + 2}.`),
      ].filter(Boolean)),
      solution: [`Én gang rundt: ${k ? k + ' NOP + ' : ''}DEC (1) + BRNE (2) = ${per} cyklusser`, 'Sidste gang tager BRNE kun 1, men LDI tager 1: det går lige op', `Total = n · ${per} → n = ${C} / ${per} = ${n}`],
      meta: { k, n, C },
      link: { href: '#/lektion/L05-06/noter/6', label: 'L05-06 Delay-løkker' },
    };
  }

  // 11. CLKPR
  function h11(rng) {
    const f0 = rng.pick([1e6, 8e6, 16e6]);
    const c = rng.int(1, 8);
    const ok = rng.chance(0.75);
    const c4 = c.toString(2).padStart(4, '0');
    const f = ok ? f0 / 2 ** c : f0;
    const o = (x, why) => ({ text: hz(x), why });
    const wrongs = ok
      ? [o(f0, `Den anden linje ændrer clocken: CLKPS = ${c4} deler med ${2 ** c}.`), o(f0 / c, `CLKPS er ikke selve faktoren: ${c4} betyder /${2 ** c} (2^${c}).`), o(f0 / 2 ** (c + 1), `Faktoren er 2^CLKPS: 0000 = /1, 0001 = /2, … ${c4} = /${2 ** c}.`)]
      : [o(f0 / 2 ** c, 'Uden CLKPR = 0b10000000 (CLKPCE = 1) lige før ignoreres skrivningen. Clocken er uændret.'), o(f0 / c, 'Skrivningen ignoreres uden CLKPCE = 1 lige før. (Og CLKPS er ikke selve faktoren.)'), o(f0 / 2 ** (c + 1), 'Skrivningen ignoreres uden CLKPCE = 1 lige før.')];
    return {
      prompt: `Krystallet giver **${hz(f0)}**. Programmet starter med koden herunder. Hvad bliver CPU-clocken?`,
      code: ok ? `CLKPR = 0b10000000;   // CLKPCE = 1\nCLKPR = 0b0000${c4};` : `CLKPR = 0b0000${c4};`,
      options: mc(rng, o(f), wrongs, [o(f0 / 2 ** (c - 1), `Faktoren er 2^CLKPS = ${2 ** c}.`), o(f0 * 2, 'CLKPR kan kun dele clocken ned.')]),
      solution: ok
        ? ['Først CLKPCE = 1, derefter (inden for 4 cyklusser) CLKPS3:0', `CLKPS = ${c4} → /${2 ** c}`, `${hz(f0)} / ${2 ** c} = ${hz(f)}`]
        : ['CLKPR kan kun ændres, hvis CLKPCE = 1 er skrevet lige før', 'Her mangler den linje, så skrivningen ignoreres', `CPU-clocken er stadig ${hz(f0)}`],
      meta: { f0, c, ok, f },
      link: { href: '#/lektion/L11-12/noter', label: 'L11 CLKPR' },
    };
  }

  // 12. 16-bit timer registers in assembly: write high first, read low first
  function h12(rng) {
    const reg = rng.pick(['TCNT1', 'OCR1A', 'TCNT3', 'ICR1', 'OCR3A']);
    const t = (s, why) => ({ text: s, code: true, why });
    if (rng.chance(0.6)) {
      let v;
      do v = rng.int(0x0101, 0xfefe); while (v >> 8 === (v & 0xff));
      const H = hx2(v >> 8), L = hx2(v);
      const ld = `LDI  R17,${H}\nLDI  R16,${L}\n`;
      return {
        prompt: `**${reg}** skal sættes til **${v}** (= ${hx4(v)}) i assembly. Hvilken kode er korrekt?`,
        options: mc(rng, t(`${ld}STS  ${reg}H,R17\nSTS  ${reg}L,R16`), [
          t(`${ld}STS  ${reg}L,R16\nSTS  ${reg}H,R17`, 'Ved skrivning skal HIGH skrives først. Den lægges i et fælles midlertidigt register og kommer først ind sammen med LOW.'),
          t(`${ld}OUT  ${reg}H,R17\nOUT  ${reg}L,R16`, `${reg} ligger i udvidet I/O, så OUT kan ikke nå det. Brug STS.`),
          t(`${ld}STS  ${reg}H,R16\nSTS  ${reg}L,R17`, `Bytterne er byttet: R17 indeholder den høje byte (${H}) og skal til ${reg}H.`),
        ]),
        solution: [`${v} = ${hx4(v)}: høj byte ${H}, lav byte ${L}`, 'Skrivning: HIGH først, derefter LOW', `${reg} ligger i udvidet I/O → STS`],
        meta: { reg, write: true, v },
        link: { href: '#/opslag', label: 'Opslag: timere' },
      };
    }
    return {
      prompt: `I assembly skal **${reg}** læses ind i **R17:R16** (høj byte i R17). Hvilken kode er korrekt?`,
      options: mc(rng, t(`LDS  R16,${reg}L\nLDS  R17,${reg}H`), [
        t(`LDS  R17,${reg}H\nLDS  R16,${reg}L`, 'Ved læsning skal LOW læses først. Så kopieres HIGH samtidig til det midlertidige register, og de to halvdele passer sammen.'),
        t(`IN   R16,${reg}L\nIN   R17,${reg}H`, `${reg} ligger i udvidet I/O, så IN kan ikke nå det. Brug LDS.`),
        t(`LDS  R17,${reg}L\nLDS  R16,${reg}H`, 'Den høje byte skal i R17 og den lave i R16.'),
      ]),
      solution: ['Læsning: LOW først, derefter HIGH', `${reg} ligger i udvidet I/O → LDS`, 'I C klarer compileren rækkefølgen selv'],
      meta: { reg, write: false },
      link: { href: '#/opslag', label: 'Opslag: timere' },
    };
  }

  // 13. CTC: time between compare-match interrupts
  function h13(rng) {
    let f, N, T, top;
    do {
      f = rng.pick([8e6, 16e6]);
      N = rng.pick([1, 8, 64, 256]);
      T = rng.pick([1e-3, 2e-3, 4e-3, 5e-3, 10e-3, 20e-3, 50e-3, 100e-3, 0.25, 0.5, 1]);
      top = (T * f) / N;
    } while (!isWhole(top) || top > 65536 || top < 100);
    const ocr = top - 1;
    const c = T0N.indexOf(N);
    const o = (x, why) => ({ text: sec(x), why });
    return {
      prompt: `CPU-clocken er **${hz(f)}**. Hvor lang tid går der mellem to kald af **ISR(TIMER1_COMPA_vect)**?`,
      code: `TCCR1A = 0;\nTCCR1B = 0b00001${cs3(c)};   // WGM12 = 1 (CTC), CS12:10 = ${cs3(c)}\nOCR1A  = ${ocr};\nTIMSK1 = 0b00000010;   // OCIE1A\nsei();`,
      options: mc(rng, o(T), [
        o(2 * T, 'Det er perioden på OC1A-benet ved toggle (to matches pr. periode). ISR\'en kommer ved hvert match.'),
        o((65536 * N) / f, 'Det er Normal mode (overflow ved 65536). I CTC starter timeren forfra, når den når OCR1A.'),
        o(top / f, 'Prescaleren er glemt.'),
      ], [o(T / 2, 'Der er ingen faktor 2 i tiden mellem to matches.'), o((top * 1024) / f, `CS12:10 = ${cs3(c)} er /${N}, ikke /1024.`)]),
      solution: [`CS12:10 = ${cs3(c)} → N = ${N}`, `Ét match for hver OCR1A + 1 = ${top} trin`, `t = N · (OCR1A + 1) / f_cpu = ${N} · ${top} / ${hz(f)} = ${sec(T)}`],
      meta: { f, N, ocr, T },
      link: { href: '#/lektion/L14/noter', label: 'L14 CTC' },
    };
  }

  // 14. Fast PWM with TOP = ICR1 (mode 14)
  function h14(rng) {
    const f = 16e6;
    let N, fp, top;
    do {
      N = rng.pick([1, 8, 64]);
      fp = rng.pick([50, 100, 200, 250, 400, 500, 1000, 2000, 5000]);
      top = f / (N * fp);
    } while (!isWhole(top) || top > 65536 || top < 300);
    const icr = top - 1;
    const c = T0N.indexOf(N);
    const o = (x, why) => ({ text: `Cirka ${sig(x)} Hz`, why });
    return {
      prompt: 'Timer 1 sættes op med koden herunder. CPU-clocken er **16 MHz**. Hvilken frekvens får PWM-signalet på OC1A?',
      code: `TCCR1A = 0b10000010;   // COM1A = 10, WGM11:10 = 10\nTCCR1B = 0b00011${cs3(c)};   // WGM13:12 = 11, CS12:10 = ${cs3(c)}\nICR1   = ${icr};`,
      options: mc(rng, o(fp), [
        o(fp / 2, 'Det er Phase Correct (faktor 2). WGM13:10 = 1110 er mode 14: Fast PWM med TOP = ICR1.'),
        o(f / (N * 65536), 'TOP er ICR1 i mode 14, ikke 0xFFFF.'),
        o(f / (N * 1024), 'TOP er ICR1 i mode 14, ikke 1023 (10 bit).'),
      ], [o(f / top, 'Prescaleren er glemt.')]),
      solution: ['WGM13:10 = 1110 → mode 14: Fast PWM med TOP = ICR1', `CS12:10 = ${cs3(c)} → N = ${N}`, `f = f_cpu / (N · (TOP + 1)) = 16 MHz / (${N} · ${top}) = ${hz(fp)}`],
      meta: { N, icr, fp },
      link: { href: '#/lektion/L15/noter/3', label: 'L15 mode-tabeller' },
    };
  }

  // 15. which mode do the WGM bits give (Timer 0)?
  const MODES0 = { 0: 'Normal', 1: 'Phase Correct PWM, TOP = 0xFF', 2: 'CTC, TOP = OCR0A', 3: 'Fast PWM, TOP = 0xFF', 5: 'Phase Correct PWM, TOP = OCR0A', 7: 'Fast PWM, TOP = OCR0A' };
  function h15(rng) {
    const wgm = Number(rng.pick(Object.keys(MODES0)));
    const A = (rng.pick([0b10, 0b00]) << 6) | (wgm & 3);
    const B = ((wgm >> 2) << 3) | rng.int(1, 5);
    const w3 = (w) => w.toString(2).padStart(3, '0');
    const txt = (w) => `Mode ${w}: ${MODES0[w]}`;
    const wrongs = [];
    const add = (w, why) => { if (MODES0[w] !== undefined && w !== wgm) wrongs.push({ text: txt(w), why }); };
    if (wgm & 4) add(wgm & 3, 'WGM02 ligger i TCCR0B (bit 3), og den er 1 her.');
    else add(wgm | 4, 'WGM02 (bit 3 i TCCR0B) er 0 her.');
    add(((wgm & 1) << 1) | ((wgm & 2) >> 1) | (wgm & 4), 'WGM01 er bit 1 og WGM00 er bit 0 i TCCR0A. De er byttet om.');
    const rest = rng.shuffle(Object.keys(MODES0).map(Number));
    for (const w of rest) add(w, `Det er WGM02:00 = ${w3(w)}. Her er WGM02:00 = ${w3(wgm)}.`);
    return {
      prompt: 'Hvilken mode kører Timer 0 i efter koden herunder?',
      code: `TCCR0A = ${bin(A)};\nTCCR0B = ${bin(B)};`,
      options: mc(rng, { text: txt(wgm) }, wrongs),
      solution: [`WGM01:00 = bit 1:0 i TCCR0A = ${w3(wgm).slice(1)}`, `WGM02 = bit 3 i TCCR0B = ${wgm >> 2}`, `WGM02:00 = ${w3(wgm)} → mode ${wgm}: ${MODES0[wgm]}`],
      meta: { wgm, A, B },
      link: { href: '#/opslag/timer-bits', label: 'Opslag: Timer-bits' },
    };
  }

  // 16. ISR in assembly: save R16 and SREG, end with RETI
  function h16(rng) {
    const op = rng.pick(['COM', 'INC', 'DEC']);
    const P = 'PORT' + rng.pick(['A', 'B', 'C', 'D']);
    const body = `IN   R16,${P}\n${op.padEnd(4)} R16\nOUT  ${P},R16`;
    const save = 'PUSH R16\nIN   R16,SREG\nPUSH R16';
    const restore = 'POP  R16\nOUT  SREG,R16\nPOP  R16';
    const t = (s, why) => ({ text: s, code: true, why });
    return {
      prompt: 'Hovedprogrammet bruger **R16** og flagene i SREG. Hvilken interrupt-rutine i assembly er skrevet korrekt?',
      options: mc(rng, t(`${save}\n${body}\n${restore}\nRETI`), [
        t(`${save}\n${body}\n${restore}\nRET`, 'RET sætter ikke I = 1 igen. Så kommer der aldrig flere interrupts. Brug RETI.'),
        t(`PUSH R16\n${body}\nPOP  R16\nRETI`, `${op} ændrer flagene i SREG. Hovedprogrammet kan så fx se et forkert Z-flag i en BRNE. SREG skal også gemmes.`),
        t(`IN   R16,${P}\n${save}\n${op.padEnd(4)} R16\nOUT  ${P},R16\n${restore}\nRETI`, 'R16 overskrives (IN R16,' + P + ') før den er gemt, så hovedprogrammets R16 er væk.'),
      ]),
      solution: ['Gem først de registre, ISR\'en bruger (PUSH R16)', 'Gem SREG (IN R16,SREG og PUSH R16), fordi ' + op + ' ændrer flagene', 'Hent dem tilbage i omvendt rækkefølge, og slut med RETI (sætter I = 1)'],
      meta: { op, P },
      link: { href: '#/lektion/L16/noter', label: 'L16 ISR i assembly' },
    };
  }

  // 17. what happens around an ISR (I-bit, RETI, nesting)
  function h17(rng) {
    const { v, opts } = pick1(rng, [
      {
        id: 'ret',
        q: 'En interrupt-rutine i assembly slutter med **RET** i stedet for **RETI**. Hvad sker der?',
        ok: 'Programmet fortsætter, hvor det blev afbrudt, men I-bitten forbliver 0, så der kommer ikke flere interrupts.',
        wrong: [
          ['Ingen forskel: RET og RETI gør det samme.', 'RETI sætter også I = 1 igen. Det gør RET ikke.'],
          ['Programmet går ned, fordi returadressen ikke findes.', 'Returadressen ligger på stacken, og RET henter den fint.'],
          ['Det samme interrupt kører igen og igen.', 'Flaget nulstilles, når ISR\'en starter. Problemet er, at I forbliver 0.'],
        ],
      },
      {
        id: 'wait',
        q: 'Timer 1\'s ISR kører, da et eksternt interrupt (INT0) kommer. Der står ingen sei() i ISR\'en. Hvad sker der?',
        ok: 'INT0-flaget bliver sat, og INT0\'s ISR køres, når den første ISR er færdig (efter RETI).',
        wrong: [
          ['Timer 1\'s ISR afbrydes, og INT0\'s ISR køres med det samme.', 'Når en ISR starter, sættes I = 0. Interrupts er blokeret indtil RETI.'],
          ['INT0-interruptet går tabt.', 'Flaget står og venter. Det bliver ikke glemt.'],
          ['Begge ISR\'er køres samtidig.', 'CPU\'en kører én instruktion ad gangen. Den anden ISR må vente.'],
        ],
      },
      {
        id: 'nest',
        q: 'Hvordan tillader man, at en ISR selv kan blive afbrudt af et andet interrupt (nesting)?',
        ok: 'Kald sei() i begyndelsen af ISR\'en.',
        wrong: [
          ['Det sker automatisk, fordi I forbliver 1 i ISR\'en.', 'I sættes til 0, når ISR\'en starter.'],
          ['Kald cli() i begyndelsen af ISR\'en.', 'cli() sætter I = 0. Det blokerer interrupts.'],
          ['Slut ISR\'en med RET i stedet for RETI.', 'RET sætter ikke I = 1 og hjælper ikke under ISR\'en.'],
        ],
      },
      {
        id: 'auto',
        q: 'Hvad sker der automatisk, når en interrupt-rutine starter?',
        ok: 'Programtælleren gemmes på stacken, og I-bitten sættes til 0.',
        wrong: [
          ['Alle registre og SREG gemmes på stacken.', 'Kun programtælleren gemmes automatisk. Registre og SREG skal du selv gemme i assembly (C-compileren gør det for dig).'],
          ['Programtælleren gemmes i R0, og I-bitten sættes til 1.', 'Programtælleren gemmes på stacken, og I sættes til 0.'],
          ['Ingenting. Programmøren skal selv PUSH\'e programtælleren.', 'Hardwaren gemmer programtælleren på stacken.'],
        ],
      },
    ]);
    return {
      prompt: v.q,
      options: opts,
      solution: ['Ved ISR-start: PC gemmes på stacken, og I = 0 (interrupts blokeret)', 'Andre interrupts venter med flaget sat, medmindre ISR\'en kalder sei()', 'RETI henter PC fra stacken og sætter I = 1 igen'],
      meta: { id: v.id },
      link: { href: '#/lektion/L16/noter/8', label: 'L16 Nesting' },
    };
  }

  // 18. UCSRnB
  function h18(rng) {
    const n = rng.int(0, 3);
    const [kind, desc] = rng.pick([
      ['rxtx', 'både sende og modtage (uden interrupt)'],
      ['tx', 'kun sende'],
      ['rx', 'kun modtage (med polling)'],
      ['rxint', `kun modtage, og modtagelse skal give interrupt (ISR(USART${n}_RX_vect))`],
      ['rxtxint', 'både sende og modtage, og modtagelse skal give interrupt'],
    ]);
    const RXCIE = 0x80, RXEN = 0x10, TXEN = 0x08;
    const v = (kind.includes('rx') ? RXEN : 0) | (kind.includes('tx') ? TXEN : 0) | (kind.includes('int') ? RXCIE : 0);
    const t = (x, why) => ({ text: `UCSR${n}B = ${bin(x)};`, code: true, why });
    const wrongs = [
      t(v ^ RXCIE, kind.includes('int') ? 'RXCIE (bit 7) skal være 1 for at få interrupt ved modtagelse.' : 'RXCIE (bit 7) giver interrupt ved modtagelse. Det skal ikke bruges her.'),
      t(v | 0x06, 'Bit 2–1 i UCSRnB er UCSZn2 og RXB8n. 0b110 for 8 databit hører til UCSRnC (UCSZn1:0).'),
    ];
    if (kind === 'rx' || kind === 'tx' || kind === 'rxint') wrongs.push(t((v & RXCIE) | (v & RXEN ? TXEN : RXEN), 'RXEN (bit 4) tænder modtageren, TXEN (bit 3) tænder senderen.'));
    wrongs.push(t((v & RXCIE) | ((v & 0x18) << 1), 'RXEN er bit 4 og TXEN er bit 3.'));
    return {
      prompt: `USART${n} skal ${desc}. Hvad skal der skrives til UCSR${n}B?`,
      options: mc(rng, t(v), wrongs, [t((v & RXCIE) | ((v & 0x18) >> 1), 'RXEN er bit 4 og TXEN er bit 3.')]),
      solution: ['UCSRnB: bit 7 RXCIE, bit 4 RXEN, bit 3 TXEN', `${kind.includes('rx') ? 'RXEN = 1' : 'RXEN = 0'}, ${kind.includes('tx') ? 'TXEN = 1' : 'TXEN = 0'}, ${kind.includes('int') ? 'RXCIE = 1' : 'RXCIE = 0'}`, `UCSR${n}B = ${bin(v)}`],
      meta: { n, kind, v },
      link: { href: '#/lektion/L17-18/noter', label: 'L17-18 UCSRnB' },
    };
  }

  // 19. receive a character with polling
  function h19(rng) {
    const n = rng.int(0, 3);
    const t = (cond, why) => ({ text: `while (${cond})\n{}\nc = UDR${n};`, code: true, why });
    return {
      prompt: `Hvilken kode venter korrekt på et modtaget tegn på USART${n} og læser det ind i c?`,
      options: mc(rng, t(`(UCSR${n}A & 0b10000000) == 0`), [
        t(`(UCSR${n}A & 0b00100000) == 0`, 'Bit 5 er UDRE (klar til at sende). Ved modtagelse ventes på RXC (bit 7).'),
        t(`(UCSR${n}A & 0b10000000) != 0`, 'Løkken skal vente, så længe RXC = 0. Med != 0 venter den, mens der ER et tegn.'),
        t(`UCSR${n}A & 0b10000000 == 0`, '== binder stærkere end &, så der står UCSRnA & (0b10000000 == 0) = UCSRnA & 0 = 0. Løkken venter aldrig.'),
      ], [t(`(UCSR${n}A && 0b10000000) == 0`, '&& er logisk OG. En bit-maske kræver &.')]),
      solution: ['RXCn (bit 7 i UCSRnA) = 1, når et tegn er modtaget', 'Vent, så længe bitten er 0: (UCSRnA & 0b10000000) == 0', 'Husk parentesen: == binder stærkere end &'],
      meta: { n },
      link: { href: '#/lektion/L17-18/noter', label: 'L17-18 Kode' },
    };
  }

  // 20. ADC8–ADC15 need MUX5 in ADCSRB
  function h20(rng) {
    const ch = rng.int(8, 15);
    const lo = ch - 8;
    const t = (admux, adcsrb, why) => ({ text: `ADMUX  = ${bin(admux)};\nADCSRB = ${bin(adcsrb)};`, code: true, why });
    return {
      prompt: `ADC'en skal måle på **ADC${ch}** med **AVCC** som reference (højrejusteret). Hvilken kode vælger det rigtigt?`,
      options: mc(rng, t(0x40 | lo, 0x08), [
        t(0x40 | (ch & 0x1f), 0, `ADC8–15 kræver MUX5 = 1 (bit 3 i ADCSRB). MUX4:0 = ${(ch & 0x1f).toString(2).padStart(5, '0')} uden MUX5 er en anden (differentiel) måling, ikke ADC${ch}.`),
        t(0x60 | lo, 0, 'Bit 5 i ADMUX er ADLAR (venstrejustering), ikke MUX5. MUX5 er bit 3 i ADCSRB.'),
        t(lo, 0x08, 'REFS1:0 = 00 er AREF. AVCC er REFS1:0 = 01.'),
      ], [t(0x40 | lo, 0, `Uden MUX5 = 1 måles der på ADC${lo}.`)]),
      solution: ['ADC0–7: MUX5 = 0 og MUX4:0 = kanalnummeret', `ADC8–15: MUX5 = 1 (bit 3 i ADCSRB) og MUX4:0 = kanal − 8 = ${lo}`, `REFS1:0 = 01 (AVCC), ADLAR = 0 → ADMUX = ${bin(0x40 | lo)}`],
      meta: { ch },
      link: { href: '#/lektion/L19/noter', label: 'L19 ADMUX og ADCSRB' },
    };
  }

  // 21. modules and header files
  function h21(rng) {
    const { v, opts } = pick1(rng, [
      {
        id: 'h',
        q: 'Et program er delt op i led.c, led.h og control.c (med main). Hvad skal stå i **led.h**?',
        ok: 'Prototyperne for LED-funktionerne, fx void turnOnLED(unsigned char nr);',
        wrong: [
          ['Hele koden til LED-funktionerne.', 'Implementeringen hører til i led.c. .h-filen er grænsefladen (prototyperne).'],
          ['main()-funktionen.', 'main() ligger i control.c.'],
          ['Ingenting. .h-filer bruges kun til systemfiler som avr/io.h.', 'Egne moduler skal også have en .h med prototyperne.'],
        ],
      },
      {
        id: 'why',
        q: 'Hvorfor skal control.c have **#include "led.h"**, når den kalder funktioner fra led.c?',
        ok: 'Filerne oversættes hver for sig, så compileren skal kende prototyperne. Bagefter linkes det hele sammen.',
        wrong: [
          ['Så koden fra led.c bliver kopieret ind i control.c.', 'led.h indeholder kun prototyper. Koden i led.c bliver koblet på af linkeren.'],
          ['Så led.c bliver oversat før control.c.', 'Rækkefølgen af oversættelsen styres ikke af #include.'],
          ['Det er kun nødvendigt, hvis led.c bruger interrupts.', 'Prototyperne skal kendes, uanset hvad funktionerne laver.'],
        ],
      },
      {
        id: 'quote',
        q: 'Hvad er forskellen på **#include "led.h"** og **#include <avr/io.h>**?',
        ok: 'Anførselstegn bruges til egne filer i projektet, vinkelparenteser til systemfiler.',
        wrong: [
          ['Ingen forskel.', 'Anførselstegn: egne filer. Vinkelparenteser: systemfiler.'],
          ['Anførselstegn betyder, at filen er skrevet i assembly.', 'Det handler om, hvor filen findes: projektet eller systemet.'],
          ['Vinkelparenteser bruges til egne filer, anførselstegn til systemfiler.', 'Det er omvendt.'],
        ],
      },
      {
        id: 'driver',
        q: 'Hvad kalder man en .c-fil og dens .h-fil, der tilsammen styrer én hardware-enhed (fx LED\'erne)?',
        ok: 'En driver',
        wrong: [
          ['Et interrupt', 'Et interrupt er en hændelse, der afbryder programmet.'],
          ['En linker', 'Linkeren er værktøjet, der samler de oversatte filer.'],
          ['En prototype', 'En prototype er én funktions erklæring (i .h-filen).'],
        ],
      },
    ]);
    return {
      prompt: v.q,
      options: opts,
      solution: ['Én C-fil pr. hardware-enhed + control.c med main()', '.h = prototyperne (grænsefladen), .c = implementeringen. Tilsammen en driver', 'Filerne oversættes hver for sig og linkes bagefter; #include "led.h" giver compileren prototyperne'],
      meta: { id: v.id },
      link: { href: '#/lektion/L11-12/noter', label: 'L12 Indkapsling' },
    };
  }

  // 22. addresses: I/O address, data address, Harvard
  function h22(rng) {
    const kind = rng.pick(['addr', 'addr', 'noio', 'harvard']);
    if (kind === 'addr') {
      const [reg, io] = rng.pick([['PORTA', 0x02], ['PORTB', 0x05], ['DDRC', 0x07], ['PIND', 0x09], ['PORTE', 0x0e], ['TCNT0', 0x26], ['SREG', 0x3f], ['SPL', 0x3d]]);
      return {
        prompt: `**${reg}** har I/O-adressen **${hx2(io)}** (den IN/OUT bruger). Hvad er dens **data-adresse** (den LDS/STS bruger)?`,
        options: mc(rng, { text: hx4(io + 0x20) }, [
          { text: hx4(io), why: 'Det er I/O-adressen. Data-adressen er 0x20 højere, fordi R0–R31 fylder de første 32 adresser.' },
          { text: hx4(io + 0x60), why: 'Der lægges 0x20 til (32 arbejdsregistre), ikke 0x60.' },
          { text: hx4(io + 0x200), why: '0x0200 er der, hvor SRAM starter. Data-adresse = I/O-adresse + 0x20.' },
        ]),
        solution: ['R0–R31 ligger på data-adresse 0x0000–0x001F', 'Derfor: data-adresse = I/O-adresse + 0x20', `${reg}: ${hx2(io)} + 0x20 = ${hx4(io + 0x20)}`],
        meta: { kind, io },
        link: { href: '#/lektion/L08/noter/3', label: 'L08 To adresser' },
      };
    }
    if (kind === 'noio') {
      const p = rng.pick(Object.keys(PORT_EXT));
      const d = PORT_EXT[p];
      return {
        prompt: `**PORT${p}** har data-adressen **${hx4(d)}**. Hvad er dens I/O-adresse (til IN/OUT)?`,
        options: mc(rng, { text: 'Den har ingen I/O-adresse, så der skal bruges LDS/STS' }, [
          { text: hx2(d - 0x20), why: `PORT${p} ligger over 0x5F og har ingen I/O-adresse. ${hx4(d)} − 0x20 er større end 0x3F, som er det højeste, IN/OUT kan nå.` },
          { text: hx2(d & 0xff), why: 'Man kan ikke bare tage den lave byte. Udvidet I/O har ingen I/O-adresse.' },
          { text: hx2((d & 0x1f) + 0x20), why: 'Udvidet I/O (0x0060–0x01FF) har ingen I/O-adresse.' },
        ]),
        solution: ['Kun data-adresse 0x0020–0x005F har en I/O-adresse (0x00–0x3F)', `PORT${p} = ${hx4(d)} ligger i udvidet I/O`, 'Derfor kun LDS/STS'],
        meta: { kind },
        link: { href: '#/lektion/L08/noter/3', label: 'L08 To adresser' },
      };
    }
    return {
      prompt: 'AVR er bygget som en **Harvard-arkitektur**. Hvad betyder det?',
      options: mc(rng, { text: 'Program (Flash) og data (SRAM) har hver sin hukommelse og bus, så næste instruktion kan hentes, mens data læses eller skrives.' }, [
        { text: 'Program og data deler én hukommelse og én bus.', why: 'Det er von Neumann-arkitektur.' },
        { text: 'Programmet ligger i SRAM og kopieres til Flash ved reset.', why: 'Programmet ligger i Flash. SRAM bruges til variabler og stack.' },
        { text: 'CPU\'en har 32 arbejdsregistre.', why: 'Det passer for AVR, men det er ikke det, Harvard betyder.' },
      ]),
      solution: ['Harvard: separate hukommelser og busser til program (Flash) og data (SRAM)', 'Von Neumann: én fælles hukommelse og bus', 'Fordel: hent næste instruktion samtidig med dataadgang → hurtigere'],
      meta: { kind },
      link: { href: '#/lektion/L03-04/noter', label: 'L03-04 Harvard' },
    };
  }

  const QUESTIONS_GEN2 = [
    ['g2-hex', 'Hex, binær og decimal', 8, h1],
    ['g2-add16', '16 bit addition med ADC', 8, h2],
    ['g2-vflag', 'V- og C-flag efter ADD', 9, h3],
    ['g2-shift', 'Skift og rotation', 9, h4],
    ['g2-int8', 'En byte som int8_t', 8, h5],
    ['g2-mellem', 'C: mellemresultat i 16 bit', 10, h6],
    ['g2-trunc', 'C: stor type til lille', 8, h7],
    ['g2-sts', 'OUT eller STS', 10, h8],
    ['g2-sbi', 'SBI/CBI: hvilke registre', 9, h9],
    ['g2-loopn', 'Delay-løkke: tælleværdi', 11, h10],
    ['g2-clkpr', 'CLKPR: CPU-clock', 10, h11],
    ['g2-16bit', '16-bit registre i assembly', 10, h12],
    ['g2-ctcisr', 'CTC: tid mellem interrupts', 11, h13],
    ['g2-icr1', 'Fast PWM med TOP = ICR1', 11, h14],
    ['g2-wgm', 'Timer 0: mode fra WGM-bits', 10, h15],
    ['g2-israsm', 'ISR i assembly', 11, h16],
    ['g2-ibit', 'Interrupt: I-bit, RETI og nesting', 9, h17],
    ['g2-ucsrb', 'UART: UCSRnB', 10, h18],
    ['g2-rxc', 'UART: modtag med polling', 10, h19],
    ['g2-mux5', 'ADC: kanal 8–15 (MUX5)', 10, h20],
    ['g2-header', 'Moduler og header-filer', 8, h21],
    ['g2-addr', 'Adresser og Harvard', 9, h22],
  ].map(([id, title, points, make]) => ({ id, title, points, make }));

  // Set 5: "Genererede spørgsmål 3" lives in exam3.js and borrows the helpers from here
  const QUESTIONS_GEN3 = (isNode ? require('./exam3.js') : g.TRAIN.exam3).make({ F, mc, bin, hz, sec, cs3, T0N, hx2, hx4, isWhole });

  const SETS = {
    f23: { id: 'f23', title: 'Som eksamen F23', questions: QUESTIONS },
    t26: { id: 't26', title: 'Som testeksamen 2026', questions: QUESTIONS_T26 },
    gen: { id: 'gen', title: 'Genererede spørgsmål', questions: QUESTIONS_GEN },
    gen2: { id: 'gen2', title: 'Genererede spørgsmål 2', questions: QUESTIONS_GEN2 },
    gen3: { id: 'gen3', title: 'Genererede spørgsmål 3', questions: QUESTIONS_GEN3 },
    // mixed sets: 22 question types drawn from the pool (the shared UART polling type only once)
    mix: { id: 'mix', title: 'Blandet (F23 + testeksamen 2026)', questions: null },
    alle: { id: 'alle', title: 'Blandet (alle sæt)', questions: null },
    // the mixed set from before set 3: kept unchanged, so old attempts show the same questions again
    mixall: { id: 'mixall', title: 'Blandet (alle sæt, før sæt 3)', questions: null },
  };

  const MIX_POOLS = {
    mix: [0x5eed, []],
    mixall: [0x6e11, QUESTIONS_GEN.concat(QUESTIONS_GEN2)],
    alle: [0x3a11, QUESTIONS_GEN.concat(QUESTIONS_GEN2, QUESTIONS_GEN3)],
  };
  function mixedQuestions(seed, setId) {
    const [salt, generated] = MIX_POOLS[setId];
    const pool = QUESTIONS.concat(QUESTIONS_T26.filter((q) => q.make !== q20), generated);
    return R.makeRng((seed ^ salt) >>> 0).shuffle(pool).slice(0, 22);
  }

  function makeExam(seed, setId) {
    const set = SETS[setId] || SETS.f23;
    const list = set.questions || mixedQuestions(seed, set.id);
    const questions = list.map((q, i) => {
      const rng = R.makeRng((seed * 31 + i * 7919) >>> 0);
      return Object.assign({ id: q.id, n: i + 1, title: q.title, points: q.points }, q.make(rng));
    });
    return { seed, set: set.id, setTitle: set.title, questions, maxPoints: questions.reduce((s, q) => s + q.points, 0) };
  }

  // Old exams from the optional folder lokal/ (not in the repo). Fixed questions; only the order of the
  // options depends on the seed. They are kept out of the mixed sets.
  function addLocal(sets) {
    for (const s of sets) {
      const questions = s.questions.map((q) => ({ id: q.id, title: q.title, points: q.points, make: (rng) => Object.assign({}, q, { options: rng.shuffle(q.options.slice()) }) }));
      SETS[s.id] = { id: s.id, title: s.title, desc: s.desc, local: true, questions };
    }
  }
  if (!isNode && g.TRAIN.localExams) addLocal(g.TRAIN.localExams.sets);

  const api = { QUESTIONS, QUESTIONS_T26, QUESTIONS_GEN, QUESTIONS_GEN2, QUESTIONS_GEN3, SETS, makeExam, addLocal };
  if (isNode) module.exports = api;
  else (g.TRAIN = g.TRAIN || {}).exam = api;
})(this);
