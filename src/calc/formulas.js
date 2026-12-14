// Formula engine for the "Formler" page: every formula from the slides/notes as data, solvable
// for any of its variables. The UI shows the formula with input boxes in place of the variables;
// one variable is the unknown. Results use the same formulas (and give the same numbers) as the
// older calculator modules; tests/formulas.test.js cross-checks them.
(function (g) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const F = node ? require('./format.js') : g.MSYS.format;
  const T = node ? require('./timers.js') : g.MSYS.timers;
  const NB = F.NBSP;

  const TOPICS = [
    { id: 'timer', title: 'Timer generelt' },
    { id: 'normal', title: 'Normal mode' },
    { id: 'ctc', title: 'CTC mode' },
    { id: 'pwm', title: 'PWM' },
    { id: 'uart', title: 'UART' },
    { id: 'adc', title: 'ADC' },
    { id: 'cykler', title: 'Cyklusser og delay' },
  ];

  const ADC_PS = [2, 4, 8, 16, 32, 64, 128];

  // ---------- variable kinds ----------
  // q: quantity with unit · int: whole number (register) · num: plain number · pct: percent
  // presc: timer prescaler (list + auto) · adcps: ADC prescaler · max: derived from the timer
  const V = {
    q: (sym, name, desc, unit) => ({ kind: 'q', sym, name, desc, unit }),
    int: (sym, name, desc, maxOf) => ({ kind: 'int', sym, name, desc, maxOf }),
    num: (sym, name, desc, unit) => ({ kind: 'num', sym, name, desc, unit: unit || '' }),
    pct: (sym, name, desc) => ({ kind: 'pct', sym, name, desc, unit: '%' }),
  };
  const FCPU = V.q('f_cpu', 'CPU-clock', 'Krystallets frekvens. Mega2560-boardet: 16 MHz.', 'Hz');
  const PRESC = { kind: 'presc', sym: 'N', name: 'Prescaler', desc: 'Deler f_cpu ned før timeren. Vælg "auto" for den mindste der passer.' };
  const timerMax = (ctx) => T.timerInfo(ctx.timer || 0).max;
  // TOP depends on the PWM mode, not on the timer alone, so the text tells what to type (descFor: for the chosen timer)
  const TOP = Object.assign(V.int('TOP', 'Tællerens top', '8 bit PWM = 255, 9 bit = 511, 10 bit = 1023; ellers tallet i OCRnA eller ICRn.', timerMax), {
    descFor: (timer) =>
      T.timerInfo(timer).bits === 16
        ? `Skriv selv tallet. Det afhænger af mode: 8 bit PWM = 255, 9 bit = 511, 10 bit = 1023; ellers tallet i ICR${timer} eller OCR${timer}A.`
        : `255 i mode 1 og 3; i mode 5 og 7 er det tallet i OCR${timer}A.`,
  });

  // ---------- the formulas ----------
  // layout: what the right-hand side looks like (strings that are variable names become inputs).
  // solve[v]: { rhs: text with {var} placeholders, fn(values) } gives v from the others.
  // reg: the register variable that auto prescaler aims at. example: consistent values (tests).
  const FORMULAS = [
    {
      id: 'tick',
      topic: 'timer',
      title: 'Tid pr. timer-trin',
      desc: 'Hvor lang tid timeren er om at tælle ét trin. Alle timerformler bygger på den.',
      keys: 'tick trin opløsning periode tælle',
      timer: true,
      lhs: 'tick',
      layout: ['frac', 'N', 'fcpu'],
      vars: { tick: V.q('T_tick', 'Tid pr. trin', 'Tiden mellem to tællinger i TCNTn.', 's'), N: PRESC, fcpu: FCPU },
      solve: {
        tick: { rhs: '{N} / {fcpu}', fn: (v) => v.N / v.fcpu },
        N: { rhs: '{tick} · {fcpu}', fn: (v) => v.tick * v.fcpu },
        fcpu: { rhs: '{N} / {tick}', fn: (v) => v.N / v.tick },
      },
      unknown: 'tick',
      defaults: { N: '64', fcpu: '16 MHz' },
      example: { tick: '4 µs', N: '64', fcpu: '16 MHz' },
    },
    {
      id: 'normal',
      topic: 'normal',
      title: 'Normal mode: delay ud fra startværdi',
      desc: 'Timeren tæller fra x op til MAX og giver overflow ved næste trin. Startværdien x skrives i TCNTn.',
      keys: 'normal delay overflow tov startværdi tcnt forindlæs x max t1delay',
      timer: true,
      lhs: 'T',
      reg: 'x',
      layout: ['frac', ['row', ['paren', ['row', 'MAX', '+', '1', '−', 'x']], '·', 'N'], 'fcpu'],
      vars: {
        T: V.q('T', 'Delay', 'Tiden fra start til overflow (TOVn = 1).', 's'),
        MAX: { kind: 'max', sym: 'MAX', name: 'Største tællerværdi', desc: '255 for 8-bit timere, 65535 for 16-bit. Følger valgt timer.' },
        x: V.int('x', 'Startværdi', 'Værdien du skriver i TCNTn før start.', timerMax),
        N: PRESC,
        fcpu: FCPU,
      },
      solve: {
        T: { rhs: '({MAX} + 1 − {x}) · {N} / {fcpu}', fn: (v) => ((v.MAX + 1 - v.x) * v.N) / v.fcpu },
        x: {
          pre: (v) => `Antal trin = T · f_cpu / N = ${F.si(v.T, 's')} · ${hz(v.fcpu)} / ${v.N} = ${F.num((v.T * v.fcpu) / v.N)}`,
          rhs: '{MAX} + 1 − {T} · {fcpu} / {N}',
          fn: (v) => v.MAX + 1 - (v.T * v.fcpu) / v.N,
        },
        N: { rhs: '{T} · {fcpu} / ({MAX} + 1 − {x})', fn: (v) => (v.T * v.fcpu) / (v.MAX + 1 - v.x) },
        fcpu: { rhs: '({MAX} + 1 − {x}) · {N} / {T}', fn: (v) => ((v.MAX + 1 - v.x) * v.N) / v.T },
      },
      unknown: 'x',
      defaults: { T: '1 ms', N: 'auto', fcpu: '16 MHz' },
      example: { T: '1 ms', x: '6', N: '64', fcpu: '16 MHz' },
      after: (v) => [`Største tid (startværdi 0): ${v.MAX + 1} · ${v.N} / ${hz(v.fcpu)} = ${F.si(((v.MAX + 1) * v.N) / v.fcpu, 's')}`],
    },
    {
      id: 'ctc-match',
      topic: 'ctc',
      title: 'CTC: match-frekvens (interrupt)',
      desc: 'Hvor tit timeren rammer OCRnA og starter forfra. Det er også interrupt-frekvensen, fx et 1 ms-tick (1 kHz).',
      keys: 'ctc compare match interrupt ocr ocf tick frekvens isr',
      timer: true,
      lhs: 'f',
      reg: 'ocr',
      layout: ['frac', 'fcpu', ['row', 'N', '·', ['paren', ['row', '1', '+', 'ocr']]]],
      vars: {
        f: V.q('f_match', 'Match-frekvens', 'Antal compare matches (interrupts) pr. sekund.', 'Hz'),
        fcpu: FCPU,
        N: PRESC,
        ocr: V.int('OCR', 'Compare-værdi (TOP)', 'OCRnA. Tælleren går 0, 1, …, OCR, så én periode er OCR + 1 trin.', timerMax),
      },
      solve: {
        f: { rhs: '{fcpu} / ({N} · (1 + {ocr}))', fn: (v) => v.fcpu / (v.N * (1 + v.ocr)) },
        ocr: { rhs: '{fcpu} / ({N} · {f}) − 1', fn: (v) => v.fcpu / (v.N * v.f) - 1 },
        N: { rhs: '{fcpu} / ({f} · (1 + {ocr}))', fn: (v) => v.fcpu / (v.f * (1 + v.ocr)) },
        fcpu: { rhs: '{f} · {N} · (1 + {ocr})', fn: (v) => v.f * v.N * (1 + v.ocr) },
      },
      unknown: 'ocr',
      defaults: { f: '1 kHz', fcpu: '16 MHz', N: 'auto' },
      example: { f: '1 kHz', fcpu: '16 MHz', N: '64', ocr: '249' },
      after: (v) => [`Tid mellem matches: 1 / f_match = ${F.si(1 / v.f, 's')}`],
    },
    {
      id: 'ctc-pin',
      topic: 'ctc',
      title: 'CTC: frekvens på benet (toggle)',
      desc: 'OCnA skifter (toggler) ved hvert match, så en hel periode på benet tager to matches. Derfor 2-tallet.',
      keys: 'ctc toggle ben pin ocr oc com frekvens firkant tone',
      timer: true,
      lhs: 'f',
      reg: 'ocr',
      layout: ['frac', 'fcpu', ['row', '2', '·', 'N', '·', ['paren', ['row', '1', '+', 'ocr']]]],
      vars: {
        f: V.q('f_OC', 'Frekvens på benet', 'Den firkantbølge du måler på OCnA-benet.', 'Hz'),
        fcpu: FCPU,
        N: PRESC,
        ocr: V.int('OCR', 'Compare-værdi (TOP)', 'OCRnA. Tælleren går 0, 1, …, OCR, så én periode er OCR + 1 trin.', timerMax),
      },
      solve: {
        f: { rhs: '{fcpu} / (2 · {N} · (1 + {ocr}))', fn: (v) => v.fcpu / (2 * v.N * (1 + v.ocr)) },
        ocr: { rhs: '{fcpu} / (2 · {N} · {f}) − 1', fn: (v) => v.fcpu / (2 * v.N * v.f) - 1 },
        N: { rhs: '{fcpu} / (2 · {f} · (1 + {ocr}))', fn: (v) => v.fcpu / (2 * v.f * (1 + v.ocr)) },
        fcpu: { rhs: '2 · {f} · {N} · (1 + {ocr})', fn: (v) => 2 * v.f * v.N * (1 + v.ocr) },
      },
      unknown: 'ocr',
      defaults: { f: '1 kHz', fcpu: '16 MHz', N: 'auto' },
      example: { f: '1 kHz', fcpu: '16 MHz', N: '64', ocr: '124' },
      after: (v) => [`Matches pr. sekund: 2 · f_OC = ${F.si(2 * v.f, 'Hz')}  (match hver ${F.si(1 / (2 * v.f), 's')})`],
    },
    {
      id: 'pwm-fast',
      topic: 'pwm',
      title: 'Fast PWM: frekvens',
      desc: 'Tælleren går 0 → TOP og starter forfra (savtak). TOP er 255 (mode 3) eller OCRnA/ICRn.',
      keys: 'fast pwm frekvens top savtak mode',
      timer: true,
      lhs: 'f',
      reg: 'top',
      layout: ['frac', 'fcpu', ['row', 'N', '·', ['paren', ['row', 'top', '+', '1']]]],
      vars: {
        f: V.q('f_PWM', 'PWM-frekvens', 'Antal PWM-perioder pr. sekund.', 'Hz'),
        fcpu: FCPU,
        N: PRESC,
        top: TOP,
      },
      solve: {
        f: { rhs: '{fcpu} / ({N} · ({top} + 1))', fn: (v) => v.fcpu / (v.N * (v.top + 1)) },
        top: { rhs: '{fcpu} / ({N} · {f}) − 1', fn: (v) => v.fcpu / (v.N * v.f) - 1 },
        N: { rhs: '{fcpu} / ({f} · ({top} + 1))', fn: (v) => v.fcpu / (v.f * (v.top + 1)) },
        fcpu: { rhs: '{f} · {N} · ({top} + 1)', fn: (v) => v.f * v.N * (v.top + 1) },
      },
      unknown: 'f',
      defaults: { fcpu: '16 MHz', N: '64', top: '255' },
      example: { f: '976,5625 Hz', fcpu: '16 MHz', N: '64', top: '255' },
      after: (v) => [`Periode: 1 / f = ${F.si(1 / v.f, 's')}`],
    },
    {
      id: 'pwm-phase',
      topic: 'pwm',
      title: 'Phase Correct PWM: frekvens',
      desc: 'Tælleren går op til TOP og ned igen (trekant), så en periode tager dobbelt så lang tid.',
      keys: 'phase correct pwm frekvens top trekant mode 1',
      timer: true,
      lhs: 'f',
      reg: 'top',
      layout: ['frac', 'fcpu', ['row', '2', '·', 'N', '·', ['paren', ['row', 'top', '+', '1']]]],
      vars: {
        f: V.q('f_PWM', 'PWM-frekvens', 'Antal PWM-perioder pr. sekund.', 'Hz'),
        fcpu: FCPU,
        N: PRESC,
        top: TOP,
      },
      solve: {
        f: { rhs: '{fcpu} / (2 · {N} · ({top} + 1))', fn: (v) => v.fcpu / (2 * v.N * (v.top + 1)) },
        top: { rhs: '{fcpu} / (2 · {N} · {f}) − 1', fn: (v) => v.fcpu / (2 * v.N * v.f) - 1 },
        N: { rhs: '{fcpu} / (2 · {f} · ({top} + 1))', fn: (v) => v.fcpu / (2 * v.f * (v.top + 1)) },
        fcpu: { rhs: '2 · {f} · {N} · ({top} + 1)', fn: (v) => 2 * v.f * v.N * (v.top + 1) },
      },
      unknown: 'f',
      defaults: { fcpu: '16 MHz', N: '64', top: '255' },
      example: { f: '488,28125 Hz', fcpu: '16 MHz', N: '64', top: '255' },
      notes: ['Phase Correct har to formler: slides bruger f_cpu / (N·2·(TOP+1)), timer-noten og databogen bruger f_cpu / (N·2·TOP). Forskellen er under 0,5 % ved 8 bit. Brug den formel opgaven angiver; ellers slidens, og vælg svaret nærmest.'],
      after: (v) => [`Timer-noten og databogen: f = f_cpu / (N · 2 · TOP) = ${hz(v.fcpu)} / (2 · ${v.N} · ${v.top}) = ${F.si(v.fcpu / (2 * v.N * v.top), 'Hz')}`, `Periode: 1 / f = ${F.si(1 / v.f, 's')}`],
    },
    {
      id: 'duty-non',
      topic: 'pwm',
      title: 'Duty cycle, ikke-inverterende (COM = 10)',
      desc: 'Andelen af perioden hvor benet er højt. Benet er højt fra BOTTOM til compare match.',
      keys: 'duty cycle pwm non-inverting ikke inverterende ocr top procent com gennemsnit',
      timer: true,
      lhs: 'D',
      reg: null,
      layout: ['frac', 'ocr', 'top'],
      vars: {
        D: V.pct('D', 'Duty cycle', 'Høj-tid / periode, i procent.'),
        ocr: V.int('OCR', 'Compare-værdi', 'OCRnx for kanalen (A, B eller C).', timerMax),
        top: TOP,
      },
      solve: {
        D: { rhs: '{ocr} / {top}', fn: (v) => v.ocr / v.top },
        ocr: { rhs: '{D} · {top}', fn: (v) => v.D * v.top },
        top: { rhs: '{ocr} / {D}', fn: (v) => v.ocr / v.D },
      },
      unknown: 'ocr',
      defaults: { D: '25', top: '255' },
      example: { D: '25', ocr: '64', top: '256' },
      notes: ['Databogen skriver Fast PWM-duty som (OCR+1)/(TOP+1). Slides bruger OCR/TOP. Forskellen er lille ved stor TOP.'],
      check: (v, w) => (v.ocr > v.top ? w.push(`OCR (${v.ocr}) > TOP (${v.top}): benet er højt hele perioden, duty = 100 %.`) : 0),
      after: (v) => [`Gennemsnitsspænding ved 5 V: D · 5 V = ${F.si(Math.min(1, v.D) * 5, 'V')}`],
    },
    {
      id: 'duty-inv',
      topic: 'pwm',
      title: 'Duty cycle, inverterende (COM = 11)',
      desc: 'Benet er lavt fra BOTTOM til compare match og højt resten af perioden.',
      keys: 'duty cycle pwm inverting inverterende ocr top procent com',
      timer: true,
      lhs: 'D',
      reg: null,
      layout: ['row', '1', '−', ['frac', 'ocr', 'top']],
      vars: {
        D: V.pct('D', 'Duty cycle', 'Høj-tid / periode, i procent.'),
        ocr: V.int('OCR', 'Compare-værdi', 'OCRnx for kanalen (A, B eller C).', timerMax),
        top: TOP,
      },
      solve: {
        D: { rhs: '1 − {ocr} / {top}', fn: (v) => 1 - v.ocr / v.top },
        ocr: { rhs: '(1 − {D}) · {top}', fn: (v) => (1 - v.D) * v.top },
        top: { rhs: '{ocr} / (1 − {D})', fn: (v) => v.ocr / (1 - v.D) },
      },
      unknown: 'ocr',
      defaults: { D: '25', top: '255' },
      example: { D: '75', ocr: '64', top: '256' },
      check: (v, w) => (v.ocr > v.top ? w.push(`OCR (${v.ocr}) > TOP (${v.top}): benet er lavt hele perioden, duty = 0 %.`) : 0),
    },
    {
      id: 'ubrr',
      topic: 'uart',
      title: 'UART: UBRR og baud rate',
      desc: 'UBRRn bestemmer baud raten (normal hastighed, U2X = 0). UBRR er 12 bit: UBRRnH (4 bit) og UBRRnL (8 bit).',
      keys: 'uart usart baud ubrr ubrrh ubrrl seriel bit rate fejl',
      lhs: 'ubrr',
      reg: null,
      layout: ['row', ['frac', 'fcpu', ['row', '16', '·', 'baud']], '−', '1'],
      vars: {
        ubrr: V.int('UBRR', 'Baud-register', 'Skrives i UBRRnH:UBRRnL. 0–4095.', () => 4095),
        fcpu: FCPU,
        baud: V.num('baud', 'Baud rate', 'Bit pr. sekund, fx 9600 eller 115200.', 'baud'),
      },
      solve: {
        ubrr: { rhs: '{fcpu} / (16 · {baud}) − 1', fn: (v) => v.fcpu / (16 * v.baud) - 1 },
        baud: { rhs: '{fcpu} / (16 · ({ubrr} + 1))', fn: (v) => v.fcpu / (16 * (v.ubrr + 1)) },
        fcpu: { rhs: '16 · {baud} · ({ubrr} + 1)', fn: (v) => 16 * v.baud * (v.ubrr + 1) },
      },
      unknown: 'ubrr',
      defaults: { fcpu: '16 MHz', baud: '9600' },
      example: { ubrr: '23', fcpu: '3,6864 MHz', baud: '9600' },
      noCheck: true,
      after(v, ctx, unknown, raw) {
        const out = [];
        if (unknown === 'ubrr') {
          const actual = v.fcpu / (16 * (v.ubrr + 1));
          const err = (actual / raw.baud - 1) * 100;
          out.push(`Faktisk baud: f_cpu / (16 · (UBRR + 1)) = ${hz(v.fcpu)} / (16 · ${v.ubrr + 1}) = ${F.num(actual)} baud`);
          out.push(`Baud-fejl: (faktisk / ønsket − 1) · 100 % = ${F.pct(err / 100)}`);
          if (Math.abs(err) > 2) out.warn = `Baud-fejlen er ${F.pct(err / 100)}. Databogen anbefaler under ca. ±2 %, ellers risikerer du forkerte tegn.`;
        }
        if (Number.isInteger(v.ubrr) && v.ubrr >= 0) out.push(`Registre: UBRRnH (høj byte) får ${v.ubrr >> 8} (${F.hex(v.ubrr >> 8, 2)}), UBRRnL (lav byte) får ${v.ubrr & 255} (${F.hex(v.ubrr & 255, 2)})`);
        return out;
      },
    },
    {
      id: 'uart-char',
      topic: 'uart',
      title: 'UART: tid pr. tegn',
      desc: 'Et tegn er startbit + databit + evt. paritet + stopbit. 8N1 = 1 + 8 + 0 + 1 = 10 bit.',
      keys: 'uart tegn tid frame 8n1 startbit stopbit paritet bit',
      lhs: 't',
      layout: ['frac', 'nb', 'baud'],
      vars: {
        t: V.q('t_tegn', 'Tid pr. tegn', 'Hvor lang tid ét tegn (frame) tager at sende.', 's'),
        nb: V.num('bits', 'Bit pr. tegn', '1 start + data + paritet + stop. 8N1 = 10, 8E1 = 11, 8N2 = 11.'),
        baud: V.num('baud', 'Baud rate', 'Bit pr. sekund.', 'baud'),
      },
      solve: {
        t: { rhs: '{nb} / {baud}', fn: (v) => v.nb / v.baud },
        nb: { rhs: '{t} · {baud}', fn: (v) => v.t * v.baud },
        baud: { rhs: '{nb} / {t}', fn: (v) => v.nb / v.t },
      },
      unknown: 't',
      defaults: { nb: '10', baud: '9600' },
      example: { t: '1 ms', nb: '10', baud: '10000' },
      after: (v) => [`Bit-tid: 1 / baud = ${F.si(1 / v.baud, 's')}`, `Tegn pr. sekund: baud / bits = ${F.num(v.baud / v.nb)}`],
    },
    {
      id: 'adc-lsb',
      topic: 'adc',
      title: 'ADC: opløsning (1 LSB)',
      desc: 'Spændingsforskellen mellem to nabo-værdier.',
      keys: 'adc opløsning lsb vref bit trin spænding',
      lhs: 'lsb',
      layout: ['frac', 'vref', ['pow', '2', 'n']],
      vars: {
        lsb: V.q('LSB', 'Opløsning', 'Spænding pr. trin.', 'V'),
        vref: V.q('V_ref', 'Referencespænding', 'AVCC (5 V), intern 1,1 V / 2,56 V eller AREF.', 'V'),
        n: V.int('n', 'Antal bit', 'Mega2560: 10 bit.', () => 24),
      },
      solve: {
        lsb: { rhs: '{vref} / 2^{n}', fn: (v) => v.vref / 2 ** v.n },
        vref: { rhs: '{lsb} · 2^{n}', fn: (v) => v.lsb * 2 ** v.n },
        n: { rhs: 'log2({vref} / {lsb})', fn: (v) => Math.log2(v.vref / v.lsb) },
      },
      unknown: 'lsb',
      defaults: { vref: '5 V', n: '10' },
      example: { lsb: '1 mV', vref: '1,024 V', n: '10' },
    },
    {
      id: 'adc-value',
      topic: 'adc',
      title: 'ADC: værdi ud fra spænding',
      desc: 'Notens formel: N / (2^n − 1) = V_in / V_ref. Største værdi (2^n − 1) svarer til V_ref.',
      keys: 'adc værdi spænding vin vref adcl adch resultat konvertering',
      lhs: 'adc',
      layout: ['frac', ['row', 'vin', '·', ['paren', ['row', ['pow', '2', 'n'], '−', '1']]], 'vref'],
      vars: {
        adc: V.int('ADC', 'ADC-værdi', 'Resultatet i ADCH:ADCL (0–1023 ved 10 bit).', (ctx, v) => 2 ** (v.n || 10) - 1),
        vin: V.q('V_in', 'Indgangsspænding', 'Spændingen på ADC-benet.', 'V'),
        n: V.int('n', 'Antal bit', 'Mega2560: 10 bit.', () => 24),
        vref: V.q('V_ref', 'Referencespænding', 'AVCC (5 V), intern 1,1 V / 2,56 V eller AREF.', 'V'),
      },
      solve: {
        adc: { rhs: '{vin} · (2^{n} − 1) / {vref}', fn: (v) => (v.vin * (2 ** v.n - 1)) / v.vref },
        vin: { rhs: '{adc} · {vref} / (2^{n} − 1)', fn: (v) => (v.adc * v.vref) / (2 ** v.n - 1) },
        vref: { rhs: '{vin} · (2^{n} − 1) / {adc}', fn: (v) => (v.vin * (2 ** v.n - 1)) / v.adc },
      },
      unknown: 'adc',
      defaults: { vin: '2,5 V', n: '10', vref: '5 V' },
      example: { adc: '500', vin: '0,5 V', n: '10', vref: '1,023 V' },
      check: (v, w) => (v.vin > v.vref ? w.push(`V_in er større end V_ref: ADC'en går i mætning og giver ${2 ** v.n - 1}.`) : 0),
    },
    {
      id: 'adc-clock',
      topic: 'adc',
      title: 'ADC-clock',
      desc: 'ADC-clocken skal være 50–200 kHz for fuld 10-bit nøjagtighed. Prescaleren vælges med ADPS2:0 i ADCSRA.',
      keys: 'adc clock prescaler adps adcsra frekvens 200 khz',
      lhs: 'fadc',
      layout: ['frac', 'fcpu', 'ps'],
      vars: {
        fadc: V.q('f_ADC', 'ADC-clock', 'Skal ligge i 50–200 kHz.', 'Hz'),
        fcpu: FCPU,
        ps: { kind: 'adcps', sym: 'P', name: 'ADC-prescaler', desc: 'ADPS2:0: 2, 4, 8, 16, 32, 64, 128. "auto" vælger den mindste der giver ≤ 200 kHz.' },
      },
      solve: {
        fadc: { rhs: '{fcpu} / {ps}', fn: (v) => v.fcpu / v.ps },
        fcpu: { rhs: '{fadc} · {ps}', fn: (v) => v.fadc * v.ps },
        ps: { rhs: '{fcpu} / {fadc}', fn: (v) => v.fcpu / v.fadc },
      },
      unknown: 'fadc',
      defaults: { fcpu: '16 MHz', ps: 'auto' },
      example: { fadc: '125 kHz', fcpu: '16 MHz', ps: '128' },
      check: (v, w) => (v.fadc < 50e3 || v.fadc > 200e3 ? w.push(`f_ADC = ${F.si(v.fadc, 'Hz')} er uden for 50–200 kHz.`) : 0),
    },
    {
      id: 'adc-conv',
      topic: 'adc',
      title: 'ADC: konverteringstid',
      desc: 'En normal konvertering tager 13 ADC-clockcyklusser (den første efter ADEN tager 25).',
      keys: 'adc konvertering tid 13 25 cyklusser samples',
      lhs: 't',
      layout: ['frac', '13', 'fadc'],
      vars: { t: V.q('t_konv', 'Konverteringstid', 'Tid for én konvertering.', 's'), fadc: V.q('f_ADC', 'ADC-clock', 'f_cpu / ADC-prescaler.', 'Hz') },
      solve: {
        t: { rhs: '13 / {fadc}', fn: (v) => 13 / v.fadc },
        fadc: { rhs: '13 / {t}', fn: (v) => 13 / v.t },
      },
      unknown: 't',
      defaults: { fadc: '125 kHz' },
      example: { t: '104 µs', fadc: '125 kHz' },
      after: (v) => [`Første konvertering: 25 / f_ADC = ${F.si(25 / v.fadc, 's')}`, `Konverteringer pr. sekund: f_ADC / 13 = ${F.num(v.fadc / 13)}`],
    },
    {
      id: 'cyc-time',
      topic: 'cykler',
      title: 'Tid ud fra cyklusser',
      desc: 'Hver instruktion tager et antal clock-cyklusser. Ved 16 MHz er én cyklus 62,5 ns.',
      keys: 'cyklus cyklusser tid delay assembly clock',
      lhs: 't',
      layout: ['frac', 'C', 'fcpu'],
      vars: { t: V.q('t', 'Tid', 'Hvor lang tid koden tager.', 's'), C: V.num('C', 'Antal cyklusser', 'Summen af cyklusser for alle udførte instruktioner.'), fcpu: FCPU },
      solve: {
        t: { rhs: '{C} / {fcpu}', fn: (v) => v.C / v.fcpu },
        C: { rhs: '{t} · {fcpu}', fn: (v) => v.t * v.fcpu },
        fcpu: { rhs: '{C} / {t}', fn: (v) => v.C / v.t },
      },
      unknown: 't',
      defaults: { C: '16000', fcpu: '16 MHz' },
      example: { t: '1 ms', C: '16000', fcpu: '16 MHz' },
    },
    {
      id: 'cyc-loop',
      topic: 'cykler',
      title: 'Cyklusser i én DEC/BRNE-løkke',
      desc: 'BRNE tager 2 cyklusser når hoppet tages og 1 sidste gang. W = cyklusser i kroppen inkl. DEC, uden BRNE. Indlejrede løkker: brug Cyklustælleren.',
      keys: 'løkke loop dec brne cyklusser delay assembly krop tæller ldi',
      lhs: 'C',
      layout: ['row', ['paren', ['row', 'n', '−', '1']], '·', ['paren', ['row', 'W', '+', '2']], '+', ['paren', ['row', 'W', '+', '1']]],
      vars: {
        C: V.int('C', 'Cyklusser i løkken', 'Uden instruktionerne før og efter løkken (fx LDI).', () => Infinity),
        n: V.int('n', 'Antal gennemløb', 'Værdien fra LDI. LDI 0 giver 256 gennemløb.', () => 256),
        W: V.int('W', 'Kroppens cyklusser', 'Fx NOP NOP DEC = 1 + 1 + 1 = 3.', () => Infinity),
      },
      solve: {
        C: { rhs: '({n} − 1) · ({W} + 2) + ({W} + 1)', fn: (v) => (v.n - 1) * (v.W + 2) + (v.W + 1) },
        n: { pre: 'Omskriv: (n − 1) · (W + 2) + (W + 1) = n · (W + 2) − 1', rhs: '({C} + 1) / ({W} + 2)', fn: (v) => (v.C + 1) / (v.W + 2) },
        W: { pre: 'Omskriv: (n − 1) · (W + 2) + (W + 1) = n · (W + 2) − 1', rhs: '({C} + 1) / {n} − 2', fn: (v) => (v.C + 1) / v.n - 2 },
      },
      unknown: 'C',
      defaults: { n: '50', W: '3' },
      example: { C: '249', n: '50', W: '3' },
    },
  ];
  const BY_ID = {};
  for (const f of FORMULAS) BY_ID[f.id] = f;

  // ---------- helpers ----------
  function hz(f) {
    return `${F.num(f)}${NB}Hz`;
  }
  const isInt = (k) => k === 'int';
  const isPresc = (k) => k === 'presc' || k === 'adcps';
  function prescList(def, ctx) {
    return def.kind === 'adcps' ? ADC_PS : T.timerInfo(ctx.timer || 0).prescalers;
  }

  // Value as it is written in a calculation step.
  function fmtValue(def, x) {
    if (def.kind === 'q') return def.unit === 'Hz' ? hz(x) : F.si(x, def.unit);
    if (def.kind === 'pct') return F.pct(x);
    if (def.unit === 'baud') return F.num(x);
    return F.num(x, { maxDecimals: 4 });
  }
  // The result as shown in the result box.
  function fmtResult(def, x) {
    if (def.kind === 'q') return F.si(x, def.unit);
    if ((isInt(def.kind) || isPresc(def.kind)) && Number.isInteger(x)) return String(x);
    if (def.kind === 'pct') return F.pct(x);
    if (def.unit === 'baud') return `${F.num(x)} baud`;
    return F.num(x, { maxDecimals: 4 });
  }
  // What goes back into an input box (for when the unknown changes).
  function inputText(def, x) {
    if (def.kind === 'q') return F.si(x, def.unit).replace(/ /g, ' ');
    if (def.kind === 'pct') return F.num(x * 100, { maxDecimals: 3 }).replace(/ /g, '');
    if (isInt(def.kind) || isPresc(def.kind)) return String(Math.round(x));
    return F.num(x, { maxDecimals: 6 }).replace(/ /g, '');
  }
  function fill(template, map) {
    return template.replace(/\{(\w+)\}/g, (m, k) => map[k]);
  }

  function parseVar(def, text) {
    const s = String(text == null ? '' : text).trim();
    if (s === '') return { ok: false, error: `${def.sym} (${def.name.toLowerCase()}) mangler.` };
    if (def.kind === 'q') return F.parseQuantity(s, def.unit);
    if (def.kind === 'pct') {
      const r = F.parseQuantity(s.replace(/%$/, '').trim(), '');
      return r.ok ? { ok: true, value: r.value / 100 } : r;
    }
    if (isInt(def.kind) || isPresc(def.kind)) {
      const r = F.parseRegister(s);
      if (r.ok) return r;
      return { ok: false, error: `${def.sym}: skriv et helt tal (decimal, 0x… eller 0b…).` };
    }
    return F.parseQuantity(s.replace(/\s*baud$/i, ''), '');
  }

  // ---------- solve ----------
  // inputs: { var: text }. unknown: the variable to find. ctx: { timer }.
  function solve(id, inputs, unknown, ctx) {
    const f = BY_ID[id];
    if (!f) return { ok: false, error: 'Ukendt formel: ' + id };
    ctx = ctx || {};
    if (f.timer) T.timerInfo(ctx.timer || 0);
    const v = {};
    const errors = [];
    let autoVar = null;
    for (const [k, def] of Object.entries(f.vars)) {
      if (k === unknown) continue;
      if (def.kind === 'max') {
        v[k] = timerMax(ctx);
        continue;
      }
      const text = inputs[k];
      if (isPresc(def.kind) && (text == null || String(text).trim() === '' || String(text).trim().toLowerCase() === 'auto')) {
        autoVar = k;
        continue;
      }
      const p = parseVar(def, text);
      if (!p.ok) {
        errors.push(p.error.startsWith(def.sym) ? p.error : `${def.sym}: ${p.error}`);
        continue;
      }
      if (isPresc(def.kind) && !prescList(def, ctx).includes(p.value)) {
        errors.push(`${def.sym} = ${p.value} er ikke en gyldig prescaler. Vælg ${prescList(def, ctx).join(', ')}.`);
        continue;
      }
      if (def.kind !== 'max' && (def.kind === 'q' || def.kind === 'num' || isPresc(def.kind)) && p.value <= 0) {
        errors.push(`${def.sym} skal være større end 0.`);
        continue;
      }
      v[k] = p.value;
    }
    if (errors.length) return { ok: false, error: errors.join(' ') };

    const sol = f.solve[unknown];
    if (!sol) {
      // nothing to find: just the parsed values (used by tests)
      return { ok: true, values: v, steps: [], warnings: [], notes: [] };
    }
    const udef = f.vars[unknown];
    const steps = [];
    const warnings = [];
    let table = null;

    // auto prescaler
    if (autoVar) {
      const pdef = f.vars[autoVar];
      const list = prescList(pdef, ctx);
      if (pdef.kind === 'adcps') {
        if (unknown !== 'fadc') return { ok: false, error: 'P = auto vælger kun selv, når du finder f_ADC. Vælg en prescaler.' };
        const rows = list.map((ps) => ({ N: ps, value: v.fcpu / ps }));
        const pick = rows.find((r) => r.value <= 200e3);
        if (!pick) return { ok: false, error: 'Ingen ADC-prescaler giver højst 200 kHz ved denne f_cpu.' };
        v[autoVar] = pick.N;
        steps.push(`Automatisk prescaler: mindste P der giver højst 200 kHz er P = ${pick.N}`);
      } else {
        if (unknown !== f.reg) {
          return { ok: false, error: `N = auto vælger kun selv, når du finder ${f.reg ? f.vars[f.reg].sym : 'registerværdien'}. Vælg en prescaler.` };
        }
        const max = udef.maxOf(ctx, v);
        const rows = list.map((n) => {
          const exact = F.clean(sol.fn(Object.assign({}, v, { [autoVar]: n })));
          const r = Math.round(exact);
          return { N: n, exact, value: r, fits: Number.isFinite(exact) && r >= 0 && r <= max };
        });
        const pick = rows.find((r) => r.fits);
        if (!pick) return { ok: false, error: `Ingen prescaler får ${udef.sym} til at passe i 0–${max}. ${f.vars.T ? 'Tiden er for lang til denne timer: brug en 16-bit timer eller tæl flere overflows.' : 'Prøv en 16-bit timer.'}` };
        v[autoVar] = pick.N;
        steps.push(`Automatisk prescaler: mindste N hvor ${udef.sym} passer i 0–${max} er N = ${pick.N}`);
      }
    }

    // the calculation
    const sym = {};
    const val = {};
    for (const [k, def] of Object.entries(f.vars)) {
      sym[k] = def.sym;
      if (k !== unknown) val[k] = def.kind === 'max' ? String(v[k]) : fmtValue(def, v[k]);
    }
    const exact = F.clean(sol.fn(v));
    if (!Number.isFinite(exact)) return { ok: false, error: `Kan ikke regne ${udef.sym} ud med de værdier (division med 0?).` };
    if (sol.pre) steps.push(typeof sol.pre === 'function' ? sol.pre(v) : sol.pre);
    let value = exact;
    let rounded = false;
    const head = `${udef.sym} = ${fill(sol.rhs, sym)}`;
    const subst = fill(sol.rhs, val);
    if (isInt(udef.kind)) {
      value = Math.round(exact);
      rounded = value !== exact;
      steps.push(`${head} = ${subst} = ${F.num(exact, { maxDecimals: 4, group: false })}`);
      if (rounded) steps.push(`Afrundet: ${udef.sym} = ${value}`);
    } else {
      steps.push(`${head} = ${subst} = ${fmtValue(udef, exact)}`);
    }

    // range and sanity checks
    const all = Object.assign({}, v, { [unknown]: value });
    if (isInt(udef.kind)) {
      const max = udef.maxOf(ctx, all);
      if (value < 0) warnings.push(`${udef.sym} bliver negativ (${F.num(exact)}): værdierne kan ikke lade sig gøre. ${f.reg === unknown ? 'Vælg en mindre prescaler.' : ''}`.trim());
      else if (value > max) warnings.push(`${udef.sym} = ${value} er større end ${max} og passer ikke. ${f.reg === unknown ? 'Vælg en større prescaler eller en 16-bit timer.' : ''}`.trim());
    } else if (udef.kind !== 'pct' && exact <= 0) {
      warnings.push(`${udef.sym} bliver ${F.num(exact)}: værdierne kan ikke lade sig gøre.`);
    }
    if (isPresc(udef.kind)) {
      const list = prescList(udef, ctx);
      if (!list.includes(exact)) {
        const near = list.reduce((a, b) => (Math.abs(b - exact) < Math.abs(a - exact) ? b : a));
        warnings.push(`${udef.sym} = ${F.num(exact)} er ikke en gyldig prescaler (${list.join(', ')}). Nærmeste er ${near}.`);
      }
    }
    if (f.check) f.check(all, warnings);

    // check with the rounded value
    if (rounded && !f.noCheck && unknown !== f.lhs) {
      const back = f.solve[f.lhs].fn(all);
      const ldef = f.vars[f.lhs];
      const want = v[f.lhs];
      steps.push(`Tjek: ${ldef.sym} = ${fill(f.solve[f.lhs].rhs, Object.assign({}, val, { [unknown]: String(value) }))} = ${fmtValue(ldef, back)}${want ? ` (afvigelse ${F.pct(back / want - 1)})` : ''}`);
    }

    // prescaler table (register unknown, timer prescaler)
    const pk = Object.keys(f.vars).find((k) => f.vars[k].kind === 'presc');
    if (pk && unknown === f.reg) {
      const max = udef.maxOf(ctx, all);
      table = {
        title: `Prescalere for ${udef.sym}`,
        head: ['N', `${udef.sym} præcis`, udef.sym, `Passer i 0–${max}?`],
        rows: prescList(f.vars[pk], ctx).map((n) => {
          const ex = F.clean(sol.fn(Object.assign({}, v, { [pk]: n })));
          const r = Math.round(ex);
          const fits = r >= 0 && r <= max;
          return { N: n, cells: [String(n), F.num(ex, { maxDecimals: 3 }), String(r), fits ? (r === ex ? 'ja' : 'ja (afrundet)') : 'nej'], fits, pick: n === v[pk] };
        }),
      };
    }
    const ak = Object.keys(f.vars).find((k) => f.vars[k].kind === 'adcps');
    if (ak && v.fcpu) {
      table = {
        title: `ADC-prescalere ved ${F.si(v.fcpu, 'Hz')}`,
        head: ['ADPS2:0', 'P', 'f_ADC', '50–200 kHz?'],
        rows: ADC_PS.map((ps, i) => {
          const fa = v.fcpu / ps;
          const ok = fa >= 50e3 && fa <= 200e3;
          return { N: ps, cells: [(i + 1).toString(2).padStart(3, '0'), String(ps), F.si(fa, 'Hz'), ok ? 'ja' : 'nej'], fits: ok, pick: ps === all[ak] };
        }),
      };
    }

    if (f.after) {
      const extra = f.after(all, ctx, unknown, v);
      steps.push(...extra);
      if (extra.warn) warnings.push(extra.warn);
    }
    return {
      ok: true,
      unknown,
      value,
      exact,
      rounded,
      display: fmtResult(udef, value),
      values: all,
      steps,
      warnings,
      notes: f.notes || [],
      table,
    };
  }

  // ---------- search ----------
  const norm = (s) => String(s).toLowerCase().replace(/_/g, ' ');
  function haystack(f) {
    const topic = TOPICS.find((t) => t.id === f.topic);
    return norm([f.title, f.desc, f.keys, topic && topic.title, ...Object.values(f.vars).map((d) => `${d.sym} ${d.name} ${d.desc}`)].join(' '));
  }
  function search(q) {
    const words = norm(q).split(/\s+/).filter(Boolean);
    return FORMULAS.filter((f) => {
      const h = haystack(f);
      return words.every((w) => h.includes(w));
    }).map((f) => f.id);
  }

  const api = { TOPICS, FORMULAS, BY_ID, ADC_PS, solve, search, inputText, prescList, fmtResult };
  if (node) module.exports = api;
  else (g.MSYS = g.MSYS || {}).formulas = api;
})(this);
