// "Opslag": C types, operators and bit idioms, assembly instructions with flags and cycles,
// SREG, directives and address ranges. Every row says where it comes from.
(function (g) {
  'use strict';
  const APP = g.APP;
  const { md } = APP;
  const D = APP.referenceData;
  const esc = md.escapeHtml;

  const srcBadge = (s) =>
    s === 'noter'
      ? '<span class="badge ok" title="Står i noterne">noter</span>'
      : s === 'databog'
        ? '<span class="badge slide" title="Fra databogen / AVR instruction set manual">databog</span>'
        : s === 'ref'
          ? '<span class="badge" title="reference/timer-register-tables.json (timer-noten + noter)">REF-tabel</span>'
          : '<span class="badge ny" title="C-standarden / avr-gcc">C</span>';

  // Timer tables built directly from reference/timer-register-tables.json (SPEC §9).
  function timerTables() {
    const J = g.MSYS.timers.TABLES;
    const F = g.MSYS.format;
    const code = (s) => '`' + s + '`';
    const fcpu = J.f_cpu_default_hz || 16e6;
    const nList = (p) => Object.values(p).filter((v) => typeof v === 'number').sort((a, b) => a - b);
    const overview = {
      title: 'Timere: registre, prescalere og ben',
      head: ['Timer', 'Bit', 'Registre', 'Prescalere N', 'T-pin (ekstern clock)', 'OC-pins', 'Kilde'],
      rows: Object.entries(J.timers).map(([n, t]) => [
        'Timer ' + n,
        String(t.bits),
        [t.tccrA, t.tccrB, t.tcnt, t.tifr, t.timsk].map(code).join(' '),
        nList(t.prescalers).join(', '),
        t.t_pin ? code(t.t_pin) : 'ingen' + (t.note ? ' (' + t.note + ')' : ''),
        Object.entries(t.oc).map(([ch, p]) => 'OC' + n + ch + ' = ' + code(p)).join(', '),
        'ref',
      ]),
      notes: ['Timer 2 har sin egen prescaler-liste (32 og 128 findes kun her) og ingen T-pin. CS-koderne står i tabellen nedenfor.'],
    };
    // One row per CSn2:0 code. Timer 0, 1, 3, 4, 5 share one list; Timer 2 has its own.
    const csCell = (v, tName) =>
      v === null ? 'Stoppet (ingen clock)' : typeof v === 'number' ? 'N = ' + v : 'Ekstern clock på ' + tName + ', ' + (/falling/.test(v) ? 'faldende kant' : 'stigende kant');
    const tick = (v) => (typeof v === 'number' ? F.si(v / fcpu, 's') : '–');
    const std = J.timers['0'].prescalers;
    const t2 = J.timers['2'].prescalers;
    const cs = {
      title: 'CSn2:0 i TCCRnB: prescaler-koder',
      head: ['CSn2:0', 'Timer 0, 1, 3, 4, 5', `Tick ved ${F.si(fcpu, 'Hz')}`, 'Timer 2', `Tick ved ${F.si(fcpu, 'Hz')}`, 'Kilde'],
      rows: Object.keys(std)
        .sort()
        .map((k) => [code(k), csCell(std[k], 'Tn-benet'), tick(std[k]), csCell(t2[k], 'T2'), tick(t2[k]), 'ref']),
      notes: ['Tick = N / f_cpu. Tn-benet: T0 = PD7, T1 = PD6, T3 = PE6, T4 = PH7, T5 = PL2 (se oversigten).'],
    };
    const wgm = (key, bits, title) => ({
      title,
      head: ['Mode', bits === 8 ? 'WGM2:0' : 'WGM3:0', 'Navn', 'TOP', 'Kilde'],
      rows: Object.entries(J[key]).map(([m, d]) => [m, code(Number(m).toString(2).padStart(bits === 8 ? 3 : 4, '0')), d.name === 'Reserved' ? 'Reserveret' : d.name, d.top ? code(d.top) : '–', 'ref']),
    });
    const com = {
      title: 'COMnx1:0: hvad gør OC-benet?',
      head: ['COM', 'Normal / CTC', 'Fast PWM', 'Phase Correct', 'Kilde'],
      rows: ['00', '01', '10', '11'].map((k) => [code(k), J.com.non_pwm[k], J.com.fast_pwm[k], J.com.phase_correct[k], 'ref']),
      notes: ['Ikke-inverterende (COM = 10): duty = OCR/TOP. Inverterende (COM = 11): duty = 1 − OCR/TOP.'],
    };
    const flags = {
      title: 'Timer-flag (TIFRn) og ISR-vektorer',
      head: ['Hvad', 'Navn', 'Kilde'],
      rows: Object.entries(J.flags)
        .map(([k, v]) => [{ overflow: 'Overflow-flag', compare_a: 'Compare A', compare_b: 'Compare B', compare_c: 'Compare C', input_capture: 'Input capture', clear: 'Nulstil flag' }[k] || k, k === 'clear' ? v.replace(/(TIFRn = \(1<<TOVn\);)/, '`$1`') : v, 'ref'])
        .concat(Object.entries(J.isr_vectors).map(([k, list]) => ['ISR: ' + { external: 'eksterne', pin_change: 'pin change', timer_8bit: 'timer 8 bit', timer_16bit: 'timer 16 bit', usart: 'USART', adc: 'ADC' }[k], list.map((x) => code(x.split('  ')[0]) + (x.includes('(') ? ' ' + x.slice(x.indexOf('(')) : '')).join(', '), 'ref'])),
    };
    const isc = {
      title: 'Eksterne interrupts: ISCn1:0 (EICRA/EICRB)',
      head: ['ISCn1:0', 'Interrupt ved', 'Kilde'],
      rows: Object.entries(J.eicr_isc).map(([k, v]) => [code(k), v, 'ref']),
    };
    const ascii = {
      title: 'ASCII-tricks',
      head: ['Fra → til', 'Instruktion', 'Kilde'],
      rows: [['ASCII-ciffer → tal', 'digit_to_value'], ['tal → ASCII-ciffer', 'value_to_digit'], ['stort → lille bogstav', 'upper_to_lower'], ['lille → stort bogstav', 'lower_to_upper']].map(([label, k]) => [label, code(J.ascii[k]), 'ref']),
    };
    const LABELS = {
      timer_clock: 'Timer-clock',
      tick: 'Tid pr. tick',
      normal_delay: 'Delay (Normal mode)',
      normal_start: 'Startværdi x (Normal mode)',
      max_8bit: 'MAX+1 (8 bit)',
      max_16bit: 'MAX+1 (16 bit)',
      ctc_match_freq: 'CTC match-frekvens (interrupt)',
      ctc_pin_freq_toggle: 'CTC ben-frekvens (toggle)',
      ctc_ocr: 'OCR for ønsket ben-frekvens',
      fast_pwm_freq: 'Fast PWM-frekvens',
      phase_correct_freq_slides: 'Phase Correct-frekvens (slides)',
      phase_correct_freq_datasheet: 'Phase Correct-frekvens (timer-note/databog)',
      duty_non_inverting: 'Duty, ikke-inverterende (COM = 10)',
      duty_inverting: 'Duty, inverterende (COM = 11)',
      square_wave_from_delay: 'Firkantsignal ud fra delay',
      ubrr: 'UBRR',
      baud: 'Baud rate',
      adc_step: 'ADC-trin (opløsning)',
      adc_clock: 'ADC-clock',
      adc_conversion_time: 'Konverteringstid',
    };
    // Formula typeset as math; a trailing "(…)" remark stays text; anything unreadable stays code.
    const formulaCell = (v) => {
      if (typeof v === 'number') return { html: `<math class="fm"><mn>${v}</mn></math>`, text: String(v) };
      const m = g.APP.math;
      let html = v.includes('=') ? m.equation(v) : m.expression(v);
      if (!html) {
        const cm = v.match(/^(.*?)\s*(\([^()]*\))$/);
        const main = cm && (cm[1].includes('=') ? m.equation(cm[1]) : m.expression(cm[1]));
        if (main) html = `${main} <span class="step-comment">${esc(cm[2])}</span>`;
      }
      return { html: html || `<code>${esc(v)}</code>`, text: v };
    };
    const formulas = {
      title: 'Formler',
      head: ['Hvad', 'Formel', 'Kilde'],
      rows: Object.entries(J.formulas).map(([k, v]) => [LABELS[k] || k.replace(/_/g, ' '), formulaCell(v), 'ref']),
    };
    return [
      ['timer-oversigt', 'Timere', overview],
      ['cs', 'Prescaler-koder (CS)', cs],
      ['wgm8', 'WGM 8 bit', wgm('wgm_8bit', 8, 'WGM-modes, 8-bit timere (Timer 0, 2)')],
      ['wgm16', 'WGM 16 bit', wgm('wgm_16bit', 16, 'WGM-modes, 16-bit timere (Timer 1, 3, 4, 5)')],
      ['com', 'COM', com],
      ['flag', 'Flag og ISR', flags],
      ['isc', 'ISC', isc],
      ['ascii', 'ASCII', ascii],
      ['formler', 'Formler', formulas],
    ];
  }

  function table(t, id) {
    const srcCol = t.head.length - 1;
    return `<section id="${id}" class="ref-section">
      <h2>${esc(t.title)}</h2>
      <div class="md"><table><thead><tr>${t.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${t.rows
        .map((r) => {
          const plain = r.map((c) => (c && typeof c === 'object' ? c.text : c)).join(' ');
          const cell = (c, i) => (i === srcCol ? srcBadge(c) : c && typeof c === 'object' ? c.html : md.renderInline(c));
          return `<tr data-search="${esc(plain.toLowerCase())}">${r.map((c, i) => `<td>${cell(c, i)}</td>`).join('')}</tr>`;
        })
        .join('')}</tbody></table></div>
      ${(t.notes || []).map((n) => `<div class="callout info">${md.renderInline(n)}</div>`).join('')}
    </section>`;
  }

  function asmTable() {
    const head = ['Instruktion', 'Virkning', 'Flag der ændres', 'Cyklusser (slides)', 'Rigtig Mega2560', 'Bemærk', 'Kilde'];
    return `<section id="asm" class="ref-section">
      <h2>Assembly: instruktioner</h2>
      <p class="muted small">Cyklustal som på slides. Hvor en rigtig ATmega2560 (22-bit PC) bruger flere, står det i kolonnen ved siden af. Til eksamen bruges slidens tal.</p>
      ${D.asmGroups
        .map(
          (gr) => `<div class="ref-group"><h3>${esc(gr.group)}</h3><div class="md"><table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${gr.rows
            .map((r) => `<tr data-search="${esc(r.join(' ').toLowerCase())}">${r.map((c, i) => `<td>${i === 6 ? srcBadge(c) : c ? md.renderInline(c) : ''}</td>`).join('')}</tr>`)
            .join('')}</tbody></table></div></div>`
        )
        .join('')}
    </section>`;
  }

  function page(main) {
    const sections = [
      ['registre', 'Registernavne', table(D.registers, 'registre')],
      ['bitnavne', 'Bitnavne', table(D.bitNames, 'bitnavne')],
      ['forkortelser', 'Forkortelser', table(D.abbreviations, 'forkortelser')],
    ]
      .concat(timerTables().map(([id, label, t]) => [id, label, table(t, id)]))
      .concat([
      ['c-typer', 'C-typer', table(D.cTypes, 'c-typer')],
      ['c-operatorer', 'C-operatorer', table(D.cOperators, 'c-operatorer')],
      ['c-idiomer', 'Bit-idiomer', table(D.cIdioms, 'c-idiomer')],
      ['asm', 'Assembly-instruktioner', asmTable()],
      ['sreg', 'SREG', table(D.sreg, 'sreg')],
      ['direktiver', 'Direktiver og registre', table(D.directives, 'direktiver')],
      ['adresser', 'Adresser (IN/OUT vs LDS/STS)', table(D.io, 'adresser')],
      ['praefikser', 'Talpræfikser', table(D.prefixes, 'praefikser')],
    ]);
    main.innerHTML = `
      <h1>Opslag: registre, timere, C og assembly</h1>
      <p class="lead">Tabeller, formler, variabeltyper, operatorer og instruktioner samlet ét sted. ${srcBadge('ref')} kommer fra reference-tabellen (timer-noten), ${srcBadge('noter')} står i dine noter, ${srcBadge('databog')} er fra databogen / instruction set manual, ${srcBadge('C')} er C-standarden / avr-gcc.</p>
      <div class="callout info" id="ref-timerbits">Alle timer-bits på én side (TCCRnA/B, WGM-modes, CS-prescalere, COM, OC-ben, TIMSK/TIFR): <a href="#/opslag/timer-bits"><strong>Timer-bits →</strong></a> Du kan også klikke på et registernavn hvor som helst i appen, fx TCCR0B eller WGM02, og se dets bit.</div>
      <div class="actions" style="margin-top:0">${sections.map(([id, label]) => `<a class="btn small" href="#/opslag" data-jump="${id}">${esc(label)}</a>`).join('')}</div>
      <div class="field" style="max-width:420px"><label for="ref-search">Søg i tabellerne</label><input type="text" id="ref-search" placeholder="fx BRNE, uint16_t, &amp;&amp;, SBI" autocomplete="off" spellcheck="false"><div id="ref-count" class="muted small" aria-live="polite"></div></div>
      ${sections.map((s) => s[2]).join('')}`;

    main.querySelectorAll('[data-jump]').forEach((a) =>
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const target = main.querySelector('#' + a.dataset.jump);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      })
    );
    const search = main.querySelector('#ref-search');
    // While searching, only matching rows are shown, and tables/sections without a match disappear
    // completely (heading, intro text and notes included), so the hits are right below the search field.
    const count = main.querySelector('#ref-count');
    const jumps = main.querySelector('.actions');
    search.addEventListener('input', () => {
      const q = search.value.trim().toLowerCase();
      let total = 0;
      main.querySelectorAll('.ref-section').forEach((sec) => {
        let secHits = 0;
        const units = sec.querySelectorAll('.ref-group').length ? sec.querySelectorAll('.ref-group') : [sec];
        units.forEach((u) => {
          let hits = 0;
          u.querySelectorAll('tr[data-search]').forEach((tr) => {
            const ok = q === '' || tr.dataset.search.includes(q);
            tr.classList.toggle('hidden', !ok);
            if (ok) hits++;
          });
          if (u !== sec) u.classList.toggle('hidden', hits === 0);
          secHits += hits;
        });
        sec.classList.toggle('hidden', secHits === 0);
        sec.classList.toggle('searching', q !== '');
        total += secHits;
      });
      jumps.classList.toggle('hidden', q !== '');
      count.textContent = q === '' ? '' : total === 0 ? 'Ingen rækker matcher.' : `${total} ${total === 1 ? 'række' : 'rækker'} matcher.`;
    });
  }

  // "Timer-bits": all timer tables on one page (data/registers.js)
  function timerBits(main) {
    main.innerHTML = `<div class="badges"><a href="#/opslag" class="small">← Opslag</a><span class="badge">Timer-bits</span></div>
      <h1>Timer-bits: mode, prescaler, COM og interrupts</h1>
      <div class="md">${md.renderMarkdown(APP.registers.timerBitsPage())}</div>`;
  }

  APP.reference = { page, timerBits };
})(this);
