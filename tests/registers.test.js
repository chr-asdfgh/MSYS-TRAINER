'use strict';
// Register look-up ("klik på et registernavn"): which words are found in a text, and what the
// pop-up says about them. The bit positions are checked against the ATmega2560 datasheet.
const test = require('node:test');
const assert = require('node:assert');
const R = require('../src/data/registers.js');

const tokens = (s) => (s.match(R.TOKEN_RE) || []);

test('finds register and bit names in running text, also with ranges and generic n', () => {
  assert.deepStrictEqual(tokens('WGM02:00 = 011: Fast PWM med TOP = 0xFF i TCCR0A'), ['WGM02:00', 'TCCR0A']);
  assert.deepStrictEqual(tokens('TCCR1B = 0b00001010; // WGM12=1, CS = 010'), ['TCCR1B', 'WGM12']);
  assert.deepStrictEqual(tokens('CSn2:0 = de 3 nederste bit i TCCRnB'), ['CSn2:0', 'TCCRnB']);
  assert.deepStrictEqual(tokens('COMnx1:0 og COM0A1:0 og OCR0A, TIMSK1 |= (1<<TOIE1)'), ['COMnx1:0', 'COM0A1:0', 'OCR0A', 'TIMSK1', 'TOIE1']);
  assert.deepStrictEqual(tokens('ADMUX = 0b01000000; ADPS2:0 og ADLAR, ADCH'), ['ADMUX', 'ADPS2:0', 'ADLAR', 'ADCH']);
  assert.deepStrictEqual(tokens('UCSR0C, UCSZ01:00, UBRR0 = 103, EICRB, ISC41, SREG, DDRB, PINB'), ['UCSR0C', 'UCSZ01:00', 'UBRR0', 'EICRB', 'ISC41', 'SREG', 'DDRB', 'PINB']);
  // ordinary words are left alone
  assert.deepStrictEqual(tokens('ADC-clocken, porte, CS-tabellen, PWM, COM-tabel, Timer 0'), []);
});

test('WGM02:00 points to both control registers of Timer 0 and shows the mode table', () => {
  const r = R.resolve('WGM02:00');
  assert.strictEqual(r.n, 0);
  assert.match(r.title, /WGM/);
  assert.match(r.md, /\| TCCR0A \| COM0A1 \| COM0A0 \| COM0B1 \| COM0B0 \| – \| – \| WGM01 \| WGM00 \|/);
  assert.match(r.md, /\| TCCR0B \| FOC0A \| FOC0B \| – \| – \| WGM02 \| CS02 \| CS01 \| CS00 \|/);
  assert.match(r.md, /\| 3 \| 011 \| Fast PWM \| 0xFF \|/);
  assert.deepStrictEqual(r.hl.sort(), ['WGM00', 'WGM01', 'WGM02']);
  assert.ok(r.links.some((l) => l.href.startsWith('#/lektion/L15/noter')));
  assert.ok(r.links.some((l) => l.href === '#/opslag/timer-bits'));
});

test('16-bit timers: WGMn3:2 in TCCRnB bit 4:3 and the 16 modes', () => {
  const r = R.resolve('TCCR1B');
  assert.match(r.md, /\| TCCR1B \| ICNC1 \| ICES1 \| – \| WGM13 \| WGM12 \| CS12 \| CS11 \| CS10 \|/);
  assert.match(r.md, /\| 4 \| 0100 \| CTC \| OCR1A \|/);
  assert.match(r.md, /\| 14 \| 1110 \| Fast PWM \| ICR1 \|/);
  assert.match(r.md, /\| 100 \| \/256 \|/);
  const a = R.resolve('TCCR3A');
  assert.match(a.md, /\| TCCR3A \| COM3A1 \| COM3A0 \| COM3B1 \| COM3B0 \| COM3C1 \| COM3C0 \| WGM31 \| WGM30 \|/);
});

