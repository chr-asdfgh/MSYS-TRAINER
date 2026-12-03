// Calculator pages. Each page is a form; results (with every intermediate step) update as you type.
(function (g) {
  'use strict';
  const APP = g.APP;
  const M = g.MSYS;
  const F = M.format;
  const T = M.timers;
  const { md } = APP;
  const esc = md.escapeHtml;

  // Remember form values per calculator while the app is open.
  const memory = {};

  // ---------- form helpers ----------
  function text(name, label, value, hint) {
    return `<div class="field"><label for="f-${name}">${label}</label><input type="text" id="f-${name}" name="${name}" value="${esc(value)}" autocomplete="off" spellcheck="false">${hint ? `<span class="hint">${hint}</span>` : ''}</div>`;
  }
  function select(name, label, options, value, hint) {
    const opts = options
      .map((o) => `<option value="${esc(o.v)}" ${String(o.v) === String(value) ? 'selected' : ''} ${o.disabled ? 'disabled' : ''}>${esc(o.t)}</option>`)
      .join('');
    return `<div class="field"><label for="f-${name}">${label}</label><select id="f-${name}" name="${name}">${opts}</select>${hint ? `<span class="hint">${hint}</span>` : ''}</div>`;
  }
  function radios(name, label, options, value) {
    return `<div class="field"><span class="label">${label}</span><div class="radio-row">${options
      .map((o) => `<label><input type="radio" name="${name}" value="${esc(o.v)}" ${String(o.v) === String(value) ? 'checked' : ''}> ${esc(o.t)}</label>`)
      .join('')}</div></div>`;
  }
  function readForm(form) {
    const v = {};
    for (const elx of form.elements) {
      if (!elx.name) continue;
      if (elx.type === 'radio') {
        if (elx.checked) v[elx.name] = elx.value;
      } else if (elx.type === 'checkbox') v[elx.name] = elx.checked;
      else v[elx.name] = elx.value;
    }
    return v;
  }

  const TIMER_OPTIONS = [
    { v: 0, t: 'Timer 0 (8 bit)' },
    { v: 1, t: 'Timer 1 (16 bit)' },
    { v: 2, t: 'Timer 2 (8 bit, egne prescalere)' },
    { v: 3, t: 'Timer 3 (16 bit)' },
    { v: 4, t: 'Timer 4 (16 bit)' },
    { v: 5, t: 'Timer 5 (16 bit)' },
  ];
  function prescalerOptions(timer) {
    return T.timerInfo(timer).prescalers.map((n) => ({ v: n, t: `N = ${n}` }));
  }
  function validN(timer, N, fallback) {
    const list = T.timerInfo(timer).prescalers;
    return list.includes(Number(N)) ? Number(N) : list.includes(fallback) ? fallback : list[0];
  }

  // Parse helpers that collect Danish error messages.
  function parser() {
    const errors = [];
    return {
      errors,
      q(value, unit, label) {
        const r = F.parseQuantity(value, unit);
        if (!r.ok) errors.push(`${label}: ${r.error}`);
        return r.ok ? r.value : null;
      },
      reg(value, label) {
        const r = F.parseRegister(value);
        if (!r.ok) errors.push(`${label}: ${r.error}`);
        return r.ok ? r.value : null;
      },
      num(value, label) {
        const r = F.parseQuantity(value, '');
        if (!r.ok) errors.push(`${label}: ${r.error}`);
        return r.ok ? r.value : null;
      },
    };
  }

  // ---------- result helpers ----------
  function stat(k, v, main) {
    return `<div class="stat ${main ? 'main' : ''}"><div class="k">${k}</div><div class="v">${v}</div></div>`;
  }
  function errorBox(errors) {
    return `<div class="callout bad"><strong class="title">Kan ikke regne</strong>${errors.map(esc).join('<br>')}</div>`;
  }
  function resultBlock(r, summaryHtml, extraHtml, title) {
    if (!r.ok) return errorBox([r.error]);
    return `
      ${title ? `<h3>${title}</h3>` : ''}
      ${summaryHtml ? `<div class="summary">${summaryHtml}</div>` : ''}
      ${r.warnings.map((w) => `<div class="callout warn">⚠ ${md.renderInline(w)}</div>`).join('')}
      <div class="panel"><strong>Mellemregning</strong><ol class="steps">${r.steps.map((s) => `<li>${APP.math.step(s)}</li>`).join('')}</ol></div>
      ${r.notes.map((n) => `<div class="callout info">ℹ ${md.renderInline(n)}</div>`).join('')}
      ${extraHtml || ''}`;
  }
  function codeBox(code, title) {
    return `<div class="panel"><strong>${title || 'C-kode'}</strong><pre class="code"><code>${md.codeHtml(code)}</code></pre></div>`;
  }
  function bitTable(reg, value, names) {
    const head = [];
    const cells = [];
    for (let bit = 7; bit >= 0; bit--) {
      const on = (value >> bit) & 1;
      head.push(`<th>${bit}</th>`);
      cells.push(`<td class="${on ? 'on' : ''}"><span class="bn">${names[bit] || '–'}</span>${on}</td>`);
    }
    return `<div class="small"><strong class="mono">${reg}</strong> = <span class="mono">${md.codeHtml(F.binGroup(value, 8))}</span> = <span class="mono">${F.hex(value, 2)}</span> = ${value}</div>
      <table class="bits"><tr><th>bit</th>${head.join('')}</tr><tr><th>værdi</th>${cells.join('')}</tr></table>`;
  }

  // Live graph (CTC / PWM) drawn by APP.figures.timerGraph.
  function ctcGraph(t, ocr, N, fcpu) {
    if (!APP.figures || ocr == null || ocr < 0 || ocr > t.max) return '';
    const tm = ((ocr + 1) * N) / fcpu;
    return APP.figures.timerGraph({ kind: 'ctc', max: t.max, ocr, period: `match hver ${F.si(tm, 's')}`, pinPeriod: `ben-periode = 2 · ${F.si(tm, 's')} = ${F.si(2 * tm, 's')}` });
  }

  // ---------- calculator definitions ----------
  const CALCS = [];

  // 1. Normal mode
  CALCS.push({
    slug: 'normal',
    title: 'Normal mode (delay)',
    desc: 'Startværdi i TCNTn for en ønsket tid, eller tid ud fra startværdi. Viser max tid og hvilke prescalere der passer.',
    defaults: { timer: '0', fcpu: '16 MHz', N: '64', dir: 'time', T: '1 ms', x: '6' },
    form(v) {
      return (
        select('timer', 'Timer', TIMER_OPTIONS, v.timer) +
        text('fcpu', 'f_cpu', v.fcpu, 'fx 16 MHz eller 3,6864 MHz') +
        select('N', 'Prescaler', prescalerOptions(v.timer), validN(v.timer, v.N, 64)) +
        radios('dir', 'Beregn', [{ v: 'time', t: 'Tid → startværdi' }, { v: 'start', t: 'Startværdi → tid' }], v.dir) +
        (v.dir === 'time' ? text('T', 'Ønsket tid T', v.T, 'fx 1 ms, 500 µs, 2 s') : text('x', 'Startværdi x (TCNTn)', v.x, 'decimal, 0x… eller 0b…'))
      );
    },
    compute(v) {
      const P = parser();
      const t = T.timerInfo(v.timer);
      const N = validN(v.timer, v.N, 64);
      const fcpu = P.q(v.fcpu, 'Hz', 'f_cpu');
      if (v.dir === 'time') {
        const time = P.q(v.T, 's', 'Tid');
        if (P.errors.length) return errorBox(P.errors);
        const r = M.normal.normalFromTime({ fcpu, N, bits: t.bits, T: time, prescalers: t.prescalers });
        if (!r.ok) return errorBox([r.error]);
        const val = r.values;
        const summary =
          (val.x != null
            ? stat(`TCNT${t.n} = x`, `${val.x}`, true) + stat('hex', val.xHex) + stat('binær', md.codeHtml(F.binGroup(val.x, t.bits))) + stat('Faktisk tid', F.si(val.actualT, 's'))
            : stat('x', 'passer ikke', true)) + stat('Max tid (x = 0)', F.si(val.maxT, 's'));
        const table = `<div class="panel"><strong>Prescalere for ${esc(F.si(time, 's'))} på Timer ${t.n}</strong><table class="data"><tr><th>N</th><th>Trin</th><th>Passer i ${t.bits === 8 ? 256 : 65536}?</th><th>x</th></tr>${val.prescalerTable
          .map((row) => `<tr class="${row.fits ? 'fit' : ''} ${row.N === N ? 'pick' : ''}"><td>${row.N}</td><td>${F.num(row.stepsExact)}</td><td>${row.fits ? (row.exact ? 'ja' : 'ja (afrundet)') : 'nej'}</td><td>${row.fits ? (t.bits === 8 ? 256 : 65536) - row.steps : '–'}</td></tr>`)
          .join('')}</table><span class="small muted">Mindste prescaler der passer giver bedst opløsning.</span></div>`;
        let code = '';
        if (val.x != null) {
          const regs = M.reghelper.buildRegisters({ timer: t.n, mode: 0, cs: N, com: {} });
          code = codeBox(`TCNT${t.n}  = ${val.x};            // ${val.xHex}\nTCCR${t.n}A = 0b00000000;     // Normal mode\nTCCR${t.n}B = ${F.binC(regs.values.tccrB, 8)};     // prescaler ${N}`, 'Kode (som i noterne)');
        }
        return resultBlock(r, summary, table + code);
      }
      const x = P.reg(v.x, 'Startværdi');
      if (P.errors.length) return errorBox(P.errors);
      const r = M.normal.normalFromStart({ fcpu, N, bits: t.bits, x });
      if (!r.ok) return errorBox([r.error]);
      return resultBlock(r, stat('Tid til overflow', F.si(r.values.T, 's'), true) + stat('Tid pr. trin', F.si(r.values.tick, 's')) + stat('Max tid', F.si(r.values.maxT, 's')));
    },
  });

  // 2. CTC
  CALCS.push({
    slug: 'ctc',
    title: 'CTC mode (frekvens / OCR)',
    desc: 'Match- og ben-frekvens ud fra OCR, eller OCR ud fra ønsket frekvens. Foreslår mindste prescaler.',
    defaults: { timer: '0', fcpu: '16 MHz', N: '64', dir: 'freq', target: 'pin', f: '1 kHz', ocr: '249' },
    form(v) {
      return (
        select('timer', 'Timer', TIMER_OPTIONS, v.timer) +
        text('fcpu', 'f_cpu', v.fcpu) +
        select('N', 'Prescaler', prescalerOptions(v.timer), validN(v.timer, v.N, 64)) +
        radios('dir', 'Beregn', [{ v: 'freq', t: 'Frekvens → OCR' }, { v: 'ocr', t: 'OCR → frekvens' }], v.dir) +
        (v.dir === 'freq'
          ? radios('target', 'Frekvensen er', [{ v: 'pin', t: 'på benet (toggle)' }, { v: 'match', t: 'match / interrupt' }], v.target) + text('f', 'Ønsket frekvens', v.f, 'fx 1 kHz, 440 Hz. Brug match for et 1 ms-tick (1 kHz).')
          : text('ocr', 'OCRnA (TOP)', v.ocr, 'decimal, 0x… eller 0b…'))
      );
    },
    compute(v) {
      const P = parser();
      const t = T.timerInfo(v.timer);
      const N = validN(v.timer, v.N, 64);
      const fcpu = P.q(v.fcpu, 'Hz', 'f_cpu');
      const ctcMode = t.bits === 8 ? 2 : 4;
      if (v.dir === 'freq') {
        const f = P.q(v.f, 'Hz', 'Frekvens');
        if (P.errors.length) return errorBox(P.errors);
        const r = M.ctc.ctcOcrFromFrequency({ fcpu, N, f, bits: t.bits, target: v.target, prescalers: t.prescalers });
        if (!r.ok) return errorBox([r.error]);
        const val = r.values;
        const summary = stat(`OCR${t.n}A`, `${val.ocr}`, true) + stat('Faktisk frekvens', F.si(val.actualF, 'Hz')) + stat('Afvigelse', F.pct(val.errorPct / 100)) + stat('Mindste N der passer', val.smallestN != null ? String(val.smallestN) : '–');
        const table = `<div class="panel"><strong>Prescalere</strong><table class="data"><tr><th>N</th><th>OCR (præcis)</th><th>OCR</th><th>Passer i ${t.bits} bit?</th></tr>${val.prescalerTable
          .map((row) => `<tr class="${row.fits ? 'fit' : ''} ${row.N === N ? 'pick' : ''}"><td>${row.N}</td><td>${F.num(row.ocrExact)}</td><td>${row.ocr}</td><td>${row.fits ? (row.exact ? 'ja' : 'ja (afrundet)') : 'nej'}</td></tr>`)
          .join('')}</table></div>`;
        let code = '';
        if (val.ocr >= 0 && val.ocr <= t.max) {
          const regs = M.reghelper.buildRegisters({ timer: t.n, mode: ctcMode, cs: N, com: v.target === 'pin' ? { A: 1 } : {} });
          code = codeBox(
            (v.target === 'pin' ? `DDR${t.pins.A[1]} |= (1<<${t.pins.A[2]});   // OC${t.n}A = ${t.pins.A} som udgang\n` : '') +
              `TCCR${t.n}A = ${F.binC(regs.values.tccrA, 8)};\nTCCR${t.n}B = ${F.binC(regs.values.tccrB, 8)};\nOCR${t.n}A  = ${val.ocr};`,
            `Kode (CTC mode ${ctcMode}${v.target === 'pin' ? ', toggle OC' + t.n + 'A' : ''})`
          );
        }
        return resultBlock(r, summary, ctcGraph(t, val.ocr, N, fcpu) + table + code);
      }
      const ocr = P.reg(v.ocr, 'OCR');
      if (P.errors.length) return errorBox(P.errors);
      const r = M.ctc.ctcFromOcr({ fcpu, N, ocr, bits: t.bits });
      if (!r.ok) return errorBox([r.error]);
      return resultBlock(r, stat('f_match (interrupt)', F.si(r.values.fMatch, 'Hz'), true) + stat('Tid mellem matches', F.si(r.values.tMatch, 's')) + stat('f på ben (toggle)', F.si(r.values.fPin, 'Hz')), ctcGraph(t, ocr, N, fcpu));
    },
  });

  // 3. PWM
  CALCS.push({
    slug: 'pwm',
    title: 'PWM (frekvens og duty)',
    desc: 'Fast og Phase Correct PWM med slidens formler, duty for non-inverting/inverting og OCR for ønsket duty.',
    defaults: { timer: '0', fcpu: '16 MHz', N: '64', kind: 'fast', top: '255', topCustom: '', ocr: '64', pol: 'non', duty: '25' },
    form(v) {
      const t = T.timerInfo(v.timer);
      const tops = t.bits === 8 ? [{ v: '255', t: '255 (0xFF), mode 1/3' }, { v: 'custom', t: 'OCRnA (mode 5/7)' }] : [{ v: '255', t: '255 (8 bit)' }, { v: '511', t: '511 (9 bit)' }, { v: '1023', t: '1023 (10 bit)' }, { v: 'custom', t: 'ICRn / OCRnA (anden TOP)' }];
      const topVal = tops.some((o) => o.v === v.top) ? v.top : '255';
      return (
        select('timer', 'Timer', TIMER_OPTIONS, v.timer) +
        text('fcpu', 'f_cpu', v.fcpu) +
        select('N', 'Prescaler', prescalerOptions(v.timer), validN(v.timer, v.N, 64)) +
        radios('kind', 'Type', [{ v: 'fast', t: 'Fast PWM' }, { v: 'phase', t: 'Phase Correct' }], v.kind) +
        select('top', 'TOP', tops, topVal) +
        (topVal === 'custom' ? text('topCustom', 'TOP-værdi', v.topCustom, 'værdien i OCRnA eller ICRn') : '') +
        text('ocr', 'OCRnx (compare-værdi)', v.ocr, 'tom = kun frekvens') +
        radios('pol', 'Benets polaritet (COMnx1:0)', [{ v: 'non', t: 'Ikke-inverterende (COM = 10): duty = OCR/TOP' }, { v: 'inv', t: 'Inverterende (COM = 11): duty = 1 − OCR/TOP' }], v.pol) +
        text('duty', 'Ønsket duty i % (giver OCR)', v.duty, 'tom = spring over')
      );
    },
    compute(v) {
      const P = parser();
      const t = T.timerInfo(v.timer);
      const N = validN(v.timer, v.N, 64);
      const fcpu = P.q(v.fcpu, 'Hz', 'f_cpu');
      const topSel = v.top || '255';
      const top = topSel === 'custom' ? P.reg(v.topCustom, 'TOP') : Number(topSel);
      const ocr = String(v.ocr || '').trim() ? P.reg(v.ocr, 'OCR') : null;
      const duty = String(v.duty || '').trim() ? P.num(v.duty, 'Duty') : null;
      if (P.errors.length) return errorBox(P.errors);
      const inverting = v.pol === 'inv';
      const r = M.pwm.pwm({ fcpu, N, top, ocr, kind: v.kind, inverting, bits: t.bits });
      if (!r.ok) return errorBox([r.error]);
      const val = r.values;
      let summary =
        v.kind === 'phase'
          ? stat('Frekvens (slides, N·2·(TOP+1))', F.si(val.f, 'Hz'), true) + stat('Frekvens (timer-note/databog, N·2·TOP)', F.si(val.fDatasheet, 'Hz'), true)
          : stat('PWM-frekvens', F.si(val.f, 'Hz'), true);
      summary += stat('Periode', F.si(val.period, 's'));
      if (val.duty != null) summary += stat('Duty', F.pct(val.duty)) + stat('Gennemsnit (5 V)', F.si(val.vAvg, 'V'));
      let extra = val.duty != null && APP.figures ? APP.figures.timerGraph({ kind: v.kind, top, ocr, inverting, period: F.si(val.period, 's') }) : '';
      if (duty != null) {
        const d = M.pwm.ocrForDuty({ top, duty: duty / 100, inverting });
        extra += d.ok
          ? `<div class="panel"><strong>OCR for ${esc(F.num(duty))} % duty</strong><ol class="steps">${d.steps.map((s) => `<li>${APP.math.step(s)}</li>`).join('')}</ol><div class="summary">${stat('OCR', String(d.values.ocr), true)}</div></div>`
          : errorBox([d.error]);
      }
      return resultBlock(r, summary, extra);
    },
  });

  // 4. UART
  CALCS.push({
    slug: 'uart',
    title: 'UART (UBRR og baud)',
    desc: 'UBRR ud fra baud rate (med baud-fejl), baud ud fra UBRR eller UBRRH/UBRRL, og tid pr. tegn.',
    defaults: { fcpu: '16 MHz', dir: 'baud', baud: '9600', ubrrMode: 'single', ubrr: '103', ubrrH: '2', ubrrL: '255', dataBits: '8', parity: 'none', stopBits: '1' },
    form(v) {
      return (
        text('fcpu', 'f_cpu', v.fcpu, '3,6864 MHz giver 0 % fejl for standard baud rates') +
        radios('dir', 'Beregn', [{ v: 'baud', t: 'Baud → UBRR' }, { v: 'ubrr', t: 'UBRR → baud' }], v.dir) +
        (v.dir === 'baud'
          ? text('baud', 'Baud rate', v.baud, '300, 1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200')
          : radios('ubrrMode', 'UBRR angives som', [{ v: 'single', t: 'UBRRn' }, { v: 'hl', t: 'UBRRnH + UBRRnL' }], v.ubrrMode) +
            (v.ubrrMode === 'hl' ? `<div class="row2">${text('ubrrH', 'UBRRnH', v.ubrrH)}${text('ubrrL', 'UBRRnL', v.ubrrL)}</div>` : text('ubrr', 'UBRRn', v.ubrr))) +
        `<fieldset><legend>Frameformat (tid pr. tegn)</legend><div class="row3">${select('dataBits', 'Databit', [5, 6, 7, 8, 9].map((n) => ({ v: n, t: String(n) })), v.dataBits)}${select(
          'parity',
          'Paritet',
          [{ v: 'none', t: 'ingen' }, { v: 'even', t: 'even' }, { v: 'odd', t: 'odd' }],
          v.parity
        )}${select('stopBits', 'Stopbit', [{ v: 1, t: '1' }, { v: 2, t: '2' }], v.stopBits)}</div></fieldset>`
      );
    },
    compute(v) {
      const P = parser();
      const fcpu = P.q(v.fcpu, 'Hz', 'f_cpu');
      let r;
      let baud;
      if (v.dir === 'baud') {
        baud = P.num(v.baud, 'Baud rate');
        if (P.errors.length) return errorBox(P.errors);
        r = M.uart.ubrrFromBaud({ fcpu, baud });
      } else {
        if (v.ubrrMode === 'hl') {
          const H = P.reg(v.ubrrH, 'UBRRH');
          const L = P.reg(v.ubrrL, 'UBRRL');
          if (P.errors.length) return errorBox(P.errors);
          r = M.uart.baudFromUbrr({ fcpu, ubrrH: H, ubrrL: L });
        } else {
          const u = P.reg(v.ubrr, 'UBRR');
          if (P.errors.length) return errorBox(P.errors);
          r = M.uart.baudFromUbrr({ fcpu, ubrr: u });
        }
        if (r.ok) baud = r.values.baud;
      }
      if (!r.ok) return errorBox([r.error]);
      const summary =
        v.dir === 'baud'
          ? stat('UBRR', String(r.values.ubrr), true) + stat('Faktisk baud', F.num(r.values.actualBaud)) + stat('Baud-fejl', F.pct(r.values.errorPct / 100))
          : stat('Baud rate', F.num(r.values.baud), true) + stat('UBRR', String(r.values.ubrr));
      const frame = M.uart.frameTime({ baud, dataBits: Number(v.dataBits), parity: v.parity, stopBits: Number(v.stopBits) });
      const frameHtml = frame.ok
        ? `<div class="panel"><strong>Tid pr. tegn</strong><div class="summary" style="margin-top:8px">${stat('Bits pr. tegn', String(frame.values.bitsPerChar))}${stat('Bit-tid', F.si(frame.values.bitTime, 's'))}${stat('Tegn-tid', F.si(frame.values.charTime, 's'), true)}</div><ol class="steps">${frame.steps
            .map((s) => `<li>${APP.math.step(s)}</li>`)
            .join('')}</ol></div>`
        : '';
      return resultBlock(r, summary, frameHtml);
    },
  });

  // 5. ADC
  CALCS.push({
    slug: 'adc',
    title: 'ADC (opløsning, værdi, clock)',
    desc: 'Opløsning, V_in ↔ ADC-værdi med notens formel, ADC-clock (50–200 kHz) og konverteringstid.',
    defaults: { vref: '5 V', bits: '10', vin: '2,5 V', n: '512', fcpu: '16 MHz', prescaler: '128' },
    form(v) {
      return (
        `<div class="row2">${text('vref', 'V_ref', v.vref)}${text('bits', 'Antal bit', v.bits, 'Mega2560: 10')}</div>` +
        text('vin', 'V_in → ADC-værdi', v.vin) +
        text('n', 'ADC-værdi → V_in', v.n) +
        text('fcpu', 'f_cpu', v.fcpu) +
        select('prescaler', 'ADC-prescaler (ADPS2:0)', M.adc.ADPS.slice(1).map((p, i) => ({ v: p, t: `${p}  (${(i + 1).toString(2).padStart(3, '0')})` })), v.prescaler)
      );
    },
    compute(v) {
      const P = parser();
      const vref = P.q(v.vref, 'V', 'V_ref');
      const bits = P.num(v.bits, 'Antal bit');
      const vin = String(v.vin || '').trim() ? P.q(v.vin, 'V', 'V_in') : null;
      const n = String(v.n || '').trim() ? P.reg(v.n, 'ADC-værdi') : null;
      const fcpu = P.q(v.fcpu, 'Hz', 'f_cpu');
      if (P.errors.length) return errorBox(P.errors);
      const res = M.adc.resolution({ vref, bits });
      let html = resultBlock(res, stat('1 LSB', F.si(res.values ? res.values.lsb : 0, 'V'), true) + stat('Største værdi', String(2 ** bits - 1)), '', 'Opløsning');
      if (vin != null) {
        const r = M.adc.adcFromVoltage({ vin, vref, bits });
        html += resultBlock(r, r.ok ? stat('ADC-værdi', String(r.values.n), true) + stat('hex', r.values.hex) : '', '', 'V_in → ADC-værdi');
      }
      if (n != null) {
        const r = M.adc.voltageFromAdc({ n, vref, bits });
        html += resultBlock(r, r.ok ? stat('V_in', F.si(r.values.vin, 'V'), true) : '', '', 'ADC-værdi → V_in');
      }
      const c = M.adc.adcClock({ fcpu, prescaler: Number(v.prescaler) });
      const table = c.ok
        ? `<div class="panel"><strong>Alle prescalere ved ${esc(F.si(fcpu, 'Hz'))}</strong><table class="data"><tr><th>ADPS2:0</th><th>Prescaler</th><th>f_ADC</th><th>50–200 kHz?</th></tr>${c.values.table
            .map((row) => `<tr class="${row.inRange ? 'fit' : ''}"><td>${row.adps}</td><td>${row.prescaler}</td><td>${F.si(row.fAdc, 'Hz')}</td><td>${row.inRange ? 'ja' : 'nej'}</td></tr>`)
            .join('')}</table></div>`
        : '';
      html += resultBlock(c, c.ok ? stat('f_ADC', F.si(c.values.fAdc, 'Hz'), true) + stat('Konvertering', F.si(c.values.tConv, 's')) + stat('Første', F.si(c.values.tFirst, 's')) : '', table, 'ADC-clock og konverteringstid');
      return html;
    },
  });

  // 6. Cycle counter
  const CYCLE_PRESETS = {
    s70: { label: 'Enkelt løkke (L05-06 §6): 250', v: { fcpu: '16 MHz', setup: '1', tail: '0', bT: '2', bN: '1', loops: '1', c1: '50', b1: '3' } },
    s104: { label: 'Indlejret (slide 104): 5060', v: { fcpu: '16 MHz', setup: '1', tail: '0', bT: '2', bN: '1', loops: '2', c1: '50', b1: '3', c2: '20', pre2: '1', post2: '1' } },
    s105: { label: 'Slidequiz s. 105: 154005', v: { fcpu: '16 MHz', setup: '2', tail: '4', bT: '2', bN: '1', loops: '2', c1: '0', b1: '1', c2: '200', pre2: '0', post2: '1' } },
  };
  CALCS.push({
    slug: 'cykler',
    title: 'Cyklustæller (assembly-delay)',
    desc: 'Totalt antal cyklusser og tid for (indlejrede) DEC/BRNE-løkker. Branch: 2 når hoppet tages, 1 sidste gang.',
    defaults: Object.assign({}, CYCLE_PRESETS.s70.v),
    form(v) {
      const n = Number(v.loops) || 1;
      let loops = '';
      for (let i = 1; i <= n; i++) {
        const name = n === 1 ? 'Løkke' : i === 1 ? 'Indre løkke' : i === n ? 'Ydre løkke' : 'Midterste løkke';
        loops += `<fieldset><legend>${name}</legend><div class="row${i === 1 ? '2' : '3'}">${text('c' + i, 'Tæller (LDI)', v['c' + i] || '10', '0 = 256 gange')}${
          i === 1 ? text('b1', 'Cyklusser i kroppen', v.b1 || '1', 'uden BRNE, fx NOP NOP DEC = 3') : text('pre' + i, 'Før indre', v['pre' + i] || '1', 'fx LDI = 1') + text('post' + i, 'Efter indre', v['post' + i] || '1', 'fx DEC = 1')
        }</div></fieldset>`;
      }
      return (
        `<div class="actions" style="margin:0">${Object.entries(CYCLE_PRESETS)
          .map(([k, p]) => `<button type="button" class="btn small" data-preset="${k}">${esc(p.label)}</button>`)
          .join('')}</div>` +
        text('fcpu', 'f_cpu', v.fcpu) +
        `<div class="row2">${text('setup', 'Før løkkerne', v.setup, 'fx LDI = 1, CLR = 1')}${text('tail', 'Efter løkkerne', v.tail, 'fx RET = 4 (slides) / 5')}</div>` +
        `<div class="row2">${text('bT', 'BRNE, hop tages', v.bT)}${text('bN', 'BRNE, sidste gang', v.bN)}</div>` +
        select('loops', 'Antal løkker', [{ v: 1, t: '1' }, { v: 2, t: '2 (indlejret)' }, { v: 3, t: '3 (indlejret)' }], v.loops) +
        loops
      );
    },
    compute(v) {
      const P = parser();
      const fcpu = P.q(v.fcpu, 'Hz', 'f_cpu');
      const ints = (x, label) => P.num(x, label);
      const n = Number(v.loops) || 1;
      const loops = [];
      for (let i = 1; i <= n; i++) {
        const L = { count: P.reg(v['c' + i], `Tæller ${i}`) };
        if (i === 1) L.body = ints(v.b1, 'Krop');
        else {
          L.pre = ints(v['pre' + i], `Før indre (${i})`);
          L.post = ints(v['post' + i], `Efter indre (${i})`);
        }
        loops.push(L);
      }
      const opts = { fcpu, setup: ints(v.setup, 'Før løkkerne'), tail: ints(v.tail, 'Efter løkkerne'), branchTaken: ints(v.bT, 'BRNE'), branchNotTaken: ints(v.bN, 'BRNE'), loops };
      if (P.errors.length) return errorBox(P.errors);
      const r = M.cycles.countCycles(opts);
      if (!r.ok) return errorBox([r.error]);
      return resultBlock(r, stat('Cyklusser', F.num(r.values.total), true) + stat('Tid', F.si(r.values.time, 's')));
    },
    wire(form, rerender, state) {
      form.querySelectorAll('[data-preset]').forEach((b) =>
        b.addEventListener('click', () => {
          Object.assign(state, CYCLE_PRESETS[b.dataset.preset].v);
          rerender(true);
        })
      );
    },
  });

  // 7. Register helper
  function modeOptions(timer) {
    const t = T.timerInfo(timer);
    return t.modes.map((m) => {
      const top = typeof m.top === 'number' ? F.hex(m.top, t.bits === 8 ? 2 : 4) : m.top === 'OCRA' ? `OCR${t.n}A` : m.top === 'ICR' ? `ICR${t.n}` : '';
      return { v: m.mode, t: `Mode ${m.mode}: ${m.name}${top ? ' (TOP ' + top + ')' : ''}`, disabled: m.kind === 'reserved' };
    });
  }
  function clockOptions(timer) {
    const t = T.timerInfo(timer);
    const opts = [{ v: 'stop', t: '000: ingen clock (stoppet)' }];
    t.cs.forEach((c, i) => {
      if (c === null) return;
      const bits = i.toString(2).padStart(3, '0');
      if (typeof c === 'number') opts.push({ v: c, t: `${bits}: prescaler ${c}` });
      else opts.push({ v: c, t: `${bits}: ekstern T${t.n}, ${c === 'ext-fall' ? 'faldende' : 'stigende'} kant` });
    });
    return opts;
  }
  CALCS.push({
    slug: 'registre',
    title: 'Register-hjælper (TCCRnA/B)',
    desc: 'Vælg timer, mode, prescaler og COM. Få bits i TCCRnA/TCCRnB og færdig C-kode.',
    defaults: { timer: '1', mode: '4', cs: '64', comA: '0', comB: '0', comC: '0' },
    form(v) {
      const t = T.timerInfo(v.timer);
      const m = t.modes[Number(v.mode)] && t.modes[Number(v.mode)].kind !== 'reserved' ? Number(v.mode) : 0;
      const kind = t.modes[m].kind;
      const comOpts = (ch) =>
        [0, 1, 2, 3].map((c) => ({ v: c, t: `${c.toString(2).padStart(2, '0')}: ${c === 0 ? 'frakoblet' : T.comMeaning(kind, c, ch, m, t.bits, t.n).text}` }));
      const csOk = clockOptions(v.timer).some((o) => String(o.v) === String(v.cs)) ? v.cs : '64';
      return (
        select('timer', 'Timer', TIMER_OPTIONS, v.timer) +
        select('mode', 'Mode (WGM)', modeOptions(v.timer), m) +
        select('cs', 'Clock (CS)', clockOptions(v.timer), validCs(v.timer, csOk)) +
        t.channels.map((ch) => select('com' + ch, `COM${t.n}${ch}1:0 (OC${t.n}${ch} = ${t.pins[ch]})`, comOpts(ch), v['com' + ch] || '0')).join('')
      );
    },
    compute(v) {
      const t = T.timerInfo(v.timer);
      const m = t.modes[Number(v.mode)] && t.modes[Number(v.mode)].kind !== 'reserved' ? Number(v.mode) : 0;
      const csRaw = validCs(v.timer, v.cs);
      const cs = csRaw === 'stop' || csRaw === 'ext-fall' || csRaw === 'ext-rise' ? csRaw : Number(csRaw);
      const com = {};
      for (const ch of t.channels) com[ch] = Number(v['com' + ch] || 0);
      const r = M.reghelper.buildRegisters({ timer: t.n, mode: m, cs, com });
      if (!r.ok) return errorBox([r.error]);
      const bits = bitTable(`TCCR${t.n}A`, r.values.tccrA, T.bitNamesA(t.n)) + bitTable(`TCCR${t.n}B`, r.values.tccrB, T.bitNamesB(t.n));
      return resultBlock(
        r,
        stat(`TCCR${t.n}A`, md.codeHtml(F.binGroup(r.values.tccrA, 8)), true) + stat(`TCCR${t.n}B`, md.codeHtml(F.binGroup(r.values.tccrB, 8)), true),
        `<div class="panel">${bits}</div>` + codeBox(r.values.code, 'C-kode med bitnavne') + codeBox(r.values.codeBinary, 'C-kode binært')
      );
    },
  });
  function validCs(timer, cs) {
    const opts = clockOptions(timer);
    return opts.some((o) => String(o.v) === String(cs)) ? cs : String(opts[3] ? opts[3].v : opts[1].v);
  }

  // 8. Read timer code
  const DECODE_PRESETS = {
    l14: { label: 'L14: Timer 0 CTC, 1 kHz', v: { timer: '0', fcpu: '16 MHz', tccrA: '0b01000010', tccrB: '0b00000011', ocrA: '124', ocrB: '', ocrC: '', tcnt: '', icr: '' } },
    s391: { label: 'Slide 391: Timer 1 PWM', v: { timer: '1', fcpu: '16 MHz', tccrA: '0b11000011', tccrB: '0b00000001', ocrA: '512', ocrB: '', ocrC: '', tcnt: '', icr: '' } },
    l15: { label: 'L15: Timer 0 Fast PWM', v: { timer: '0', fcpu: '16 MHz', tccrA: '0b10000011', tccrB: '0b00000011', ocrA: '64', ocrB: '', ocrC: '', tcnt: '', icr: '' } },
    t1d: { label: 'L13: T1Delay (3 s)', v: { timer: '1', fcpu: '16 MHz', tccrA: '0b00000000', tccrB: '0b00000101', ocrA: '', ocrB: '', ocrC: '', tcnt: '18661', icr: '' } },
  };
  CALCS.push({
    slug: 'timerkode',
    title: 'Læs timerkode',
    desc: 'Indtast TCCRnA/TCCRnB (bin/hex), OCRn, TCNTn og f_cpu. Afkoder WGM, CS og COM og regner tid, frekvens og duty.',
    defaults: Object.assign({}, DECODE_PRESETS.l14.v),
    form(v) {
      const t = T.timerInfo(v.timer);
      const n = t.n;
      return (
        `<div class="actions" style="margin:0">${Object.entries(DECODE_PRESETS)
          .map(([k, p]) => `<button type="button" class="btn small" data-preset="${k}">${esc(p.label)}</button>`)
          .join('')}</div>` +
        select('timer', 'Timer', TIMER_OPTIONS, v.timer) +
        text('fcpu', 'f_cpu', v.fcpu) +
        `<div class="row2">${text('tccrA', `TCCR${n}A`, v.tccrA)}${text('tccrB', `TCCR${n}B`, v.tccrB)}</div>` +
        `<div class="row2">${text('ocrA', `OCR${n}A`, v.ocrA)}${text('ocrB', `OCR${n}B`, v.ocrB)}</div>` +
        (t.bits === 16 ? `<div class="row2">${text('ocrC', `OCR${n}C`, v.ocrC)}${text('icr', `ICR${n}`, v.icr)}</div>` : '') +
        text('tcnt', `TCNT${n} (startværdi)`, v.tcnt, 'bruges i Normal mode; tom = 0') +
        '<span class="hint muted small">Skriv 0b… (binær), 0x… (hex) eller decimal. Tomme felter ignoreres.</span>'
      );
    },
    compute(v) {
      const P = parser();
      const t = T.timerInfo(v.timer);
      const fcpu = P.q(v.fcpu, 'Hz', 'f_cpu');
      if (P.errors.length) return errorBox(P.errors);
      const r = M.decode.decodeTimer({
        timer: t.n,
        fcpu,
        tccrA: v.tccrA,
        tccrB: v.tccrB,
        ocrA: v.ocrA,
        ocrB: v.ocrB,
        ocrC: t.bits === 16 ? v.ocrC : '',
        tcnt: v.tcnt,
        icr: t.bits === 16 ? v.icr : '',
      });
      if (!r.ok) return errorBox([r.error]);
      const val = r.values;
      let summary = stat('Mode', `${val.wgm}: ${esc(T.KIND_LABEL[val.kind])}`, true) + stat('Prescaler', val.N != null ? String(val.N) : '–');
      if (val.top != null && val.kind !== 'normal') summary += stat('TOP', String(val.top));
      if (val.kind === 'normal' && val.tOverflow != null) summary += stat('Tid til overflow', F.si(val.tOverflow, 's'), true);
      if (val.kind === 'ctc' && val.fMatch != null) summary += stat('f_match', F.si(val.fMatch, 'Hz'), true) + stat('f på ben (toggle)', F.si(val.fPin, 'Hz'));
      if ((val.kind === 'fast' || val.kind === 'phase') && val.f != null) {
        summary += val.kind === 'phase'
          ? stat('Frekvens (slides)', F.si(val.f, 'Hz'), true) + stat('Frekvens (timer-note/databog)', F.si(val.fDatasheet, 'Hz'), true)
          : stat('PWM-frekvens', F.si(val.f, 'Hz'), true);
        for (const ch of Object.keys(val.channels)) if (val.channels[ch].duty != null) summary += stat(`Duty OC${t.n}${ch}`, F.pct(val.channels[ch].duty));
      }
      const bits = `<div class="panel">${bitTable(`TCCR${t.n}A`, F.parseRegister(v.tccrA || '0').value, T.bitNamesA(t.n))}${bitTable(`TCCR${t.n}B`, F.parseRegister(v.tccrB || '0').value, T.bitNamesB(t.n))}</div>`;
      return bits + resultBlock(r, summary);
    },
    wire(form, rerender, state) {
      form.querySelectorAll('[data-preset]').forEach((b) =>
        b.addEventListener('click', () => {
          Object.assign(state, DECODE_PRESETS[b.dataset.preset].v);
          rerender(true);
        })
      );
    },
  });

  // 9. Number systems
  CALCS.push({
    slug: 'tal',
    title: 'Talsystemer (bin/hex/dec/BCD)',
    desc: 'Omregn mellem decimal, binær, hex, 2-komplement og BCD, med mellemregning som i noterne.',
    defaults: { input: '217', as: 'auto', bits: '8' },
    form(v) {
      return (
        text('input', 'Tal', v.input, '217, −5, 0b1101 1001, 0xD9 eller $D9') +
        select('as', 'Læs tallet som', [{ v: 'auto', t: 'automatisk (ud fra præfiks)' }, { v: 'dec', t: 'decimal' }, { v: 'bin', t: 'binær' }, { v: 'hex', t: 'hex' }, { v: 'bcd', t: 'packed BCD' }], v.as) +
        radios('bits', 'Bredde', [{ v: '8', t: '8 bit' }, { v: '16', t: '16 bit' }], v.bits)
      );
    },
    compute(v) {
      const r = M.numconv.convert({ input: v.input, as: v.as, bits: Number(v.bits) });
      if (!r.ok) return errorBox([r.error]);
      const val = r.values;
      let summary =
        stat('Decimal (unsigned)', String(val.unsigned), true) +
        stat('Signed (2-komplement)', val.signed < 0 ? F.MINUS + -val.signed : String(val.signed)) +
        stat('Binær', md.codeHtml(val.bin)) +
        stat('Hex', val.hex);
      if (val.bcdPacked != null) summary += stat('Packed BCD', F.hex(val.bcdPacked, Math.max(2, String(val.unsigned).length)));
      if (v.as === 'bcd') summary += stat('BCD → decimal', val.bcdDecoded != null ? String(val.bcdDecoded) : 'ugyldig');
      return resultBlock(r, summary);
    },
  });

  // 10. Programmer calculator (own UI, see views/progcalc.js)
  CALCS.push({
    slug: 'programmer',
    title: 'Programmør-lommeregner',
    desc: 'Regn i hex, decimal, oktal, binær og Gray-kode med 8/16/32 bit: + − × ÷ mod, AND, OR, XOR, NOT og skift, med flag (C, V, N, Z) og mellemregning. Viser også BCD.',
    custom: (el) => APP.progCalc.mount(el),
  });

  // ---------- pages ----------
  function index(main) {
    main.innerHTML = `
      <h1>Timer-lommeregnere</h1>
      <p class="lead">Alle beregninger viser mellemregningen trin for trin med enheder, som i noterne. Felterne forstår dansk komma og enheder (fx <code>3,6864 MHz</code>, <code>500 µs</code>) og registerværdier som <code>0b0100 0010</code> eller <code>0x42</code>.</p>
      <div class="grid">${CALCS.map((c) => `<a class="card" href="#/lommeregner/${c.slug}"><h3>${esc(c.title)}</h3><span class="small muted">${esc(c.desc)}</span></a>`).join('')}</div>`;
  }

  function page(main, params) {
    const c = CALCS.find((x) => x.slug === params.slug);
    if (!c) return APP.pages.notFound(main);
    if (c.custom) {
      main.innerHTML = `
      <div class="badges"><a href="#/lommeregnere" class="small">← Alle lommeregnere</a></div>
      <h1>${esc(c.title)}</h1>
      <p class="lead">${esc(c.desc)}</p>
      <div class="custom-calc"></div>`;
      return c.custom(main.querySelector('.custom-calc'));
    }
    const state = (memory[c.slug] = memory[c.slug] || Object.assign({}, c.defaults));
    main.innerHTML = `
      <div class="badges"><a href="#/lommeregnere" class="small">← Alle lommeregnere</a></div>
      <h1>${esc(c.title)}</h1>
      <p class="lead">${esc(c.desc)}</p>
      <div class="calc">
        <form class="panel form" autocomplete="off" onsubmit="return false"></form>
        <div class="results" aria-live="polite"></div>
      </div>`;
    const form = main.querySelector('form');
    const out = main.querySelector('.results');

    const update = () => {
      Object.assign(state, readForm(form));
      try {
        out.innerHTML = c.compute(state);
      } catch (e) {
        out.innerHTML = errorBox(['Uventet fejl: ' + e.message]);
      }
    };
    // Some fields change which other fields exist (timer, direction, loops …): rebuild the form then.
    const rerender = (keepState) => {
      if (!keepState) Object.assign(state, readForm(form));
      const focusName = document.activeElement && document.activeElement.name;
      form.innerHTML = c.form(state);
      if (c.wire) c.wire(form, rerender, state);
      if (focusName && form.elements[focusName] && form.elements[focusName].focus) form.elements[focusName].focus();
      update();
    };
    const STRUCTURAL = ['timer', 'dir', 'top', 'loops', 'ubrrMode', 'mode', 'target'];
    form.addEventListener('input', (e) => {
      if (STRUCTURAL.includes(e.target.name)) rerender();
      else update();
    });
    form.addEventListener('change', (e) => {
      if (STRUCTURAL.includes(e.target.name)) rerender();
      else update();
    });
    form.innerHTML = c.form(state);
    if (c.wire) c.wire(form, rerender, state);
    update();
  }

  APP.calculators = { index, page, CALCS };
})(this);
