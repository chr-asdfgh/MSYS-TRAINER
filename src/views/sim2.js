// More simulators for "Simulering": PWM (L15), UART (L17-18) and Interrupt (L16).
// Uses the shared helpers from views/sim.js.
(function (g) {
  'use strict';
  const APP = g.APP;
  const TRAIN = g.TRAIN;
  const F = g.MSYS.format;
  const { md } = APP;
  const esc = md.escapeHtml;
  const SV = APP.simView;
  const { autoBtn, header, exampleButtons, codePanel, regRow, bindKeys, step, FCPU, PRESC, bin8 } = SV.helpers;
  const T = (k, tick) => F.si(k * tick, 's');

  SV.PAGES.push(
    { slug: 'pwm', title: 'PWM', desc: 'Fast PWM og Phase Correct (L15): TCNT, OCR og benet. Træk i OCR og se duty cycle ændre sig.' },
    { slug: 'uart', title: 'UART', desc: 'Send tegn bit for bit (L17-18): frame, UDRE0/TXC0, baud-fejl og en modtager med forkert baud.' },
    { slug: 'interrupt', title: 'Interrupt', desc: 'INT0 i C eller assembly (L16): flag, PC på stacken, vektor, ISR og RETI. Kant, niveau og prioritet.' }
  );

  function wire(main, list, st, rebuild) {
    main.querySelectorAll('[data-ex]').forEach((b) =>
      b.addEventListener('click', () => {
        st.exId = b.dataset.ex;
        st.cfg = Object.assign({}, list.find((e) => e.id === st.exId).cfg);
        st.sim = null;
        SV.stopPlay();
        rebuild(main);
      })
    );
  }
  const intro = (ex, fallback) => `<div class="callout info">${md.renderInline(ex ? ex.text : fallback)}</div>`;
  const controls = (extra) => `<div class="actions sv-controls">
        <button class="btn" data-go="first" title="Til start (Home)">⏮ Start</button>
        <button class="btn" data-go="prev" title="Et trin tilbage (←)">◀ Tilbage</button>
        <button class="btn primary" data-go="next" title="Næste (→)">Næste ▶</button>
        ${extra || ''}
        ${extra && extra.includes('data-play') ? '' : autoBtn()}
        <span class="muted small" id="sim-pos"></span>
      </div>`;
  const backBtns = (main, sim, done) => {
    const cb = sim.canBack();
    main.querySelector('[data-go="prev"]').disabled = !cb;
    main.querySelector('[data-go="first"]').disabled = !cb;
    main.querySelector('[data-go="next"]').disabled = !!done;
  };
  const descHtml = (s) => `<div class="sv-step ${s.warn ? 'warn' : ''}">${md.renderInline(s.desc || '')}</div>`;

  // =====================================================================================
  // PWM
  // =====================================================================================
  const PWM_EX = [
    { id: 'p25', title: 'Fast PWM, 25 % (quiz)', text: 'Timer 0, Fast PWM 8 bit (TOP = 255), non-inverting, OCR0A = 64: duty = 64 / 255 ≈ 25 %. Frekvens = 16 MHz / (64 · 256) = 976,6 Hz.', cfg: { timer: 0, fcpu: 16e6, N: 64, mode: 3, com: 2, ocr: 64 } },
    { id: 'p75', title: 'Inverting: 75 %', text: 'Samme opsætning, men COM0A = 11 (inverting): duty = 1 − 64 / 255 ≈ 75 %. Signalet er vendt om.', cfg: { timer: 0, fcpu: 16e6, N: 64, mode: 3, com: 3, ocr: 64 } },
    { id: 'pph', title: 'Phase Correct ≈ 490 Hz', text: 'Phase Correct tæller op og ned: 2 · (255 + 1) = 512 trin pr. periode. 16 MHz / (64 · 512) ≈ 488 Hz: halv frekvens, og pulsen ligger symmetrisk.', cfg: { timer: 0, fcpu: 16e6, N: 64, mode: 1, com: 2, ocr: 128 } },
    { id: 'p10', title: 'Timer 1, 10 bit, 50 %', text: 'Fast PWM 10 bit (mode 7): TOP = 1023. Prescaler 8: 16 MHz / (8 · 1024) ≈ 1953 Hz. 50 % duty: OCR1A = 0,5 · 1023 ≈ 512.', cfg: { timer: 1, fcpu: 16e6, N: 8, mode: 7, com: 2, ocr: 512 } },
    { id: 'p7', title: 'Mode 7: TOP = OCR0A, PWM på OC0B', text: 'Mode 7: OCR0A = 99 er TOP, så frekvensen bliver 16 MHz / (8 · 100) = 20 kHz. Duty styres af OCR0B på OC0B (PG5): 25 / 99 ≈ 25 %.', cfg: { timer: 0, fcpu: 16e6, N: 8, mode: 7, com: 2, pin: 'B', topOcr: 99, ocr: 25 } },
    { id: 'pbug', title: 'Fejl: PWM på OC0A i mode 7', text: 'I mode 7 er OCR0A = TOP. Så kan OC0A ikke lave PWM med en duty, du vælger: benet står bare høj.', cfg: { timer: 0, fcpu: 16e6, N: 8, mode: 7, com: 2, pin: 'A', topOcr: 99, ocr: 25 } },
  ];
  const PWM_MODES = {
    0: [[3, 'Fast PWM, TOP = 255 (mode 3)'], [1, 'Phase Correct, TOP = 255 (mode 1)'], [7, 'Fast PWM, TOP = OCR0A (mode 7)'], [5, 'Phase Correct, TOP = OCR0A (mode 5)']],
    2: [[3, 'Fast PWM, TOP = 255 (mode 3)'], [1, 'Phase Correct, TOP = 255 (mode 1)'], [7, 'Fast PWM, TOP = OCR2A (mode 7)'], [5, 'Phase Correct, TOP = OCR2A (mode 5)']],
    1: [[5, 'Fast PWM 8 bit (mode 5)'], [6, 'Fast PWM 9 bit (mode 6)'], [7, 'Fast PWM 10 bit (mode 7)'], [1, 'Phase Correct 8 bit (mode 1)'], [2, 'Phase Correct 9 bit (mode 2)'], [3, 'Phase Correct 10 bit (mode 3)']],
  };
  const pwm = { exId: 'p25', cfg: null, sim: null, playing: null };

  function pwmPage(main) {
    const st = pwm;
    if (!st.cfg) st.cfg = Object.assign({}, PWM_EX.find((e) => e.id === st.exId).cfg);
    if (!st.sim) st.sim = TRAIN.pwmsim.createPwmSim(st.cfg);
    const c = st.cfg;
    const I = st.sim.info;
    const ocrMode = c.timer !== 1 && (c.mode === 7 || c.mode === 5);
    main.innerHTML = `
      ${header('PWM', 'PWM fra L15: timeren tæller hele tiden, og OC-benet skifter, når TCNT passerer OCR. OCR bestemmer duty cycle, TOP og prescaleren bestemmer frekvensen.')}
      ${exampleButtons(PWM_EX, st.exId)}
      ${intro(PWM_EX.find((e) => e.id === st.exId), 'Dine egne værdier.')}
      <details class="panel sim-settings"><summary><strong>Egne værdier</strong></summary>
        <div class="sim-form">
          <label>Timer <select data-set="timer">${[0, 1, 2].map((t) => `<option value="${t}" ${t === c.timer ? 'selected' : ''}>Timer ${t}</option>`).join('')}</select></label>
          <label>Mode <select data-set="mode">${PWM_MODES[c.timer].map(([m, nm]) => `<option value="${m}" ${m === c.mode ? 'selected' : ''}>${esc(nm)}</option>`).join('')}</select></label>
          <label>Ben <select data-set="pin"><option value="A" ${(c.pin || 'A') === 'A' ? 'selected' : ''}>OC${c.timer}A</option><option value="B" ${c.pin === 'B' ? 'selected' : ''}>OC${c.timer}B</option></select></label>
          <label>COM <select data-set="com"><option value="2" ${c.com !== 3 ? 'selected' : ''}>10: non-inverting</option><option value="3" ${c.com === 3 ? 'selected' : ''}>11: inverting</option></select></label>
          <label>f_cpu <select data-set="fcpu">${FCPU.map((f) => `<option value="${f}" ${f === c.fcpu ? 'selected' : ''}>${F.si(f, 'Hz')}</option>`).join('')}</select></label>
          <label>Prescaler <select data-set="N">${PRESC[c.timer].map((p) => `<option value="${p}" ${p === c.N ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
          <label>TOP (OCR${c.timer}A, kun mode 5/7) <input data-set="topOcr" type="number" min="2" max="255" value="${c.topOcr || 99}"></label>
          <button class="btn primary" id="sim-apply">Kør med disse værdier</button>
          <span class="small bad-text" id="sim-err"></span>
        </div>
      </details>
      <div class="panel sim-slider">
        <label><strong>OCR${I.timer}${I.pin} = <span id="pwm-ocr-v">${I.ocr}</span></strong> <input type="range" id="pwm-ocr" min="0" max="${I.top}" value="${I.ocr}"></label>
        <span class="small muted">Træk: duty ændres, frekvensen står stille.${ocrMode ? '' : ''}</span>
      </div>
      ${controls('<span class="sim-sep"></span><button class="btn" data-tick="1">+1 trin</button><button class="btn" data-tick="10">+10 trin</button><button class="btn" data-play>▶ Afspil</button>')}
      <div class="panel sv-desc" id="sim-desc" aria-live="polite"></div>
      <div class="sim-grid">
        <div class="panel"><strong>Program (C)</strong><div id="sim-code"></div></div>
        <div class="panel" id="sim-regs"></div>
      </div>
      <div class="panel" id="sim-calc"></div>
      <div class="panel" id="sim-graph"></div>`;
    wire(main, PWM_EX, st, pwmPage);
    main.querySelector('[data-set="timer"]').addEventListener('change', (e) => {
      const t = Number(e.target.value);
      main.querySelector('[data-set="mode"]').innerHTML = PWM_MODES[t].map(([m, nm]) => `<option value="${m}">${esc(nm)}</option>`).join('');
      main.querySelector('[data-set="N"]').innerHTML = PRESC[t].map((p) => `<option value="${p}" ${p === 64 ? 'selected' : ''}>${p}</option>`).join('');
    });
    main.querySelector('#sim-apply').addEventListener('click', () => {
      const v = (k) => main.querySelector(`[data-set="${k}"]`).value;
      const cfg = { timer: Number(v('timer')), mode: Number(v('mode')), pin: v('pin'), com: Number(v('com')), fcpu: Number(v('fcpu')), N: Number(v('N')), topOcr: Number(v('topOcr')) };
      const topIs = cfg.timer !== 1 && (cfg.mode === 7 || cfg.mode === 5);
      if (topIs && !(Number.isInteger(cfg.topOcr) && cfg.topOcr >= 2 && cfg.topOcr <= 255)) {
        main.querySelector('#sim-err').textContent = 'TOP skal være et helt tal fra 2 til 255.';
        return;
      }
      const T1TOP = { 1: 255, 2: 511, 3: 1023, 5: 255, 6: 511, 7: 1023 };
      const top = topIs ? cfg.topOcr : cfg.timer === 1 ? T1TOP[cfg.mode] : 255;
      cfg.ocr = Math.round(top / 4);
      if (!topIs) delete cfg.topOcr;
      try {
        TRAIN.pwmsim.createPwmSim(cfg);
      } catch (err) {
        main.querySelector('#sim-err').textContent = err.message;
        return;
      }
      st.exId = null;
      st.cfg = cfg;
      st.sim = null;
      SV.stopPlay();
      pwmPage(main);
    });
    main.querySelector('#pwm-ocr').addEventListener('input', (e) => {
      st.sim.setOcr(Number(e.target.value));
      st.cfg.ocr = st.sim.info.ocr;
      main.querySelector('#pwm-ocr-v').textContent = st.sim.info.ocr;
      drawPwm(main);
    });
    main.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => pwmGo(main, b.dataset.go)));
    main.querySelectorAll('[data-tick]').forEach((b) =>
      b.addEventListener('click', () => {
        st.sim.tick(Number(b.dataset.tick));
        drawPwm(main);
      })
    );
    main.querySelector('[data-play]').addEventListener('click', () => {
      if (st.playing) {
        pwmStop();
        return drawPwm(main);
      }
      const per = Math.max(1, Math.round(st.sim.info.stepsPerPeriod / 60));
      st.playing = setInterval(() => {
        if (!document.getElementById('sim-graph')) return pwmStop();
        if (!st.sim.canTick()) st.sim.next();
        else st.sim.tick(per);
        drawPwm(main);
      }, 50);
      drawPwm(main);
    });
    bindKeys();
    drawPwm(main);
  }
  function pwmStop() {
    if (pwm.playing) clearInterval(pwm.playing);
    pwm.playing = null;
  }
  function pwmGo(main, where) {
    if (where === 'first') {
      pwm.sim = TRAIN.pwmsim.createPwmSim(pwm.cfg);
      pwmStop();
    } else if (where === 'prev') pwm.sim.back();
    else pwm.sim.next();
    drawPwm(main);
  }

  function drawPwm(main) {
    main.dataset.sim = 'pwm';
    const sim = pwm.sim;
    const s = sim.snap();
    const I = sim.info;
    const n = I.timer;
    main.querySelector('#sim-code').innerHTML = codePanel(sim.lines, s.line, sim.nextLine());
    main.querySelector('#sim-desc').innerHTML = descHtml(s);
    const csOf = (b) => (b & 7).toString(2).padStart(3, '0');
    let rows =
      regRow(`TCCR${n}A`, `<code>${bin8(s.regs.tccrA)}</code>`, false, `COM${n}${I.pin} = ${I.com.toString(2)}`) +
      regRow(`TCCR${n}B`, `<code>${bin8(s.regs.tccrB)}</code>`, false, s.regs.tccrB & 7 ? `CS = ${csOf(s.regs.tccrB)}: /${I.N}` : 'stoppet') +
      regRow(`TCNT${n}`, `<strong>${s.tcnt}</strong>`, false, s.running ? (I.kind === 'phase' ? 'op/ned' : 'op') : '');
    if (I.topIsOcrA) rows += regRow(`OCR${n}A`, String(s.regs.topOcr), false, 'TOP');
    rows += regRow(`OCR${n}${I.pin}`, String(I.ocr), false, 'sammenlignes med TCNT');
    rows += regRow(`Ben ${I.pinName}`, `<span class="sim-flag ${s.pin ? 'on' : ''}">${s.running ? (s.pin ? 'høj' : 'lav') : '–'}</span>`, false, s.regs.ddr ? 'udgang' : 'input');
    main.querySelector('#sim-regs').innerHTML = `<strong>Registre</strong><table class="sv-regtable sim-regs"><tbody>${rows}</tbody></table>`;
    const calc = [
      I.kind === 'fast' ? `Skridt 1, antal trin pr. periode: TOP + 1 = ${I.top} + 1 = ${I.stepsPerPeriod}` : `Skridt 1, antal trin pr. periode: 2 · (TOP + 1) = 2 · ${I.top + 1} = ${I.stepsPerPeriod}`,
      `Skridt 2, frekvens: f_cpu / (N · antal trin) = ${F.si(I.fcpu, 'Hz')} / (${I.N} · ${I.stepsPerPeriod}) = ${F.si(I.f, 'Hz')}`,
      I.com === 3 ? `Duty (inverting): 1 − OCR / TOP = 1 − ${I.ocr} / ${I.top} = ${F.pct(I.duty)}` : `Duty (non-inverting): OCR / TOP = ${I.ocr} / ${I.top} = ${F.pct(I.duty)}`,
      `Høj-tid: duty · periode = ${F.num(I.duty)} · ${F.si(I.period, 's')} = ${F.si(I.tHigh, 's')}`,
      `Gennemsnitsspænding: duty · 5 V = ${F.si(I.vAvg, 'V')}`,
    ];
    main.querySelector('#sim-calc').innerHTML = `<strong>Regnestykket</strong><ol class="steps">${calc.map((x) => `<li>${step(x)}</li>`).join('')}</ol>
      ${I.warn ? `<div class="callout warn small">${esc(I.warn)}</div>` : ''}
      <p class="small muted">Formlerne er slidernes. Databogen bruger (OCR+1)/(TOP+1) for duty og 2 · TOP for Phase Correct: forskellen er lille ved store TOP.</p>`;
    main.querySelector('#sim-graph').innerHTML = pwmGraph(sim, s, I);
    backBtns(main, sim, false);
    main.querySelectorAll('[data-tick]').forEach((b) => (b.disabled = !sim.canTick()));
    const play = main.querySelector('[data-play]');
    play.textContent = pwm.playing ? '⏸ Pause' : '▶ Afspil';
    main.querySelector('#sim-pos').textContent = s.running ? `${s.ticks} trin = ${T(s.ticks, I.tick)}` : '';
  }

  function pwmGraph(sim, s, I) {
    const W = 760;
    const L = 58;
    const Tp = 14;
    const PH = 120;
    const P = I.stepsPerPeriod;
    const x0 = s.running ? Math.max(0, (Math.floor(s.ticks / P) - 1) * P) : 0;
    const span = 2 * P;
    const X = (k) => L + ((k - x0) / span) * (W - L - 12);
    const Y = (v) => Tp + PH - (v / (I.top + 1)) * PH;
    const top = I.top;
    const shape = [];
    for (let b = x0; b < x0 + span; b += P) {
      if (I.kind === 'fast') shape.push([b, 0], [b + top, top], [b + P, top], [b + P, 0]);
      else shape.push([b, 0], [b + top, top], [b + top + 1, top], [b + 2 * top + 1, 0], [b + P, 0]);
    }
    const path = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(' ');
    const now = s.running ? s.ticks : x0;
    const done = [];
    for (const p of shape) {
      if (p[0] <= now) done.push(p);
      else {
        done.push([now, sim.tcntAt(now)]);
        break;
      }
    }
    // pin waveform
    const py = Tp + PH + 70;
    const hi = py - 30;
    const cuts = new Set([x0, x0 + span]);
    for (let b = x0; b < x0 + span; b += P) {
      cuts.add(b);
      cuts.add(b + I.ocr);
      if (I.kind === 'phase') cuts.add(b + 2 * top + 2 - I.ocr);
    }
    const xs = [...cuts].filter((k) => k >= x0 && k <= x0 + span).sort((a, b) => a - b);
    let pd = '';
    xs.forEach((k, i) => {
      if (i === xs.length - 1) return;
      const v = sim.pinAt(k);
      const y = v ? hi : py;
      pd += `${i ? 'L' : 'M'}${X(k).toFixed(1)},${y} L${X(xs[i + 1]).toFixed(1)},${y} `;
    });
    const ocrY = Y(Math.min(I.ocr, top));
    return `<strong>TCNT${I.timer} og benet ${esc(I.pinName)}</strong>
      <svg class="sim-svg" viewBox="0 0 ${W} ${py + 30}" role="img" aria-label="PWM-graf">
        <line x1="${L}" y1="${Tp + PH}" x2="${W - 8}" y2="${Tp + PH}" class="sim-axis"/>
        <line x1="${L}" y1="${Tp}" x2="${L}" y2="${Tp + PH}" class="sim-axis"/>
        <line x1="${L}" y1="${Y(top)}" x2="${W - 8}" y2="${Y(top)}" class="sim-top"/>
        <text x="${L - 4}" y="${Y(top) + 4}" text-anchor="end" class="sim-ax">${top}</text>
        <text x="${L - 4}" y="${Tp + PH + 4}" text-anchor="end" class="sim-ax">0</text>
        <text x="${L + 4}" y="${Y(top) - 3}" class="sim-ax">TOP = ${top}</text>
        <line x1="${L}" y1="${ocrY}" x2="${W - 8}" y2="${ocrY}" class="sim-ocr"/>
        <text x="${W - 10}" y="${ocrY - 4}" text-anchor="end" class="sim-evt">OCR${I.timer}${I.pin} = ${I.ocr}</text>
        <path d="${path(shape)}" class="sim-line ghost"/>
        <path d="${path(done)}" class="sim-line"/>
        ${s.running ? `<circle cx="${X(s.ticks)}" cy="${Y(s.tcnt)}" r="4.5" class="sim-now"/>` : ''}
        <text x="${L}" y="${Tp + PH + 16}" class="sim-ax">${esc(T(x0, I.tick))}</text>
        <text x="${W - 8}" y="${Tp + PH + 16}" text-anchor="end" class="sim-ax">${esc(T(x0 + span, I.tick))} (2 perioder)</text>
        <text x="4" y="${py - 10}" class="sim-ax">${esc(I.pinName)}</text>
        <path d="${pd}" class="sim-pin ${I.warn ? 'dead' : ''}"/>
        ${s.running ? `<line x1="${X(s.ticks)}" y1="${Tp}" x2="${X(s.ticks)}" y2="${py + 4}" class="sim-cursor"/>` : ''}
        <text x="${L}" y="${py + 20}" class="sim-ax">duty ${esc(F.pct(I.duty))} · f = ${esc(F.si(I.f, 'Hz'))} · periode ${esc(F.si(I.period, 's'))}</text>
      </svg>
      <p class="small muted">Den tynde kurve viser, hvor timeren er på vej hen. Benet er ${I.com === 3 ? 'lav' : 'høj'}, mens TCNT &lt; OCR.</p>`;
  }

  // =====================================================================================
  // UART
  // =====================================================================================
  const UART_EX = [
    { id: 'uA', title: "'A' ved 9600 baud", text: "'A' = 0x41 = 0b0100 0001. Frame: startbit 0, data med LSB først (1 0 0 0 0 0 1 0), stopbit 1. 10 bit à 104 µs ≈ 1,04 ms.", cfg: { fcpu: 16e6, baud: 9600, text: 'A' } },
    { id: 'uHi', title: '"Hi": UDRE mod TXC', text: "To tegn lige efter hinanden. 'H' flytter straks over i skifteregistret, så UDR0 er tom igen (UDRE0 = 1), og 'i' kan skrives med det samme. TXC0 bliver først 1, når alt er sendt.", cfg: { fcpu: 16e6, baud: 9600, text: 'Hi' } },
    { id: 'uabc', title: '"abc": CPU\'en må vente', text: "Ved tredje tegn er både UDR0 og skifteregistret optaget. CPU'en venter i while-løkken, til 'a' er sendt.", cfg: { fcpu: 16e6, baud: 9600, text: 'abc' } },
    { id: 'upar', title: 'Lige paritet, 2 stopbit', text: "'A' har to 1-taller, så lige paritet giver P = 0. Frame: start + 8 data + P + 2 stop = 12 bit.", cfg: { fcpu: 16e6, baud: 9600, text: 'A', parity: 'even', stopBits: 2 } },
    { id: 'u115', title: '115200 baud: −3,5 %', text: 'UBRR = 16 MHz / (16 · 115200) − 1 = 7,68 → 8. Faktisk baud = 16 MHz / (16 · 9) = 111 111: 3,5 % for langsomt. Det kan give fejl.', cfg: { fcpu: 16e6, baud: 115200, text: 'Hi' } },
    { id: 'ubug', title: 'Fejl: modtager på 4800 baud', text: 'Senderen kører 9600 baud, modtageren 4800. Modtageren sampler i midten af SINE bit, som er dobbelt så lange, så den læser forkerte bit og får framing error.', cfg: { fcpu: 16e6, baud: 9600, text: 'Hi', rxBaud: 4800 } },
  ];
  const BAUDS = [2400, 4800, 9600, 19200, 38400, 57600, 115200];
  const uart = { exId: 'uA', cfg: null, sim: null };

  function uartPage(main) {
    const st = uart;
    if (!st.cfg) st.cfg = Object.assign({}, UART_EX.find((e) => e.id === st.exId).cfg);
    if (!st.sim) st.sim = TRAIN.uartsim.createUartSim(st.cfg);
    const c = st.cfg;
    main.innerHTML = `
      ${header('UART', 'Polling-koden fra L17-18: vent på UDRE0, skriv til UDR0, og hardwaren sender tegnet bit for bit på TX-linjen. Næste kører en linje, eller sender én bit.')}
      ${exampleButtons(UART_EX, st.exId)}
      ${intro(UART_EX.find((e) => e.id === st.exId), 'Dine egne værdier.')}
      <details class="panel sim-settings"><summary><strong>Egne værdier</strong></summary>
        <div class="sim-form">
          <label>Tekst (højst 6 tegn) <input data-set="text" type="text" maxlength="6" value="${esc(c.text)}"></label>
          <label>Baud <select data-set="baud">${BAUDS.map((b) => `<option value="${b}" ${b === c.baud ? 'selected' : ''}>${b}</option>`).join('')}</select></label>
          <label>f_cpu <select data-set="fcpu">${FCPU.map((f) => `<option value="${f}" ${f === c.fcpu ? 'selected' : ''}>${F.si(f, 'Hz')}</option>`).join('')}</select></label>
          <label>Databit <select data-set="dataBits">${[5, 6, 7, 8].map((d) => `<option value="${d}" ${d === (c.dataBits || 8) ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
          <label>Paritet <select data-set="parity">${[['none', 'ingen'], ['even', 'lige (even)'], ['odd', 'ulige (odd)']].map(([v, t]) => `<option value="${v}" ${v === (c.parity || 'none') ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <label>Stopbit <select data-set="stopBits"><option value="1" ${c.stopBits !== 2 ? 'selected' : ''}>1</option><option value="2" ${c.stopBits === 2 ? 'selected' : ''}>2</option></select></label>
          <label>Modtagerens baud <select data-set="rxBaud">${BAUDS.map((b) => `<option value="${b}" ${b === (c.rxBaud || c.baud) ? 'selected' : ''}>${b}</option>`).join('')}</select></label>
          <button class="btn primary" id="sim-apply">Kør med disse værdier</button>
        </div>
      </details>
      ${controls('<button class="btn" data-go="last" title="Kør til slut">Slut ⏭</button>')}
      <div class="panel sv-desc" id="sim-desc" aria-live="polite"></div>
      <div class="sim-grid">
        <div class="panel"><strong>Program (C)</strong><div id="sim-code"></div></div>
        <div class="panel" id="sim-regs"></div>
      </div>
      <div class="panel" id="sim-calc"></div>
      <div class="panel" id="sim-graph"></div>`;
    wire(main, UART_EX, st, uartPage);
    main.querySelector('#sim-apply').addEventListener('click', () => {
      const v = (k) => main.querySelector(`[data-set="${k}"]`).value;
      st.exId = null;
      st.cfg = { text: v('text') || 'A', baud: Number(v('baud')), fcpu: Number(v('fcpu')), dataBits: Number(v('dataBits')), parity: v('parity'), stopBits: Number(v('stopBits')), rxBaud: Number(v('rxBaud')) };
      st.sim = null;
      uartPage(main);
    });
    main.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => uartGo(main, b.dataset.go)));
    bindKeys();
    drawUart(main);
  }
  function uartGo(main, where) {
    if (where === 'first') uart.sim = TRAIN.uartsim.createUartSim(uart.cfg);
    else if (where === 'prev') uart.sim.back();
    else if (where === 'last') for (let i = 0; i < 400 && !uart.sim.snap().done; i++) uart.sim.next();
    else uart.sim.next();
    drawUart(main);
  }

  function drawUart(main) {
    main.dataset.sim = 'uart';
    const sim = uart.sim;
    const s = sim.snap();
    const I = sim.info;
    const flag = (v) => `<span class="sim-flag ${v ? 'on' : ''}">${v}</span>`;
    const fe = s.received.some((r) => r.fe);
    const show = (code) => (code >= 32 && code < 127 ? `'${String.fromCharCode(code)}'` : F.hex(code, 2));
    const rows =
      regRow('UBRR0', s.setup.ubrr == null ? '–' : String(s.setup.ubrr), false, '') +
      regRow('UCSR0A', `UDRE0 ${flag(s.udre)} TXC0 ${flag(s.txc)}`, false, 'sender') +
      regRow('', `RXC0 ${flag(s.rxc)} FE0 ${flag(fe ? 1 : 0)}`, false, 'modtager') +
      regRow('UDR0 (send)', s.buffer == null ? '<span class="muted">tom</span>' : `<strong>${esc(show(s.buffer))}</strong> venter`, false, '') +
      regRow('Skifteregister', s.shift == null ? '<span class="muted">ledigt</span>' : `<strong>${esc(show(s.shift))}</strong> sendes`, false, '') +
      regRow('Modtaget', s.received.length ? `<strong>${esc(s.received.map((r) => show(r.code)).join(' '))}</strong>` : '<span class="muted">–</span>', false, s.received.some((r) => r.fe || r.pe) ? 'med fejl' : '');
    main.querySelector('#sim-code').innerHTML = codePanel(sim.lines, s.line, sim.nextLine());
    main.querySelector('#sim-desc').innerHTML = descHtml(s);
    main.querySelector('#sim-regs').innerHTML = `<strong>Registre</strong><table class="sv-regtable sim-regs"><tbody>${rows}</tbody></table>`;
    const calc = [
      `UBRR: f_cpu / (16 · baud) − 1 = ${F.si(I.fcpu, 'Hz')} / (16 · ${I.baud}) − 1 = ${F.num(I.fcpu / (16 * I.baud) - 1)} → ${I.ubrr}`,
      `Faktisk baud: f_cpu / (16 · (UBRR + 1)) = ${F.si(I.fcpu, 'Hz')} / (16 · ${I.ubrr + 1}) = ${F.num(I.actualBaud)}`,
      `Fejl: ${F.num(I.errorPct, { maxDecimals: 2 })} %`,
      `Bit-tid: 1 / baud = ${F.si(I.bitTime, 's')}`,
      `Tid pr. tegn: ${I.frameLen} bit · ${F.si(I.bitTime, 's')} = ${F.si(I.charTime, 's')}`,
    ];
    main.querySelector('#sim-calc').innerHTML = `<strong>Regnestykket (${esc(I.fmt)})</strong><ol class="steps">${calc.map((x) => `<li>${step(x)}</li>`).join('')}</ol>
      ${Math.abs(I.errorPct) > 2 ? '<div class="callout warn small">Baud-fejlen er over 2 %: modtageren kan begynde at læse forkert.</div>' : ''}`;
    main.querySelector('#sim-graph').innerHTML = uartGraph(sim, s, I);
    backBtns(main, sim, s.done);
    main.querySelector('[data-go="last"]').disabled = s.done;
    main.querySelector('#sim-pos').textContent = s.t ? `${s.t} bit = ${F.si(s.t * I.bitTime, 's')}` : '';
  }

  const show2 = (code) => (code >= 32 && code < 127 ? `'${String.fromCharCode(code)}'` : F.hex(code, 2));
  function uartGraph(sim, s, I) {
    const total = Math.max(I.frameLen * I.codes.length + 2, s.t + 1);
    const W = Math.max(760, 30 * total + 70);
    const L = 56;
    const X = (k) => L + k * ((W - L - 12) / total);
    const yH = 44;
    const yL = 84;
    let d = `M${X(0)},${yH}`;
    let level = 1;
    const labels = [];
    for (let k = 0; k < total; k++) {
      const v = k < s.t ? sim.lineAt(k + 0.5) : null;
      if (v == null) break;
      const y = v ? yH : yL;
      if (v !== level) d += ` L${X(k)},${y}`;
      d += ` L${X(k + 1)},${y}`;
      level = v;
      const f = s.frames.find((fr) => k >= fr.start && k < fr.start + I.frameLen);
      if (f) {
        const nm = I.names[k - f.start];
        labels.push(`<text x="${(X(k) + X(k + 1)) / 2}" y="${yL + 16}" text-anchor="middle" class="sim-ax ${nm === 'start' || nm === 'stop' ? 'sim-frame' : ''}">${nm === 'start' ? 'S' : nm === 'stop' ? 'St' : esc(nm)}</text><text x="${(X(k) + X(k + 1)) / 2}" y="${yH - 8}" text-anchor="middle" class="sim-bitv">${v}</text>`);
      }
    }
    const frames = s.frames.map((f) => `<rect x="${X(f.start)}" y="${yH - 22}" width="${X(f.start + I.frameLen) - X(f.start)}" height="${yL - yH + 46}" class="sim-framebox"/><text x="${X(f.start) + 3}" y="${yH - 24}" class="sim-evt">'${esc(String.fromCharCode(f.code))}' = ${F.hex(f.code, 2)}</text>`);
    const smp = s.samples.filter((x) => x.t <= s.t + 0.01).map((x) => `<circle cx="${X(x.t)}" cy="${x.v ? yH : yL}" r="3.5" class="sim-sample"/>`);
    const rx = s.received.map((r) => `<text x="${X(r.at)}" y="${yL + 34}" text-anchor="end" class="sim-evt ${r.fe || r.pe ? 'bad' : ''}">modtaget ${esc(r.fe ? 'FE' : r.pe ? 'PE' : show2(r.code))}</text>`);
    return `<strong>TX-linjen</strong>
      <div class="sim-scroll"><svg class="sim-svg" viewBox="0 0 ${W} 136" style="min-width:${Math.min(W, 1600)}px" role="img" aria-label="UART-signal">
        <text x="4" y="${yH + 4}" class="sim-ax">1 (hvile)</text>
        <text x="4" y="${yL + 4}" class="sim-ax">0</text>
        ${frames.join('')}
        <path d="${d}" class="sim-pin"/>
        ${labels.join('')}
        ${smp.join('')}
        ${rx.join('')}
        ${s.t ? `<line x1="${X(s.t)}" y1="${yH - 20}" x2="${X(s.t)}" y2="${yL + 6}" class="sim-cursor"/>` : ''}
      </svg></div>
      <p class="small muted">S = startbit, D0…D${I.o.dataBits - 1} = data (LSB først), P = paritet, St = stopbit. Prikkerne er, hvor modtageren (${I.rxBaud} baud) sampler: i midten af sine egne bit.</p>`;
  }

  // =====================================================================================
  // Interrupt
  // =====================================================================================
  const INT_EX = [
    { id: 'ifall', title: 'Faldende kant (INT0)', text: 'Knappen på PD0 er aktiv lav: et tryk giver en faldende kant. Tryk på knappen, og følg sekvensen fra slide 403 med Næste.', cfg: { isc: 'fall' } },
    { id: 'iany', title: 'Enhver ændring', text: 'ISC01:00 = 01: både tryk og slip giver et interrupt. Ét klik = to interrupts.', cfg: { isc: 'any' } },
    { id: 'ilow', title: 'Lavt niveau gentager', text: 'ISC01:00 = 00: så længe benet er lavt, kommer interruptet igen og igen. Efter hver RETI kører én instruktion i hovedprogrammet, så kommer det igen.', cfg: { isc: 'low' } },
    { id: 'iprio', title: 'Prioritet: INT0 + Timer 1', text: 'To interrupts på samme tid. INT0 (vektor 0x0002) har lavere adresse end TIMER1_OVF (0x0028) og kommer derfor først. Den anden venter med flaget sat.', cfg: { isc: 'fall', timer: true } },
    { id: 'isei', title: 'Fejl: sei() glemt', text: 'Den lokale enable er sat, men I = 0. Flaget sættes ved tryk, men der sker intet.', cfg: { isc: 'fall', sei: false } },
    { id: 'imsk', title: 'Fejl: EIMSK glemt', text: 'sei() er kaldt, men INT0 er ikke enabled lokalt. Begge niveauer skal være 1.', cfg: { isc: 'fall', local: false } },
    { id: 'iret', title: 'Fejl: RET i stedet for RETI', text: 'Assembly: ISR\'en slutter med RET. PC hentes korrekt, men I forbliver 0, så næste tryk aldrig bliver betjent.', cfg: { isc: 'fall', reti: false }, lang: 'asm' },
  ];
  const irq = { exId: 'ifall', cfg: null, sim: null, lang: 'c' };

  function irqPage(main) {
    const st = irq;
    const ex = INT_EX.find((e) => e.id === st.exId);
    if (!st.cfg) st.cfg = Object.assign({}, ex.cfg);
    if (ex && ex.lang) st.lang = ex.lang;
    if (!st.sim) st.sim = TRAIN.intsim.createIntSim(Object.assign({ lang: st.lang }, st.cfg));
    const c = st.cfg;
    main.innerHTML = `
      ${header('Interrupt', 'Eksternt interrupt INT0 fra L16 (knappen på PD0). Kør opsætningen med Næste, tryk så på knappen og følg, hvad CPU\'en gør: flag, PC på stacken, vektoren, ISR\'en og RETI.')}
      <div class="actions" style="margin-top:0" role="group" aria-label="Sprog">
        <button class="btn small ${st.lang === 'c' ? 'primary' : ''}" data-lang="c">C</button>
        <button class="btn small ${st.lang === 'asm' ? 'primary' : ''}" data-lang="asm">Assembly</button>
      </div>
      ${exampleButtons(INT_EX, st.exId)}
      ${intro(ex, 'Dine egne værdier.')}
      <details class="panel sim-settings"><summary><strong>Egne værdier</strong></summary>
        <div class="sim-form">
          <label>ISC01:00 <select data-set="isc">${Object.entries(TRAIN.intsim.ISC).map(([k, v]) => `<option value="${k}" ${k === c.isc ? 'selected' : ''}>${v.bits.toString(2).padStart(2, '0')}: ${esc(v.name)}</option>`).join('')}</select></label>
          <label class="sim-check"><input type="checkbox" data-set="sei" ${c.sei !== false ? 'checked' : ''}> sei()</label>
          <label class="sim-check"><input type="checkbox" data-set="local" ${c.local !== false ? 'checked' : ''}> EIMSK (lokal enable)</label>
          <label class="sim-check"><input type="checkbox" data-set="reti" ${c.reti !== false ? 'checked' : ''}> RETI (assembly)</label>
          <label class="sim-check"><input type="checkbox" data-set="timer" ${c.timer ? 'checked' : ''}> Timer 1 overflow også</label>
          <button class="btn primary" id="sim-apply">Kør med disse værdier</button>
        </div>
      </details>
      ${controls()}
      <div class="actions sim-events">
        <button class="btn" data-ev="btn" id="irq-btn"></button>
        ${st.sim.timer ? '<button class="btn" data-ev="ovf">Timer 1 overflow</button><button class="btn" data-ev="both">Begge på samme tid</button>' : ''}
      </div>
      <div class="panel sv-desc" id="sim-desc" aria-live="polite"></div>
      <div class="sim-grid">
        <div class="panel"><strong>Program (${st.lang === 'c' ? 'C' : 'assembly'})</strong><div id="sim-code"></div></div>
        <div class="panel" id="sim-regs"></div>
      </div>
      <div class="sim-grid">
        <div class="panel" id="sim-seq"></div>
        <div class="panel" id="sim-stack"></div>
      </div>`;
    wire(main, INT_EX, st, irqPage);
    main.querySelectorAll('[data-lang]').forEach((b) =>
      b.addEventListener('click', () => {
        st.lang = b.dataset.lang;
        if (st.lang === 'c' && st.exId === 'iret') {
          st.exId = 'ifall';
          st.cfg = Object.assign({}, INT_EX[0].cfg);
        }
        st.sim = null;
        irqPage(main);
      })
    );
    main.querySelector('#sim-apply').addEventListener('click', () => {
      const v = (k) => main.querySelector(`[data-set="${k}"]`);
      st.exId = null;
      st.cfg = { isc: v('isc').value, sei: v('sei').checked, local: v('local').checked, reti: v('reti').checked, timer: v('timer').checked };
      st.sim = null;
      irqPage(main);
    });
    main.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => irqGo(main, b.dataset.go)));
    main.querySelectorAll('[data-ev]').forEach((b) =>
      b.addEventListener('click', () => {
        const sim = st.sim;
        if (b.dataset.ev === 'btn') (sim.snap().pin ? sim.press : sim.release)();
        else if (b.dataset.ev === 'ovf') sim.overflow();
        else sim.both();
        drawIrq(main);
      })
    );
    bindKeys();
    drawIrq(main);
  }
  function irqGo(main, where) {
    if (where === 'first') irq.sim = TRAIN.intsim.createIntSim(Object.assign({ lang: irq.lang }, irq.cfg));
    else if (where === 'prev') irq.sim.back();
    else irq.sim.next();
    drawIrq(main);
  }

  function drawIrq(main) {
    main.dataset.sim = 'interrupt';
    const sim = irq.sim;
    const s = sim.snap();
    const I = sim.info;
    const flag = (v) => `<span class="sim-flag ${v ? 'on' : ''}">${v}</span>`;
    const hex4 = (v) => (v == null ? '–' : F.hex(v, 4));
    let rows =
      regRow('SREG', `I = ${flag(s.I)}`, false, 'global enable') +
      regRow('EICRA', `ISC01:00 = ${s.regs.eicra.toString(2).padStart(2, '0')}`, false, TRAIN.intsim.ISC[I.isc].name) +
      regRow('EIMSK', `INT0 = ${s.regs.eimsk}`, false, 'lokal enable') +
      regRow('EIFR', `INTF0 = ${flag(s.intf0)}`, false, I.isc === 'low' ? 'bruges ikke ved lavt niveau' : 'flag');
    if (I.timer) rows += regRow('TIMSK1 / TIFR1', `TOIE1 = ${s.regs.timsk1}, TOV1 = ${flag(s.tov1)}`, false, '');
    rows +=
      regRow('PD0 (knap)', `<span class="sim-flag ${s.pin ? '' : 'on'}">${s.pin}</span>`, false, s.pin ? 'sluppet' : 'trykket') +
      regRow(I.lang === 'c' ? 'tryk' : 'R17 (tryk)', `<strong>${s.tryk}</strong>`, false, '') +
      (I.timer ? regRow(I.lang === 'c' ? 'ov' : 'R18 (ov)', String(s.ov), false, '') : '') +
      regRow('PC', hex4(s.pc), false, I.lang === 'c' ? 'eksempeladresse' : '') +
      regRow('SP', hex4(s.sp), false, '');
    main.querySelector('#sim-code').innerHTML = codePanel(sim.lines, s.line, sim.nextLine(), I.lang === 'asm' ? ';' : '//');
    main.querySelector('#sim-desc').innerHTML = descHtml(s);
    main.querySelector('#sim-regs').innerHTML = `<strong>Registre</strong><table class="sv-regtable sim-regs"><tbody>${rows}</tbody></table>`;
    const stage = s.ctx === 'entry' ? 2 : s.ctx === 'isr' ? (s.seq === 0 || (I.lang === 'asm' && s.seq === 1) ? 3 : 4) : null;
    const lastWasReti = s.ctx === 'main' && s.afterReti && s.served.length;
    const seq = [
      'Igangværende instruktion færdiggøres',
      'PC gemmes på stacken (4 cyklusser)',
      'Hop til interrupt-vektoren (3 cyklusser), I = 0',
      'ISR\'en kører',
      'RETI: PC hentes fra stacken, I = 1 (4 cyklusser)',
    ];
    const active = (i) => (stage === 2 && i <= 1) || (stage === 3 && i === 2) || (stage === 4 && i === 3) || (lastWasReti && i === 4);
    main.querySelector('#sim-seq').innerHTML = `<strong>Sekvensen (slide 403)</strong>
      <ol class="sim-seq">${seq.map((t, i) => `<li class="${active(i) ? 'on' : ''}">${esc(t)}</li>`).join('')}</ol>
      <p class="small">Betjent: ${s.served.length ? s.served.map((x) => `<span class="badge">${esc(x)}</span>`).join(' ') : '<span class="muted">ingen endnu</span>'}</p>`;
    const RAMEND = TRAIN.intsim.RAMEND;
    const used = s.stack.slice().reverse();
    const rowsSt = [];
    for (let a = RAMEND; a >= RAMEND - 4; a--) {
      const e = s.stack.find((x) => x.addr === a);
      rowsSt.push(`<div class="sf-row ${e ? 'used' : 'free'} ${s.sp === a ? 'is-sp' : ''}"><span class="sf-addr">${F.hex(a, 4)}</span><span class="sf-cell">${e ? F.hex(e.val, 2) : '<span class="muted">··</span>'}</span><span class="sf-tag">${e ? esc(e.tag) : ''}</span><span class="sf-sp">${s.sp === a ? '◀ SP' : ''}</span></div>`);
    }
    main.querySelector('#sim-stack').innerHTML = `<figure class="stack-fig"><figcaption>Stacken</figcaption><div class="sf-head"><span>Adresse</span><span>Byte</span><span>Lagt der af</span><span></span></div>${rowsSt.join('')}<div class="sf-foot">${s.sp == null ? 'SP ikke sat endnu' : `SP = ${F.hex(s.sp, 4)}`}${used.length ? '' : ' · tom'}</div></figure>
      <p class="small muted">Slides regner med 2 bytes returadresse.</p>`;
    backBtns(main, sim, false);
    const b = main.querySelector('#irq-btn');
    b.textContent = s.pin ? '👇 Tryk på knappen (PD0)' : '☝ Slip knappen';
    b.classList.toggle('primary', s.inLoop && s.pin === 1);
    main.querySelector('#sim-pos').textContent = s.inLoop ? '' : 'Kør opsætningen først';
  }

  SV.EXTRA.pwm = { page: pwmPage, go: pwmGo, stop: pwmStop };
  SV.EXTRA.uart = { page: uartPage, go: uartGo };
  SV.EXTRA.interrupt = { page: irqPage, go: irqGo };
  SV.EXAMPLES.pwm = PWM_EX;
  SV.EXAMPLES.uart = UART_EX;
  SV.EXAMPLES.interrupt = INT_EX;
  SV.state.pwm = pwm;
  SV.state.uart = uart;
  SV.state.interrupt = irq;
})(this);
