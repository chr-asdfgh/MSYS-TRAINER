// "Simulering": overview + Timer Normal mode, Timer CTC mode and ADC simulators.
// (The Stack simulator lives in views/stack.js and is listed here too.)
(function (g) {
  'use strict';
  const APP = g.APP;
  const TRAIN = g.TRAIN;
  const F = g.MSYS.format;
  const { md } = APP;
  const esc = md.escapeHtml;
  const step = (s) => (APP.math ? APP.math.step(s) : esc(s));

  const PAGES = [
    { slug: 'stak', title: 'Stack', desc: 'PUSH, POP, CALL, RET og interrupts i assembly: se SP og stacken i RAM ændre sig.' },
    { slug: 'normal', title: 'Timer: Normal mode', desc: 'Delay-metoden i 5 trin (L13): TCNT tæller op til overflow, TOV sættes og nulstilles.' },
    { slug: 'ctc', title: 'Timer: CTC mode', desc: 'CTC med toggle og compare-interrupt (L14): match, ISR og firkantsignal på OC-benet.' },
    { slug: 'adc', title: 'ADC', desc: 'Manuel start (L19): successiv approksimation bit for bit, ADC-clock og konverteringstid.' },
  ];

  const PRESC = { 0: [1, 8, 64, 256, 1024], 1: [1, 8, 64, 256, 1024], 2: [1, 8, 32, 64, 128, 256, 1024], 3: [1, 8, 64, 256, 1024] };
  const FCPU = [16e6, 8e6, 3.6864e6];
  const bitsOf = (n) => (n === 0 || n === 2 ? 8 : 16);
  const bin8 = (v) => F.binGroup(v & 0xff, 8);

  const EXAMPLES = {
    normal: [
      { id: 'n1ms', title: '1 ms på Timer 0 (L13)', text: 'L13 §7: 1 ms ved 16 MHz, prescaler 64. 250 trin à 4 µs, så TCNT0 = 256 − 250 = 6.', cfg: { timer: 0, fcpu: 16e6, N: 64, tcnt: 6 } },
      { id: 'n3s', title: '3 s på Timer 1 (slides)', text: 'Slide-eksemplet T1Delay: 16 MHz / 1024 = 15625 trin pr. sekund. 3 s = 46875 trin, så TCNT1 = 65536 − 46875 = 18661.', cfg: { timer: 1, fcpu: 16e6, N: 1024, tcnt: 18661 } },
      { id: 'n10k', title: '10 000 overflows/s (slide 33)', text: '16 MHz / 8 = 2 MHz. 2 MHz / 200 = 10 kHz, så 200 trin: TCNT0 = 256 − 200 = 56.', cfg: { timer: 0, fcpu: 16e6, N: 8, tcnt: 56 } },
      { id: 'nmax', title: 'Længste delay, Timer 0', text: 'TCNT0 = 0 og prescaler 1024: 256 trin à 64 µs = 16,384 ms. Længere kan Timer 0 ikke vente med én overflow.', cfg: { timer: 0, fcpu: 16e6, N: 1024, tcnt: 0 } },
      { id: 'nbug', title: 'Fejl: flaget glemt', text: 'Samme 1 ms-delay, men TOV0 nulstilles ikke. Se hvad der sker med delay nr. 2.', cfg: { timer: 0, fcpu: 16e6, N: 64, tcnt: 6, clearFlag: false } },
    ],
    ctc: [
      { id: 'c1k', title: '1 kHz på OC0A (L14)', text: 'L14: OCR0A = 16 MHz / (2 · 64 · 1000) − 1 = 124. 125 trin pr. match, 2 matches pr. periode på benet.', cfg: { timer: 0, fcpu: 16e6, N: 64, ocr: 124 } },
      { id: 'ctick', title: '1 ms ISR-tick', text: 'OCR0A = 249 og prescaler 64: 250 trin à 4 µs = 1 ms mellem interrupts (1000 Hz). Benet toggler med 500 Hz.', cfg: { timer: 0, fcpu: 16e6, N: 64, ocr: 249 } },
      { id: 'c440', title: '440 Hz på buzzeren (OC1A)', text: 'Timer 1, prescaler 8: 16 MHz / (2 · 8 · 440) = 2272,7 trin, så OCR1A = 2272. OC1A = PB5 er buzzeren på shieldet.', cfg: { timer: 1, fcpu: 16e6, N: 8, ocr: 2272 } },
      { id: 'cq', title: '9 Hz ved 3,6864 MHz (quiz)', text: 'Quizzen fra L14: prescaler 1024, OCR0A = 199. 200 trin pr. match, og benet har det halve: 9 Hz.', cfg: { timer: 0, fcpu: 3.6864e6, N: 1024, ocr: 199 } },
      { id: 'cbug', title: 'Fejl: DDR glemt', text: 'Samme 1 kHz, men PB7 er ikke sat som udgang. Timeren matcher og ISR\'en kører, men benet er stille.', cfg: { timer: 0, fcpu: 16e6, N: 64, ocr: 124, ddr: false } },
    ],
    adc: [
      { id: 'a25', title: '2,5 V af 5 V', text: 'Halv skala: 2,5 · 1023 / 5 = 511,5 → 512 (formlen fra L19). Prescaler 128 giver 125 kHz.', cfg: { vin: 2.5, ref: 'avcc', fcpu: 16e6, adps: 7, adlar: false } },
      { id: 'a4', title: '4 V, ADLAR = 1', text: '4 · 1023 / 5 = 818,4 → 818. Med ADLAR = 1 er x = ADCH de 8 øverste bit: 818 / 4 = 204.', cfg: { vin: 4, ref: 'avcc', fcpu: 16e6, adps: 7, adlar: true } },
      { id: 'a11', title: 'Intern 1,1 V reference', text: 'Mindre V_ref = mere opløsning: 0,5 V fylder nu næsten halvdelen af skalaen (0,5 · 1023 / 1,1 = 465).', cfg: { vin: 0.5, ref: '1v1', fcpu: 16e6, adps: 7, adlar: false } },
      { id: 'abug', title: 'Fejl: ADC-clock for høj', text: 'Prescaler 64 ved 16 MHz giver 250 kHz: over 200 kHz, så nøjagtigheden falder. Konverteringen er hurtigere (52 µs).', cfg: { vin: 3.1, ref: 'avcc', fcpu: 16e6, adps: 6, adlar: false } },
    ],
  };

  const state = {
    normal: { exId: 'n1ms', cfg: null, sim: null, playing: null },
    ctc: { exId: 'c1k', cfg: null, sim: null, playing: null },
    adc: { exId: 'a25', cfg: null, sim: null },
  };

  // Used by the training drills ("Se det i simulatoren").
  function preset(sim) {
    const st = state[sim.mode];
    st.exId = null;
    st.cfg = sim.mode === 'normal' ? { timer: sim.timer, fcpu: sim.fcpu, N: sim.N, tcnt: sim.tcnt } : { timer: sim.timer, fcpu: sim.fcpu, N: sim.N, ocr: sim.ocr };
    st.sim = null;
  }

  // ---------- overview ----------
  function index(main) {
    main.innerHTML = `
      <h1>Simulering</h1>
      <p class="lead">Gå koden igennem trin for trin, og se registrene ændre sig. Brug pilene ← → på tastaturet til at gå frem og tilbage.</p>
      <div class="grid">${PAGES.map((p) => `<a class="card" href="#/simulering/${p.slug}"><h3>${esc(p.title)}</h3><span class="small muted">${esc(p.desc)}</span></a>`).join('')}</div>`;
  }

  function page(main, slug) {
    stopPlay();
    if (slug === 'stak') return APP.stackView.page(main);
    if (slug === 'normal' || slug === 'ctc') return timerPage(main, slug);
    if (slug === 'adc') return adcPage(main);
    if (EXTRA[slug]) return EXTRA[slug].page(main);
    return index(main);
  }

  function header(title, lead) {
    return `<div class="badges"><a href="#/simulering" class="small">← Simulering</a><span class="badge">${esc(title)}</span></div>
      <h1>${esc(title)}</h1><p class="lead">${lead}</p>`;
  }

  function exampleButtons(list, cur) {
    return `<div class="actions" style="margin-top:0" role="group" aria-label="Eksempler">${list.map((e) => `<button class="btn small ${e.id === cur ? 'primary' : ''}" data-ex="${e.id}">${esc(e.title)}</button>`).join('')}</div>`;
  }

  function codePanel(lines, cur, nxt, cmt) {
    cmt = cmt || '//';
    // assembly with labels: a 10-character label column
    const hasLabels = lines.some((l) => l.label);
    const ind = (k) => (hasLabels && k > 0 ? ' '.repeat(10) + '    '.repeat(k - 1) : '    '.repeat(k));
    return `<table class="sv-table"><tbody>${lines
      .map((l, i) => {
        const txt = l.label ? `${(l.label + ':').padEnd(10)}${l.code}` : l.code ? ind(l.indent) + l.code : '';
        return `<tr class="${i === cur ? 'done-now' : ''} ${i === nxt ? 'next-up' : ''} ${l.forgotten ? 'sim-noexec' : ''}"><td class="sv-instr"><code>${esc(txt)}</code>${l.comment ? ` <span class="sim-cmt">${cmt} ${esc(l.comment)}</span>` : ''}</td><td class="sv-mark">${i === cur ? '✓' : i === nxt ? '▶' : ''}</td></tr>`;
      })
      .join('')}</tbody></table>`;
  }

  // ---------- "Afspil" for the step-by-step simulators (Stack, ADC, UART, Interrupt) ----------
  // The button presses "Næste" by itself at the chosen speed. Normal, CTC and PWM have their own
  // play button that counts time instead.
  const SPEEDS = [
    [1500, 'Langsom'],
    [800, 'Normal'],
    [350, 'Hurtig'],
  ];
  const speed = () => {
    const v = Number(APP.store.get('simSpeed'));
    return SPEEDS.some(([ms]) => ms === v) ? v : 800;
  };
  let auto = null; // { timer, btn }
  function autoBtn() {
    const cur = speed();
    return `<span class="sim-sep"></span><button class="btn" data-autoplay title="Kør programmet af sig selv, ét trin ad gangen">▶ Afspil</button><select class="sim-speed" data-autospeed aria-label="Hastighed">${SPEEDS.map(([ms, t]) => `<option value="${ms}" ${ms === cur ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  }
  function stopAuto() {
    if (!auto) return;
    clearInterval(auto.timer);
    if (document.contains(auto.btn)) {
      auto.btn.textContent = '▶ Afspil';
      auto.btn.classList.remove('primary');
    }
    auto = null;
  }
  function autoTick() {
    const nx = auto && document.contains(auto.btn) && auto.btn.closest('#main').querySelector('[data-go="next"]');
    if (!nx || nx.disabled) return stopAuto();
    nx.click();
    const after = auto.btn.closest('#main') && auto.btn.closest('#main').querySelector('[data-go="next"]');
    if (!after || after.disabled) stopAuto();
  }
  function startAuto(btn) {
    stopAuto();
    const m = btn.closest('#main');
    const nx = m.querySelector('[data-go="next"]');
    // at the end: start over
    if (nx.disabled) m.querySelector('[data-go="first"]').click();
    auto = { btn, timer: setInterval(autoTick, speed()) };
    btn.textContent = '⏸ Pause';
    btn.classList.add('primary');
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('click', (e) => {
      const t = e.target && e.target.closest ? e.target : null;
      if (!t) return;
      const b = t.closest('[data-autoplay]');
      if (b) return auto && auto.btn === b ? stopAuto() : startAuto(b);
      // the user takes over: stop playing
      if (auto && e.isTrusted && t.closest('[data-go], [data-ex], [data-lang], #sim-apply, #sv-apply')) stopAuto();
    });
    document.addEventListener('change', (e) => {
      if (!e.target.matches || !e.target.matches('[data-autospeed]')) return;
      APP.store.set('simSpeed', Number(e.target.value));
      if (auto) {
        clearInterval(auto.timer);
        auto.timer = setInterval(autoTick, speed());
      }
    });
    document.addEventListener('keydown', (e) => {
      if (auto && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) stopAuto();
    }, true);
  }

  // ---------- timer pages ----------
  const EXTRA = {}; // more simulators (views/sim2.js): slug → { page(main), go(main, where), stop() }
  function stopPlay() {
    stopAuto();
    Object.values(EXTRA).forEach((x) => x.stop && x.stop());
    for (const k of ['normal', 'ctc']) {
      if (state[k].playing) clearInterval(state[k].playing);
      state[k].playing = null;
    }
  }

  function timerPage(main, mode) {
    const st = state[mode];
    const list = EXAMPLES[mode];
    if (!st.cfg) st.cfg = Object.assign({}, list.find((e) => e.id === st.exId).cfg);
    if (!st.sim) st.sim = TRAIN.timersim.createTimerSim(Object.assign({ mode }, st.cfg));
    const ex = list.find((e) => e.id === st.exId);
    const c = st.cfg;
    const n = c.timer;
    const title = mode === 'normal' ? 'Timer: Normal mode' : 'Timer: CTC mode';
    const lead =
      mode === 'normal'
        ? 'Delay-metoden fra L13: forindlæs TCNT, start clocken, vent på overflow-flaget, stop og nulstil flaget. Koden køres to gange, så du kan se, hvorfor flaget skal nulstilles.'
        : 'CTC fra L14: timeren tæller 0 … OCR og starter forfra ved hvert match. Ved match kaldes ISR\'en, og OC-benet toggler.';
    main.innerHTML = `
      ${header(title, lead)}
      ${exampleButtons(list, st.exId)}
      <div class="callout info" id="sim-intro">${md.renderInline(ex ? ex.text : 'Værdierne fra din træningsopgave. Tryk Næste og følg TCNT.')}</div>
      <details class="panel sim-settings"><summary><strong>Egne værdier</strong></summary>
        <div class="sim-form">
          <label>Timer <select data-set="timer">${[0, 1, 2, 3].map((t) => `<option value="${t}" ${t === n ? 'selected' : ''}>Timer ${t} (${bitsOf(t)} bit)</option>`).join('')}</select></label>
          <label>f_cpu <select data-set="fcpu">${FCPU.map((f) => `<option value="${f}" ${f === c.fcpu ? 'selected' : ''}>${F.si(f, 'Hz')}</option>`).join('')}</select></label>
          <label>Prescaler N <select data-set="N">${PRESC[n].map((p) => `<option value="${p}" ${p === c.N ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
          ${mode === 'normal'
            ? `<label>TCNT${n} (startværdi) <input data-set="tcnt" type="number" min="0" max="${bitsOf(n) === 8 ? 255 : 65535}" value="${c.tcnt}"></label>
               <label class="sim-check"><input type="checkbox" data-set="clearFlag" ${c.clearFlag === false ? 'checked' : ''}> Glem at nulstille flaget</label>`
            : `<label>OCR${n}A <input data-set="ocr" type="number" min="1" max="${bitsOf(n) === 8 ? 255 : 65535}" value="${c.ocr}"></label>
               <label class="sim-check"><input type="checkbox" data-set="ddr" ${c.ddr === false ? 'checked' : ''}> Glem DDR på OC-benet</label>`}
          <button class="btn primary" id="sim-apply">Kør med disse værdier</button>
          <span class="small bad-text" id="sim-err"></span>
        </div>
      </details>
      <div class="actions sv-controls">
        <button class="btn" data-go="first" title="Til start (Home)">⏮ Start</button>
        <button class="btn" data-go="prev" title="Et trin tilbage (←)">◀ Tilbage</button>
        <button class="btn primary" data-go="next" title="Næste linje, eller hop til næste ${mode === 'normal' ? 'overflow' : 'match'} (→)">Næste ▶</button>
        <span class="sim-sep"></span>
        <button class="btn" data-tick="1">+1 trin</button>
        <button class="btn" data-tick="10">+10 trin</button>
        <button class="btn" data-play>▶ Afspil</button>
        <span class="muted small" id="sim-pos"></span>
      </div>
      <div class="panel sv-desc" id="sim-desc" aria-live="polite"></div>
      <div class="sim-grid">
        <div class="panel"><strong>Program (C)</strong><div id="sim-code"></div></div>
        <div class="panel" id="sim-regs"></div>
      </div>
      <div class="panel" id="sim-calc"></div>
      <div class="panel" id="sim-graph"></div>`;

    main.querySelectorAll('[data-ex]').forEach((b) =>
      b.addEventListener('click', () => {
        st.exId = b.dataset.ex;
        st.cfg = Object.assign({}, list.find((e) => e.id === st.exId).cfg);
        st.sim = null;
        stopPlay();
        timerPage(main, mode);
      })
    );
    main.querySelector('[data-set="timer"]').addEventListener('change', (e) => {
      const t = Number(e.target.value);
      const sel = main.querySelector('[data-set="N"]');
      const keep = Number(sel.value);
      sel.innerHTML = PRESC[t].map((p) => `<option value="${p}" ${p === keep ? 'selected' : ''}>${p}</option>`).join('');
      const inp = main.querySelector(mode === 'normal' ? '[data-set="tcnt"]' : '[data-set="ocr"]');
      inp.max = bitsOf(t) === 8 ? 255 : 65535;
    });
    main.querySelector('#sim-apply').addEventListener('click', () => {
      const v = (k) => main.querySelector(`[data-set="${k}"]`);
      const t = Number(v('timer').value);
      const max = bitsOf(t) === 8 ? 255 : 65535;
      const cfg = { timer: t, fcpu: Number(v('fcpu').value), N: Number(v('N').value) };
      const key = mode === 'normal' ? 'tcnt' : 'ocr';
      const val = Number(v(key).value);
      const min = mode === 'normal' ? 0 : 1;
      if (!Number.isInteger(val) || val < min || val > max) {
        main.querySelector('#sim-err').textContent = `${key === 'tcnt' ? `TCNT${t}` : `OCR${t}A`} skal være et helt tal fra ${min} til ${max}.`;
        return;
      }
      cfg[key] = val;
      if (mode === 'normal' && v('clearFlag').checked) cfg.clearFlag = false;
      if (mode === 'ctc' && v('ddr').checked) cfg.ddr = false;
      st.exId = null;
      st.cfg = cfg;
      st.sim = null;
      stopPlay();
      timerPage(main, mode);
    });
    main.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => timerGo(main, mode, b.dataset.go)));
    main.querySelectorAll('[data-tick]').forEach((b) =>
      b.addEventListener('click', () => {
        st.sim.tick(Number(b.dataset.tick));
        drawTimer(main, mode);
      })
    );
    main.querySelector('[data-play]').addEventListener('click', () => togglePlay(main, mode));
    bindKeys();
    drawTimer(main, mode);
  }

  function timerGo(main, mode, where) {
    const st = state[mode];
    if (where === 'first') {
      st.sim = TRAIN.timersim.createTimerSim(Object.assign({ mode }, st.cfg));
      stopPlay();
    } else if (where === 'prev') st.sim.back();
    else st.sim.next();
    drawTimer(main, mode);
  }

  // Play: count in small jumps so one delay / one match takes about 2 seconds.
  function togglePlay(main, mode) {
    const st = state[mode];
    if (st.playing) {
      stopPlay();
      drawTimer(main, mode);
      return;
    }
    const per = Math.max(1, Math.round(st.sim.info.steps / 40));
    st.playing = setInterval(() => {
      if (!document.getElementById('sim-graph')) return stopPlay();
      if (st.sim.canTick()) st.sim.tick(per);
      else if (!st.sim.snap().done) st.sim.next();
      else stopPlay();
      drawTimer(main, mode);
    }, 50);
    drawTimer(main, mode);
  }

  function bindKeys() {
    if (g.__simKeys) return;
    g.__simKeys = true;
    g.addEventListener('keydown', (e) => {
      const m = document.getElementById('main');
      if (!m || !m.querySelector('#sim-desc') || /INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '')) return;
      const map = { ArrowRight: 'next', ArrowLeft: 'prev', Home: 'first' };
      if (!map[e.key]) return;
      e.preventDefault();
      const mode = m.dataset.sim;
      if (mode === 'adc') adcGo(m, map[e.key]);
      else if (EXTRA[mode]) EXTRA[mode].go(m, map[e.key]);
      else if (mode) timerGo(m, mode, map[e.key]);
    });
  }

  function regRow(name, value, changed, note) {
    return `<tr class="${changed ? 'just-written' : ''}"><th>${esc(name)}</th><td>${value}</td><td class="small muted">${note ? esc(note) : ''}</td></tr>`;
  }

  function drawTimer(main, mode) {
    main.dataset.sim = mode;
    const st = state[mode];
    const sim = st.sim;
    const s = sim.snap();
    const hist = sim.history();
    const prev = hist.length > 1 ? hist[hist.length - 2] : null;
    const I = sim.info;
    const n = I.timer;
    const ch = (k) => prev && JSON.stringify(prev.regs[k]) !== JSON.stringify(s.regs[k]);
    const t = (k) => F.si(k * I.tick, 's');

    main.querySelector('#sim-code').innerHTML = codePanel(sim.lines, s.line, sim.nextLine());
    main.querySelector('#sim-desc').innerHTML = `<div class="sv-step ${s.warn ? 'warn' : ''}">${md.renderInline(s.desc)}</div>`;
    const csOf = (b) => (b & 7).toString(2).padStart(3, '0');
    let rows =
      regRow(`TCCR${n}A`, `<code>${bin8(s.regs.tccrA)}</code>`, ch('tccrA'), mode === 'normal' ? 'WGM = 0: Normal' : 'COM = 01: toggle') +
      regRow(`TCCR${n}B`, `<code>${bin8(s.regs.tccrB)}</code>`, ch('tccrB'), s.regs.tccrB & 7 ? `CS = ${csOf(s.regs.tccrB)}: /${I.N}` : 'CS = 000: stoppet') +
      regRow(`TCNT${n}`, `<strong>${s.regs.tcnt}</strong>`, ch('tcnt'), I.bits === 8 ? F.hex(s.regs.tcnt, 2) : F.hex(s.regs.tcnt, 4));
    if (mode === 'ctc') rows += regRow(`OCR${n}A`, String(s.regs.ocr), ch('ocr'), 'TOP');
    rows += regRow(`TIFR${n}`, mode === 'normal' ? `TOV${n} = <span class="sim-flag ${s.regs.tov ? 'on' : ''}">${s.regs.tov}</span>` : `OCF${n}A = <span class="sim-flag ${s.event === 'match' ? 'on' : ''}">${s.event === 'match' ? '1 → 0' : '0'}</span>`, mode === 'normal' ? ch('tov') : s.event === 'match', mode === 'normal' ? 'overflow-flag' : 'ISR nulstiller det');
    if (mode === 'ctc') {
      rows += regRow(`TIMSK${n}`, `OCIE${n}A = ${s.regs.timsk}`, ch('timsk'), 'lokal enable');
      rows += regRow('SREG', `I = ${s.regs.I}`, ch('I'), 'global enable');
      rows += regRow(`Ben ${I.pin.replace(/^OC\dA \((.+)\)$/, '$1')}`, `<span class="sim-flag ${s.pin ? 'on' : ''}">${s.pin ? 'høj' : 'lav'}</span>`, prev && prev.pin !== s.pin, s.regs.ddr ? 'udgang' : 'input (DDR = 0)');
    }
    main.querySelector('#sim-regs').innerHTML = `<strong>Registre</strong><table class="sv-regtable sim-regs"><tbody>${rows}</tbody></table>`;

    // the "antal trin først" calculation
    let calc;
    if (mode === 'normal') {
      const pct = Math.min(100, (s.count / I.steps) * 100);
      calc = [
        `Ét trin: N / f_cpu = ${I.N} / ${F.si(I.fcpu, 'Hz')} = ${t(1)}`,
        `Antal trin: ${I.top1} − TCNT${n} = ${I.top1} − ${I.tcnt} = ${I.steps}`,
        `Delay: antal trin · ét trin = ${I.steps} · ${t(1)} = ${t(I.steps)}`,
      ];
      main.querySelector('#sim-calc').innerHTML = `<strong>Regnestykket</strong><ol class="steps">${calc.map((x) => `<li>${step(x)}</li>`).join('')}</ol>
        <div class="sim-progress"><div style="width:${pct}%"></div></div>
        <p class="small">Delay ${s.round || 1}: talt <strong>${s.count}</strong> af ${I.steps} trin = <strong>${t(s.count)}</strong></p>
        ${s.delays.length ? `<p class="small muted">${s.delays.map((d, i) => `Delay ${i + 1}: ${d.steps} trin = ${t(d.steps)}`).join(' · ')}</p>` : ''}`;
    } else {
      calc = [
        `Antal trin pr. match: OCR${n}A + 1 = ${I.ocr} + 1 = ${I.steps}`,
        `Matches pr. sekund: f_cpu / (N · antal trin) = ${F.si(I.fcpu, 'Hz')} / (${I.N} · ${I.steps}) = ${F.si(I.fMatch, 'Hz')}`,
        `Ben med toggle: f_match / 2 = ${F.si(I.fPin, 'Hz')}`,
      ];
      main.querySelector('#sim-calc').innerHTML = `<strong>Regnestykket</strong><ol class="steps">${calc.map((x) => `<li>${step(x)}</li>`).join('')}</ol>
        <p class="small">Matches: <strong>${s.matches}</strong> · ISR kaldt: <strong>${s.isr}</strong> · hele perioder på benet: <strong>${Math.floor(s.pinEdges.length / 2)}</strong></p>
        <p class="small muted">Tid: ${t(s.ticks)}. Én periode på benet = 2 matches = ${2 * I.steps} trin = ${t(2 * I.steps)}.</p>`;
    }
    main.querySelector('#sim-graph').innerHTML = timerGraph(s, I, mode);

    const canBack = sim.canBack();
    main.querySelector('[data-go="prev"]').disabled = !canBack;
    main.querySelector('[data-go="first"]').disabled = !canBack;
    main.querySelector('[data-go="next"]').disabled = s.done;
    main.querySelectorAll('[data-tick]').forEach((b) => (b.disabled = !sim.canTick()));
    const play = main.querySelector('[data-play]');
    play.textContent = st.playing ? '⏸ Pause' : '▶ Afspil';
    play.disabled = s.done && !st.playing;
    main.querySelector('#sim-pos').textContent = s.done ? 'Programmet er færdigt' : sim.canTick() ? 'CPU\'en venter, timeren tæller' : '';
  }

  // TCNT over time (in steps), with overflow / match markers and the OC pin for CTC.
  function timerGraph(s, I, mode) {
    const W = 760;
    const H = mode === 'ctc' ? 266 : 190;
    const L = 58;
    const T = 14;
    const PH = 120; // plot height
    const top = mode === 'normal' ? I.top1 : I.ocr + 1;
    const span = mode === 'normal' ? Math.max(2 * I.steps, s.ticks) * 1.04 || 1 : Math.max(4 * I.steps, s.ticks) * 1.04;
    const x0 = mode === 'ctc' && s.ticks > 4 * I.steps ? s.ticks - 4 * I.steps : 0;
    const spanW = mode === 'ctc' && s.ticks > 4 * I.steps ? 4 * I.steps * 1.04 : span;
    const X = (tk) => L + ((tk - x0) / spanW) * (W - L - 12);
    const Y = (v) => T + PH - (v / top) * PH;
    const pts = s.points.filter((p) => p[0] >= x0);
    let path = '';
    pts.forEach((p, i) => (path += `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)} `));
    const tl = (tk) => F.si(tk * I.tick, 's');
    const evMarks = [];
    for (let i = 1; i < pts.length; i++) {
      if (pts[i][0] === pts[i - 1][0] && pts[i - 1][1] === top && pts[i][1] === 0) {
        evMarks.push(`<line x1="${X(pts[i][0])}" y1="${T}" x2="${X(pts[i][0])}" y2="${T + PH}" class="sim-ev"/><text x="${X(pts[i][0]) + 3}" y="${T + 10}" class="sim-evt">${mode === 'normal' ? `TOV${I.timer} = 1` : 'match'}</text>`);
      }
    }
    const topLabel = mode === 'normal' ? `MAX = ${I.top1 - 1}` : `OCR${I.timer}A = ${I.ocr}`;
    let pin = '';
    if (mode === 'ctc') {
      const py = T + PH + 64;
      const hi = py - 26;
      let lvl = 0;
      let d = `M${X(x0)},${py}`;
      const edges = s.pinEdges.slice();
      let level = 0;
      for (const e of edges) {
        level ^= 1;
        if (e < x0) lvl = level;
      }
      d = `M${X(x0)},${lvl ? hi : py}`;
      level = lvl;
      for (const e of edges.filter((e) => e >= x0)) {
        d += ` L${X(e)},${level ? hi : py}`;
        level ^= 1;
        d += ` L${X(e)},${level ? hi : py}`;
      }
      d += ` L${X(s.ticks)},${level ? hi : py}`;
      pin = `<text x="4" y="${py - 8}" class="sim-ax">${esc(I.pin.split(' ')[0])}</text><path d="${d}" class="sim-pin ${s.regs.ddr ? '' : 'dead'}"/>${s.regs.ddr ? '' : `<text x="${L + 6}" y="${py - 8}" class="sim-evt">ingen signal: DDR = 0</text>`}`;
    }
    const now = s.points.length ? `<circle cx="${X(s.ticks)}" cy="${Y(s.regs.tcnt)}" r="4.5" class="sim-now"/>` : '';
    return `<strong>TCNT${I.timer} over tid</strong>
      <svg class="sim-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Graf over TCNT">
        <line x1="${L}" y1="${T + PH}" x2="${W - 8}" y2="${T + PH}" class="sim-axis"/>
        <line x1="${L}" y1="${T}" x2="${L}" y2="${T + PH}" class="sim-axis"/>
        <line x1="${L}" y1="${Y(top)}" x2="${W - 8}" y2="${Y(top)}" class="sim-top"/>
        <text x="${L - 4}" y="${Y(top) + 4}" text-anchor="end" class="sim-ax">${esc(topLabel.split(' = ')[1])}</text>
        <text x="${L - 4}" y="${T + PH + 4}" text-anchor="end" class="sim-ax">0</text>
        <text x="${L + 4}" y="${Y(top) - 3}" class="sim-ax">${esc(topLabel)}</text>
        ${evMarks.join('')}
        <path d="${path}" class="sim-line"/>
        ${now}
        <text x="${L}" y="${T + PH + 16}" class="sim-ax">${esc(tl(x0))}</text>
        <text x="${W - 8}" y="${T + PH + 16}" text-anchor="end" class="sim-ax">${esc(tl(x0 + spanW))} (tid)</text>
        ${pin}
      </svg>
      <p class="small muted">Vi ser bort fra den tid, selve C-linjerne tager: kun timeren tæller tid.${mode === 'ctc' ? ' Grafen viser de sidste 4 matches.' : ''}</p>`;
  }

  // ---------- ADC page ----------
  function adcPage(main) {
    const st = state.adc;
    const list = EXAMPLES.adc;
    if (!st.cfg) st.cfg = Object.assign({}, list.find((e) => e.id === st.exId).cfg);
    if (!st.sim) st.sim = TRAIN.adcsim.createAdcSim(st.cfg);
    const ex = list.find((e) => e.id === st.exId);
    const c = st.cfg;
    const AD = TRAIN.adcsim.ADPS;
    main.innerHTML = `
      ${header('ADC', 'Manuel start fra L19: ADMUX, ADCSRA, start med ADSC og vent til ADSC = 0. Se successiv approksimation finde tallet bit for bit, og hvor mange ADC-clocks det tager.')}
      ${exampleButtons(list, st.exId)}
      <div class="callout info">${md.renderInline(ex ? ex.text : '')}</div>
      <details class="panel sim-settings"><summary><strong>Egne værdier</strong></summary>
        <div class="sim-form">
          <label>V_in (V) <input data-set="vin" type="number" min="0" max="6" step="0.01" value="${c.vin}"></label>
          <label>V_ref <select data-set="ref">${Object.entries(TRAIN.adcsim.REFS).filter(([k]) => k !== 'aref').map(([k, r]) => `<option value="${k}" ${k === c.ref ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
          <label>f_cpu <select data-set="fcpu">${FCPU.map((f) => `<option value="${f}" ${f === c.fcpu ? 'selected' : ''}>${F.si(f, 'Hz')}</option>`).join('')}</select></label>
          <label>ADC-prescaler <select data-set="adps">${AD.map((p, i) => (i === 0 ? '' : `<option value="${i}" ${i === c.adps ? 'selected' : ''}>${p} (ADPS = ${i.toString(2).padStart(3, '0')})</option>`)).join('')}</select></label>
          <label class="sim-check"><input type="checkbox" data-set="adlar" ${c.adlar ? 'checked' : ''}> ADLAR = 1 (venstrejusteret)</label>
          <button class="btn primary" id="sim-apply">Kør med disse værdier</button>
          <span class="small bad-text" id="sim-err"></span>
        </div>
      </details>
      <div class="actions sv-controls">
        <button class="btn" data-go="first" title="Til start (Home)">⏮ Start</button>
        <button class="btn" data-go="prev" title="Et trin tilbage (←)">◀ Tilbage</button>
        <button class="btn primary" data-go="next" title="Næste trin (→)">Næste ▶</button>
        <button class="btn" data-go="last" title="Kør til slut">Slut ⏭</button>
        ${autoBtn()}
      </div>
      <div class="panel sv-desc" id="sim-desc" aria-live="polite"></div>
      <div class="sim-grid">
        <div class="panel"><strong>Program (C)</strong><div id="sim-code"></div></div>
        <div class="panel" id="sim-regs"></div>
      </div>
      <div class="panel" id="sim-calc"></div>
      <div class="panel" id="sim-sar"></div>`;
    main.querySelectorAll('[data-ex]').forEach((b) =>
      b.addEventListener('click', () => {
        st.exId = b.dataset.ex;
        st.cfg = Object.assign({}, list.find((e) => e.id === st.exId).cfg);
        st.sim = null;
        adcPage(main);
      })
    );
    main.querySelector('#sim-apply').addEventListener('click', () => {
      const v = (k) => main.querySelector(`[data-set="${k}"]`);
      const vin = Number(String(v('vin').value).replace(',', '.'));
      if (!Number.isFinite(vin) || vin < 0 || vin > 6) {
        main.querySelector('#sim-err').textContent = 'V_in skal være mellem 0 og 6 V.';
        return;
      }
      st.exId = null;
      st.cfg = { vin, ref: v('ref').value, fcpu: Number(v('fcpu').value), adps: Number(v('adps').value), adlar: v('adlar').checked };
      st.sim = null;
      adcPage(main);
    });
    main.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => adcGo(main, b.dataset.go)));
    bindKeys();
    drawAdc(main);
  }

  function adcGo(main, where) {
    const st = state.adc;
    if (where === 'first') st.sim = TRAIN.adcsim.createAdcSim(st.cfg);
    else if (where === 'prev') st.sim.back();
    else if (where === 'last') for (let i = 0; i < 100 && !st.sim.snap().done; i++) st.sim.next();
    else st.sim.next();
    drawAdc(main);
  }

  function drawAdc(main) {
    main.dataset.sim = 'adc';
    const sim = state.adc.sim;
    const s = sim.snap();
    const I = sim.info;
    main.querySelector('#sim-code').innerHTML = codePanel(sim.lines, s.line, sim.nextLine());
    main.querySelector('#sim-desc').innerHTML = `<div class="sv-step ${s.warn ? 'warn' : ''}">${esc(s.desc)}</div>`;
    const bitCells = (v, names, lit) => `<span class="sim-bits">${names.map((nm, i) => `<span class="sim-bit ${(v >> (7 - i)) & 1 ? 'one' : ''} ${lit && lit.includes(7 - i) ? 'lit' : ''}" title="${esc(nm)}"><b>${(v >> (7 - i)) & 1}</b><i>${esc(nm)}</i></span>`).join('')}</span>`;
    const resBits = I.adlar ? [7, 6, 5, 4, 3, 2, 1, 0] : [1, 0];
    const lowBits = I.adlar ? [7, 6] : [7, 6, 5, 4, 3, 2, 1, 0];
    const done = s.conversions.length > 0;
    main.querySelector('#sim-regs').innerHTML = `<strong>Registre</strong>
      <div class="sim-reg"><span>ADMUX</span>${bitCells(s.regs.admux, ['REFS1', 'REFS0', 'ADLAR', 'MUX4', 'MUX3', 'MUX2', 'MUX1', 'MUX0'])}</div>
      <div class="sim-reg"><span>ADCSRA</span>${bitCells(s.regs.adcsra, ['ADEN', 'ADSC', 'ADATE', 'ADIF', 'ADIE', 'ADPS2', 'ADPS1', 'ADPS0'], s.regs.adsc ? [6] : s.regs.adif ? [4] : [])}</div>
      <div class="sim-reg"><span>ADCH</span>${bitCells(s.regs.adch, I.adlar ? ['9', '8', '7', '6', '5', '4', '3', '2'] : ['–', '–', '–', '–', '–', '–', '9', '8'], done ? resBits : [])}</div>
      <div class="sim-reg"><span>ADCL</span>${bitCells(s.regs.adcl, I.adlar ? ['1', '0', '–', '–', '–', '–', '–', '–'] : ['7', '6', '5', '4', '3', '2', '1', '0'], done ? lowBits : [])}</div>
      <p class="small">x = <strong>${s.x == null ? '–' : s.x}</strong>${I.adlar ? ' (ADCH, 8 bit)' : ' (ADCW, 10 bit)'}</p>`;
    const calc = [
      `ADC-værdi: V_in · 1023 / V_ref = ${F.num(I.vin)} V · 1023 / ${F.num(I.vref)} V = ${F.num(I.exact)}`,
      `Afrundet: ADC = ${I.result}`,
      `ADC-clock: f_cpu / prescaler = ${F.si(I.fcpu, 'Hz')} / ${I.ps} = ${F.si(I.fAdc, 'Hz')}`,
      `Konvertering: 13 / f_ADC = ${F.si(13 / I.fAdc, 's')}  (første: 25 / f_ADC = ${F.si(25 / I.fAdc, 's')})`,
    ];
    const conv = s.conv && !s.done && (s.waiting || s.phase) ? `<p class="small">Konvertering ${s.conv}: ADC-clock <strong>${F.num(s.clocks)}</strong> af ${s.conv === 1 ? 25 : 13} = ${F.si(s.time, 's')}</p>` : '';
    main.querySelector('#sim-calc').innerHTML = `<strong>Regnestykket</strong><ol class="steps">${calc.map((x) => `<li>${step(x)}</li>`).join('')}</ol>${conv}
      ${s.conversions.length ? `<p class="small muted">${s.conversions.map((c, i) => `Konvertering ${i + 1}: ${c.clocks} clocks = ${F.si(c.time, 's')}`).join(' · ')}</p>` : ''}
      ${I.warnings.map((w) => `<div class="callout warn small">${esc(w)}</div>`).join('')}`;
    main.querySelector('#sim-sar').innerHTML = sarFig(s, I);
    const canBack = sim.canBack();
    main.querySelector('[data-go="prev"]').disabled = !canBack;
    main.querySelector('[data-go="first"]').disabled = !canBack;
    main.querySelector('[data-go="next"]').disabled = s.done;
    main.querySelector('[data-go="last"]').disabled = s.done;
  }

  // The 10 result bits and a 0 … V_ref scale with V_in and the interval that is left.
  function sarFig(s, I) {
    const sar = s.sar;
    const boxes = [];
    for (let b = 9; b >= 0; b--) {
      let cls = 'open';
      let val = '?';
      if (sar && sar.bit != null && b > sar.bit) {
        val = (sar.value >> b) & 1;
        cls = 'set';
      } else if (sar && sar.bit === b) {
        val = sar.keep ? 1 : 0;
        cls = 'now ' + (sar.keep ? 'keep' : 'drop');
      } else if (sar && (s.phase === 'done' || (!s.waiting && s.conversions.length && s.phase !== 'sh'))) {
        val = (I.result >> b) & 1;
        cls = 'set';
      }
      boxes.push(`<span class="sim-sarbit ${cls}"><b>${val}</b><i>bit ${b}</i><i class="w">${1 << b}</i></span>`);
    }
    const W = 760;
    const L = 20;
    const R = W - 20;
    const X = (k) => L + (k / 1023) * (R - L);
    const lo = sar ? sar.low : 0;
    const hi = sar ? sar.high : 1023;
    const vinX = X(Math.min(1023, I.exact));
    const trial = sar && sar.trial != null ? `<line x1="${X(sar.trial)}" y1="18" x2="${X(sar.trial)}" y2="58" class="sim-trial"/><text x="${X(sar.trial)}" y="14" text-anchor="middle" class="sim-ax">prøvetal ${sar.trial}</text>` : '';
    return `<strong>Successiv approksimation</strong>
      <p class="small muted">ADC'en gætter som i "gæt et tal": den prøver at sætte én bit ad gangen fra bit 9 (512) og ned, og beholder den, hvis tallet stadig ikke er for stort. Efter 10 forsøg er alle bit fundet.</p>
      <div class="sim-sar">${boxes.join('')}</div>
      <svg class="sim-svg" viewBox="0 0 ${W} 86" role="img" aria-label="Skala fra 0 til V_ref">
        <rect x="${X(lo)}" y="26" width="${Math.max(2, X(hi) - X(lo))}" height="24" class="sim-int"/>
        <line x1="${L}" y1="50" x2="${R}" y2="50" class="sim-axis"/>
        ${trial}
        <line x1="${vinX}" y1="22" x2="${vinX}" y2="56" class="sim-vin"/>
        <text x="${vinX}" y="74" text-anchor="middle" class="sim-evt">V_in = ${esc(F.si(I.vin, 'V'))}</text>
        <text x="${L}" y="74" class="sim-ax">0</text>
        <text x="${R}" y="74" text-anchor="end" class="sim-ax">1023 (V_ref = ${esc(F.si(I.vref, 'V'))})</text>
      </svg>
      <p class="small muted">Det skraverede område er de tal, der stadig er mulige (${lo}–${hi}).</p>`;
  }

  APP.simView = { PAGES, EXAMPLES, state, index, page, preset, EXTRA, stopPlay, helpers: { autoBtn, header, exampleButtons, codePanel, regRow, bindKeys, step, FCPU, PRESC, bin8 } };
})(this);
