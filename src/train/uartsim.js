// UART simulator (L17-18): the polling send code from the notes, the frame on the TX line bit by
// bit, UDRE0/TXC0 (double buffer: UDR0 + shift register), UBRR and baud error, and a receiver
// that samples in the middle of each of ITS bit times (so a wrong baud rate gives garbage / FE).
// Time is counted in TX bit times.
(function (g) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const F = isNode ? require('../calc/format.js') : g.MSYS.format;

  const clone = (o) => JSON.parse(JSON.stringify(o));
  const bin8 = (v) => '0b' + (v & 0xff).toString(2).padStart(8, '0');
  const ones = (v) => v.toString(2).split('').filter((c) => c === '1').length;

  function frameBits(code, o) {
    const d = o.dataBits || 8;
    const bits = [0];
    for (let i = 0; i < d; i++) bits.push((code >> i) & 1);
    if (o.parity === 'even' || o.parity === 'odd') {
      const p = ones(code & ((1 << d) - 1)) % 2; // 1 if odd number of ones
      bits.push(o.parity === 'even' ? p : 1 - p);
    }
    for (let i = 0; i < (o.stopBits === 2 ? 2 : 1); i++) bits.push(1);
    return bits;
  }

  function bitNames(o) {
    const d = o.dataBits || 8;
    const names = ['start'];
    for (let i = 0; i < d; i++) names.push('D' + i);
    if (o.parity === 'even' || o.parity === 'odd') names.push('P');
    for (let i = 0; i < (o.stopBits === 2 ? 2 : 1); i++) names.push('stop');
    return names;
  }

  const show = (c) => (c >= 32 && c < 127 ? `'${String.fromCharCode(c)}'` : F.hex(c, 2));

  function createUartSim(cfg) {
    const fcpu = cfg.fcpu || 16e6;
    const baud = cfg.baud || 9600;
    const rxBaud = cfg.rxBaud || baud;
    const o = { dataBits: cfg.dataBits || 8, parity: cfg.parity || 'none', stopBits: cfg.stopBits === 2 ? 2 : 1 };
    const text = String(cfg.text == null ? 'A' : cfg.text).slice(0, 6) || 'A';
    const codes = [...text].map((ch) => ch.charCodeAt(0) & ((1 << o.dataBits) - 1));
    const ubrr = Math.round(fcpu / (16 * baud) - 1);
    const actualBaud = fcpu / (16 * (ubrr + 1));
    const names = bitNames(o);
    const frameLen = names.length;
    const upm = o.parity === 'even' ? 0b10 : o.parity === 'odd' ? 0b11 : 0;
    const ucsrc = (upm << 4) | ((o.stopBits === 2 ? 1 : 0) << 3) | (((o.dataBits - 5) & 3) << 1);
    const fmt = `${o.dataBits}${o.parity === 'even' ? 'E' : o.parity === 'odd' ? 'O' : 'N'}${o.stopBits}`;
    const info = {
      fcpu, baud, rxBaud, ubrr, actualBaud, errorPct: (actualBaud / baud - 1) * 100,
      bitTime: 1 / actualBaud, frameLen, charTime: frameLen / actualBaud, fmt, names, text, codes, o, ucsrc,
      rxRatio: baud / rxBaud,
    };

    // ---------- program ----------
    const lines = [];
    const L = (code, comment, exec) => {
      lines.push({ code, comment: comment || '', exec: !!exec, indent: 0 });
      return lines.length - 1;
    };
    L(`// f_cpu = ${F.si(fcpu, 'Hz')}, ${baud} baud, ${fmt}, sender "${text}"`);
    const ops = [];
    ops.push({ op: 'ubrr', line: L(`UBRR0  = ${ubrr};`, `f_cpu / (16 · ${baud}) − 1 = ${F.num(fcpu / (16 * baud) - 1)} → ${ubrr}`, true) });
    ops.push({ op: 'ucsrb', line: L('UCSR0B = (1<<RXEN0) | (1<<TXEN0);', 'tænd modtager og sender', true) });
    ops.push({ op: 'ucsrc', line: L(`UCSR0C = ${bin8(ucsrc)};`, `${fmt}: UPM0 = ${upm.toString(2).padStart(2, '0')}, USBS0 = ${o.stopBits === 2 ? 1 : 0}, UCSZ0 = ${(o.dataBits - 5).toString(2).padStart(2, '0')}`, true) });
    codes.forEach((c, i) => {
      ops.push({ op: 'wait', line: L('while ((UCSR0A & (1<<UDRE0)) == 0) {}', 'vent til UDR0 er tom', true) });
      ops.push({ op: 'write', line: L(`UDR0 = ${show(c)};`, `${F.hex(c, 2)} = ${bin8(c)}`, true), code: c, idx: i });
    });

    let S = {
      pc: 0, line: null, t: 0, waiting: false, done: false,
      udre: 1, txc: 0, shift: null, buffer: null, sending: null, frames: [],
      received: [], samples: [], rxc: 0,
      desc: 'Klar. Tryk Næste for at køre første linje.', warn: false, setup: { ubrr: null, ucsrb: false, ucsrc: null },
    };
    const hist = [];

    function lineAt(x, frames) {
      for (const f of frames || S.frames) {
        if (x >= f.start && x < f.start + f.bits.length) return f.bits[Math.floor(x - f.start)];
      }
      return 1;
    }

    // Receiver: wait for a falling edge, then sample each bit in the middle of its own bit time.
    function decode(until) {
      const frames = S.frames;
      const r = info.rxRatio;
      const out = [];
      const samples = [];
      let pos = 0;
      const end = frames.length ? frames[frames.length - 1].start + frameLen : 0;
      for (let guard = 0; guard < 50; guard++) {
        let s = null;
        for (let b = Math.ceil(pos); b < end; b++) {
          if (lineAt(b - 0.5, frames) === 1 && lineAt(b + 0.5, frames) === 0) {
            s = b;
            break;
          }
        }
        if (s == null) break;
        const smp = [];
        for (let k = 0; k < frameLen; k++) smp.push({ t: s + (k + 0.5) * r, v: lineAt(s + (k + 0.5) * r, frames), name: names[k] });
        const last = smp[frameLen - 1].t;
        if (last > until) break;
        samples.push(...smp);
        let code = 0;
        for (let i = 0; i < o.dataBits; i++) code |= smp[1 + i].v << i;
        let pe = false;
        if (o.parity !== 'none') {
          const p = smp[1 + o.dataBits].v;
          const want = frameBits(code, o)[1 + o.dataBits];
          pe = p !== want;
        }
        const stops = smp.slice(frameLen - o.stopBits);
        const fe = stops.some((x) => x.v === 0);
        out.push({ code, char: String.fromCharCode(code), fe, pe, at: last });
        pos = last;
      }
      return { out, samples };
    }

    function startFrame(code) {
      S.shift = code;
      S.sending = String.fromCharCode(code);
      S.frames.push({ code, start: S.t, bits: frameBits(code, o) });
    }

    // One TX bit time passes.
    function advance() {
      const f = S.frames[S.frames.length - 1];
      const k = S.t - f.start; // bit being sent now
      const nm = names[k];
      const v = f.bits[k];
      S.t++;
      let extra = '';
      if (S.t === f.start + frameLen) {
        if (S.buffer != null) {
          const c = S.buffer;
          S.buffer = null;
          startFrame(c);
          S.udre = 1;
          extra = ` Tegnet er sendt. ${show(c)} flytter fra UDR0 til skifteregistret, og UDRE0 = 1 igen.`;
        } else {
          S.shift = null;
          S.sending = null;
          S.txc = 1;
          extra = ' Tegnet er sendt, og der venter ikke flere: TXC0 = 1.';
        }
      }
      const rx = decode(S.t);
      const newly = rx.out.length > S.received.length ? rx.out[rx.out.length - 1] : null;
      S.received = rx.out;
      S.samples = rx.samples;
      if (newly) {
        S.rxc = 1;
        extra += ` Modtageren har fået et tegn: ${newly.fe ? 'FRAMING ERROR (stopbit læst som 0)' : newly.pe ? 'PARITETSFEJL' : show(newly.code)}${newly.fe || newly.pe ? `, læst som ${show(newly.code)}` : ''}. RXC0 = 1.`;
      }
      const sent = newly ? S.frames[rx.out.length - 1] : null;
      S.warn = !!(newly && (newly.fe || newly.pe || !sent || newly.code !== sent.code));
      S.desc = `Bit ${S.t}: ${nm === 'start' ? 'startbit' : nm === 'stop' ? 'stopbit' : nm === 'P' ? 'paritetsbit' : `data ${nm}`} = ${v} på TX-linjen (${S.sending || String.fromCharCode(f.code)}).${extra}`;
    }

    function exec(op) {
      S.line = op.line;
      S.warn = false;
      switch (op.op) {
        case 'ubrr':
          S.setup.ubrr = ubrr;
          S.desc = `UBRR0 = ${ubrr}: ${F.si(fcpu, 'Hz')} / (16 · (${ubrr} + 1)) = ${F.num(actualBaud)} baud (fejl ${F.num(info.errorPct, { maxDecimals: 2 })} %).`;
          S.warn = Math.abs(info.errorPct) > 2;
          break;
        case 'ucsrb':
          S.setup.ucsrb = true;
          S.desc = 'RXEN0 og TXEN0 = 1: modtager og sender er tændt. TX-linjen er høj i hvile.';
          break;
        case 'ucsrc':
          S.setup.ucsrc = ucsrc;
          S.desc = `UCSR0C = ${bin8(ucsrc)}: ${fmt} = ${o.dataBits} databit, ${o.parity === 'none' ? 'ingen paritet' : o.parity === 'even' ? 'lige paritet' : 'ulige paritet'}, ${o.stopBits} stopbit. Én frame = ${frameLen} bit.`;
          break;
        case 'wait':
          if (S.udre) {
            S.desc = 'UDRE0 = 1: UDR0 er tom, så løkken slutter med det samme.';
            S.waiting = false;
            break;
          }
          S.waiting = true;
          S.desc = `UDRE0 = 0: der ligger allerede et tegn og venter i UDR0. CPU'en venter, mens skifteregistret sender. Næste = én bit.`;
          return;
        case 'write': {
          S.txc = 0;
          if (S.shift == null) {
            startFrame(op.code);
            S.udre = 1;
            S.desc = `UDR0 = ${show(op.code)}: skifteregistret er ledigt, så tegnet flyttes straks derind og sendes. UDR0 er tom igen: UDRE0 = 1.`;
          } else {
            S.buffer = op.code;
            S.udre = 0;
            S.desc = `UDR0 = ${show(op.code)}: skifteregistret sender stadig ${S.sending}, så ${show(op.code)} venter i UDR0. UDRE0 = 0, indtil der er plads.`;
          }
          break;
        }
        default:
          break;
      }
      S.pc++;
    }

    function finishIfDone() {
      if (S.pc >= ops.length && S.shift == null && S.buffer == null) {
        const rx = decode(Infinity);
        S.received = rx.out;
        S.samples = rx.samples;
        S.done = true;
        S.desc += ` Alt er sendt (${S.t} bit = ${F.si(S.t / actualBaud, 's')}). Modtaget: ${S.received.map((r) => show(r.code)).join(' ')}${S.received.some((r) => r.fe || r.pe) ? ' (med fejl)' : ''}.`;
      }
    }

    function next() {
      if (S.done) return;
      hist.push(clone(S));
      if (S.waiting) {
        advance();
        if (S.udre) {
          S.waiting = false;
          S.desc += ' UDRE0 = 1, så while-løkken slutter.';
          S.pc++;
        }
      } else if (S.pc < ops.length) exec(ops[S.pc]);
      else advance();
      finishIfDone();
    }

    return {
      lines, info, next, lineAt: (x) => lineAt(x),
      snap: () => clone(S),
      back: () => { if (hist.length) S = hist.pop(); },
      canBack: () => hist.length > 0,
      nextLine: () => (S.done ? null : S.pc < ops.length ? ops[S.pc].line : null),
    };
  }

  const api = { createUartSim, frameBits, bitNames };
  if (isNode) module.exports = api;
  else (g.TRAIN = g.TRAIN || {}).uartsim = api;
})(this);
