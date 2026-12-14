'use strict';
// "Aflæs register": bits in → meaning out. Examples from the notes and the datasheet tables.
const test = require('node:test');
const assert = require('node:assert/strict');
const RR = require('../src/calc/regread.js');
const RH = require('../src/calc/reghelper.js');
const T = require('../src/calc/timers.js');

const read = (id, values, fcpu) => RR.read(id, values, fcpu || 16e6);
const sum = (r) => Object.fromEntries(r.summary.map((s) => [s.k, s.v]));

test('every group: 8 bits per register, a name and a text for each bit, and no undefined, for all byte values', () => {
  for (const g of RR.GROUPS) {
    for (let v = 0; v < 256; v++) {
      const r = read(g.id, Object.fromEntries(g.regs.map((x) => [x, v])));
      assert.deepEqual(Object.keys(r.bits), g.regs);
      for (const reg of g.regs) {
        assert.equal(r.bits[reg].length, 8, reg);
        for (const b of r.bits[reg]) assert.ok(b.text && b.name !== undefined, reg);
      }
      assert.ok(!/undefined|NaN|null/.test(JSON.stringify(r.summary) + JSON.stringify(r.bits).replace(/"name":null/g, '')), g.id + ' ' + v);
    }
  }
});

test('timer: reads back what Register-hjælper builds (all timers, modes, clocks and COM)', () => {
  for (let n = 0; n <= 5; n++) {
    const t = T.timerInfo(n);
    for (const m of t.modes) {
      if (m.kind === 'reserved') continue;
      for (const N of t.prescalers) {
        for (let com = 0; com < 4; com++) {
          const b = RH.buildRegisters({ timer: n, mode: m.mode, cs: N, com: { B: com } }).values;
          const s = sum(read('t' + n, { ['TCCR' + n + 'A']: b.tccrA, ['TCCR' + n + 'B']: b.tccrB, ['TIMSK' + n]: 0 }));
          assert.ok(s.Mode.startsWith(`${m.mode}: `), s.Mode);
          assert.equal(s.Prescaler, String(N));
          assert.ok(s['Benet OC' + n + 'B'].startsWith(com.toString(2).padStart(2, '0')));
        }
      }
    }
  }
});

test('timer: exam examples', () => {
  let s = sum(read('t1', { TCCR1A: 0b01000000, TCCR1B: 0b00001011, TIMSK1: 0b00000100 }));
  assert.match(s.Mode, /^4: CTC/);
  assert.equal(s.TOP, 'OCR1A');
  assert.equal(s.Prescaler, '64');
  assert.equal(s['Ét trin varer'].replace(/\s/g, ' '), '4 µs');
  assert.match(s.Interrupts, /compare match B/);
  s = sum(read('t2', { TCCR2A: 0b00110001, TCCR2B: 0b00000111, TIMSK2: 0 }));
  assert.equal(s.Prescaler, '1024'); // timer 2 has its own table
  assert.equal(s.Interrupts, 'ingen');
  s = sum(read('t0', { TCCR0A: 0, TCCR0B: 0b111, TIMSK0: 1 }));
  assert.match(s.Prescaler, /T0.*stigende/);
  assert.match(s.Interrupts, /overflow/);
  assert.match(sum(read('t0', { TCCR0A: 0, TCCR0B: 0, TIMSK0: 0 })).Prescaler, /stoppet/i);
});

test('ADC', () => {
  let s = sum(read('adc', { ADMUX: 0b01000000, ADCSRA: 0b10100111, ADCSRB: 0 }));
  assert.match(s.Reference, /5 V/);
  assert.match(s.Kanal, /ADC0\b/);
  assert.match(s.Justering, /højre/);
  assert.match(s['Ny måling startes'], /free running/i);
  assert.match(s.Prescaler, /^128/);
  assert.equal(s['ADC-clock'].replace(/\s/g, ' '), '125 kHz');
  for (let ch = 0; ch < 16; ch++) {
    s = sum(read('adc', { ADMUX: 0b11100000 | (ch & 7), ADCSRA: 0x80, ADCSRB: ch > 7 ? 8 : 0 }));
    assert.ok(s.Kanal.startsWith('ADC' + ch + ' '), s.Kanal);
    assert.match(s.Reference, /2,56 V/);
    assert.match(s.Justering, /venstre/);
  }
  assert.match(sum(read('adc', { ADMUX: 0b00001000, ADCSRA: 0x80, ADCSRB: 0 })).Kanal, /speciel/i);
  assert.match(sum(read('adc', { ADMUX: 0, ADCSRA: 0b10000000, ADCSRB: 6 }))['Ny måling startes'], /ADSC/);
  assert.match(sum(read('adc', { ADMUX: 0, ADCSRA: 0b10100000, ADCSRB: 6 }))['Ny måling startes'], /Timer 1 overflow/);
  assert.ok(read('adc', { ADMUX: 0, ADCSRA: 0b10000001, ADCSRB: 0 }).warnings.some((w) => /200 kHz/.test(w)));
  assert.ok(!read('adc', { ADMUX: 0, ADCSRA: 0b10000100, ADCSRB: 0 }, 1e6).warnings.length);
});

test('UART', () => {
  let s = sum(read('u0', { UCSR0A: 0b00100000, UCSR0B: 0b00011000, UCSR0C: 0b00000110 }));
  assert.equal(s.Ramme, '8 databit, ingen paritet, 1 stopbit');
  assert.equal(s['Bit pr. tegn'], '10');
  assert.equal(s.Modtager, 'tændt');
  assert.equal(s.Sender, 'tændt');
  assert.equal(s.Interrupts, 'ingen');
  s = sum(read('u3', { UCSR3A: 0, UCSR3B: 0b10010000, UCSR3C: 0b00111110 }));
  assert.equal(s.Ramme, '8 databit, ulige paritet, 2 stopbit');
  assert.equal(s['Bit pr. tegn'], '12');
  assert.equal(s.Sender, 'slukket');
  assert.match(s.Interrupts, /USART3_RX_vect/);
  assert.match(sum(read('u0', { UCSR0A: 0, UCSR0B: 4, UCSR0C: 6 })).Ramme, /^9 databit/);
});

test('external interrupts', () => {
  const s = sum(read('int', { EICRA: 0b00000010, EICRB: 0b00000011, EIMSK: 0b00010001 }));
  assert.deepEqual(Object.keys(s), ['INT0', 'INT4']);
  assert.match(s.INT0, /højt til lavt/);
  assert.match(s.INT4, /lavt til højt/);
  assert.match(sum(read('int', { EICRA: 0b00001000, EICRB: 0, EIMSK: 2 })).INT1, /højt til lavt/);
  assert.match(sum(read('int', { EICRA: 255, EICRB: 255, EIMSK: 0 })).Tændt, /ingen/);
});

test('input: binary, hex, decimal and a whole code line', () => {
  for (const x of ['0b01000010', '0100 0010', '01000010', '0x42', '66', 'TCCR0A = 0b01000010;', '0b0100_0010;']) assert.equal(RR.parse(x).value, 0x42, x);
  for (const x of ['', '300', 'abc', '0b1 0000 0000', '1000010']) assert.equal(RR.parse(x).ok, false, x);
});
