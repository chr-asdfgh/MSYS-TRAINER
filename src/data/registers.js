// Register look-up: register and bit names (TCCR0A, WGM02:00, CS12, ADMUX, UCSZ01 …) can be
// clicked anywhere in the app. resolve(name) gives the pop-up: the register's bit table, what the
// bits do (mode, prescaler, COM tables …) and links to the lesson that explains it.
// timerBitsPage() is the "Timer-bits" page under Opslag with all timer tables in one place.
// Bit positions follow the ATmega2560 datasheet; formulas and wording follow the notes.
(function (g) {
  'use strict';

  // ---------- which words are register / bit names ----------
  const TOKEN_RE = new RegExp(
    '\\b(?:' +
      [
        'TCCR[0-5n][ABC]',
        'TIMSK[0-5n]',
        'TIFR[0-5n]',
        'TCNT[0-5n]',
        'OCR[0-5n][ABCx]',
        'ICR[1345n]',
        'WGM(?:[0-5n][0-3](?::[0-5n]?[0-3])?|[0-3]:[0-3])',
        'CS[0-5n][0-2](?::[0-5n]?[0-2])?',
        'COM[0-5n][ABCx](?:[01](?::[01])?)?',
        'TOIE[0-5n]',
        'OCIE[0-5n][ABC]',
        'TOV[0-5n]',
        'OCF[0-5n][ABC]',
        'ICIE[1345n]',
        'ICF[1345n]',
        'ADMUX',
        'ADCSR[AB]',
        'ADC[HLW]',
        'REFS[01](?::0)?',
        'ADLAR',
        'MUX[0-5](?::0)?',
        'ADEN',
        'ADSC',
        'ADATE',
        'ADIF',
        'ADIE',
        'ADPS[0-2](?::0)?',
        'ADTS[0-2](?::0)?',
        'UCSR[0-3n][ABC]',
        'UBRR[0-3n]',
        'UDR[0-3n]',
        'RXCIE[0-3n]',
        'TXCIE[0-3n]',
        'UDRIE[0-3n]',
        'RXEN[0-3n]',
        'TXEN[0-3n]',
        'RXC[0-3n]',
        'TXC[0-3n]',
        'UDRE[0-3n]',
        'U2X[0-3n]',
        'FE[0-3n]',
        'DOR[0-3n]',
        'UPE[0-3n]',
        'UCSZ[0-3n][0-2](?::[0-3n]?[0-2])?',
        'UPM[0-3n][01](?::[0-3n]?[01])?',
        'USBS[0-3n]',
        'UMSEL[0-3n][01]?',
        'EICR[AB]',
        'EIMSK',
        'EIFR',
        'ISC[0-7n][01](?::[0-7n]?[01])?',
        'INTF[0-7n]',
        'SREG',
        'SPH',
        'SPL',
        'DDR[A-L]',
        'PORT[A-L]',
        'PIN[A-L]',
      ].join('|') +
      ')\\b',
    'g'
  );

  // ---------- small markdown builders ----------
  const BITHEAD = '| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |\n|---|---|---|---|---|---|---|---|---|';
  const bt = (name, bits) => `${BITHEAD}\n| ${name} | ${bits.join(' | ')} |`;
  const table = (head, rows) => `| ${head.join(' | ')} |\n|${head.map(() => '---').join('|')}|\n${rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}`;
  const T = (n) => (n == null ? 'n' : String(n));
  const is8 = (n) => n === 0 || n === 2;
  const num = (s) => (s === 'n' || s === 'x' || s == null ? null : Number(s));
  const L = (id, sec, label) => ({ href: `#/lektion/${id}/noter/${sec}`, label });
  const TIMERPAGE = { href: '#/opslag/timer-bits', label: 'Alle timer-bits samlet (Opslag)' };
  const OC = { 0: ['PB7', 'PG5', null], 1: ['PB5', 'PB6', 'PB7'], 2: ['PB4', 'PH6', null], 3: ['PE3', 'PE4', 'PE5'], 4: ['PH3', 'PH4', 'PH5'], 5: ['PL3', 'PL4', 'PL5'] };

  // ---------- timers ----------
  function aBits(t, eight) {
    return eight
      ? [`COM${t}A1`, `COM${t}A0`, `COM${t}B1`, `COM${t}B0`, '–', '–', `WGM${t}1`, `WGM${t}0`]
      : [`COM${t}A1`, `COM${t}A0`, `COM${t}B1`, `COM${t}B0`, `COM${t}C1`, `COM${t}C0`, `WGM${t}1`, `WGM${t}0`];
  }
  function bBits(t, eight) {
    return eight ? [`FOC${t}A`, `FOC${t}B`, '–', '–', `WGM${t}2`, `CS${t}2`, `CS${t}1`, `CS${t}0`] : [`ICNC${t}`, `ICES${t}`, '–', `WGM${t}3`, `WGM${t}2`, `CS${t}2`, `CS${t}1`, `CS${t}0`];
  }
  // n = null: both kinds (Timer 0/2 and Timer 1/3/4/5)
  function tccr(n, which) {
    const f = which === 'A' ? aBits : bBits;
    if (n != null) return bt(`TCCR${n}${which}`, f(n, is8(n)));
    return `${bt(`TCCRn${which} (Timer 0, 2)`, f('n', true))}\n\n${bt(`TCCRn${which} (Timer 1, 3, 4, 5)`, f('n', false))}`;
  }

  function wgm8(n) {
    const t = T(n);
    return `**Mode-tabel, Timer 0 og 2 (8 bit).** WGM${t}2 ligger i TCCR${t}B (bit 3), WGM${t}1:0 i TCCR${t}A (bit 1:0).\n\n${table(
      ['Mode', `WGM${t}2:0`, 'Type', 'TOP'],
      [
        ['0', '000', 'Normal', '0xFF'],
        ['1', '001', 'Phase Correct PWM', '0xFF'],
        ['2', '010', 'CTC', `OCR${t}A`],
        ['3', '011', 'Fast PWM', '0xFF'],
        ['4', '100', '(reserveret)', '–'],
        ['5', '101', 'Phase Correct PWM', `OCR${t}A`],
        ['6', '110', '(reserveret)', '–'],
        ['7', '111', 'Fast PWM', `OCR${t}A`],
      ]
    )}`;
  }
  function wgm16(n) {
    const t = T(n);
    const r = (m, type, top) => [String(m), m.toString(2).padStart(4, '0'), type, top];
    return `**Mode-tabel, Timer 1, 3, 4, 5 (16 bit).** WGM${t}3:2 ligger i TCCR${t}B (bit 4:3), WGM${t}1:0 i TCCR${t}A (bit 1:0).\n\n${table(
      ['Mode', `WGM${t}3:0`, 'Type', 'TOP'],
      [
        r(0, 'Normal', '0xFFFF'),
        r(1, 'Phase Correct PWM 8 bit', '0x00FF'),
        r(2, 'Phase Correct PWM 9 bit', '0x01FF'),
        r(3, 'Phase Correct PWM 10 bit', '0x03FF'),
        r(4, 'CTC', `OCR${t}A`),
        r(5, 'Fast PWM 8 bit', '0x00FF'),
        r(6, 'Fast PWM 9 bit', '0x01FF'),
        r(7, 'Fast PWM 10 bit', '0x03FF'),
        r(8, 'Phase and Frequency Correct PWM', `ICR${t}`),
        r(9, 'Phase and Frequency Correct PWM', `OCR${t}A`),
        r(10, 'Phase Correct PWM', `ICR${t}`),
        r(11, 'Phase Correct PWM', `OCR${t}A`),
        r(12, 'CTC', `ICR${t}`),
        r(13, '(reserveret)', '–'),
        r(14, 'Fast PWM', `ICR${t}`),
        r(15, 'Fast PWM', `OCR${t}A`),
      ]
    )}`;
  }
  const wgmFor = (n) => (n == null ? `${wgm8(null)}\n\n${wgm16(null)}` : is8(n) ? wgm8(n) : wgm16(n));

  const CS_OTHER = ['/1', '/8', '/64', '/256', '/1024'];
  const CS_T2 = ['/1', '/8', '/32', '/64', '/128', '/256', '/1024'];
  const STEP = { 1: '62,5 ns', 8: '0,5 µs', 32: '2 µs', 64: '4 µs', 128: '8 µs', 256: '16 µs', 1024: '64 µs' };
  const code3 = (i) => i.toString(2).padStart(3, '0');
  function csTable(n) {
    const t = T(n);
    const intro = `**Prescaler: CS${t}2:0 = de 3 nederste bit i TCCR${t}B.** Ét trin tager N / f_cpu. Uden CS-bit (000) står timeren stille.`;
    if (n === 2)
      return `${intro} Timer 2 har sin egen liste.\n\n${table(['CS22:0', 'Prescaler', 'Ét trin ved 16 MHz'], [['000', 'stoppet (ingen clock)', '–']].concat(CS_T2.map((p, i) => [code3(i + 1), p, STEP[p.slice(1)]])))}`;
    if (n != null)
      return `${intro}\n\n${table(
        [`CS${t}2:0`, 'Prescaler', 'Ét trin ved 16 MHz'],
        [['000', 'stoppet (ingen clock)', '–']].concat(
          CS_OTHER.map((p, i) => [code3(i + 1), p, STEP[p.slice(1)]]),
          [
            ['110', `ekstern clock på T${t}-ben, faldende kant`, '–'],
            ['111', `ekstern clock på T${t}-ben, stigende kant`, '–'],
          ]
        )
      )}`;
    return `${intro} Fra kode 011 og op har Timer 2 andre værdier.\n\n${table(
      ['CSn2:0', 'Timer 0, 1, 3, 4, 5', 'Timer 2', 'Ét trin ved 16 MHz (Timer 0, 1, 3, 4, 5)'],
      [['000', 'stoppet (ingen clock)', 'stoppet', '–']].concat(
        [0, 1, 2, 3, 4].map((i) => [code3(i + 1), CS_OTHER[i], CS_T2[i], STEP[CS_OTHER[i].slice(1)]]),
        [
          ['110', 'ekstern clock på Tn-ben, faldende kant', '/256', '–'],
          ['111', 'ekstern clock på Tn-ben, stigende kant', '/1024', '–'],
        ]
      )
    )}`;
  }

  function comTables(n, ch) {
    const t = T(n);
    const x = ch && ch !== 'x' ? ch : 'x';
    const where = n == null ? 'COMnA1:0 = bit 7:6, COMnB1:0 = bit 5:4 (Timer 1, 3, 4, 5 også COMnC1:0 = bit 3:2) i TCCRnA' : `COM${t}A1:0 = bit 7:6, COM${t}B1:0 = bit 5:4${is8(n) ? '' : `, COM${t}C1:0 = bit 3:2`} i TCCR${t}A`;
    const h = [`COM${t}${x}1:0`, 'Virkning på OC-benet'];
    return `**COM-bit: hvad OC-benet gør.** ${where}. Der er tre tabeller, én pr. slags mode.\n\n**Normal og CTC (non-PWM):**\n\n${table(h, [
      ['00', 'frakoblet (almindeligt port-ben)'],
      ['01', '**Toggle** på compare match'],
      ['10', 'Clear (0) på match'],
      ['11', 'Set (1) på match'],
    ])}\n\n**Fast PWM:**\n\n${table(h, [
      ['00', 'frakoblet'],
      ['01', 'kun med TOP = OCRnA (mode 7 / 15): toggle på OCnA. Ellers frakoblet'],
      ['10', '**Non-inverting:** clear på match, set ved BOTTOM'],
      ['11', '**Inverting:** set på match, clear ved BOTTOM'],
    ])}\n\n**Phase Correct:**\n\n${table(h, [
      ['00', 'frakoblet'],
      ['01', 'kun med TOP = OCRnA: toggle på OCnA. Ellers frakoblet'],
      ['10', 'clear på match ved optælling, set ved nedtælling (non-inverting)'],
      ['11', 'set på match ved optælling, clear ved nedtælling (inverting)'],
    ])}`;
  }

  function ocPins(n) {
    if (n != null) {
      const rows = ['A', 'B', 'C'].map((c, i) => (OC[n][i] ? [`OC${n}${c}`, OC[n][i]] : null)).filter(Boolean);
      return `**OC-benene for Timer ${n}.** Husk DDR-bit = 1 på benet, ellers kommer der intet ud.\n\n${table(['Ben', 'Port-ben'], rows)}`;
    }
    return `**OC-benene.** Husk DDR-bit = 1 på benet, ellers kommer der intet ud.\n\n${table(['Timer', 'A', 'B', 'C'], Object.keys(OC).map((k) => [k].concat(OC[k].map((p) => p || '–'))))}`;
  }

  function timskBits(t, eight) {
    return eight ? ['–', '–', '–', '–', '–', `OCIE${t}B`, `OCIE${t}A`, `TOIE${t}`] : ['–', '–', `ICIE${t}`, '–', `OCIE${t}C`, `OCIE${t}B`, `OCIE${t}A`, `TOIE${t}`];
  }
  function tifrBits(t, eight) {
    return eight ? ['–', '–', '–', '–', '–', `OCF${t}B`, `OCF${t}A`, `TOV${t}`] : ['–', '–', `ICF${t}`, '–', `OCF${t}C`, `OCF${t}B`, `OCF${t}A`, `TOV${t}`];
  }
  function timsk(n) {
    const t = T(n);
    const regs =
      n != null
        ? `${bt(`TIMSK${n}`, timskBits(n, is8(n)))}\n\n${bt(`TIFR${n}`, tifrBits(n, is8(n)))}`
        : `${bt('TIMSKn (Timer 0, 2)', timskBits('n', true))}\n\n${bt('TIMSKn (Timer 1, 3, 4, 5)', timskBits('n', false))}\n\n${bt('TIFRn (Timer 0, 2)', tifrBits('n', true))}\n\n${bt('TIFRn (Timer 1, 3, 4, 5)', tifrBits('n', false))}`;
    const rows = [
      ['0', `TOIE${t}`, `TOV${t}`, 'overflow', `TIMER${t}_OVF_vect`],
      ['1', `OCIE${t}A`, `OCF${t}A`, 'compare match A', `TIMER${t}_COMPA_vect`],
      ['2', `OCIE${t}B`, `OCF${t}B`, 'compare match B', `TIMER${t}_COMPB_vect`],
    ];
    if (!is8(n)) rows.push(['3', `OCIE${t}C`, `OCF${t}C`, 'compare match C', `TIMER${t}_COMPC_vect`], ['5', `ICIE${t}`, `ICF${t}`, 'input capture (ikke pensum)', `TIMER${t}_CAPT_vect`]);
    return `**TIMSK${t} = lokal enable, TIFR${t} = flag.** Enable-bit og flag ligger på samme bitplads. Interruptet kommer kun, hvis både enable-bitten og I i SREG (sei()) er 1.\n\n${regs}\n\n${table(['Bit', `Enable (TIMSK${t})`, `Flag (TIFR${t})`, 'Interrupt ved', 'ISR-navn'], rows)}\n\nFlaget nulstilles automatisk, når ISR'en kører. Uden interrupt (polling) nulstiller du det selv: **skriv 1** til bitten, fx \`TIFR${t} = (1<<TOV${t});\`.`;
  }

  const TIMER_LINKS = {
    reg: L('L13', '3', 'L13 §3: timer-registrene'),
    ctc: L('L14', '3', 'L14 §3: CTC mode-bits'),
    pwm: L('L15', '3', 'L15 §3: PWM mode-tabeller'),
    com: L('L15', '4', 'L15 §4: COM i PWM'),
    comCtc: L('L14', '3', 'L14 §3: COM i CTC'),
    oc: L('L14', '4', 'L14 §4: OC-benene'),
    int: L('L16', '6', 'L16 §6: timer-interrupts'),
    flag: L('L13', '4', 'L13 §4: overflow-flaget'),
    delay: L('L13', '5', 'L13 §5: delay-formlen'),
  };

  function timerName(n) {
    return n == null ? 'Timer n' : `Timer ${n} (${is8(n) ? 8 : 16} bit)`;
  }

  // range like "2:00", "3:10" or single bit "2" → list of bit numbers
  function bitRange(hi, lo) {
    const a = Number(hi);
    const b = lo == null ? a : Number(lo);
    const out = [];
    for (let i = a; i >= b; i--) out.push(i);
    return out;
  }

  const TIMER = {
    tccrA(n) {
      const t = T(n);
      return {
        title: `TCCR${t}A: Timer/Counter ${t} Control Register A`,
        md: `${timerName(n)}. **COM-bittene** (bit 7:${is8(n) ? 4 : 2}) bestemmer, hvad OC-benene gør. **WGM${t}1:0** (bit 1:0) er de nederste mode-bit. Resten af mode-bittene ligger i TCCR${t}B.\n\n${tccr(n, 'A')}\n\n${wgmFor(n)}\n\n${comTables(n)}\n\n${ocPins(n)}`,
        links: [TIMER_LINKS.reg, TIMER_LINKS.pwm, TIMER_LINKS.com, TIMERPAGE],
      };
    },
    tccrB(n) {
      const t = T(n);
      return {
        title: `TCCR${t}B: Timer/Counter ${t} Control Register B`,
        md: `${timerName(n)}. **CS${t}2:0** (bit 2:0) vælger prescaleren og starter timeren. **WGM${t}2**${is8(n) ? ' (bit 3)' : n == null ? '' : ` og **WGM${t}3** (bit 4:3)`} er de øverste mode-bit. ${is8(n) ? `FOC${t}A/B` : n == null ? 'FOC, ICNC og ICES' : `ICNC${t} og ICES${t}`} er ikke pensum.\n\n${tccr(n, 'B')}\n\n${csTable(n)}\n\n${wgmFor(n)}`,
        links: [TIMER_LINKS.reg, TIMER_LINKS.ctc, TIMER_LINKS.pwm, TIMERPAGE],
      };
    },
    tccrC(n) {
      const t = T(n);
      return {
        title: `TCCR${t}C: Timer/Counter ${t} Control Register C`,
        md: `Kun Timer 1, 3, 4, 5. Indeholder FOC${t}A/B/C (*Force Output Compare*), som ikke er pensum. Mode og prescaler står i TCCR${t}A og TCCR${t}B.\n\n${bt(`TCCR${t}C`, [`FOC${t}A`, `FOC${t}B`, `FOC${t}C`, '–', '–', '–', '–', '–'])}`,
        links: [TIMER_LINKS.reg, TIMERPAGE],
      };
    },
    wgm(n, hl) {
      const t = T(n);
      return {
        title: `WGM: mode-bit (Waveform Generation Mode), ${timerName(n)}`,
        md: `WGM-bittene vælger mode: Normal, CTC eller PWM, og dermed TOP. De er **delt over to registre**: de nederste i TCCR${t}A, de øverste i TCCR${t}B.\n\n${tccr(n, 'A')}\n\n${tccr(n, 'B')}\n\n${wgmFor(n)}`,
        hl,
        links: [TIMER_LINKS.reg, TIMER_LINKS.ctc, TIMER_LINKS.pwm, TIMERPAGE],
      };
    },
    cs(n, hl) {
      return {
        title: `CS: prescaler-bit (Clock Select), ${timerName(n)}`,
        md: `${tccr(n, 'B')}\n\n${csTable(n)}`,
        hl,
        links: [TIMER_LINKS.reg, TIMER_LINKS.delay, TIMERPAGE],
      };
    },
    com(n, ch, hl) {
      return {
        title: `COM: OC-benets opførsel (Compare Output Mode), ${timerName(n)}`,
        md: `${tccr(n, 'A')}\n\n${comTables(n, ch)}\n\n${ocPins(n)}`,
        hl,
        links: [TIMER_LINKS.comCtc, TIMER_LINKS.com, TIMER_LINKS.oc, TIMERPAGE],
      };
    },
    timsk(n, hl) {
      const t = T(n);
      return {
        title: `TIMSK${t} og TIFR${t}: timer-interrupts og flag`,
        md: timsk(n),
        hl,
        links: [TIMER_LINKS.int, TIMER_LINKS.flag, TIMERPAGE],
      };
    },
    tcnt(n) {
      const t = T(n);
      const top = n == null ? '256 eller 65536' : is8(n) ? '256' : '65536';
      return {
        title: `TCNT${t}: Timer/Counter ${t} (selve tælleren)`,
        md: `${timerName(n)}. TCNT${t} tæller ét trin op for hver N clock-perioder (N = prescaleren fra CS${t}2:0). Den kan læses og skrives.\n\n- Normal mode: overflow ved skiftet fra TOP til 0, så TOV${t} sættes.\n- Delay: forindlæs TCNT${t}. Antal trin = ${top} − TCNT${t}, og tiden = antal trin · N / f_cpu.\n- ${n == null ? 'Timer 1, 3, 4, 5 er 16 bit' : is8(n) ? '8 bit: 0–255' : `16 bit: 0–65535 (TCNT${t}H:TCNT${t}L)`}.`,
        links: [TIMER_LINKS.delay, TIMER_LINKS.reg, TIMERPAGE],
      };
    },
    ocr(n, ch) {
      const t = T(n);
      const c = ch && ch !== 'x' ? ch : 'x';
      const pin = n != null && c !== 'x' && OC[n][c.charCodeAt(0) - 65];
      return {
        title: `OCR${t}${c}: Output Compare Register ${c}`,
        md: `TCNT${t} sammenlignes hele tiden med OCR${t}${c}. Ved lighed (*compare match*) sættes flaget OCF${t}${c}, og OC-benet${pin ? ` OC${t}${c} (${pin})` : ''} gør det, COM-bittene siger.\n\n- **CTC:** OCR${t}A er TOP. Antal trin pr. match = OCR${t}A + 1.\n- **PWM:** OCR${t}${c} bestemmer duty: non-inverting = OCR / TOP.\n- ${n == null ? 'Timer 1, 3, 4, 5: 16 bit. Timer 0, 2: 8 bit' : is8(n) ? '8 bit: 0–255' : '16 bit: 0–65535'}.`,
        links: [L('L14', '2', 'L14 §2: CTC-formler'), L('L15', '2', 'L15 §2: PWM-formler'), TIMERPAGE],
      };
    },
    icr(n) {
      const t = T(n);
      return {
        title: `ICR${t}: Input Capture Register`,
        md: `Kun Timer 1, 3, 4, 5 (16 bit). I pensum bruges ICR${t} som **TOP**: CTC mode 12 og PWM mode 8, 10 og 14. Så er OCR${t}A fri til PWM eller et ekstra match.\n\n${wgm16(n)}`,
        links: [TIMER_LINKS.ctc, TIMER_LINKS.pwm, TIMERPAGE],
      };
    },
  };

  // ---------- ADC ----------
  const ADC_LINK = L('L19', '3', "L19 §3: ADC'ens registre");
  const ADC = {
    admux: (hl) => ({
      title: 'ADMUX: ADC Multiplexer Selection Register',
      md: `Vælger reference (REFS1:0), justering (ADLAR) og kanal (MUX4:0).\n\n${bt('ADMUX', ['REFS1', 'REFS0', 'ADLAR', 'MUX4', 'MUX3', 'MUX2', 'MUX1', 'MUX0'])}\n\n${table(['REFS1:0', 'V_ref'], [
        ['00', 'AREF (ekstern pin)'],
        ['01', '**AVCC** (forsyning)'],
        ['10', 'intern 1,1 V'],
        ['11', 'intern 2,56 V'],
      ])}\n\n- **ADLAR** = 1: resultatet venstrejusteres, så ADCH = de 8 øverste bit.\n- **MUX4:0** = kanalens nummer i binær (ADC0–ADC7). MUX5 (i ADCSRB) bruges til ADC8–ADC15.`,
      hl,
      links: [ADC_LINK],
    }),
    adcsra: (hl) => ({
      title: 'ADCSRA: ADC Control and Status Register A',
      md: `${bt('ADCSRA', ['ADEN', 'ADSC', 'ADATE', 'ADIF', 'ADIE', 'ADPS2', 'ADPS1', 'ADPS0'])}\n\n- **ADEN**: tænd ADC'en. **ADSC**: start en konvertering (bliver 0, når den er færdig).\n- **ADATE**: auto-trigger (kilde i ADTS2:0 i ADCSRB). **ADIF**: færdig-flag. **ADIE**: interrupt ved færdig.\n- **ADPS2:0**: prescaler. ADC-clocken skal være **50–200 kHz**.\n\n${table(['ADPS2:0', 'Faktor', 'f_ADC ved 16 MHz'], [
        ['000', '/2', '8 MHz'],
        ['001', '/2', '8 MHz'],
        ['010', '/4', '4 MHz'],
        ['011', '/8', '2 MHz'],
        ['100', '/16', '1 MHz'],
        ['101', '/32', '500 kHz'],
        ['110', '/64', '250 kHz'],
        ['111', '/128', '125 kHz ✓'],
      ])}`,
      hl,
      links: [ADC_LINK, L('L19', '4', 'L19 §4: start af konvertering')],
    }),
    adcsrb: (hl) => ({
      title: 'ADCSRB: ADC Control and Status Register B',
      md: `${bt('ADCSRB', ['–', 'ACME', '–', '–', 'MUX5', 'ADTS2', 'ADTS1', 'ADTS0'])}\n\n**ADTS2:0** vælger, hvad der starter en konvertering, når ADATE = 1 i ADCSRA.\n\n${table(['ADTS2:0', 'Start af hver konvertering'], [
        ['000', 'Free running: starter igen efter hver konvertering'],
        ['001', 'Analog comparator'],
        ['010', 'Eksternt interrupt INT0'],
        ['011', 'Timer 0 compare match A'],
        ['100', 'Timer 0 overflow'],
        ['101', 'Timer 1 compare match B'],
        ['110', 'Timer 1 overflow'],
        ['111', 'Timer 1 capture event'],
      ])}\n\nMUX5 er den øverste kanal-bit (ADC8–ADC15).`,
      hl,
      links: [ADC_LINK, L('L19', '4', 'L19 §4: start af konvertering')],
    }),
    data: () => ({
      title: 'ADCH og ADCL: ADC Data Register',
      md: `Resultatet er 10 bit (ADC9…ADC0). **ADCW** læser begge som ét 16-bit tal.\n\n${BITHEAD}\n| ADCH, ADLAR = 0 | – | – | – | – | – | – | ADC9 | ADC8 |\n| ADCL, ADLAR = 0 | ADC7 | ADC6 | ADC5 | ADC4 | ADC3 | ADC2 | ADC1 | ADC0 |\n| ADCH, ADLAR = 1 | ADC9 | ADC8 | ADC7 | ADC6 | ADC5 | ADC4 | ADC3 | ADC2 |\n| ADCL, ADLAR = 1 | ADC1 | ADC0 | – | – | – | – | – | – |\n\nMed ADLAR = 1 er ADCH = resultatet >> 2 (8-bit-aflæsning). Læs ADCL før ADCH.`,
      links: [L('L19', '3', 'L19 §3: left adjust'), L('L19', '2', 'L19 §2: grundformler')],
    }),
  };

  // ---------- UART ----------
  const UART_LINK = L('L17-18', '5', 'L17-18 §5: USART-registrene');
  const ucsrA = (t) => bt(`UCSR${t}A`, [`RXC${t}`, `TXC${t}`, `UDRE${t}`, `FE${t}`, `DOR${t}`, `UPE${t}`, `U2X${t}`, `MPCM${t}`]);
  const ucsrB = (t) => bt(`UCSR${t}B`, [`RXCIE${t}`, `TXCIE${t}`, `UDRIE${t}`, `RXEN${t}`, `TXEN${t}`, `UCSZ${t}2`, `RXB8${t}`, `TXB8${t}`]);
  const ucsrC = (t) => bt(`UCSR${t}C`, [`UMSEL${t}1`, `UMSEL${t}0`, `UPM${t}1`, `UPM${t}0`, `USBS${t}`, `UCSZ${t}1`, `UCSZ${t}0`, `UCPOL${t}`]);
  const ucszTable = (t) =>
    `**Databit (UCSZ${t}2:0).** UCSZ${t}2 ligger i UCSR${t}B (bit 2), UCSZ${t}1:0 i UCSR${t}C (bit 2:1).\n\n${table(['Databit', `UCSZ${t}2`, `UCSZ${t}1:0`], [
      ['5', '0', '00'],
      ['6', '0', '01'],
      ['7', '0', '10'],
      ['8', '0', '11'],
      ['9', '1', '11'],
    ])}`;
  const UART = {
    a: (t, hl) => ({
      title: `UCSR${t}A: status`,
      md: `${ucsrA(t)}\n\n- **RXC${t}**: der er modtaget et tegn. **TXC${t}**: alt er sendt. **UDRE${t}**: UDR${t} er tom, du må skrive næste tegn.\n- **FE${t}** framing error, **DOR${t}** data overrun, **UPE${t}** paritetsfejl.\n- **U2X${t}** = 1: dobbelt hastighed (faktor 8 i stedet for 16 i baud-formlen).`,
      hl,
      links: [UART_LINK, L('L17-18', '6', 'L17-18 §6: baud rate')],
    }),
    b: (t, hl) => ({
      title: `UCSR${t}B: tænd sender og modtager`,
      md: `${ucsrB(t)}\n\n- **RXEN${t}** / **TXEN${t}**: tænd modtager / sender.\n- **RXCIE${t}**, **TXCIE${t}**, **UDRIE${t}**: interrupt-enable for RXC, TXC og UDRE.\n- **UCSZ${t}2**: øverste databit-bit (kun ved 9 databit).`,
      hl,
      links: [UART_LINK],
    }),
    c: (t, hl) => ({
      title: `UCSR${t}C: frameformat`,
      md: `${ucsrC(t)}\n\n${table([`UPM${t}1:0`, 'Paritet'], [
        ['00', 'ingen'],
        ['01', '(reserveret)'],
        ['10', 'even'],
        ['11', 'odd'],
      ])}\n\n**USBS${t}**: 0 = 1 stopbit, 1 = 2 stopbit. **UMSEL${t}1:0** = 00: asynkron. UCPOL${t} bruges kun synkront.\n\n${ucszTable(t)}\n\n8N1 = \`UCSR${t}C = 0b00000110;\` (= værdien efter reset).`,
      hl,
      links: [UART_LINK],
    }),
    ucsz: (t, hl) => ({
      title: `UCSZ${t}2:0: antal databit`,
      md: `${ucsrB(t)}\n\n${ucsrC(t)}\n\n${ucszTable(t)}`,
      hl,
      links: [UART_LINK],
    }),
    ubrr: (t) => ({
      title: `UBRR${t}: USART Baud Rate Register`,
      md: `12 bit (UBRR${t}H:UBRR${t}L). Bestemmer baud rate:\n\n- U2X${t} = 0: **UBRR = f_cpu / (16 · baud) − 1**, baud = f_cpu / (16 · (UBRR + 1))\n- U2X${t} = 1: UBRR = f_cpu / (8 · baud) − 1\n\n16 MHz: 9600 baud → UBRR = 103. Baud-fejl = (rigtig baud / ønsket baud − 1) · 100 %.`,
      links: [L('L17-18', '6', 'L17-18 §6: baud rate'), UART_LINK],
    }),
    udr: (t) => ({
      title: `UDR${t}: USART Data Register`,
      md: `Skriv til UDR${t} for at sende et tegn (vent først på UDRE${t} = 1). Læs UDR${t} for at hente et modtaget tegn (når RXC${t} = 1). Sende- og modtageregistret deler adresse.`,
      links: [L('L17-18', '7', 'L17-18 §7: kode'), UART_LINK],
    }),
  };

  // ---------- external interrupts ----------
  const EXT_LINK = L('L16', '5', 'L16 §5: eksterne interrupts');
  const ISC_TABLE = table(['ISCn1:0', 'Udløser ved'], [
    ['00', '**lavt niveau**'],
    ['01', '**enhver ændring**'],
    ['10', '**faldende kant**'],
    ['11', '**stigende kant**'],
  ]);
  const EXT = {
    eicra: (hl) => ({
      title: 'EICRA: External Interrupt Control Register A (INT0–INT3)',
      md: `To bit pr. interrupt: INT0 = bit 1:0, INT1 = 3:2, INT2 = 5:4, INT3 = 7:6.\n\n${bt('EICRA', ['ISC31', 'ISC30', 'ISC21', 'ISC20', 'ISC11', 'ISC10', 'ISC01', 'ISC00'])}\n\n${ISC_TABLE}`,
      hl,
      links: [EXT_LINK],
    }),
    eicrb: (hl) => ({
      title: 'EICRB: External Interrupt Control Register B (INT4–INT7)',
      md: `To bit pr. interrupt: INT4 = bit 1:0, INT5 = 3:2, INT6 = 5:4, INT7 = 7:6.\n\n${bt('EICRB', ['ISC71', 'ISC70', 'ISC61', 'ISC60', 'ISC51', 'ISC50', 'ISC41', 'ISC40'])}\n\n${ISC_TABLE}`,
      hl,
      links: [EXT_LINK],
    }),
    eimsk: (hl) => ({
      title: 'EIMSK: External Interrupt Mask Register (lokal enable)',
      md: `Bit n = 1 enabler INTn. Husk også sei().\n\n${bt('EIMSK', ['INT7', 'INT6', 'INT5', 'INT4', 'INT3', 'INT2', 'INT1', 'INT0'])}`,
      hl,
      links: [EXT_LINK],
    }),
    eifr: (hl) => ({
      title: 'EIFR: External Interrupt Flag Register',
      md: `${bt('EIFR', ['INTF7', 'INTF6', 'INTF5', 'INTF4', 'INTF3', 'INTF2', 'INTF1', 'INTF0'])}\n\nFlaget nulstilles automatisk, når ISR'en kører. Selv nulstille: **skriv 1** til bitten, fx \`EIFR = (1<<INTF0);\`.`,
      hl,
      links: [EXT_LINK],
    }),
  };

  // ---------- core ----------
  const CORE = {
    sreg: () => ({
      title: 'SREG: Status Register',
      md: `${bt('SREG', ['I', 'T', 'H', 'S', 'V', 'N', 'Z', 'C'])}\n\n- **I**: global interrupt enable (sei / cli). **T**: bit-kopi (BST/BLD). **H**: half carry (BCD).\n- **S** = N ⊕ V: fortegn (signed branches). **V**: overflow i 2-komplement. **N**: negativt (bit 7).\n- **Z**: resultatet er 0. **C**: carry / lån (unsigned).`,
      links: [L('L05-06', '4', 'L05-06 §4: SREG'), L('L09', '7', 'L09 §7: branches')],
    }),
    sp: (name) => ({
      title: `${name}: Stack Pointer ${name === 'SPH' ? 'High' : 'Low'}`,
      md: 'SP = SPH:SPL (16 bit). Sæt den til **RAMEND = 0x21FF** i starten af et assembly-program. Stacken vokser nedad: PUSH −1, CALL −2 (slides), POP +1, RET +2. SP peger på næste **ledige** byte.',
      links: [L('L07', '2', 'L07 §2: stack pointer')],
    }),
    port: (kind, x) => ({
      title: `${kind}${x}: ${kind === 'DDR' ? 'Data Direction Register' : kind === 'PORT' ? 'Data Register' : 'Input Pins Address'} ${x}`,
      md: `Hver port har tre registre: DDR${x} (retning), PORT${x} (værdi ud / pull-up) og PIN${x} (læs benene).\n\n${table([`DDR${x}-bit`, `PORT${x}-bit`, 'Benet er'], [
        ['1', '0', 'udgang, lav (0 V)'],
        ['1', '1', 'udgang, høj (5 V)'],
        ['0', '0', 'indgang (svævende)'],
        ['0', '1', 'indgang med **pull-up** (læser 1, når intet trækker det ned)'],
      ])}\n\nPIN${x} læser benenes værdi. Knap mod GND med pull-up: trykket = 0 (active low).`,
      links: [L('L08', '1', 'L08 §1: tre registre pr. port')],
    }),
  };

  // ---------- name → pop-up ----------
  function resolve(token) {
    let m;
    const out = (n, r) => Object.assign({ n, hl: [], token }, r);
    // timers
    if ((m = /^TCCR([0-5n])([ABC])$/.exec(token))) {
      const n = num(m[1]);
      return out(n, TIMER['tccr' + m[2]](n));
    }
    if ((m = /^(?:TIMSK|TIFR)([0-5n])$/.exec(token))) return out(num(m[1]), TIMER.timsk(num(m[1])));
    if ((m = /^(?:TOIE|TOV)([0-5n])$/.exec(token)) || (m = /^(?:OCIE|OCF)([0-5n])[ABC]$/.exec(token)) || (m = /^(?:ICIE|ICF)([1345n])$/.exec(token)))
      return out(num(m[1]), TIMER.timsk(num(m[1]), [token]));
    if ((m = /^TCNT([0-5n])$/.exec(token))) return out(num(m[1]), TIMER.tcnt(num(m[1])));
    if ((m = /^OCR([0-5n])([ABCx])$/.exec(token))) return out(num(m[1]), TIMER.ocr(num(m[1]), m[2]));
    if ((m = /^ICR([1345n])$/.exec(token))) return out(num(m[1]), TIMER.icr(num(m[1])));
    if ((m = /^WGM([0-3]):([0-3])$/.exec(token))) return out(null, TIMER.wgm(null, []));
    if ((m = /^WGM([0-5n])([0-3])(?::[0-5n]?([0-3]))?$/.exec(token))) {
      const n = num(m[1]);
      const hl = n == null ? [] : bitRange(m[2], m[3]).map((b) => `WGM${n}${b}`);
      return out(n, TIMER.wgm(n, hl));
    }
    if ((m = /^CS([0-5n])([0-2])(?::[0-5n]?([0-2]))?$/.exec(token))) {
      const n = num(m[1]);
      return out(n, TIMER.cs(n, n == null ? [] : bitRange(m[2], m[3]).map((b) => `CS${n}${b}`)));
    }
    if ((m = /^COM([0-5n])([ABCx])(?:([01])(?::([01]))?)?$/.exec(token))) {
      const n = num(m[1]);
      const ch = m[2];
      const hl = n == null || ch === 'x' ? [] : m[3] ? bitRange(m[3], m[4]).map((b) => `COM${n}${ch}${b}`) : [`COM${n}${ch}1`, `COM${n}${ch}0`];
      return out(n, TIMER.com(n, ch, hl));
    }
    // ADC
    if (token === 'ADMUX' || /^(?:REFS|MUX[0-4]|ADLAR)/.test(token)) return out(null, ADC.admux(token === 'ADMUX' ? [] : hlAdc(token)));
    if (token === 'ADCSRB' || /^(?:ADTS|MUX5)/.test(token)) return out(null, ADC.adcsrb(token === 'ADCSRB' ? [] : hlAdc(token)));
    if (token === 'ADCSRA' || /^(?:ADEN|ADSC|ADATE|ADIF|ADIE|ADPS)/.test(token)) return out(null, ADC.adcsra(token === 'ADCSRA' ? [] : hlAdc(token)));
    if (/^ADC[HLW]$/.test(token)) return out(null, ADC.data());
    // UART
    if ((m = /^UCSR([0-3n])([ABC])$/.exec(token))) return out(num(m[1]), UART[m[2].toLowerCase()](m[1]));
    if ((m = /^(RXC|TXC|UDRE|FE|DOR|UPE|U2X)([0-3n])$/.exec(token))) return out(num(m[2]), UART.a(m[2], [token]));
    if ((m = /^(RXCIE|TXCIE|UDRIE|RXEN|TXEN)([0-3n])$/.exec(token))) return out(num(m[2]), UART.b(m[2], [token]));
    if ((m = /^UCSZ([0-3n])([0-2])(?::[0-3n]?([0-2]))?$/.exec(token))) {
      const hl = bitRange(m[2], m[3]).map((b) => `UCSZ${m[1]}${b}`);
      return out(num(m[1]), m[2] === '2' ? UART.ucsz(m[1], hl) : UART.c(m[1], hl));
    }
    if ((m = /^UPM([0-3n])([01])(?::[0-3n]?([01]))?$/.exec(token))) return out(num(m[1]), UART.c(m[1], bitRange(m[2], m[3]).map((b) => `UPM${m[1]}${b}`)));
    if ((m = /^(?:USBS|UMSEL)([0-3n])/.exec(token))) return out(num(m[1]), UART.c(m[1], [token]));
    if ((m = /^UBRR([0-3n])$/.exec(token))) return out(num(m[1]), UART.ubrr(m[1]));
    if ((m = /^UDR([0-3n])$/.exec(token))) return out(num(m[1]), UART.udr(m[1]));
    // external interrupts
    if (token === 'EICRA' || token === 'EICRB' || token === 'EIMSK' || token === 'EIFR') return out(null, EXT[token.toLowerCase()]([]));
    if ((m = /^ISC([0-7n])([01])(?::[0-7n]?([01]))?$/.exec(token))) {
      const k = m[1];
      const hl = k === 'n' ? [] : bitRange(m[2], m[3]).map((b) => `ISC${k}${b}`);
      return out(null, k === 'n' || Number(k) < 4 ? EXT.eicra(hl) : EXT.eicrb(hl));
    }
    if (/^INTF[0-7n]$/.test(token)) return out(null, EXT.eifr([token]));
    // core
    if (token === 'SREG') return out(null, CORE.sreg());
    if (token === 'SPH' || token === 'SPL') return out(null, CORE.sp(token));
    if ((m = /^(DDR|PORT|PIN)([A-L])$/.exec(token))) return out(null, CORE.port(m[1], m[2]));
    return null;
  }
  function hlAdc(token) {
    const m = /^([A-Z]+?)(\d)(?::(\d))?$/.exec(token);
    if (!m) return [token];
    return bitRange(m[2], m[3]).map((b) => m[1] + b);
  }

  // ---------- the "Timer-bits" page ----------
  function timerBitsPage() {
    return [
      'Alle bit til timerne ét sted. Tabellerne bruger Timer 0 og Timer 1 som eksempel. Timer 2 er som Timer 0 (bortset fra prescaleren), og Timer 3, 4, 5 er som Timer 1. Klik på et registernavn for at se det alene.',
      '## Hvor ligger hvad?',
      table(
        ['Indstilling', 'Bit', 'Register'],
        [
          ['Mode (Normal, CTC, PWM)', 'WGMn1:0', 'TCCRnA bit 1:0'],
          ['Mode, øverste bit', 'WGMn2 (Timer 0, 2) / WGMn3:2 (Timer 1, 3, 4, 5)', 'TCCRnB bit 3 / bit 4:3'],
          ['Prescaler (og start/stop)', 'CSn2:0', 'TCCRnB bit 2:0'],
          ['OC-benets opførsel', 'COMnA1:0, COMnB1:0 (COMnC1:0)', 'TCCRnA bit 7:6, 5:4 (3:2)'],
          ['Tælleren', '–', 'TCNTn'],
          ['Compare-værdi (CTC-TOP, PWM-duty)', '–', 'OCRnA, OCRnB (OCRnC)'],
          ['TOP i mode 8, 10, 12, 14', '–', 'ICRn (Timer 1, 3, 4, 5)'],
          ['Lokal interrupt-enable', 'TOIEn, OCIEnA/B/C', 'TIMSKn'],
          ['Flag', 'TOVn, OCFnA/B/C', 'TIFRn'],
        ]
      ),
      '## Timer 0 og 2 (8 bit)',
      tccr(0, 'A'),
      tccr(0, 'B'),
      wgm8(0),
      '## Timer 1, 3, 4, 5 (16 bit)',
      tccr(1, 'A'),
      tccr(1, 'B'),
      wgm16(1),
      '## Prescaler',
      csTable(null),
      '## COM: OC-benets opførsel',
      comTables(null),
      '## OC-benene',
      ocPins(null),
      '## Interrupts: TIMSK og TIFR',
      timsk(0),
      timsk(1),
    ].join('\n\n');
  }

  const api = { TOKEN_RE, resolve, timerBitsPage };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (g.APP = g.APP || {}).registers = api;
})(this);
