// Set "Genererede spørgsmål 3": 22 more question types for the practice exam (AI-generated from
// the notes): mostly "read the code, what happens?". New numbers each time.
// The shared helpers come from exam.js, which calls make().
(function (g) {
  'use strict';

  function make({ F, mc, bin, hz, sec, cs3, T0N, hx2, hx4, isWhole }) {
    const W = (text, why) => ({ text, why });
    const code = (text, why) => ({ text, code: true, why });
    const link = (href, label) => ({ href: '#/lektion/' + href, label });
    const b2 = (x) => x.toString(2).padStart(2, '0');
    const s3 = (x) => F.num(x, { maxSig: 3 });
    const REF = ['AREF', 'AVCC', 'intern 1,1 V', 'intern 2,56 V'];

    // 1. ADMUX + ADCSRB → channel and reference
    function k1(rng) {
      const ch = rng.int(0, 15);
      const lo = ch & 7, mux5 = ch >> 3;
      const refs = rng.int(0, 3);
      const admux = (refs << 6) | (rng.int(0, 1) << 5) | lo;
      const other = refs ^ 1;
      const t = (c, r) => `ADC${c} med ${REF[r]} som reference`;
      const whyCh = `MUX5 (bit 3 i ADCSRB) er ${mux5}, så kanalen er ${lo} + ${mux5 * 8} = ${ch}.`;
      const whyRef = `REFS1:0 (de 2 første cifre i ADMUX) er ${b2(refs)} = ${REF[refs]}.`;
      return {
        prompt: 'Hvilken kanal måler ADC\'en på, og hvilken reference bruger den?',
        code: `ADMUX  = ${bin(admux)};\nADCSRB = ${bin(mux5 << 3)};`,
        options: mc(rng, { text: t(ch, refs) }, [W(t(ch ^ 8, refs), whyCh), W(t(ch, other), whyRef), W(t(ch ^ 8, other), whyCh + ' ' + whyRef)]),
        solution: [
          `De 5 sidste cifre i ADMUX er ${(admux & 31).toString(2).padStart(5, '0')} = ${lo}`,
          `MUX5 er bit 3 i ADCSRB (det 4. ciffer fra højre) = ${mux5}, så læg ${mux5 * 8} til: ${lo} + ${mux5 * 8} = ADC${ch}`,
          `REFS1:0 = ${b2(refs)} → ${REF[refs]}`,
        ],
        meta: { ch, refs },
        link: link('L19/noter', 'L19 ADMUX og ADCSRB'),
      };
    }

    // 2. UCSRnC → frame format
    function k2(rng) {
      const n = rng.int(0, 3);
      const data = rng.int(5, 8), par = rng.pick([0, 2, 3]), stop = rng.int(1, 2);
      const v = (par << 4) | ((stop - 1) << 3) | ((data - 5) << 1);
      const P = { 0: ['ingen paritet', 'N'], 2: ['even paritet', 'E'], 3: ['odd paritet', 'O'] };
      const t = (d, p, s) => `${d} databit, ${P[p][0]}, ${s} stopbit (${d}${P[p][1]}${s})`;
      return {
        prompt: `USART${n} sættes op med linjen herunder (UCSZ${n}2 i UCSR${n}B er 0). Hvilket format har rammerne?`,
        code: `UCSR${n}C = ${bin(v)};`,
        options: mc(rng, { text: t(data, par, stop) }, [
          W(t(data, par === 3 ? 2 : 3, stop), `UPM (bit 5 og 4) er ${b2(par)}: ${P[par][0]}. 00 = ingen, 10 = even, 11 = odd.`),
          W(t(data, par, 3 - stop), `USBS (bit 3) er ${stop - 1}: ${stop} stopbit. 0 giver 1 stopbit, 1 giver 2.`),
          W(t(data === 8 ? 7 : data + 1, par, stop), `UCSZ (bit 2 og 1) er ${b2(data - 5)} = ${data - 5}. Læg 5 til: ${data} databit.`),
        ]),
        solution: [`UPM = bit 5 og 4 = ${b2(par)} → ${P[par][0]}`, `USBS = bit 3 = ${stop - 1} → ${stop} stopbit`, `UCSZ = bit 2 og 1 = ${b2(data - 5)} = ${data - 5}, plus 5 → ${data} databit`],
        meta: { data, par, stop },
        link: link('L17-18/noter/5', 'L17-18 UCSRnC'),
      };
    }

    // 3. voltage where ADCH (left adjusted) passes a limit
    function k3(rng) {
      const lim = rng.int(40, 220);
      const v = (lim * 4 * 5) / 1023;
      const V = (x) => `Cirka ${s3(x)} V`;
      return {
        prompt: 'ADC\'en måler på ADC0 med **AVCC = 5 V** som reference. Ved hvilken spænding begynder lysdioden at lyse?',
        code: `ADMUX = 0b01100000;      // AVCC, ADLAR = 1, ADC0\n// ... start og vent på konverteringen ...\nif (ADCH >= ${lim})\n    PORTB |= (1<<7);     // tænd lysdioden`,
        options: mc(rng, { text: V(v) }, [
          W(V((lim * 5) / 1023), 'ADLAR = 1: ADCH er de 8 øverste bit, altså 10-bit tallet divideret med 4. Gang med 4 først.'),
          W(V((lim * 4 * 2.56) / 1023), 'Referencen er AVCC = 5 V (REFS1:0 = 01), ikke 2,56 V.'),
          W(V(5 - v), 'Det er afstanden op til 5 V. ADC-værdien vokser fra 0 V og op.'),
        ], [W(V((v * 1.1) / 5), 'Referencen er AVCC = 5 V, ikke 1,1 V.')]),
        solution: ['ADLAR = 1 → ADCH = de 8 øverste bit = 10-bit tallet / 4', `10-bit tallet er ${lim} · 4 = ${lim * 4}`, `Vin = N · Vref / 1023 = ${lim * 4} · 5 / 1023 = ${s3(v)} V`],
        meta: { lim, v },
        link: link('L19/noter', 'L19 Left adjust'),
      };
    }

    // 4. LED frequency with a counter in the ISR
    function k4(rng) {
      const N = rng.pick([64, 256]);
      const ms = N === 64 ? rng.pick([1, 2, 5, 10]) : rng.pick([2, 4, 8, 10]);
      const ocr = (ms * 16000) / N - 1;
      const k = rng.pick([5, 10, 20, 25, 50, 100]);
      const T = (ms / 1000) * k;
      const c = T0N.indexOf(N);
      const fq = (f) => F.si(f, 'Hz', { maxSig: 3 });
      const o = (f, why) => W(fq(f), why);
      return {
        prompt: 'CPU-clocken er **16 MHz**, og PB7 er sat til udgang. Med hvilken **frekvens** blinker lysdioden på PB7?',
        code: `unsigned char n = 0;\nISR(TIMER1_COMPA_vect)\n{\n    n++;\n    if (n == ${k}) {\n        n = 0;\n        PORTB ^= (1<<7);\n    }\n}\n// i main:\nTCCR1A = 0;\nTCCR1B = 0b00001${cs3(c)};   // CTC\nOCR1A  = ${ocr};\nTIMSK1 = 0b00000010;\nsei();`,
        options: mc(rng, o(1 / (2 * T)), [
          o(1 / T, 'En hel periode er tændt + slukket, altså to skift. Frekvensen er det halve.'),
          o(1000 / (2 * ms), `Lysdioden skifter kun ved hvert ${k}. interrupt. Tælleren n er glemt.`),
          o(1000 / ms, 'Det er antal interrupts pr. sekund, ikke lysdiodens frekvens.'),
        ], [o(1 / (4 * T), 'Faktor 2 er taget med to gange.')]),
        solution: [
          `CS12:10 = ${cs3(c)} → N = ${N}`,
          `Tid mellem interrupts: N · (OCR1A + 1) / f_cpu = ${N} · ${ocr + 1} / 16 MHz = ${sec(ms / 1000)}`,
          `Skift ved hvert ${k}. interrupt: ${k} · ${sec(ms / 1000)} = ${sec(T)}`,
          `To skift pr. periode: f = 1 / (2 · ${sec(T)}) = ${fq(1 / (2 * T))}`,
        ],
        meta: { N, ocr, k },
        link: link('L16/noter/6', 'L16 Timer-interrupts'),
      };
    }

    // 5. time between overflow interrupts with a preloaded TCNT1
    function k5(rng) {
      let f, N, T, steps;
      do {
        f = rng.pick([8e6, 16e6]);
        N = rng.pick([8, 64, 256, 1024]);
        T = rng.pick([5e-3, 10e-3, 20e-3, 25e-3, 50e-3, 0.1, 0.2, 0.25, 0.5, 1, 2]);
        steps = (T * f) / N;
      } while (!isWhole(steps) || steps > 60000 || steps < 1000 || Math.abs(steps - 32768) < 2000);
      steps = Math.round(steps);
      const start = 65536 - steps;
      const c = T0N.indexOf(N);
      const o = (x, why) => W('Cirka ' + sec(x), why);
      return {
        prompt: `CPU-clocken er **${hz(f)}**. Hvor lang tid går der mellem hvert interrupt?`,
        code: `ISR(TIMER1_OVF_vect)\n{\n    TCNT1 = ${start};\n    PORTB ^= 0xFF;\n}\n// i main:\nTCCR1A = 0;                 // Normal mode\nTCCR1B = 0b00000${cs3(c)};\nTCNT1  = ${start};\nTIMSK1 = 0b00000001;        // TOIE1\nsei();`,
        options: mc(rng, o(T), [
          o((start * N) / f, `Timeren starter på ${start} og tæller op til overflow. Antal trin er 65536 − ${start}, ikke ${start}.`),
          o((65536 * N) / f, 'Det er tiden, når timeren starter fra 0. Her sættes TCNT1 i hvert interrupt.'),
          o(2 * T, 'Det er perioden på signalet på port B (to skift). Der spørges om tiden mellem to interrupts.'),
        ], [o(steps / f, 'Prescaleren er glemt.')]),
        solution: [`CS12:10 = ${cs3(c)} → N = ${N}`, `Antal trin til overflow: 65536 − ${start} = ${steps}`, `t = trin · N / f_cpu = ${steps} · ${N} / ${hz(f)} = ${sec(T)}`],
        meta: { f, N, start, T },
        link: link('L13/noter/5', 'L13 Delay-formlen'),
      };
    }

    // 6. Timer 1 mode from TCCR1A and TCCR1B
    const M1 = {
      0: 'Normal, TOP = 0xFFFF',
      1: 'Phase Correct 8 bit, TOP = 255',
      2: 'Phase Correct 9 bit, TOP = 511',
      3: 'Phase Correct 10 bit, TOP = 1023',
      4: 'CTC, TOP = OCR1A',
      5: 'Fast PWM 8 bit, TOP = 255',
      6: 'Fast PWM 9 bit, TOP = 511',
      7: 'Fast PWM 10 bit, TOP = 1023',
      10: 'Phase Correct, TOP = ICR1',
      11: 'Phase Correct, TOP = OCR1A',
      12: 'CTC, TOP = ICR1',
      14: 'Fast PWM, TOP = ICR1',
      15: 'Fast PWM, TOP = OCR1A',
    };
    function k6(rng) {
      const w = Number(rng.pick(Object.keys(M1)));
      const a = w & 3, b = w >> 2;
      const A = (rng.pick([0, 2]) << 6) | a;
      const B = (b << 3) | rng.int(1, 5);
      const txt = (m) => `Mode ${m}: ${M1[m]}`;
      const parts = [8, 4, 2, 1].filter((x) => w & x);
      const sum = parts.length > 1 ? `${parts.join(' + ')} = ${w}` : String(w);
      const wrongs = [];
      const add = (m, why) => { if (M1[m] && m !== w) wrongs.push(W(txt(m), why)); };
      add(a, 'WGM13 og WGM12 i TCCR1B er glemt. De tæller 8 og 4.');
      add((a << 2) | b, 'De to registre er byttet om. TCCR1B har de høje (8 og 4), TCCR1A de lave (2 og 1).');
      for (const m of rng.shuffle(Object.keys(M1).map(Number))) add(m, `Læg vægtene 8, 4, 2 og 1 sammen: WGM13:10 = ${b2(b)}${b2(a)}, og det er ${sum}.`);
      return {
        prompt: 'Hvilken mode kører **Timer 1** i?',
        code: `TCCR1A = ${bin(A)};\nTCCR1B = ${bin(B)};`,
        options: mc(rng, { text: txt(w) }, wrongs),
        solution: [`TCCR1A, de 2 sidste cifre: WGM11 WGM10 = ${b2(a)} (vægt 2 og 1)`, `TCCR1B, bit 4 og 3: WGM13 WGM12 = ${b2(b)} (vægt 8 og 4)`, `Læg sammen: ${sum} → mode ${w}: ${M1[w]}`],
        meta: { w },
        link: link('L15/noter/3', 'L15 mode-tabeller'),
      };
    }

    // 7. pulse width with TOP = ICR1
    function k7(rng) {
      const [N, steps] = rng.pick([[8, 40000], [8, 20000], [64, 5000], [1, 16000], [8, 10000], [64, 2500]]);
      const T = (N * steps) / 16e6;
      const p = rng.pick([5, 10, 20, 25, 30, 40, 60, 70, 75, 80, 90]);
      const ocr = Math.round((p / 100) * (steps - 1));
      const c = T0N.indexOf(N);
      const t = (T * p) / 100;
      const o = (x, why) => W('Cirka ' + sec(x), why);
      return {
        prompt: 'CPU-clocken er **16 MHz**. Hvor lang tid er signalet på OC1A **højt** i hver periode?',
        code: `TCCR1A = 0b10000010;   // COM1A = 10 (non-inverting)\nTCCR1B = 0b00011${cs3(c)};   // mode 14: Fast PWM, TOP = ICR1\nICR1   = ${steps - 1};\nOCR1A  = ${ocr};`,
        options: mc(rng, o(t), [
          o(T - t, 'Det er tiden, signalet er lavt. Non-inverting er højt fra BOTTOM til match.'),
          o(T, 'Det er hele perioden. Signalet er kun højt i duty · perioden.'),
          N > 1 ? o(t / N, 'Prescaleren er glemt.') : null,
        ], [o(2 * t, 'Fast PWM har ingen faktor 2. Det har Phase Correct.'), o(t / 2, 'Der skal ikke divideres med 2.')]),
        solution: [`CS12:10 = ${cs3(c)} → N = ${N}`, `Periode: N · (ICR1 + 1) / f_cpu = ${N} · ${steps} / 16 MHz = ${sec(T)}`, `Duty: OCR1A / ICR1 = ${ocr} / ${steps - 1} ≈ ${p} %`, `Højt i ${p} % af ${sec(T)} = ${sec(t)}`],
        meta: { N, t },
        link: link('L15/noter/3', 'L15 PWM'),
      };
    }

    // 8. loop counter that wraps around
    function k8(rng) {
      const zero = rng.chance(0.4);
      const v = zero ? 0 : rng.pick([rng.int(10, 120), rng.int(130, 240)]);
      const op = zero ? 'DEC' : 'INC';
      const n = 256 - v;
      const o = (x, why) => W(x + ' gange', why);
      const never = W('Løkken stopper aldrig', zero ? 'Første DEC giver 255 (R16 er 8 bit). Derfra tælles der ned til 0, og så stopper den.' : 'R16 er 8 bit, så 255 + 1 = 0. Så er Z = 1, og BRNE hopper ikke.');
      return {
        prompt: 'Hvor mange gange køres **INC R20**?',
        code: `      LDI  R16,${v}\nLOOP: INC  R20\n      ${op}  R16\n      BRNE LOOP`,
        options: zero
          ? mc(rng, o(256), [o(0, 'Testen står til sidst, så løkken kører mindst én gang.'), o(255, 'Den første gang går R16 fra 0 til 255. Derfra er der 255 gange mere: 1 + 255 = 256.'), never])
          : mc(rng, o(n), [o(v, `R16 tæller op fra ${v}, ikke ned. Den bliver 0 efter 256 − ${v} gange.`), o(n - 1, 'Skridtet fra 255 til 0 skal tælles med.'), never]),
        solution: zero
          ? ['DEC på 0 giver 255 (8 bit). Det er ikke 0, så BRNE hopper', 'Derefter tælles der ned fra 255 til 0: 255 gange mere', '1 + 255 = 256 gange']
          : [`BRNE hopper, indtil R16 bliver 0. R16 tæller op: ${v}, ${v + 1}, …, 255, 0`, `Antal: 256 − ${v} = ${n}`],
        meta: { n },
        link: link('L05-06/noter/6', 'L05-06 Delay-løkker'),
      };
    }

    // 9. where does a pushed byte end up?
    function k9(rng) {
      const sp = rng.pick([0x21ff, 0x21ff, 0x1fff, 0x20ff, 0x21f0]);
      const cnt = rng.int(2, 4);
      const i = rng.int(0, cnt - 1);
      const r = 16 + i;
      const addr = sp - i, after = sp - cnt;
      const t = (a, s) => `R${r} ligger på ${hx4(a)}, og SP = ${hx4(s)}`;
      return {
        prompt: `På hvilken adresse i SRAM gemmes **R${r}**, og hvad er **SP** efter koden?`,
        code: `LDI  R20,${hx2(sp >> 8)}\nOUT  SPH,R20\nLDI  R20,${hx2(sp)}\nOUT  SPL,R20\n${Array.from({ length: cnt }, (_, j) => `PUSH R${16 + j}`).join('\n')}`,
        options: mc(rng, { text: t(addr, after) }, [
          W(t(addr - 1, after), 'PUSH skriver først og tæller SP ned bagefter. Den første byte ligger altså på selve startadressen.'),
          W(t(addr, after + 1), 'SP peger på den næste ledige plads, ikke på den sidst gemte byte.'),
          W(t(sp + i, sp + cnt), 'Stacken vokser nedad: PUSH gør SP mindre.'),
        ]),
        solution: [
          `SP starter på ${hx4(sp)}`,
          `PUSH skriver på SP og trækker derefter 1 fra SP. R${r} er nr. ${i + 1}, så den ligger på ${hx4(sp)} − ${i} = ${hx4(addr)}`,
          `${cnt} PUSH i alt: SP = ${hx4(sp)} − ${cnt} = ${hx4(after)}`,
        ],
        meta: { sp, cnt, r },
        link: link('L07/noter', 'L07 Stacken'),
      };
    }

    // 10. SBRS/SBRC: is the next instruction skipped?
    function k10(rng) {
      const x = rng.int(1, 254), b = rng.int(0, 7);
      const op = rng.pick(['SBRS', 'SBRC']);
      const a = rng.int(1, 9) * 10, c = a + rng.int(3, 9) * 10;
      const bit = (x >> b) & 1;
      const skip = op === 'SBRS' ? bit === 1 : bit === 0;
      const kept = skip ? a : c, not = skip ? c : a;
      const rule = op === 'SBRS' ? 'SBRS springer over, hvis bitten er 1 (S = set)' : 'SBRC springer over, hvis bitten er 0 (C = cleared)';
      const did = skip ? 'springes over' : 'udføres';
      return {
        prompt: 'Hvad står der i **R20** efter koden?',
        code: `LDI  R16,${bin(x)}\nLDI  R20,${a}\n${op} R16,${b}\nLDI  R20,${c}\nINC  R20`,
        options: mc(rng, { text: String(kept + 1) }, [
          W(String(not + 1), `${rule}. Bit ${b} er ${bit}, så LDI R20,${c} ${did}.`),
          W(String(kept), 'Højst én instruktion springes over. INC R20 udføres altid.'),
          W(String(not), `Bit ${b} er ${bit}, så LDI R20,${c} ${did}. Og INC R20 udføres altid.`),
        ]),
        solution: [`Bit ${b} i ${bin(x)} er ${bit} (tæl fra højre, det første ciffer er bit 0)`, `${rule} → LDI R20,${c} ${did}`, `R20 = ${kept}, og INC gør den til ${kept + 1}`],
        meta: { bit, skip },
        link: link('L08/noter/4', 'L08 SBRC/SBRS'),
      };
    }

    // 11. the OC pin must be an output
    const OC = { '0A': 'B7', '0B': 'G5', '1A': 'B5', '1B': 'B6', '1C': 'B7', '2A': 'B4', '2B': 'H6', '3A': 'E3', '3B': 'E4', '3C': 'E5', '4A': 'H3', '4B': 'H4', '4C': 'H5', '5A': 'L3', '5B': 'L4', '5C': 'L5' };
    function k11(rng) {
      const oc = rng.pick(Object.keys(OC));
      const [p, b] = OC[oc];
      const o2 = oc[0] + (oc[1] === 'A' ? 'B' : 'A');
      const [p2, bb] = OC[o2];
      return {
        prompt: `Timer ${oc[0]} er sat rigtigt op til at lave et PWM-signal på **OC${oc}**, men der kommer ikke noget ud på benet. Hvilken linje mangler?`,
        options: mc(rng, code(`DDR${p} |= (1<<${b});`), [
          code(`PORT${p} |= (1<<${b});`, `PORT${p} bestemmer værdien, ikke retningen. Benet skal være udgang, og det er DDR${p}.`),
          code(`DDR${p} &= ~(1<<${b});`, 'Det sætter bitten til 0, så benet bliver indgang. Udgang er 1.'),
          code(`DDR${p2} |= (1<<${bb});`, `P${p2}${bb} er OC${o2}. OC${oc} sidder på P${p}${b}.`),
        ]),
        solution: [`OC${oc} sidder på P${p}${b}`, 'Timeren styrer benets værdi, men DDR-bitten skal stadig være 1 (udgang)', `DDR${p} |= (1<<${b});`],
        meta: { oc },
        link: link('L14/noter/4', 'L14 OC-benene'),
      };
    }

    // 12. read ADCSRA
    function k12(rng) {
      const start = rng.int(0, 1), ie = rng.int(0, 1), ps = rng.int(2, 7);
      const v = 0x80 | (start << 6) | (ie << 3) | ps;
      const t = (s, i, p) => `Tænder ADC'en ${s ? 'og starter en konvertering' : 'uden at starte en konvertering'}. Interrupt er slået ${i ? 'til' : 'fra'}, prescaler /${2 ** p}.`;
      return {
        prompt: 'Hvad gør linjen herunder?',
        code: `ADCSRA = ${bin(v)};`,
        options: mc(rng, { text: t(start, ie, ps) }, [
          W(t(1 - start, ie, ps), `ADSC (bit 6) er ${start}. 1 betyder: start en konvertering.`),
          W(t(start, 1 - ie, ps), `ADIE (bit 3) er ${ie}. 1 betyder: giv interrupt, når konverteringen er færdig.`),
          W(t(start, ie, ps === 7 ? 6 : ps + 1), `ADPS2:0 (de 3 sidste cifre) er ${cs3(ps)} = ${ps}, og 2^${ps} = ${2 ** ps}.`),
        ]),
        solution: ['Bit 7 ADEN = 1: tændt', `Bit 6 ADSC = ${start}: ${start ? 'start nu' : 'start ikke endnu'}`, `Bit 3 ADIE = ${ie}: interrupt ${ie ? 'til' : 'fra'}`, `Bit 2–0 ADPS = ${cs3(ps)} = ${ps} → 2^${ps} = ${2 ** ps}, altså /${2 ** ps}`],
        meta: { v },
        link: link('L19/noter', 'L19 ADCSRA'),
      };
    }

    // 13. set, clear and toggle in a row
    function k13(rng) {
      const [a, b, c] = rng.shuffle([0, 1, 2, 3, 4, 5, 6, 7]);
      const v = (rng.int(0, 255) & ~(1 << a)) | (1 << b);
      const r1 = v | (1 << a), r2 = r1 & ~(1 << b), r3 = r2 ^ (1 << c);
      return {
        prompt: 'Hvad står der i **PORTB** efter koden?',
        code: `PORTB  = ${bin(v)};\nPORTB |= (1<<${a});\nPORTB &= ~(1<<${b});\nPORTB ^= (1<<${c});`,
        options: mc(rng, { text: bin(r3) }, [
          W(bin(r3 ^ (1 << a)), `|= (1<<${a}) sætter bit ${a} til 1.`),
          W(bin(r3 ^ (1 << b)), `&= ~(1<<${b}) sætter bit ${b} til 0.`),
          W(bin(r2), `^= (1<<${c}) vender bit ${c}: ${(r2 >> c) & 1} bliver til ${(r3 >> c) & 1}.`),
        ]),
        solution: [`Start: ${bin(v)}`, `|= sætter bit ${a} til 1: ${bin(r1)}`, `&= ~ sætter bit ${b} til 0: ${bin(r2)}`, `^= vender bit ${c}: ${bin(r3)}`],
        meta: { v, a, b, c },
        link: link('L10/noter/7', 'L10 Bit-idiomer'),
      };
    }

    // 14. integer division
    function k14(rng) {
      if (rng.chance(0.35)) {
        const x = rng.int(2, 18) * 50;
        const real = Math.floor((x * 100) / 1023);
        return {
          prompt: '**x** er en ADC-værdi (0–1023), der skal laves om til procent. Hvad bliver **p**?',
          code: `int x = ${x};\nint p = x / 1023 * 100;`,
          options: mc(rng, W('p = 0'), [
            W(`p = ${real}`, 'Det får man, hvis man ganger først: (long)x * 100 / 1023. Her regnes x / 1023 først, og det er 0 som heltal.'),
            W('p = 100', `${x} / 1023 er under 1. Heltalsdivision runder altid ned, så det bliver 0 og ikke 1.`),
            W(`p = ${x * 100}`, 'Der divideres også med 1023.'),
          ]),
          solution: ['/ og * regnes fra venstre mod højre', `${x} / 1023 = 0 (heltal, decimalerne smides væk)`, '0 * 100 = 0', `Rettelse: (long)x * 100 / 1023 = ${real}. Gang først, og brug long, så gangen ikke løber over 16 bit`],
          meta: { kind: 'pct', x },
          link: link('L10/noter', 'L10 Heltal i C'),
        };
      }
      let a, b, c;
      do {
        a = rng.int(7, 60);
        b = rng.int(3, 9);
        c = rng.int(2, 9);
      } while (a % b === 0 || a < b * 2 || Math.floor((a * c) / b) === Math.floor(a / b) * c || b === c);
      const q = Math.floor(a / b), z = q * c;
      return {
        prompt: 'Hvad bliver **z**?',
        code: `int a = ${a}, b = ${b}, c = ${c};\nint z = a / b * c;`,
        options: mc(rng, { text: `z = ${z}` }, [
          W(`z = ${Math.floor((a * c) / b)}`, `Det er a * c / b. Her divideres først: ${a} / ${b} = ${q} (decimalerne smides væk).`),
          W(`z = ${Math.floor(a / (b * c))}`, '/ og * regnes fra venstre mod højre. Det er ikke a / (b * c).'),
          W(`z = ${(q + 1) * c}`, `Heltalsdivision runder altid ned: ${a} / ${b} = ${q}.`),
        ], [W(`z = ${(a % b) * c}`, 'Det er resten (a % b), ikke divisionen.'), W(`z = ${z + 1}`, 'Regn ét skridt ad gangen fra venstre.')]),
        solution: ['/ og * regnes fra venstre mod højre', `${a} / ${b} = ${q} (heltal, decimalerne smides væk)`, `${q} * ${c} = ${z}`],
        meta: { kind: 'z' },
        link: link('L10/noter', 'L10 Heltal i C'),
      };
    }

    // 15. loop variable type
    function k15(rng) {
      const kind = rng.pick(['wrap', 'down', 'int', 'le']);
      const never = (why) => W('Løkken stopper aldrig', why);
      const o = (n, why) => W(n + ' gange', why);
      let decl, opts, sol, L;
      if (kind === 'wrap') {
        L = rng.int(6, 20) * 50 + 10;
        decl = `unsigned char i;\nfor (i = 0; i < ${L}; i++)`;
        opts = mc(rng, never(), [
          o(L, `i er unsigned char og kan højst være 255, så i < ${L} er altid sandt.`),
          o(L % 256, `Tallet ${L} bliver ikke skåret ned til 8 bit. Det er kun i, der er 8 bit.`),
          o(256, `Efter 255 bliver i til 0, og 0 < ${L} er stadig sandt.`),
        ], [o(255, `i bliver 0 efter 255, og 0 < ${L} er stadig sandt.`)]);
        sol = ['unsigned char går fra 0 til 255', `255 + 1 bliver 0, så i når aldrig ${L}`, 'Rettelse: unsigned int i'];
      } else if (kind === 'down') {
        L = rng.int(5, 50);
        decl = `unsigned char i;\nfor (i = ${L}; i >= 0; i--)`;
        opts = mc(rng, never(), [
          o(L + 1, 'Det ville passe, hvis i kunne blive negativ. Men i er unsigned: 0 − 1 = 255.'),
          o(L, 'i >= 0 er også sandt for 0, og i er unsigned, så den bliver aldrig negativ.'),
          o(256, 'Efter 0 kommer 255, og 255 >= 0 er stadig sandt.'),
        ]);
        sol = ['En unsigned variabel er altid 0 eller mere, så i >= 0 er altid sandt', '0 − 1 bliver til 255, og løkken fortsætter', 'Rettelse: signed char i'];
      } else if (kind === 'int') {
        L = rng.int(6, 20) * 50 + 10;
        decl = `unsigned int i;\nfor (i = 0; i < ${L}; i++)`;
        opts = mc(rng, o(L), [
          never(`unsigned int er 16 bit (0–65535), så i kan godt nå ${L}.`),
          o(L + 1, `i går fra 0 til ${L - 1}. Det er ${L} værdier.`),
          o(L - 1, `i starter på 0, så 0 til ${L - 1} er ${L} værdier.`),
        ]);
        sol = [`unsigned int er 16 bit, så i kan godt nå ${L}`, `i går fra 0 til ${L - 1}: ${L} gange`];
      } else {
        L = rng.int(20, 200);
        decl = `unsigned char i;\nfor (i = 0; i <= ${L}; i++)`;
        opts = mc(rng, o(L + 1), [
          o(L, `Der står <=, så ${L} er også med: 0 til ${L} er ${L + 1} værdier.`),
          o(L - 1, `0 til ${L} er ${L + 1} værdier.`),
          never(`${L} er under 255, så i når forbi ${L}, og løkken stopper.`),
        ]);
        sol = [`i går fra 0 til og med ${L}, fordi der står <=`, `Antal: ${L} + 1 = ${L + 1}`];
      }
      return {
        prompt: 'Hvor mange gange køres indholdet i løkken?',
        code: `${decl}\n{\n    SendChar('A');\n}`,
        options: opts,
        solution: sol,
        meta: { kind, L },
        link: link('L10/noter', 'L10 Datatyper'),
      };
    }

    // 16. find the bug in an interrupt program
    function k16(rng) {
      const n = rng.int(0, 3), m = (n + 1) % 4;
      const bug = rng.pick(['sei', 'eimsk', 'vect', 'ddr']);
      const T = {
        sei: 'sei() mangler, så alle interrupts er slået fra.',
        eimsk: `EIMSK tænder et andet interrupt end INT${n}.`,
        vect: 'ISR\'en hører til et andet interrupt (forkert vektornavn).',
        ddr: 'Port B er sat til indgang, så lysdioderne ikke kan styres.',
      };
      const fine = {
        sei: 'sei() står i koden, så I-bitten er 1.',
        eimsk: `EIMSK = ${bin(1 << n)} har bit ${n} sat, og det er INT${n}.`,
        vect: `Navnet INT${n}_vect passer til INT${n}.`,
        ddr: 'DDRB = 0xFF gør alle ben på port B til udgange.',
      };
      const fix = { sei: 'skriv sei(); før while (1)', eimsk: `EIMSK = ${bin(1 << n)};`, vect: `ISR(INT${n}_vect)`, ddr: 'DDRB = 0xFF;' };
      return {
        prompt: `Hvert tryk på knappen på **INT${n}** (PD${n}) skal skifte lysdioderne på port B, men det virker ikke. Hvad er fejlen?`,
        code: `ISR(INT${bug === 'vect' ? m : n}_vect)\n{\n    PORTB ^= 0xFF;\n}\nint main(void)\n{\n    DDRB  = ${bug === 'ddr' ? '0x00' : '0xFF'};\n    PORTD = ${bin(1 << n)};   // pull-up på PD${n}\n    EICRA = ${bin(2 << (2 * n))};   // INT${n}: faldende kant\n    EIMSK = ${bin(1 << (bug === 'eimsk' ? m : n))};\n${bug === 'sei' ? '' : '    sei();\n'}    while (1) {}\n}`,
        options: mc(rng, { text: T[bug] }, Object.keys(T).filter((k) => k !== bug).map((k) => W(T[k], fine[k]))),
        solution: ['Tjek fire ting: navnet på ISR\'en, udgang i DDR, bitten i EIMSK og sei()', `Her er fejlen: ${T[bug]}`, `Rettelse: ${fix[bug]}`],
        meta: { bug, n },
        link: link('L16/noter/3', 'L16 Enable'),
      };
    }

    // 17. UBRR → baud, with and without U2X
    function k17(rng) {
      const f = rng.pick([8e6, 16e6]);
      const u2x = rng.int(0, 1);
      const d = u2x ? 8 : 16;
      const baud = rng.pick([2400, 4800, 9600, 19200, 38400]);
      const ubrr = Math.round(f / (d * baud)) - 1;
      const real = f / (d * (ubrr + 1));
      const o = (x, why) => W(`Cirka ${s3(x)} baud`, why);
      return {
        prompt: `CPU-clocken er **${hz(f)}**. Hvilken baud rate får USART0?`,
        code: `UCSR0A = ${bin(u2x << 1)};\nUBRR0  = ${ubrr};`,
        options: mc(rng, o(real), [
          o(f / ((24 - d) * (ubrr + 1)), `U2X0 (bit 1 i UCSR0A) er ${u2x}, så der deles med ${d}, ikke ${24 - d}.`),
          o(real / 10, 'Det er cirka antal tegn pr. sekund (10 bit pr. ramme), ikke baud rate.'),
          o(f / (4 * (ubrr + 1)), `Der deles med ${d} · (UBRR + 1).`),
        ]),
        solution: [`U2X0 = bit 1 i UCSR0A = ${u2x} → del med ${d}`, `baud = f_cpu / (${d} · (UBRR + 1)) = ${hz(f)} / (${d} · ${ubrr + 1}) ≈ ${F.num(real, { maxSig: 4 })}`, `Standardværdien tæt på er ${baud} baud`],
        meta: { f, u2x, ubrr },
        link: link('L17-18/noter/6', 'L17-18 baud rate'),
      };
    }

    // 18. bits on the line → byte (LSB first)
    const reverse = (s) => s.split('').reverse().join('');
    function k18(rng) {
      let v, rev;
      do {
        v = rng.pick([rng.int(65, 90), rng.int(97, 122), rng.int(48, 57)]);
        rev = parseInt(reverse(v.toString(2).padStart(8, '0')), 2);
      } while (rev === v || rev === (~v & 0xff));
      const bits = v.toString(2).padStart(8, '0');
      const line = reverse(bits);
      return {
        prompt: `En UART (8N1) sender ét tegn. På linjen ses disse 10 bit, den første til venstre: **0 ${line} 1**. Hvilken byte er sendt?`,
        options: mc(rng, { text: hx2(v) }, [
          W(hx2(rev), 'Den mindst betydende bit (LSB) sendes først, så de 8 databit skal læses baglæns.'),
          W(hx2(~v), 'Bitsene sendes ikke omvendt: høj = 1, lav = 0.'),
          W(hx2(v << 1), 'Startbitten (det første 0) er taget med som databit.'),
        ], [W(hx2((v >> 1) | 0x80), 'Stopbitten (det sidste 1) er taget med som databit.')]),
        solution: ['Den første bit (0) er startbitten, den sidste (1) er stopbitten', `De 8 databit på linjen: ${line}, LSB først`, `Læs dem baglæns: ${bits} = ${hx2(v)} (tegnet ${String.fromCharCode(v)})`],
        meta: { v },
        link: link('L17-18/noter/2', 'L17-18 Frameformat'),
      };
    }

    // 19. temperature sensor on the ADC
    function k19(rng) {
      const name = { 5: 'AVCC = 5 V', 2.56: 'den interne 2,56 V', 1.1: 'den interne 1,1 V' };
      const vr = rng.pick([5, 2.56, 1.1]);
      let T;
      do T = rng.int(15, 95); while (Math.abs((((T * 0.01 * 1023) / vr) % 1) - 0.5) < 0.01); // not exactly between two values
      const x = Math.round((T * 0.01 * 1023) / vr);
      const others = [5, 2.56, 1.1].filter((r) => r !== vr);
      const whyRef = (r) => `Regnet med ${F.num(r)} V som reference. Her er den ${F.num(vr)} V.`;
      const head = `En temperatursensor giver **10 mV pr. °C** (0 °C = 0 V) og måles med ADC'en (10 bit) med **${name[vr]}** som reference.`;
      if (rng.chance(0.5)) {
        const t = (r) => (x * r * 100) / 1023;
        const o = (v, why) => W(`Cirka ${Math.round(v)} °C`, why);
        return {
          prompt: `${head} ADC-værdien er **${x}**. Hvad er temperaturen?`,
          options: mc(rng, o(t(vr)), [...others.map((r) => o(t(r), whyRef(r))), o(t(vr) / 2, 'Der er ingen faktor 2.')], [o(t(vr) * 2, 'Der er ingen faktor 2.'), o(t(vr) * 3, 'Regn først spændingen, og del så med 10 mV.')]),
          solution: [`Vin = N · Vref / 1023 = ${x} · ${F.num(vr)} / 1023 = ${s3(t(vr) / 100)} V`, `10 mV pr. °C: ${s3(t(vr) / 100)} V / 0,01 V ≈ ${Math.round(t(vr))} °C`],
          meta: { back: true, vr, x, T },
          link: link('L19/noter', 'L19 Grundformler'),
        };
      }
      const n = (r) => (T * 0.01 * 1023) / r;
      const o = (v, why) => W(`Cirka ${Math.round(v)}`, why);
      return {
        prompt: `${head} Temperaturen er **${T} °C**. Hvad bliver ADC-værdien?`,
        options: mc(rng, o(n(vr)), [...others.map((r) => o(n(r), whyRef(r))), o(n(vr) / 4, 'Det er 8-bit værdien. ADC\'en giver 10 bit (0–1023).')], [o(n(vr) / 2, 'Der er ingen faktor 2.'), o(n(vr) / 3, 'Regn først spændingen, og brug så N = Vin · 1023 / Vref.')]),
        solution: [`Vin = ${T} · 10 mV = ${F.num(T / 100)} V`, `N = Vin · 1023 / Vref = ${F.num(T / 100)} · 1023 / ${F.num(vr)} ≈ ${x}`],
        meta: { back: false, vr, x, T },
        link: link('L19/noter', 'L19 Grundformler'),
      };
    }

    // 20. timer as a counter of external pulses
    function k20(rng) {
      let start, k;
      do {
        start = rng.int(150, 250);
        k = rng.int(20, 180);
      } while (start + k < 258);
      const end = start + k - 256;
      return {
        prompt: `Der kommer **${k} pulser** på benet T0 (PD7). Hvad står der i **TCNT0** bagefter?`,
        code: `TCCR0A = 0;             // Normal mode\nTCCR0B = 0b00000111;    // CS02:00 = 111\nTCNT0  = ${start};`,
        options: mc(rng, { text: String(end) }, [
          W(String(start + k), 'TCNT0 er 8 bit og kan højst være 255. Efter 255 starter den forfra fra 0.'),
          W(String(k), `Der tælles videre fra ${start}, ikke fra 0.`),
          W('Det afhænger af CPU-clocken', 'CS02:00 = 111 betyder ekstern clock: timeren tæller pulser på T0, ikke CPU-clocken.'),
        ]),
        solution: ['CS02:00 = 111: ekstern clock på T0, stigende kant. Én puls = ét trin', `${start} + ${k} = ${start + k}`, `8 bit: ${start + k} − 256 = ${end} (og TOV0 bliver 1)`],
        meta: { start, k, end },
        link: link('L13/noter/3', 'L13 Clock-valg'),
      };
    }

    // 21. ASCII and strings
    function k21(rng) {
      const kind = rng.pick(['send', 'recv', 'str']);
      const d = rng.int(1, 9);
      const L = link('L17-18/noter/9', 'L17-18 Tekst og tal');
      if (kind === 'send') {
        const o = (x, why) => W(String(x), why);
        return {
          prompt: 'Hvilken talværdi bliver sendt (lagt i UDR0)?',
          code: `unsigned char x = ${d};\nSendChar(x + '0');`,
          options: mc(rng, o(48 + d), [o(d, "'0' er tegnet nul, og det har værdien 48. Det er ikke tallet 0."), o(65 + d, "65 er 'A'. '0' er 48."), o(48, `x skal lægges til: 48 + ${d}.`)]),
          solution: ["'0' har ASCII-værdien 48", `48 + ${d} = ${48 + d}, og det er tegnet '${d}'`, 'Sådan laver man ét ciffer om til et tegn, der kan læses i terminalen'],
          meta: { kind, d },
          link: L,
        };
      }
      if (kind === 'recv') {
        const o = (x, why) => W(`x = ${x}`, why);
        return {
          prompt: `Brugeren trykker på tasten **${d}** i terminalen. Hvad bliver **x**?`,
          code: "char c = ReadChar();\nunsigned char x = c - '0';",
          options: mc(rng, o(d), [o(48 + d, `Det er værdien af c (tegnet '${d}'). Der trækkes 48 fra.`), o(96 + d, "Der skal trækkes 48 ('0') fra, ikke lægges til."), o(0, `c er tegnet '${d}' = ${48 + d}, ikke tegnet '0'.`)]),
          solution: [`Tegnet '${d}' har ASCII-værdien ${48 + d}`, `'0' er 48, så x = ${48 + d} − 48 = ${d}`, 'Sådan laver man et modtaget ciffer om til et tal'],
          meta: { kind, d },
          link: L,
        };
      }
      const s = rng.pick(['Viggo', 'Start', 'ADC', 'Timer', 'Hej', 'Motor', 'Klar', 'Temperatur', 'Eksamen']);
      const n = s.length;
      const o = (x, why) => W(`${x} byte`, why);
      return {
        prompt: 'Hvor meget fylder **s** i hukommelsen?',
        code: `char s[] = "${s}";`,
        options: mc(rng, o(n + 1), [o(n, 'Det afsluttende NUL (0) er glemt. Det fylder også 1 byte.'), o(2 * n, 'En char er 1 byte, ikke 2.'), o(n + 2, 'Anførselstegnene gemmes ikke. Der er kun ét NUL til sidst.')]),
        solution: [`"${s}" har ${n} tegn på 1 byte hver`, 'En tekststreng slutter altid med NUL (0), som fylder 1 byte', `${n} + 1 = ${n + 1} byte`],
        meta: { kind, s },
        link: L,
      };
    }

    // 22. _delay_ms with the wrong F_CPU
    function k22(rng) {
      const [fd, fr] = rng.pick([[16e6, 8e6], [8e6, 16e6], [16e6, 4e6], [4e6, 16e6], [16e6, 2e6], [2e6, 16e6], [8e6, 2e6]]);
      const ms = rng.pick([100, 200, 400, 500, 1000]);
      const real = (ms * fd) / fr;
      const fast = fr > fd;
      const ratio = `${hz(fd)} / ${hz(fr)} = ${F.num(fd / fr)}`;
      const o = (x, why) => W(`${F.num(x)} ms`, why);
      return {
        prompt: `Koden herunder køres på en ATmega2560, hvor CPU-clocken i virkeligheden er **${hz(fr)}**. Hvor lang bliver ventetiden?`,
        code: `#define F_CPU ${fd}\n#include <util/delay.h>\n...\n_delay_ms(${ms});`,
        options: mc(rng, o(real), [
          o(ms, `Det passer kun, hvis clocken er ${hz(fd)}, som F_CPU siger. Den er ${hz(fr)}.`),
          o((ms * fr) / fd, `Omvendt: clocken er ${fast ? 'hurtigere' : 'langsommere'}, end F_CPU siger, så ventetiden bliver ${fast ? 'kortere' : 'længere'}.`),
          o(real * 2, `Tiden skal ganges med ${ratio}.`),
        ], [o(real / 2, `Tiden skal ganges med ${ratio}.`), o(real * 4, `Tiden skal ganges med ${ratio}.`)]),
        solution: [`Compileren regner antal cyklusser ud fra F_CPU = ${hz(fd)}`, `Cyklusserne udføres med ${hz(fr)}, så ventetiden bliver ${fast ? 'kortere' : 'længere'}`, `Tid = ${F.num(ms)} ms · ${hz(fd)} / ${hz(fr)} = ${F.num(real)} ms`],
        meta: { fd, fr, ms, real },
        link: link('L10/noter/5', 'L10 Delay i C'),
      };
    }

    return [
      ['g3-kanal', 'ADC: kanal og reference fra kode', 10, k1],
      ['g3-ramme', 'UART: rammeformat fra UCSRnC', 10, k2],
      ['g3-graense', 'ADC: grænse i volt med ADCH', 11, k3],
      ['g3-blink', 'Timer-interrupt: blinkfrekvens', 12, k4],
      ['g3-ovftid', 'Timer 1: tid mellem overflows', 11, k5],
      ['g3-wgm1', 'Timer 1: mode fra WGM-bits', 10, k6],
      ['g3-puls', 'PWM: pulsens længde', 11, k7],
      ['g3-rundt', 'Assembly: tæller der løber rundt', 9, k8],
      ['g3-stackadr', 'Stack: adresse og SP efter PUSH', 10, k9],
      ['g3-skip', 'Assembly: SBRS og SBRC', 9, k10],
      ['g3-ocben', 'PWM: OC-benet skal være udgang', 8, k11],
      ['g3-adcsra', 'ADC: læs ADCSRA', 10, k12],
      ['g3-bits', 'C: sæt, nulstil og vend bits', 9, k13],
      ['g3-heltal', 'C: heltalsdivision', 8, k14],
      ['g3-loekke', 'C: løkkevariablens type', 9, k15],
      ['g3-fejl', 'Interrupt: find fejlen', 10, k16],
      ['g3-baud', 'UART: baud rate fra UBRR', 10, k17],
      ['g3-linje', 'UART: aflæs bits på linjen', 9, k18],
      ['g3-sensor', 'ADC: temperatursensor', 11, k19],
      ['g3-pulser', 'Timer: tæl eksterne pulser', 9, k20],
      ['g3-ascii', 'ASCII og tekststrenge', 8, k21],
      ['g3-fcpu', 'C: _delay_ms og F_CPU', 9, k22],
    ].map(([id, title, points, fn]) => ({ id, title, points, make: fn }));
  }

  const api = { make };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (g.TRAIN = g.TRAIN || {}).exam3 = api;
})(this);
