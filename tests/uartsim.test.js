'use strict';
// UART simulator (L17-18): frame bits, UBRR, UDRE/TXC double buffering and a receiver
// that samples in the middle of its own bit times.
const test = require('node:test');
const assert = require('node:assert');
const US = require('../src/train/uartsim.js');

const near = (a, b, r) => Math.abs(a - b) <= (r || 1e-9) * Math.max(1, Math.abs(b));
const runAll = (sim) => {
  for (let i = 0; i < 2000 && !sim.snap().done; i++) sim.next();
  return sim.snap();
};

test('frame bits: start, data LSB first, parity, stop', () => {
  assert.deepStrictEqual(US.frameBits(0x41, { dataBits: 8, parity: 'none', stopBits: 1 }), [0, 1, 0, 0, 0, 0, 0, 1, 0, 1]);
  // 0x41 has two 1-bits: even parity bit 0, odd parity bit 1
  assert.deepStrictEqual(US.frameBits(0x41, { dataBits: 8, parity: 'even', stopBits: 1 }), [0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 1]);
  assert.deepStrictEqual(US.frameBits(0x41, { dataBits: 8, parity: 'odd', stopBits: 2 }), [0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 1, 1]);
});

test('UBRR and baud error (L17-18 §6): 9600 → 103, 115200 → 8 (−3,5 %)', () => {
  const a = US.createUartSim({ fcpu: 16e6, baud: 9600, text: 'A' });
  assert.strictEqual(a.info.ubrr, 103);
  assert.ok(near(a.info.actualBaud, 16e6 / (16 * 104)));
  assert.match(a.lines.map((l) => l.code).join('\n'), /UBRR0  = 103;[\s\S]*UCSR0C = 0b00000110;[\s\S]*UDR0 = 'A';/);
  const b = US.createUartSim({ fcpu: 16e6, baud: 115200, text: 'A' });
  assert.strictEqual(b.info.ubrr, 8);
  assert.ok(near(b.info.errorPct, -3.549, 1e-3));
  assert.ok(near(a.info.bitTime, 1 / a.info.actualBaud));
  assert.strictEqual(a.info.frameLen, 10);
  const c = US.createUartSim({ fcpu: 16e6, baud: 9600, text: 'A', parity: 'even', stopBits: 2 });
  assert.match(c.lines.map((l) => l.code).join('\n'), /UCSR0C = 0b00101110;/);
});

test('"Hi": UDRE goes 0 while a character waits in UDR0, TXC only when everything is sent', () => {
  const sim = US.createUartSim({ fcpu: 16e6, baud: 9600, text: 'Hi' });
  for (let i = 0; i < 4; i++) sim.next(); // UBRR, B, C, wait (UDRE = 1 → passes)
  sim.next(); // UDR0 = 'H' → straight into the shift register
  let s = sim.snap();
  assert.strictEqual(s.udre, 1, 'UDR0 empty again: H moved to the shift register');
  assert.strictEqual(s.sending, 'H');
  sim.next(); // wait passes
  sim.next(); // UDR0 = 'i' → waits in UDR0
  s = sim.snap();
  assert.strictEqual(s.udre, 0);
  assert.strictEqual(s.txc, 0);
  s = runAll(sim);
  assert.strictEqual(s.t, 20, 'two frames of 10 bits');
  assert.strictEqual(s.txc, 1);
  assert.strictEqual(s.udre, 1);
  assert.strictEqual(s.received.map((r) => r.char).join(''), 'Hi');
  assert.ok(s.received.every((r) => !r.fe && !r.pe));
  assert.strictEqual(sim.lineAt(0.5), 0, 'start bit');
  assert.strictEqual(sim.lineAt(1.5), 0, "'H' = 0x48: D0 = 0");
  assert.strictEqual(sim.lineAt(4.5), 1, 'D3 = 1');
  assert.strictEqual(sim.lineAt(25), 1, 'idle line is high');
});

test('third character must wait in the while loop until the first frame is done', () => {
  const sim = US.createUartSim({ fcpu: 16e6, baud: 9600, text: 'abc' });
  let waited = false;
  for (let i = 0; i < 200 && !sim.snap().done; i++) {
    sim.next();
    const s = sim.snap();
    if (s.waiting) waited = true;
    if (s.line != null && /UDR0 = 'c'/.test(sim.lines[s.line].code)) {
      assert.strictEqual(s.t, 10, "'c' can be written when 'a' has left the shift register");
      break;
    }
  }
  assert.ok(waited);
});

test('receiver with the wrong baud rate reads garbage / framing error', () => {
  const ok = runAll(US.createUartSim({ fcpu: 16e6, baud: 9600, text: 'U', rxBaud: 9600 }));
  assert.strictEqual(ok.received[0].char, 'U');
  const bad = runAll(US.createUartSim({ fcpu: 16e6, baud: 9600, text: 'Hi', rxBaud: 4800 }));
  assert.ok(bad.received.length >= 1);
  assert.ok(bad.received.some((r) => r.fe || r.char !== 'H'), JSON.stringify(bad.received));
  assert.ok(bad.samples.length > 0 && bad.samples.every((x) => typeof x.t === 'number' && (x.v === 0 || x.v === 1)));
});
