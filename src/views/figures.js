// Figures for the notes: inline SVG drawn by the app (no image files, works offline, follows the theme).
// Each figure is inserted at the end of a notes section (matched by its "## …" heading); the notes
// text itself is not changed.
(function (g) {
  'use strict';
  const APP = g.APP;

  const svg = (w, h, body, label) =>
    `<svg class="fg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}" style="max-width:${w}px">${body}</svg>`;
  const t = (x, y, s, cls, anchor) => `<text x="${x}" y="${y}" class="${cls || ''}"${anchor ? ` text-anchor="${anchor}"` : ''}>${s}</text>`;
  const line = (x1, y1, x2, y2, cls) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${cls || 'fg-line'}"/>`;
  const rect = (x, y, w, h, cls, rx) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx == null ? 4 : rx}" class="${cls || 'fg-box'}"/>`;
  const poly = (pts, cls) => `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" class="${cls || 'fg-line'}"/>`;
  const arrowDefs = `<defs><marker id="fg-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="fg-arrowhead"/></marker></defs>`;
  const arrow = (x1, y1, x2, y2, cls) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${cls || 'fg-line'}" marker-end="url(#fg-arr)"/>`;
  const figure = (title, body, caption) =>
    `<figure class="note-fig"><figcaption><strong>${title}</strong>${caption ? `<span class="muted small"> ${caption}</span>` : ''}</figcaption>${body}</figure>`;

  // ---------- L03-04: data address space ----------
  function memMap() {
    const regions = [
      ['SRAM (8 KB)', '0x0200 – 0x21FF', 20, 170, 'fg-boxacc'],
      ['Extended I/O', '0x0060 – 0x01FF', 170, 215, 'fg-box'],
      ['Standard I/O (64)', '0x0020 – 0x005F', 215, 260, 'fg-box'],
      ['R0 – R31', '0x0000 – 0x001F', 260, 305, 'fg-box'],
    ];
    let b = '';
    for (const [name, range, y1, y2, cls] of regions) {
      b += rect(190, y1, 170, y2 - y1, cls, 0);
      b += t(275, (y1 + y2) / 2 + 5, name, 'fg-b', 'middle');
      b += t(180, (y1 + y2) / 2 + 5, range, 'fg-mono', 'end');
    }
    b += t(180, 34, 'RAMEND', 'fg-muted fg-small', 'end');
    b += arrow(375, 34, 375, 80, 'fg-acc') + t(385, 40, 'Stack: starter ved RAMEND', 'fg-small') + t(385, 56, 'og vokser NEDAD (SP)', 'fg-small');
    b += arrow(375, 160, 375, 120, 'fg-line') + t(385, 145, 'Variabler: fra 0x0200', 'fg-small') + t(385, 161, 'og opad', 'fg-small');
    b += t(372, 242, 'IN/OUT (I/O-adresse 0x00–0x3F)', 'fg-small');
    b += t(372, 197, 'kun LDS/STS', 'fg-small');
    b += t(372, 287, 'arbejdsregistre', 'fg-small');
    return figure('Adresserummet (data) på ATmega2560', svg(620, 320, arrowDefs + b, 'Hukommelseskort'), '(ikke målfast)');
  }

  // ---------- L05-06: SREG ----------
  function sreg() {
    const bits = [['I', 'interrupt'], ['T', 'bit-kopi'], ['H', 'half carry'], ['S', 'N ⊕ V'], ['V', 'overflow'], ['N', 'negativ'], ['Z', 'nul'], ['C', 'carry']];
    let b = '';
    bits.forEach(([f, d], i) => {
      const x = 20 + i * 66;
      b += t(x + 30, 20, `bit ${7 - i}`, 'fg-muted fg-small', 'middle');
      b += rect(x, 28, 60, 44, ['I', 'Z', 'C', 'N'].includes(f) ? 'fg-boxacc' : 'fg-box');
      b += t(x + 30, 57, f, 'fg-big', 'middle');
      b += t(x + 30, 92, d, 'fg-small', 'middle');
    });
    return figure('SREG: statusregisteret', svg(560, 104, b, 'SREG bit 7 til 0'), 'I, N, Z og C bruges mest.');
  }

  // ---------- L05-06: loop flow with cycles ----------
  function loopFlow() {
    let b = arrowDefs;
    b += rect(150, 10, 180, 36) + t(240, 33, 'LDI R16,K', 'fg-mono', 'middle') + t(345, 33, '1 cyklus (én gang)', 'fg-small');
    b += arrow(240, 46, 240, 70);
    b += rect(150, 70, 180, 36) + t(240, 93, 'AGAIN: (krop)', 'fg-mono', 'middle') + t(345, 93, 'kroppens cyklusser', 'fg-small');
    b += arrow(240, 106, 240, 130);
    b += rect(150, 130, 180, 36) + t(240, 153, 'DEC R16', 'fg-mono', 'middle') + t(345, 153, '1 cyklus', 'fg-small');
    b += arrow(240, 166, 240, 186);
    b += `<polygon points="240,186 320,221 240,256 160,221" class="fg-boxacc"/>` + t(240, 218, 'BRNE AGAIN', 'fg-mono', 'middle') + t(240, 235, 'Z = 0?', 'fg-small', 'middle');
    b += poly([[160, 221], [90, 221], [90, 88], [146, 88]], 'fg-acc') + `<line x1="140" y1="88" x2="148" y2="88" class="fg-acc" marker-end="url(#fg-arr)"/>`;
    b += t(84, 160, 'ja: hop', 'fg-small fg-acc-t', 'end') + t(84, 176, '2 cyklusser', 'fg-small fg-acc-t', 'end');
    b += arrow(240, 256, 240, 290) + t(250, 280, 'nej (sidste gang): 1 cyklus', 'fg-small');
    b += t(240, 308, 'videre', 'fg-muted', 'middle');
    return figure('En DEC/BRNE-løkke med cyklusser', svg(560, 316, b, 'Løkke-flowchart'), 'Kroppen + DEC + BRNE kører K gange. BRNE tager 2, men kun 1 sidste gang. K = 0 giver 256 gange.');
  }

  // ---------- L07: stack pictures from the simulator ----------
  function stackSnap(code, pick) {
    const S = g.TRAIN && g.TRAIN.stacksim;
    if (!S || !APP.stackFig) return '';
    const r = S.run(code);
    return APP.stackFig(pick(r), { minRows: 5 });
  }
  const INIT = 'LDI R16,HIGH(RAMEND)\nOUT SPH,R16\nLDI R16,LOW(RAMEND)\nOUT SPL,R16\n';
  function stackPush() {
    const html = stackSnap(INIT + 'LDI R20,0x10\nLDI R21,0x20\nLDI R22,0x30\nPUSH R20\nPUSH R21\nPUSH R22\n', (r) => r.trace[r.trace.length - 1]);
    return figure('Stacken efter PUSH R20, PUSH R21, PUSH R22', html + '<a class="btn small" href="#/simulering/stak">Gå det igennem trin for trin i Stack-visualiseren →</a>', 'Første PUSH lander på RAMEND. SP peger på næste ledige plads.');
  }
  function stackCall() {
    const html = stackSnap(INIT + 'CALL SUB\nHERE: RJMP HERE\nSUB: NOP\nRET\n', (r) => r.trace.find((x) => x.idx === 4));
    return figure('Stacken lige efter CALL SUB', html, 'CALL står på adresse 0x0004 og fylder 2 ord, så returadressen er 0x0006. Lav byte først (øverst), 2 bytes som på slides.');
  }

  // ---------- L08: one port pin ----------
  function pin() {
    let b = arrowDefs;
    b += rect(30, 90, 110, 40, 'fg-boxacc') + t(85, 115, 'PORTx.n', 'fg-mono', 'middle');
    b += line(140, 110, 250, 110);
    b += `<polygon points="250,85 250,135 300,110" class="fg-box"/>`;
    b += rect(210, 14, 110, 34, 'fg-boxacc') + t(265, 36, 'DDRx.n', 'fg-mono', 'middle');
    b += line(265, 48, 265, 92, 'fg-acc') + t(275, 74, '1 = udgang (driveren tændt)', 'fg-small');
    b += line(300, 110, 520, 110);
    b += `<circle cx="440" cy="110" r="4" class="fg-dot"/>`;
    b += rect(520, 96, 30, 28, 'fg-boxacc', 2) + t(535, 142, 'ben', 'fg-small', 'middle');
    // pull-up
    b += line(440, 110, 440, 96) + `<polyline points="440,96 432,92 448,86 432,80 448,74 432,68 440,64" class="fg-line"/>` + line(440, 64, 440, 50);
    b += line(440, 50, 455, 36) + line(440, 30, 440, 22) + t(440, 16, '5 V', 'fg-small', 'middle');
    b += t(462, 62, 'pull-up: til når', 'fg-small') + t(462, 78, 'DDR = 0 og PORT = 1', 'fg-small');
    // PIN read
    b += line(440, 110, 440, 200) + line(440, 200, 150, 200, 'fg-line') + `<line x1="160" y1="200" x2="142" y2="200" class="fg-line" marker-end="url(#fg-arr)"/>`;
    b += rect(30, 180, 110, 40, 'fg-boxacc') + t(85, 205, 'PINx.n', 'fg-mono', 'middle');
    b += t(290, 194, 'PIN læser ALTID benets spænding', 'fg-small', 'middle');
    return figure('Ét ben: DDR, PORT og PIN', svg(580, 232, b, 'Portben med DDR, PORT, PIN og pull-up'), 'DDR vælger retning, PORT er værdien ud (eller pull-up), PIN læser benet.');
  }

  // ---------- timer charts ----------
  const axes = (x0, y0, x1, y1, ylab, xlab) => line(x0, y1, x0, y0 - 10, 'fg-muted') + line(x0, y1, x1, y1, 'fg-muted') + t(x0 + 6, y0 - 12, ylab, 'fg-small fg-muted') + t(x1 + 4, y1 + 4, xlab || 'tid', 'fg-small fg-muted');

  function normalMode() {
    const x0 = 70, top = 40, bot = 190, pre = 140;
    let b = arrowDefs + axes(x0, top, 540, bot, 'TCNT');
    b += line(x0, top, 540, top, 'fg-muted fg-dash') + t(x0 - 6, top + 4, 'MAX', 'fg-small', 'end');
    b += line(x0, pre, 540, pre, 'fg-muted fg-dash') + t(x0 - 6, pre + 4, 'x', 'fg-small', 'end');
    const w = 150;
    const pts = [[x0, pre]];
    for (let i = 0; i < 3; i++) {
      const xs = x0 + i * w;
      pts.push([xs + w, top], [xs + w, pre]);
    }
    b += poly(pts.slice(0, -1), 'fg-acc fg-thick');
    for (let i = 1; i <= 3; i++) {
      const x = x0 + i * w;
      b += `<circle cx="${x}" cy="${top}" r="4" class="fg-dot"/>` + t(x, top - 10, 'TOV = 1', 'fg-small', 'middle');
    }
    b += `<line x1="${x0}" y1="${bot + 22}" x2="${x0 + w}" y2="${bot + 22}" class="fg-line" marker-start="url(#fg-arr)" marker-end="url(#fg-arr)"/>`;
    b += t(x0 + w / 2, bot + 40, 'T = (MAX + 1 − x) · N / f_cpu', 'fg-small', 'middle');
    b += t(x0 + w + 10, bot - 6, 'overflow → software skriver x i TCNT igen', 'fg-small');
    return figure('Normal mode: TCNT tæller fra x op til MAX', svg(560, 240, b, 'Savtand fra x til MAX'), 'Ved overflow sættes TOV. I delay-metoden skrives x i TCNT igen, og TOV nulstilles ved at skrive 1.');
  }

  function ctcMode() {
    const x0 = 70, top = 30, ocr = 80, bot = 170, w = 92;
    let b = arrowDefs + axes(x0, top, 540, bot, 'TCNT');
    b += line(x0, top, 540, top, 'fg-muted fg-dash') + t(x0 - 6, top + 4, 'MAX', 'fg-small', 'end');
    b += line(x0, ocr, 540, ocr, 'fg-muted fg-dash') + t(x0 - 6, ocr + 4, 'OCR', 'fg-small', 'end');
    const pts = [[x0, bot]];
    for (let i = 1; i <= 5; i++) pts.push([x0 + i * w, ocr], [x0 + i * w, bot]);
    b += poly(pts, 'fg-acc fg-thick');
    // OC pin toggle
    const hi = 205, lo = 235;
    const wave = [[x0, lo]];
    let level = lo;
    for (let i = 1; i <= 5; i++) {
      const x = x0 + i * w;
      wave.push([x, level]);
      level = level === lo ? hi : lo;
      wave.push([x, level]);
      b += line(x, ocr, x, hi - 4, 'fg-muted fg-dot-line');
    }
    wave.push([540, level]);
    b += poly(wave, 'fg-line fg-thick') + t(x0 - 6, 224, 'OCnx', 'fg-small', 'end');
    b += `<line x1="${x0 + w}" y1="252" x2="${x0 + 3 * w}" y2="252" class="fg-line" marker-start="url(#fg-arr)" marker-end="url(#fg-arr)"/>` + t(x0 + 2 * w, 268, 'én periode på benet = 2 matches', 'fg-small', 'middle');
    return figure('CTC: TCNT nulstilles ved OCR, benet toggler', svg(560, 276, b, 'CTC savtand og toggle'), 'Toggle (COM = 01) giver f = f_cpu / (2 · N · (OCR + 1)).');
  }

  function pwm() {
    const x0 = 70, w = 560;
    let b = arrowDefs;
    // fast PWM
    const top = 40, bot = 140, ocr = 90, p = 110;
    b += t(540, 18, 'Fast PWM (savtand)', 'fg-b', 'end');
    b += axes(x0, top, 540, bot, 'TCNT') + line(x0, top, 540, top, 'fg-muted fg-dash') + t(x0 - 6, top + 4, 'TOP', 'fg-small', 'end');
    b += line(x0, ocr, 540, ocr, 'fg-muted fg-dash') + t(x0 - 6, ocr + 4, 'OCR', 'fg-small', 'end');
    const fp = [[x0, bot]];
    const out = [];
    const frac = (bot - ocr) / (bot - top);
    for (let i = 0; i < 4; i++) {
      const xs = x0 + i * p;
      fp.push([xs + p, top], [xs + p, bot]);
      out.push([xs, 175], [xs + frac * p, 175], [xs + frac * p, 200], [xs + p, 200], [xs + p, 175]);
      b += line(xs + frac * p, ocr, xs + frac * p, 172, 'fg-muted fg-dot-line');
    }
    b += poly(fp.slice(0, -1), 'fg-acc fg-thick');
    b += poly(out, 'fg-line fg-thick') + t(x0 - 6, 192, 'OCnx', 'fg-small', 'end');
    // phase correct
    const o = 230;
    const top2 = o + 40, bot2 = o + 140, ocr2 = o + 90, p2 = 220;
    b += t(540, o + 18, 'Phase Correct PWM (trekant)', 'fg-b', 'end');
    b += axes(x0, top2, 540, bot2, 'TCNT') + line(x0, top2, 540, top2, 'fg-muted fg-dash') + t(x0 - 6, top2 + 4, 'TOP', 'fg-small', 'end');
    b += line(x0, ocr2, 540, ocr2, 'fg-muted fg-dash') + t(x0 - 6, ocr2 + 4, 'OCR', 'fg-small', 'end');
    const tri = [[x0, bot2]];
    const out2 = [[x0, o + 175]];
    for (let i = 0; i < 2; i++) {
      const xs = x0 + i * p2;
      tri.push([xs + p2 / 2, top2], [xs + p2, bot2]);
      const up = xs + (frac * p2) / 2, down = xs + p2 - (frac * p2) / 2;
      out2.push([up, o + 175], [up, o + 200], [down, o + 200], [down, o + 175], [xs + p2, o + 175]);
      b += line(up, ocr2, up, o + 172, 'fg-muted fg-dot-line') + line(down, ocr2, down, o + 172, 'fg-muted fg-dot-line');
    }
    b += poly(tri, 'fg-acc fg-thick');
    b += poly(out2, 'fg-line fg-thick') + t(x0 - 6, o + 192, 'OCnx', 'fg-small', 'end');
    b += `<line x1="${x0}" y1="${o + 215}" x2="${x0 + p2}" y2="${o + 215}" class="fg-line" marker-start="url(#fg-arr)" marker-end="url(#fg-arr)"/>` + t(x0 + p2 / 2, o + 231, 'én periode = op OG ned → halv frekvens', 'fg-small', 'middle');
    return figure('Fast PWM og Phase Correct PWM (ikke-inverterende)', svg(w, o + 240, b, 'PWM-kurver'), 'Benet er højt, mens TCNT er under OCR. Større OCR = større duty cycle.');
  }

  // ---------- L16: interrupt sequence ----------
  function interrupt() {
    let b = arrowDefs;
    b += t(20, 46, 'main', 'fg-b') + t(20, 156, 'ISR', 'fg-b');
    b += line(70, 40, 190, 40, 'fg-acc fg-thick') + line(430, 40, 560, 40, 'fg-acc fg-thick');
    b += line(190, 40, 430, 40, 'fg-muted fg-dash');
    b += `<polygon points="176,8 168,26 178,26 170,44 188,20 178,20 186,8" class="fg-warnfill"/>` + t(196, 18, 'interrupt! (instruktionen gøres færdig)', 'fg-small');
    b += arrow(190, 44, 240, 146);
    b += t(222, 84, 'PC → stack (4 cyk.)', 'fg-small') + t(222, 100, 'hop til vektor (3 cyk.)', 'fg-small') + t(222, 116, 'I = 0', 'fg-small');
    b += line(240, 150, 380, 150, 'fg-line fg-thick') + t(310, 172, 'ISR-koden kører', 'fg-small', 'middle');
    b += arrow(380, 146, 430, 44);
    b += t(412, 110, 'RETI (4 cyk.):', 'fg-small') + t(412, 126, 'PC ← stack, I = 1', 'fg-small');
    b += t(495, 62, 'fortsætter', 'fg-small', 'middle');
    return figure('Hvad sker der ved et interrupt?', svg(580, 184, b, 'Interrupt-sekvens'), 'Stacken bruges automatisk til returadressen, så SP skal være sat op.');
  }

  // ---------- L17-18: UART frame ----------
  function uart() {
    const bits = [1, 0, 0, 0, 0, 0, 1, 0]; // 'A' = 0x41, LSB first
    const cells = [['hvile', 1], ['start', 0], ...bits.map((v, i) => [`D${i}`, v]), ['stop', 1], ['hvile', 1]];
    const x0 = 20, bw = 44, hi = 40, lo = 90;
    let b = arrowDefs;
    const pts = [];
    cells.forEach(([lab, v], i) => {
      const x = x0 + i * bw, y = v ? hi : lo;
      if (pts.length && pts[pts.length - 1][1] !== y) pts.push([x, y]);
      pts.push([x, y], [x + bw, y]);
      if (lab !== 'hvile') b += rect(x, 30, bw, 70, lab === 'start' || lab === 'stop' ? 'fg-boxacc' : 'fg-box', 0);
      b += t(x + bw / 2, 118, lab, 'fg-small', 'middle');
      if (/^D/.test(lab)) b += t(x + bw / 2, 22, String(v), 'fg-mono', 'middle');
    });
    b += poly(pts, 'fg-acc fg-thick');
    b += `<line x1="${x0 + 2 * bw}" y1="134" x2="${x0 + 3 * bw}" y2="134" class="fg-line" marker-start="url(#fg-arr)" marker-end="url(#fg-arr)"/>` + t(x0 + 3 * bw + 8, 138, '1 bit = 1 / baud (9600 baud ≈ 104 µs)', 'fg-small');
    return figure("UART-frame (8N1) for 'A' = 0x41 = 0b0100 0001", svg(600, 148, b, 'UART frame'), 'Linjen er høj i hvile. Start-bit = 0, databit sendes LSB først (D0 = 1), stop-bit = 1. 10 bit pr. tegn.');
  }

  // ---------- L19: ADC ----------
  function adcSteps() {
    const n = 3, x0 = 70, y0 = 200, W = 400, H = 170;
    let b = arrowDefs + axes(x0, y0 - H, x0 + W + 20, y0, 'kode', 'V_in');
    const steps = 2 ** n;
    const pts = [];
    for (let k = 0; k < steps; k++) {
      const xa = x0 + (k / steps) * W, xb = x0 + ((k + 1) / steps) * W, y = y0 - (k / (steps - 1)) * H;
      pts.push([xa, y], [xb, y]);
      b += t(x0 - 8, y + 4, String(k), 'fg-mono fg-small', 'end');
    }
    b += line(x0, y0, x0 + W, y0 - H, 'fg-muted fg-dash');
    b += poly(pts, 'fg-acc fg-thick');
    const lx = x0 + (3 / steps) * W, lx2 = x0 + (4 / steps) * W;
    b += `<line x1="${lx}" y1="${y0 + 16}" x2="${lx2}" y2="${y0 + 16}" class="fg-line" marker-start="url(#fg-arr)" marker-end="url(#fg-arr)"/>` + t((lx + lx2) / 2, y0 + 32, '1 LSB = V_ref / 2ⁿ', 'fg-small', 'middle');
    
    return figure('ADC: spænding → trappetrin', svg(520, 240, b, 'ADC trappekurve'), 'Her n = 3 (8 trin), så trinene kan ses. Mega2560 har n = 10: 1024 trin.');
  }

  function sar() {
    const vin = 1.0, lsb = 0.01;
    const x0 = 70, y0 = 200, H = 160, vmax = 1.4, w = 56;
    const y = (v) => y0 - (v / vmax) * H;
    let b = arrowDefs + axes(x0, y0 - H, x0 + 8 * w + 20, y0, 'V', 'bit');
    b += line(x0, y(vin), x0 + 8 * w + 10, y(vin), 'fg-warn fg-dash') + t(x0 + 8 * w + 14, y(vin) + 4, 'V_in = 1 V', 'fg-small');
    [0.5, 1.0].forEach((v) => (b += t(x0 - 8, y(v) + 4, `${String(v).replace('.', ',')} V`, 'fg-small fg-muted', 'end')));
    let res = 0;
    for (let i = 7; i >= 0; i--) {
      const trial = res | (1 << i);
      const v = Math.round(trial * lsb * 1000) / 1000;
      const keep = v <= vin + 1e-9;
      const x = x0 + (7 - i) * w + 10;
      b += rect(x, y(v), w - 20, y0 - y(v), keep ? 'fg-boxacc' : 'fg-badbox', 0);
      b += t(x + (w - 20) / 2, y(v) - 6, String(v.toFixed(2)).replace('.', ','), 'fg-small', 'middle');
      b += t(x + (w - 20) / 2, y0 + 16, `b${i}`, 'fg-mono fg-small', 'middle');
      b += t(x + (w - 20) / 2, y0 + 32, keep ? '1' : '0', 'fg-mono', 'middle');
      if (keep) res = trial;
    }
    b += t(x0, y0 + 52, `Resultat: 0b${res.toString(2).padStart(8, '0').replace(/(\d{4})(\d{4})/, '$1 $2')} = ${res}`, 'fg-b');
    return figure('Successiv approksimation: 1 V med trin 10 mV', svg(600, 262, b, 'Successiv approksimation'), 'Prøv én bit ad gangen fra b7: er prøvespændingen ≤ V_in, beholdes bitten (grøn), ellers fjernes den (rød).');
  }

  // ---------- live graph for the calculators ----------
  // o: { kind: 'ctc' | 'fast' | 'phase', max, top, ocr, inverting, period (text), pinPeriod (text, ctc) }
  function timerGraph(o) {
    const x0 = 80, x1 = 530, yTop = 40, yBot = 170;
    let b = arrowDefs + axes(x0, yTop, x1, yBot, 'TCNT');
    const clampFrac = (f) => Math.max(0, Math.min(1, f));
    const hi = 200, lo = 226;
    const outLabel = (y) => t(x0 - 8, y, 'OCnx', 'fg-small', 'end');
    let note = '';
    if (o.kind === 'ctc') {
      let f = o.ocr / o.max;
      const scaled = f < 0.2;
      if (scaled) f = 0.2;
      const yO = yBot - f * (yBot - yTop);
      b += line(x0, yTop, x1, yTop, 'fg-muted fg-dash') + t(x0 - 8, yTop + 4, `MAX ${o.max}`, 'fg-small', 'end');
      b += line(x0, yO, x1, yO, 'fg-muted fg-dash') + t(x0 - 8, yO + 4, `OCR ${o.ocr}`, 'fg-small', 'end');
      const w = 90;
      const pts = [[x0, yBot]];
      const wave = [[x0, lo]];
      let level = lo;
      for (let i = 1; i * w <= x1 - x0; i++) {
        const x = x0 + i * w;
        pts.push([x, yO], [x, yBot]);
        wave.push([x, level]);
        level = level === lo ? hi : lo;
        wave.push([x, level]);
        b += line(x, yO, x, hi - 4, 'fg-muted fg-dot-line');
      }
      wave.push([x1, level]);
      b += poly(pts, 'fg-acc fg-thick') + poly(wave, 'fg-line fg-thick') + outLabel(216);
      b += `<line x1="${x0}" y1="${yBot + 12}" x2="${x0 + w}" y2="${yBot + 12}" class="fg-line" marker-start="url(#fg-arr)" marker-end="url(#fg-arr)"/>` + t(x0 + w / 2, yBot + 26, o.period, 'fg-small', 'middle');
      b += `<line x1="${x0 + w}" y1="${lo + 14}" x2="${x0 + 3 * w}" y2="${lo + 14}" class="fg-line" marker-start="url(#fg-arr)" marker-end="url(#fg-arr)"/>` + t(x0 + 2 * w, lo + 30, o.pinPeriod, 'fg-small', 'middle');
      if (scaled) note = 'OCR er tegnet højere end målfast, så det kan ses.';
      return figure('Sådan ser det ud', svg(560, 262, b, 'CTC-graf'), note);
    }
    const f = clampFrac(o.ocr / o.top);
    const yO = yBot - f * (yBot - yTop);
    b += line(x0, yTop, x1, yTop, 'fg-muted fg-dash') + t(x0 - 8, yTop + 4, `TOP ${o.top}`, 'fg-small', 'end');
    b += line(x0, yO, x1, yO, 'fg-muted fg-dash') + t(x0 - 8, yO + 4, `OCR ${o.ocr}`, 'fg-small', 'end');
    const outHi = (isHigh) => ((o.inverting ? !isHigh : isHigh) ? hi : lo);
    const pts = [[x0, yBot]];
    const wave = [];
    let p;
    if (o.kind === 'fast') {
      p = 150;
      for (let xs = x0; xs + p <= x1 + 1; xs += p) {
        const xm = xs + f * p;
        pts.push([xs + p, yTop], [xs + p, yBot]);
        wave.push([xs, outHi(true)], [xm, outHi(true)], [xm, outHi(false)], [xs + p, outHi(false)], [xs + p, outHi(true)]);
        b += line(xm, yO, xm, hi - 4, 'fg-muted fg-dot-line');
      }
      pts.pop();
    } else {
      p = 225;
      for (let xs = x0; xs + p <= x1 + 1; xs += p) {
        const up = xs + (f * p) / 2, down = xs + p - (f * p) / 2;
        pts.push([xs + p / 2, yTop], [xs + p, yBot]);
        wave.push([xs, outHi(true)], [up, outHi(true)], [up, outHi(false)], [down, outHi(false)], [down, outHi(true)], [xs + p, outHi(true)]);
        b += line(up, yO, up, hi - 4, 'fg-muted fg-dot-line') + line(down, yO, down, hi - 4, 'fg-muted fg-dot-line');
      }
    }
    b += poly(pts, 'fg-acc fg-thick') + poly(wave, 'fg-line fg-thick') + outLabel(216);
    b += `<line x1="${x0}" y1="${lo + 14}" x2="${x0 + p}" y2="${lo + 14}" class="fg-line" marker-start="url(#fg-arr)" marker-end="url(#fg-arr)"/>` + t(x0 + p / 2, lo + 30, `periode ${o.period}`, 'fg-small', 'middle');
    return figure('Sådan ser det ud', svg(560, 262, b, 'PWM-graf'), o.inverting ? 'Inverterende: benet er lavt, mens TCNT er under OCR.' : 'Ikke-inverterende: benet er højt, mens TCNT er under OCR.');
  }

  // ---------- placement ----------
  const FIGS = [
    { lessons: ['L03-04'], heading: /Adresserum/, make: memMap },
    { lessons: ['L05-06', 'ASM'], heading: /Statusregister SREG/, make: sreg },
    { lessons: ['L05-06', 'ASM'], heading: /Time delay ved at tælle/, make: loopFlow },
    { lessons: ['L07'], heading: /PUSH\/POP/, make: stackPush },
    { lessons: ['L07'], heading: /CALL \/ RET/, make: stackCall },
    { lessons: ['L08'], heading: /Tre registre pr\. port/, make: pin },
    { lessons: ['L13'], heading: /Delay-formlen/, make: normalMode },
    { lessons: ['L14'], heading: /Idéen/, make: ctcMode },
    { lessons: ['L15'], heading: /To familier af PWM/, make: pwm },
    { lessons: ['L16'], heading: /Sekvensen/, make: interrupt },
    { lessons: ['L17-18'], heading: /Frameformat/, make: uart },
    { lessons: ['L19'], heading: /Grundformler/, make: adcSteps },
    { lessons: ['L19'], heading: /Mega2560's ADC/, make: sar },
  ];

  // Insert the lesson's figures at the end of their sections.
  function attach(root, lessonId) {
    const heads = [...root.querySelectorAll('article.md h2')];
    let count = 0;
    for (const f of FIGS) {
      if (!f.lessons.includes(lessonId)) continue;
      const h = heads.find((x) => f.heading.test(x.textContent));
      if (!h) continue;
      let end = h;
      while (end.nextElementSibling && !/^(H1|H2|HR)$/.test(end.nextElementSibling.tagName)) end = end.nextElementSibling;
      const holder = document.createElement('div');
      holder.innerHTML = f.make();
      end.after(holder.firstElementChild);
      count++;
    }
    return count;
  }

  APP.figures = { attach, FIGS, timerGraph };
})(this);