test('Timer 2 gets its own prescaler list', () => {
  const r = R.resolve('CS22:20');
  assert.strictEqual(r.n, 2);
  assert.match(r.md, /\| 011 \| \/32 \|/);
  assert.match(r.md, /\| 101 \| \/128 \|/);
  assert.doesNotMatch(r.md, /ekstern clock/);
  const r0 = R.resolve('CS02');
  assert.match(r0.md, /\| 011 \| \/64 \|/);
  assert.match(r0.md, /ekstern clock/);
  assert.deepStrictEqual(r0.hl, ['CS02']);
});

test('COM: the three tables and the OC pins', () => {
  const r = R.resolve('COM0A1:0');
  assert.match(r.md, /Toggle/);
  assert.match(r.md, /Non-inverting/);
  assert.match(r.md, /Phase Correct/);
  assert.match(r.md, /OC0A \| PB7/);
  assert.deepStrictEqual(r.hl.sort(), ['COM0A0', 'COM0A1']);
  const g = R.resolve('COMnx1:0');
  assert.strictEqual(g.n, null);
  assert.match(g.md, /TCCRnA/);
});

test('TIMSK / TIFR: enable bit, flag and ISR name on the same bit', () => {
  const r = R.resolve('TOIE1');
  assert.match(r.md, /\| TIMSK1 \| – \| – \| ICIE1 \| – \| OCIE1C \| OCIE1B \| OCIE1A \| TOIE1 \|/);
  assert.match(r.md, /\| TIFR1 \| – \| – \| ICF1 \| – \| OCF1C \| OCF1B \| OCF1A \| TOV1 \|/);
  assert.match(r.md, /TIMER1_OVF_vect/);
  assert.match(R.resolve('TIFR0').md, /skriv 1/i);
});

test('ADC, UART, external interrupts, SREG and ports', () => {
  assert.match(R.resolve('ADMUX').md, /\| ADMUX \| REFS1 \| REFS0 \| ADLAR \| MUX4 \| MUX3 \| MUX2 \| MUX1 \| MUX0 \|/);
  assert.match(R.resolve('ADPS2:0').md, /\| 111 \| \/128 \|/);
  assert.match(R.resolve('ADCSRB').md, /Free running/);
  assert.match(R.resolve('UCSR0C').md, /\| UCSR0C \| UMSEL01 \| UMSEL00 \| UPM01 \| UPM00 \| USBS0 \| UCSZ01 \| UCSZ00 \| UCPOL0 \|/);
  assert.match(R.resolve('UCSZ02').md, /UCSR0B/);
  assert.match(R.resolve('UBRR0').md, /16 · baud/);
  assert.match(R.resolve('EICRB').md, /\| EICRB \| ISC71 \| ISC70 \| ISC61 \| ISC60 \| ISC51 \| ISC50 \| ISC41 \| ISC40 \|/);
  assert.match(R.resolve('ISC01').md, /faldende kant/);
  assert.match(R.resolve('SREG').md, /\| SREG \| I \| T \| H \| S \| V \| N \| Z \| C \|/);
  assert.match(R.resolve('DDRB').md, /pull-up/);
  assert.match(R.resolve('PORTK').title, /PORTK/);
});

test('every token found in the notes can be resolved, and every pop-up links to a lesson', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..', 'msys', 'notes');
  const seen = new Set();
  for (const f of fs.readdirSync(dir)) for (const t of tokens(fs.readFileSync(path.join(dir, f), 'utf8'))) seen.add(t);
  assert.ok(seen.size > 80, String(seen.size));
  for (const t of seen) {
    const r = R.resolve(t);
    assert.ok(r, `cannot resolve ${t}`);
    assert.ok(r.title && r.md, t);
    assert.ok(r.links.some((l) => /^#\/lektion\/L[\d-]+\/noter\/\w+/.test(l.href)), `${t}: no lesson link`);
  }
});

test('"Timer-bits" page holds all the tables', () => {
  const md = R.timerBitsPage();
  for (const s of ['TCCR0A', 'TCCR0B', 'TCCR1A', 'TCCR1B', 'WGM', 'CS', 'COM', 'TIMSK', 'TIFR', 'OC0A', 'PB7', 'ICR']) assert.ok(md.includes(s), s);
  assert.ok((md.match(/^\| Bit \| 7 \|/gm) || []).length >= 6);
});
