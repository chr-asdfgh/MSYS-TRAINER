// "Aflæs register": the bits of a control register in, what they mean out (the opposite of reghelper).
// read(groupId, { REG: value }, fcpu) → { summary: [{k, v, main}], bits: { REG: [bit 7 … bit 0] }, warnings }
// Bit tables follow the ATmega2560 datasheet; timer modes and prescalers come from timers.js.
(function (g) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const F = isNode ? require('./format.js') : g.MSYS.format;
  const T = isNode ? require('./timers.js') : g.MSYS.timers;

  const bit = (v, n) => (v >> n) & 1;
  const bin = (v, n) => v.toString(2).padStart(n, '0');
  const UNUSED = { name: null, text: 'bruges ikke' };
  const flag = (name, on, off) => (v) => ({ name, text: v ? on : off });
  const part = (name, text) => () => ({ name, text });
  // defs: 8 entries from bit 7 down to bit 0
  const bitsOf = (value, defs) => defs.map((d, i) => Object.assign({ bit: 7 - i, on: bit(value, 7 - i) }, d ? d(bit(value, 7 - i)) : UNUSED));

  // ---------- timers ----------
  function readTimer(n, x, fcpu) {
    const t = T.timerInfo(n);
    const a = x[`TCCR${n}A`];
    const b = x[`TCCR${n}B`];
    const k = x[`TIMSK${n}`];
    const m = t.modes[T.wgmFromRegs(t.bits, a, b)];
    const top = typeof m.top === 'number' ? String(m.top) : m.top === 'OCRA' ? `OCR${n}A` : m.top === 'ICR' ? `ICR${n}` : '–';
    const cs = b & 7;
    const N = t.cs[cs];
    const csText = !N ? 'stoppet (ingen clock)' : typeof N === 'number' ? String(N) : `pulser på benet T${n}, ${N === 'ext-fall' ? 'faldende' : 'stigende'} kant`;
    const wgmBits = t.bits === 8 ? 3 : 4;
    const summary = [
      { k: 'Mode', v: `${m.mode}: ${m.name}`, main: true },
      { k: 'TOP', v: top },
      { k: 'Prescaler', v: csText, main: true },
    ];
    if (typeof N === 'number') summary.push({ k: 'Ét trin varer', v: F.si(N / fcpu, 's') });
    const com = {};
    for (const ch of t.channels) {
      const c = (a >> T.COM_SHIFT[ch]) & 3;
      com[ch] = `${bin(c, 2)}: ${m.kind === 'reserved' ? 'kan ikke aflæses, for moden er reserveret' : c === 0 ? 'frakoblet (almindeligt ben)' : T.comMeaning(m.kind, c, ch, m.mode, t.bits, n).text}`;
      summary.push({ k: `Benet OC${n}${ch}`, v: com[ch] });
    }
    const ints = [];
    if (bit(k, 0)) ints.push(`overflow (TIMER${n}_OVF_vect)`);
    t.channels.forEach((ch, i) => bit(k, i + 1) && ints.push(`compare match ${ch} (TIMER${n}_COMP${ch}_vect)`));
    if (t.bits === 16 && bit(k, 5)) ints.push(`input capture (TIMER${n}_CAPT_vect)`);
    summary.push({ k: 'Interrupts', v: ints.length ? ints.join(', ') : 'ingen' });

    const wgm = (i) => part(`WGM${n}${i}`, `mode: WGM${n}${wgmBits - 1}:0 = ${bin(m.mode, wgmBits)} → mode ${m.mode}`);
    const comBit = (ch, i) => part(`COM${n}${ch}${i}`, `benet OC${n}${ch}: COM = ${com[ch]}`);
    const csBit = (i) => part(`CS${n}${i}`, `clock: CS${n}2:0 = ${bin(cs, 3)} → ${typeof N === 'number' ? 'prescaler ' + N : csText}`);
    const foc = (ch) => flag(`FOC${n}${ch}`, `tvinger et compare match på OC${n}${ch} (kun uden PWM)`, 'ingen virkning');
    const ie = (name, what) => flag(name, `interrupt ved ${what} er tændt`, `interrupt ved ${what} er slukket`);
    const bits = {
      [`TCCR${n}A`]: bitsOf(a, [comBit('A', 1), comBit('A', 0), comBit('B', 1), comBit('B', 0), t.bits === 16 ? comBit('C', 1) : null, t.bits === 16 ? comBit('C', 0) : null, wgm(1), wgm(0)]),
      [`TCCR${n}B`]: bitsOf(
        b,
        (t.bits === 8
          ? [foc('A'), foc('B'), null, null, wgm(2)]
          : [flag(`ICNC${n}`, 'støjfilter på input capture er tændt', 'støjfilter på input capture er slukket'), flag(`ICES${n}`, 'input capture ved stigende kant', 'input capture ved faldende kant'), null, wgm(3), wgm(2)]
        ).concat([csBit(2), csBit(1), csBit(0)])
      ),
      [`TIMSK${n}`]: bitsOf(k, [
        null,
        null,
        t.bits === 16 ? ie(`ICIE${n}`, 'input capture') : null,
        null,
        t.bits === 16 ? ie(`OCIE${n}C`, 'compare match C') : null,
        ie(`OCIE${n}B`, 'compare match B'),
        ie(`OCIE${n}A`, 'compare match A'),
        ie(`TOIE${n}`, 'overflow'),
      ]),
    };
    const warnings = [];
    if (m.kind === 'reserved') warnings.push(`Mode ${m.mode} er reserveret og må ikke bruges.`);
    if (ints.length) warnings.push('Interrupts virker kun, hvis koden også har `sei();`.');
    return { summary, bits, warnings };
  }

  // ---------- ADC ----------
  const REFS = ['benet AREF', 'AVCC (5 V)', 'intern 1,1 V', 'intern 2,56 V'];
  const ADPS = [2, 2, 4, 8, 16, 32, 64, 128];
  const ADTS = ['den forrige måling (free running)', 'analog comparator', 'INT0', 'Timer 0 compare match A', 'Timer 0 overflow', 'Timer 1 compare match B', 'Timer 1 overflow', 'Timer 1 input capture'];
  function readAdc(x, fcpu) {
    const { ADMUX: m, ADCSRA: a, ADCSRB: b } = x;
    const refs = m >> 6;
    const mux = (m & 31) | (bit(b, 3) << 5);
    const ps = ADPS[a & 7];
    const fadc = fcpu / ps;
    const single = (mux & 31) < 8;
    const ch = (mux & 7) + (mux >> 5) * 8;
    const channel = single ? `ADC${ch} (benet P${ch < 8 ? 'F' : 'K'}${ch & 7})` : 'speciel måling (forskel mellem to ben eller en testspænding)';
    const auto = bit(a, 5);
    const trig = ADTS[b & 7];
    const left = bit(m, 5);
    const summary = [
      { k: 'ADC', v: bit(a, 7) ? 'tændt' : 'slukket', main: true },
      { k: 'Reference', v: REFS[refs], main: true },
      { k: 'Kanal', v: channel, main: true },
      { k: 'Justering', v: left ? 'venstrejusteret: læs ADCH, 0–255' : 'højrejusteret: læs ADCW, 0–1023' },
      { k: 'Prescaler', v: `${ps}` },
      { k: 'ADC-clock', v: F.si(fadc, 'Hz') },
      { k: 'Ny måling startes', v: auto ? `automatisk af ${trig}` : 'af dig, ved at sætte ADSC' },
      { k: 'Måler lige nu', v: bit(a, 6) ? 'ja, en måling startes eller er i gang' : 'nej' },
      { k: 'Interrupt', v: bit(a, 3) ? 'tændt (ADC_vect)' : 'slukket' },
    ];
    const muxText = `kanal: MUX5:0 = ${bin(mux, 6)} → ${channel}`;
    const refText = `reference: REFS1:0 = ${bin(refs, 2)} → ${REFS[refs]}`;
    const psText = `prescaler: ADPS2:0 = ${bin(a & 7, 3)} → ${ps}`;
    const tsText = `ADTS2:0 = ${bin(b & 7, 3)} → ${trig}${auto ? '' : ' (bruges ikke, for ADATE er 0)'}`;
    const bits = {
      ADMUX: bitsOf(m, [part('REFS1', refText), part('REFS0', refText), flag('ADLAR', 'venstrejusteret: læs ADCH', 'højrejusteret: læs ADCW'), ...[4, 3, 2, 1, 0].map((i) => part('MUX' + i, muxText))]),
      ADCSRA: bitsOf(a, [
        flag('ADEN', "ADC'en er tændt", "ADC'en er slukket"),
        flag('ADSC', 'start en måling (er 1, til målingen er færdig)', 'ingen måling er i gang'),
        flag('ADATE', 'målinger startes automatisk', 'du starter selv hver måling med ADSC'),
        flag('ADIF', 'læst: målingen er færdig. Skrevet: nulstiller flaget', 'ingen færdig måling'),
        flag('ADIE', 'interrupt ved færdig måling er tændt', 'interrupt er slukket'),
        ...[2, 1, 0].map((i) => part('ADPS' + i, psText)),
      ]),
      ADCSRB: bitsOf(b, [
        null,
        flag('ACME', 'analog comparator bruger ADC-benene', 'almindelig brug'),
        null,
        null,
        flag('MUX5', 'kanal 8–15', 'kanal 0–7'),
        ...[2, 1, 0].map((i) => part('ADTS' + i, tsText)),
      ]),
    };
    const warnings = [];
    if (bit(a, 7) && fadc > 200e3) warnings.push(`ADC-clocken er ${F.si(fadc, 'Hz')}. Den skal være mellem 50 og 200 kHz, så vælg en større prescaler.`);
    if (bit(a, 7) && fadc < 50e3) warnings.push(`ADC-clocken er ${F.si(fadc, 'Hz')}. Den skal være mellem 50 og 200 kHz, så vælg en mindre prescaler.`);
    if (bit(a, 3)) warnings.push('Interrupts virker kun, hvis koden også har `sei();`.');
    return { summary, bits, warnings };
  }

  // ---------- UART ----------
  const DATABITS = { 0: 5, 1: 6, 2: 7, 3: 8, 7: 9 };
  const PARITY = ['ingen paritet', 'paritet: reserveret', 'lige paritet', 'ulige paritet'];
  const UMSEL = ['asynkron (almindelig UART)', 'synkron (USART)', 'reserveret', 'master SPI'];
  function readUart(n, x) {
    const a = x[`UCSR${n}A`];
    const b = x[`UCSR${n}B`];
    const c = x[`UCSR${n}C`];
    const sz = ((c >> 1) & 3) | (bit(b, 2) << 2);
    const data = DATABITS[sz];
    const par = (c >> 4) & 3;
    const stop = bit(c, 3) + 1;
    const mode = UMSEL[c >> 6];
    const ints = [];
    if (bit(b, 7)) ints.push(`tegn modtaget (USART${n}_RX_vect)`);
    if (bit(b, 6)) ints.push(`tegn sendt færdig (USART${n}_TX_vect)`);
    if (bit(b, 5)) ints.push(`sendebuffer ledig (USART${n}_UDRE_vect)`);
    const summary = [
      { k: 'Ramme', v: `${data ? data + ' databit' : 'databit: reserveret'}, ${PARITY[par]}, ${stop} stopbit`, main: true },
      { k: 'Bit pr. tegn', v: data && par !== 1 ? String(1 + data + (par ? 1 : 0) + stop) : '–', main: true },
      { k: 'Modtager', v: bit(b, 4) ? 'tændt' : 'slukket' },
      { k: 'Sender', v: bit(b, 3) ? 'tændt' : 'slukket' },
      { k: 'Interrupts', v: ints.length ? ints.join(', ') : 'ingen' },
      { k: 'Hastighed', v: bit(a, 1) ? 'dobbelt (U2X = 1): del med 8 i baud-formlen' : 'normal (U2X = 0): del med 16 i baud-formlen' },
      { k: 'Type', v: mode },
    ];
    const szText = `databit: UCSZ${n}2:0 = ${bin(sz, 3)} → ${data ? data + ' bit' : 'reserveret'}`;
    const parText = `UPM${n}1:0 = ${bin(par, 2)} → ${PARITY[par]}`;
    const msText = `UMSEL${n}1:0 = ${bin(c >> 6, 2)} → ${mode}`;
    const bits = {
      [`UCSR${n}A`]: bitsOf(a, [
        flag(`RXC${n}`, 'der ligger et modtaget tegn klar i UDR', 'intet nyt tegn'),
        flag(`TXC${n}`, 'alt er sendt færdig', 'ikke sendt færdig'),
        flag(`UDRE${n}`, 'sendebufferen er ledig: du må skrive til UDR', 'sendebufferen er optaget: vent'),
        flag(`FE${n}`, 'frame error: stopbitten manglede', 'ingen fejl i stopbit'),
        flag(`DOR${n}`, 'data overrun: et tegn gik tabt', 'intet tegn tabt'),
        flag(`UPE${n}`, 'paritetsfejl', 'ingen paritetsfejl'),
        flag(`U2X${n}`, 'dobbelt hastighed', 'normal hastighed'),
        flag(`MPCM${n}`, 'flere processorer på samme linje', 'almindelig brug'),
      ]),
      [`UCSR${n}B`]: bitsOf(b, [
        flag(`RXCIE${n}`, 'interrupt ved modtaget tegn er tændt', 'interrupt ved modtaget tegn er slukket'),
        flag(`TXCIE${n}`, 'interrupt ved færdig afsendelse er tændt', 'interrupt ved færdig afsendelse er slukket'),
        flag(`UDRIE${n}`, 'interrupt ved ledig sendebuffer er tændt', 'interrupt ved ledig sendebuffer er slukket'),
        flag(`RXEN${n}`, 'modtageren er tændt', 'modtageren er slukket'),
        flag(`TXEN${n}`, 'senderen er tændt', 'senderen er slukket'),
        part(`UCSZ${n}2`, szText),
        part(`RXB8${n}`, 'det 9. databit ved modtagelse (kun ved 9 bit)'),
        part(`TXB8${n}`, 'det 9. databit ved afsendelse (kun ved 9 bit)'),
      ]),
      [`UCSR${n}C`]: bitsOf(c, [
        part(`UMSEL${n}1`, msText),
        part(`UMSEL${n}0`, msText),
        part(`UPM${n}1`, parText),
        part(`UPM${n}0`, parText),
        flag(`USBS${n}`, '2 stopbit', '1 stopbit'),
        part(`UCSZ${n}1`, szText),
        part(`UCSZ${n}0`, szText),
        flag(`UCPOL${n}`, 'clock vendt (kun synkron)', 'bruges kun ved synkron'),
      ]),
    };
    const warnings = [];
    if (!data || par === 1 || c >> 6 === 2) warnings.push('En af bitkombinationerne er reserveret og må ikke bruges.');
    if (ints.length) warnings.push('Interrupts virker kun, hvis koden også har `sei();`.');
    return { summary, bits, warnings };
  }

  // ---------- external interrupts ----------
  const ISC = ['lavt niveau', 'begge skift', 'skift fra højt til lavt (falling)', 'skift fra lavt til højt (rising)'];
  function readInt(x) {
    const isc = (i) => ((i < 4 ? x.EICRA : x.EICRB) >> ((i & 3) * 2)) & 3;
    const summary = [];
    for (let i = 0; i < 8; i++) if (bit(x.EIMSK, i)) summary.push({ k: 'INT' + i, v: `tændt, ved ${ISC[isc(i)]} (INT${i}_vect)`, main: true });
    const warnings = summary.length ? ['Interrupts virker kun, hvis koden også har `sei();`.'] : [];
    if (!summary.length) summary.push({ k: 'Tændt', v: 'ingen (alle bit i EIMSK er 0)' });
    const iscBits = (v, from) =>
      bitsOf(v, [7, 6, 5, 4, 3, 2, 1, 0].map((b) => {
        const i = from + (b >> 1);
        return part(`ISC${i}${b & 1}`, `INT${i}: ISC${i}1:0 = ${bin(isc(i), 2)} → ${ISC[isc(i)]}`);
      }));
    return {
      summary,
      warnings,
      bits: {
        EICRA: iscBits(x.EICRA, 0),
        EICRB: iscBits(x.EICRB, 4),
        EIMSK: bitsOf(x.EIMSK, [7, 6, 5, 4, 3, 2, 1, 0].map((i) => flag('INT' + i, `INT${i} er tændt`, `INT${i} er slukket`))),
      },
    };
  }

  const GROUPS = []
    .concat([0, 1, 2, 3, 4, 5].map((n) => ({ id: 't' + n, title: `Timer ${n} (${T.timerInfo(n).bits} bit)`, regs: [`TCCR${n}A`, `TCCR${n}B`, `TIMSK${n}`], fcpu: true, read: (x, f) => readTimer(n, x, f) })))
    .concat([{ id: 'adc', title: 'ADC', regs: ['ADMUX', 'ADCSRA', 'ADCSRB'], fcpu: true, read: readAdc }])
    .concat([0, 1, 2, 3].map((n) => ({ id: 'u' + n, title: `UART ${n}`, regs: [`UCSR${n}A`, `UCSR${n}B`, `UCSR${n}C`], read: (x) => readUart(n, x) })))
    .concat([{ id: 'int', title: 'Eksterne interrupts (INT0–INT7)', regs: ['EICRA', 'EICRB', 'EIMSK'], read: readInt }]);

  const read = (id, values, fcpu) => GROUPS.find((x) => x.id === id).read(values, fcpu || 16e6);

  // "0b01000010", "0100 0010", "0x42", "66" or a whole line like "TCCR0A = 0b01000010;"
  function parse(text) {
    const s = String(text == null ? '' : text).replace(/^[^=]*=/, '').replace(/;.*$/, '');
    const r = F.parseRegister(s);
    if (!r.ok || r.value > 255) return { ok: false, error: 'Skriv 8 bit, fx 0b01000010 eller 0x42.' };
    return r;
  }

  const api = { GROUPS, read, parse };
  if (isNode) module.exports = api;
  else (g.MSYS = g.MSYS || {}).regread = api;
})(this);
