// Interrupt simulator (L16): an external interrupt on INT0 (button on PD0) in C or assembly,
// following the sequence from slide 403: the current instruction is finished, PC is pushed
// (2 bytes as on the slides), jump to the vector with I = 0 and the flag cleared, the ISR runs,
// RETI pops PC and sets I = 1. After RETI one main instruction runs before the next interrupt.
// Optional: Timer 1 overflow as a second source (priority), RET instead of RETI (asm), no sei(),
// no local enable, and the four ISC trigger modes (incl. low level, which repeats while held).
(function (g) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const F = isNode ? require('../calc/format.js') : g.MSYS.format;

  const RAMEND = 0x21ff;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const hex4 = (v) => F.hex(v, 4);
  const ISC = {
    low: { bits: 0b00, name: 'lavt niveau' },
    any: { bits: 0b01, name: 'enhver ændring' },
    fall: { bits: 0b10, name: 'faldende kant' },
    rise: { bits: 0b11, name: 'stigende kant' },
  };
  const SOURCES = {
    INT0: { vec: 0x0002, flag: 'intf0', flagName: 'INTF0', c: 'INT0_vect', asm: 'INT0addr', isr: 'INT0_ISR' },
    TIMER1_OVF: { vec: 0x0028, flag: 'tov1', flagName: 'TOV1', c: 'TIMER1_OVF_vect', asm: 'OVF1addr', isr: 'T1_OVF_ISR' },
  };

  function createIntSim(cfg) {
    const lang = cfg.lang === 'asm' ? 'asm' : 'c';
    const isc = ISC[cfg.isc] ? cfg.isc : 'fall';
    const useSei = cfg.sei !== false;
    const local = cfg.local !== false;
    const reti = lang === 'c' || cfg.reti !== false;
    const timer = !!cfg.timer;
    const eicraVal = ISC[isc].bits;
    const eicraBin = '0b' + eicraVal.toString(2).padStart(8, '0');

    const lines = [];
    const L = (code, comment, o) => {
      o = o || {};
      lines.push({ code, comment: comment || '', exec: o.exec !== false && !!o.exec, indent: o.indent || 0, forgotten: !!o.forgotten, label: o.label || null });
      return lines.length - 1;
    };
    const setup = [];
    const loop = [];
    const isr = { INT0: [], TIMER1_OVF: [] };
    const vecLine = {};
    let addr = 0;
    const A = (instr, args) => `${instr.padEnd(5)}${args || ''}`;
    // op: { line, act, addr, size, text }
    const op = (list, line, act, size, extra) => {
      const o = Object.assign({ line, act, addr, size: size || 1 }, extra || {});
      addr += o.size;
      list.push(o);
      return o;
    };

    if (lang === 'c') {
      L('#include <avr/interrupt.h>');
      L('volatile uint8_t tryk = 0;', 'delt med ISR\'en: skal være volatile');
      if (timer) L('volatile uint8_t ov = 0;');
      L('');
      vecLine.INT0 = L('ISR(INT0_vect)', 'vektor 0x0002');
      L('{');
      addr = 0x0090;
      op(isr.INT0, L('tryk++;', '', { exec: true, indent: 1 }), 'inc', 1, { reg: 'tryk' });
      op(isr.INT0, L('}', 'compileren afslutter ISR\'en med RETI', { exec: true }), 'reti', 1);
      if (timer) {
        vecLine.TIMER1_OVF = L('ISR(TIMER1_OVF_vect)', 'vektor 0x0028');
        L('{');
        op(isr.TIMER1_OVF, L('ov++;', '', { exec: true, indent: 1 }), 'inc', 1, { reg: 'ov' });
        op(isr.TIMER1_OVF, L('}', 'RETI', { exec: true }), 'reti', 1);
      }
      L('');
      L('int main(void)');
      L('{');
      addr = 0x0100;
      op(setup, L(`EICRA = ${eicraBin};`, `ISC01:00 = ${eicraVal.toString(2).padStart(2, '0')}: ${ISC[isc].name}`, { exec: true, indent: 1 }), 'eicra', 2);
      if (local) op(setup, L('EIMSK = (1<<INT0);', 'lokal enable af INT0', { exec: true, indent: 1 }), 'eimsk', 1);
      else L('// EIMSK = (1<<INT0);', 'GLEMT: lokal enable', { indent: 1, forgotten: true });
      if (timer) op(setup, L('TIMSK1 = (1<<TOIE1);', 'lokal enable af Timer 1 overflow', { exec: true, indent: 1 }), 'timsk', 2);
      if (useSei) op(setup, L('sei();', 'global enable: I = 1', { exec: true, indent: 1 }), 'sei', 1);
      else L('// sei();', 'GLEMT: global enable', { indent: 1, forgotten: true });
      L('while (1)', '', { indent: 1 });
      L('{', '', { indent: 1 });
      op(loop, L('PORTB = tryk;', 'hovedprogrammet arbejder', { exec: true, indent: 2 }), 'portb', 2);
      L('}', '', { indent: 1 });
      L('}');
    } else {
      L('.INCLUDE "m2560def.inc"');
      L('.ORG 0x0000');
      const reset = { line: L(A('JMP', 'MAIN'), 'reset: spring forbi vektortabellen', { exec: true, indent: 1 }), act: 'jmpmain', addr: 0, size: 2 };
      L('.ORG INT0addr', '0x0002');
      vecLine.INT0 = L(A('JMP', 'INT0_ISR'), '', { exec: true, indent: 1 });
      if (timer) {
        L('.ORG OVF1addr', '0x0028');
        vecLine.TIMER1_OVF = L(A('JMP', 'T1_OVF_ISR'), '', { exec: true, indent: 1 });
      }
      L('.ORG 0x0100');
      addr = 0x0100;
      setup.push(reset);
      op(setup, L(A('LDI', 'R16,HIGH(RAMEND)'), '', { exec: true, indent: 1, label: 'MAIN' }), 'nop');
      op(setup, L(A('OUT', 'SPH,R16'), '', { exec: true, indent: 1 }), 'sph');
      op(setup, L(A('LDI', 'R16,LOW(RAMEND)'), '', { exec: true, indent: 1 }), 'nop');
      op(setup, L(A('OUT', 'SPL,R16'), 'stacken skal være sat op før SEI', { exec: true, indent: 1 }), 'spl');
      op(setup, L(A('LDI', `R16,${eicraBin}`), `ISC01:00 = ${eicraVal.toString(2).padStart(2, '0')}: ${ISC[isc].name}`, { exec: true, indent: 1 }), 'nop');
      op(setup, L(A('STS', 'EICRA,R16'), 'EICRA ligger i extended I/O', { exec: true, indent: 1 }), 'eicra', 2);
      if (local) {
        op(setup, L(A('LDI', 'R16,(1<<INT0)'), '', { exec: true, indent: 1 }), 'nop');
        op(setup, L(A('OUT', 'EIMSK,R16'), 'lokal enable', { exec: true, indent: 1 }), 'eimsk');
      } else L('; OUT  EIMSK,R16', 'GLEMT: lokal enable', { indent: 1, forgotten: true });
      if (timer) {
        op(setup, L(A('LDI', 'R16,(1<<TOIE1)'), '', { exec: true, indent: 1 }), 'nop');
        op(setup, L(A('STS', 'TIMSK1,R16'), 'lokal enable, Timer 1 overflow', { exec: true, indent: 1 }), 'timsk', 2);
      }
      if (useSei) op(setup, L('SEI', 'global enable: I = 1', { exec: true, indent: 1 }), 'sei');
      else L('; SEI', 'GLEMT: global enable', { indent: 1, forgotten: true });
      op(loop, L(A('OUT', 'PORTB,R17'), 'hovedprogrammet: vis tryk', { exec: true, indent: 1, label: 'LOOP' }), 'portb');
      op(loop, L(A('RJMP', 'LOOP'), '', { exec: true, indent: 1 }), 'rjmp');
      const isrBody = (name, reg, label) => {
        isr[name].push({ line: vecLine[name], act: 'jmpvec', addr: SOURCES[name].vec, size: 2 });
        op(isr[name], L(A('PUSH', 'R16'), 'gem R16', { exec: true, indent: 1, label }), 'push', 1);
        op(isr[name], L(A('IN', 'R16,SREG'), 'gem flagene', { exec: true, indent: 1 }), 'insreg');
        op(isr[name], L(A('INC', reg), reg === 'R17' ? 'tryk++' : 'ov++', { exec: true, indent: 1 }), 'inc', 1, { reg: reg === 'R17' ? 'tryk' : 'ov' });
        op(isr[name], L(A('OUT', 'SREG,R16'), '', { exec: true, indent: 1 }), 'outsreg');
        op(isr[name], L(A('POP', 'R16'), '', { exec: true, indent: 1 }), 'pop');
        if (reti || name !== 'INT0') op(isr[name], L('RETI', 'henter PC og sætter I = 1', { exec: true, indent: 1 }), 'reti');
        else op(isr[name], L('RET', 'FEJL: skulle være RETI', { exec: true, indent: 1 }), 'ret');
      };
      isrBody('INT0', 'R17', 'INT0_ISR');
      if (timer) isrBody('TIMER1_OVF', 'R18', 'T1_OVF_ISR');
    }

    const sources = timer ? ['INT0', 'TIMER1_OVF'] : ['INT0'];
    let S = {
      ctx: 'setup', seq: 0, line: null, inLoop: false, I: 0, intf0: 0, tov1: 0, pin: 1,
      tryk: 0, ov: 0, sp: lang === 'c' ? RAMEND : null, stack: [], regs: { eicra: 0, eimsk: 0, timsk1: 0 },
      served: [], src: null, afterReti: false, pc: lang === 'c' ? setup[0].addr : 0, nextAddr: null, retAddr: null,
      desc: lang === 'c' ? 'Klar. SP er allerede sat til RAMEND af C-opstartskoden. Tryk Næste.' : 'Klar. Programmet starter på reset-vektoren 0x0000. Tryk Næste.',
      warn: false, isrLine: null,
    };
    const hist = [];
    const all = [];

    const enabled = (name) => (name === 'INT0' ? S.regs.eimsk === 1 : S.regs.timsk1 === 1);
    const requested = (name) => (name === 'INT0' ? (isc === 'low' ? S.pin === 0 : S.intf0 === 1) : S.tov1 === 1);
    const pending = () => sources.filter((n) => requested(n) && enabled(n));
    const curList = () => (S.ctx === 'setup' ? setup : S.ctx === 'isr' ? isr[S.src] : loop);
    const nextMainOp = () => (S.ctx === 'setup' ? setup[S.seq] : loop[S.seq % loop.length]);

    function push(val, tag) {
      S.stack.push({ addr: S.sp, val, tag });
      S.sp--;
    }
    function pop() {
      S.sp++;
      return S.stack.pop();
    }

    function why() {
      const p = sources.filter(requested);
      if (!p.length) return '';
      if (!S.I) return ' Flaget er sat, men I = 0 (sei() mangler eller vi er i en ISR), så interruptet venter.';
      const off = p.filter((n) => !enabled(n));
      if (off.length) return ` Flaget er sat, men den lokale enable (${off[0] === 'INT0' ? 'EIMSK' : 'TIMSK1'}) er 0, så der sker intet.`;
      return '';
    }

    function runOp(o) {
      S.line = o.line;
      S.pc = o.addr;
      S.warn = false;
      switch (o.act) {
        case 'jmpmain':
          S.desc = 'JMP MAIN: hop forbi vektortabellen til 0x0100.';
          break;
        case 'nop':
          S.desc = lines[o.line].code.trim().startsWith('LDI') ? 'LDI: værdien lægges i R16, klar til næste instruktion.' : '';
          break;
        case 'sph':
          S.desc = 'SPH = 0x21.';
          break;
        case 'spl':
          S.sp = RAMEND;
          S.desc = `SP = RAMEND = ${hex4(RAMEND)}. Nu kan PC gemmes på stacken, når et interrupt kommer.`;
          break;
        case 'eicra':
          S.regs.eicra = eicraVal;
          S.desc = `EICRA: ISC01:00 = ${eicraVal.toString(2).padStart(2, '0')}, så INT0 udløses ved ${ISC[isc].name}.`;
          break;
        case 'eimsk':
          S.regs.eimsk = 1;
          S.desc = 'EIMSK bit 0 = 1: INT0 er enabled lokalt.';
          break;
        case 'timsk':
          S.regs.timsk1 = 1;
          S.desc = 'TIMSK1: TOIE1 = 1, Timer 1 overflow er enabled lokalt.';
          break;
        case 'sei':
          S.I = 1;
          S.desc = 'sei(): I-flaget i SREG = 1. Interrupts er nu tilladt globalt.';
          break;
        case 'portb':
          S.desc = `Hovedprogrammet: PORTB = tryk = ${S.tryk}.${why()}`;
          S.warn = !!why();
          break;
        case 'rjmp':
          S.desc = `RJMP LOOP: hovedprogrammet kører rundt.${why()}`;
          S.warn = !!why();
          break;
        case 'jmpvec':
          S.desc = `Vektoren indeholder JMP ${SOURCES[S.src].isr}: hop til ISR'en.`;
          break;
        case 'push':
          push(0, 'R16');
          S.desc = 'PUSH R16: ISR\'en gemmer det register, den bruger.';
          break;
        case 'insreg':
          S.desc = 'IN R16,SREG: flagene gemmes, fordi INC ændrer dem.';
          break;
        case 'outsreg':
          S.desc = 'OUT SREG,R16: flagene sættes tilbage.';
          break;
        case 'pop':
          pop();
          S.desc = 'POP R16.';
          break;
        case 'inc':
          S[o.reg]++;
          S.desc = `${o.reg}++ → ${o.reg} = ${S[o.reg]}.`;
          break;
        case 'reti':
        case 'ret': {
          const hi = pop();
          const lo = pop();
          const ret = (hi.val << 8) | lo.val;
          if (o.act === 'reti') S.I = 1;
          S.ctx = 'main';
          S.afterReti = true;
          S.isrLine = null;
          S.desc =
            o.act === 'reti'
              ? `RETI: PC = ${hex4(ret)} hentes fra stacken (SP = ${hex4(S.sp)}), og I = 1 igen (4 cyklusser). Hovedprogrammet fortsætter, hvor det slap.`
              : `RET: PC = ${hex4(ret)} hentes fra stacken, men I forbliver 0! Der kommer aldrig flere interrupts.`;
          S.warn = o.act === 'ret';
          S.src = null;
          return;
        }
        default:
          break;
      }
    }

    function stepMain() {
      const o = nextMainOp();
      runOp(o);
      S.afterReti = false;
      S.seq++;
      if (S.ctx === 'setup' && S.seq >= setup.length) {
        S.ctx = 'main';
        S.seq = 0;
        S.inLoop = true;
        S.desc += ' Opsætningen er færdig, og hovedprogrammet kører. Tryk på knappen (SW på PD0).';
      }
    }

    function next() {
      hist.push(clone(S));
      if (S.ctx === 'entry') {
        // step 2: jump to the vector, I = 0, flag cleared
        const src = SOURCES[S.src];
        S.I = 0;
        if (S.src === 'INT0' && isc !== 'low') S.intf0 = 0;
        if (S.src === 'TIMER1_OVF') S.tov1 = 0;
        S.pc = src.vec;
        S.ctx = 'isr';
        S.seq = 0;
        S.line = vecLine[S.src];
        S.desc = `Hop til vektoren ${hex4(src.vec)} (3 cyklusser). I = 0, så andre interrupts er blokeret.${S.src === 'INT0' && isc === 'low' ? ' (Lavt niveau har intet flag: det er benet selv, der beder om interrupt.)' : ` ${src.flagName} nulstilles automatisk.`}`;
        if (lang === 'asm') S.seq = 1; // the vector JMP is shown as this step's line
        if (lang === 'asm') S.desc += ` Her står JMP ${src.isr}.`;
      } else if (S.ctx === 'isr') {
        const list = isr[S.src];
        const o = list[S.seq];
        S.seq++;
        runOp(o);
        if (S.ctx === 'main') {
          // back in main: resume the loop at the instruction whose address was pushed
        }
      } else if (S.ctx === 'main' && S.inLoop && S.I && !S.afterReti && pending().length) {
        const name = pending().sort((a, b) => SOURCES[a].vec - SOURCES[b].vec)[0];
        const o = nextMainOp();
        const ret = o.addr;
        S.src = name;
        S.ctx = 'entry';
        S.retAddr = ret;
        push(ret & 0xff, 'retur lav');
        push(ret >> 8, 'retur høj');
        S.served.push(name);
        const others = pending().filter((n) => n !== name);
        S.desc = `Interrupt fra ${name}! Den igangværende instruktion gøres færdig, og PC = ${hex4(ret)} (næste instruktion i hovedprogrammet) gemmes på stacken: 2 bytes, SP = ${hex4(S.sp)} (4 cyklusser).${others.length ? ` ${others.join(', ')} venter også, men ${name} har lavere vektor-adresse og dermed højere prioritet.` : ''}`;
      } else stepMain();
      const nx = S.ctx === 'main' || S.ctx === 'setup' ? nextMainOp() : null;
      S.nextAddr = nx ? nx.addr : null;
      all.push(clone(S));
    }

    function setPin(v) {
      hist.push(clone(S));
      const was = S.pin;
      S.pin = v;
      const fall = was === 1 && v === 0;
      const rise = was === 0 && v === 1;
      let flagged = false;
      if ((fall && (isc === 'fall' || isc === 'any')) || (rise && (isc === 'rise' || isc === 'any'))) {
        S.intf0 = 1;
        flagged = true;
      }
      S.line = null;
      S.warn = false;
      const what = v === 0 ? 'Knappen trykkes: PD0 går fra 1 til 0 (faldende kant).' : 'Knappen slippes: PD0 går fra 0 til 1 (stigende kant).';
      if (isc === 'low') S.desc = `${what} ${v === 0 ? 'Med lavt niveau beder INT0 om interrupt, så længe benet er 0.' : 'Benet er høj igen, så INT0 beder ikke længere om interrupt.'}`;
      else S.desc = `${what} ${flagged ? 'Det passer med ISC-indstillingen, så INTF0 = 1.' : `ISC er sat til ${ISC[isc].name}, så denne kant sætter ikke flaget.`}`;
      S.desc += why();
      S.warn = !!why();
      S.nextAddr = S.ctx === 'main' ? nextMainOp().addr : S.nextAddr;
      all.push(clone(S));
    }

    function both() {
      hist.push(clone(S));
      S.pin = 0;
      S.intf0 = isc === 'low' ? S.intf0 : 1;
      S.tov1 = 1;
      S.line = null;
      S.desc = 'Knappen trykkes, og Timer 1 laver overflow på samme tid: INTF0 = 1 og TOV1 = 1. Hvem kommer først?' + why();
      all.push(clone(S));
    }
    function overflow() {
      hist.push(clone(S));
      S.tov1 = 1;
      S.line = null;
      S.desc = 'Timer 1 laver overflow: TOV1 = 1.' + why();
      all.push(clone(S));
    }

    return {
      lines, lang, isc, timer, sources,
      info: { lang, isc, iscName: ISC[isc].name, timer, sei: useSei, local, reti, RAMEND },
      next, press: () => setPin(0), release: () => setPin(1), both, overflow,
      snap: () => clone(S),
      back: () => { if (hist.length) S = hist.pop(); },
      canBack: () => hist.length > 0,
      history: () => all.slice(),
      nextLine: () => {
        if (S.ctx === 'entry') return vecLine[S.src];
        if (S.ctx === 'isr') return isr[S.src][S.seq] ? isr[S.src][S.seq].line : null;
        if (S.ctx === 'main' && S.inLoop && S.I && !S.afterReti && pending().length) return null;
        const o = nextMainOp();
        return o ? o.line : null;
      },
    };
  }

  const api = { createIntSim, ISC, SOURCES, RAMEND };
  if (isNode) module.exports = api;
  else (g.TRAIN = g.TRAIN || {}).intsim = api;
})(this);
