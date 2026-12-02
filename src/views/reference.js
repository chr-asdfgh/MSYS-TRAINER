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
          ? '<span class="badge" title="reference/timer-register-tables.json (Hargaards timer-note + noter)">REF-tabel</span>'
          : '<span class="badge ny" title="C-standarden / avr-gcc">C</span>';

  // Timer tables built directly from reference/timer-register-tables.json (SPEC §9).
  function timerTables() {
    const J = g.MSYS.timers.TABLES;
    const code = (s) => '`' + s + '`';
    const csText = (p) =>
      Object.keys(p)
        .sort()
        .map((k) => code(k) + ' ' + (p[k] === null ? 'stop' : typeof p[k] === 'number' ? '/' + p[k] : p[k].replace('ext falling', 'ekstern ↓').replace('ext rising', 'ekstern ↑')))
        .join(' · ');
    const overview = {
      title: 'Timere: registre, prescalere og ben',
      head: ['Timer', 'Bit', 'Registre', 'CS2:0 → prescaler', 'T-pin', 'OC-pins', 'Kilde'],
      rows: Object.entries(J.timers).map(([n, t]) => [
        'Timer ' + n,
        String(t.bits),
        [t.tccrA, t.tccrB, t.tcnt, t.tifr, t.timsk].map(code).join(' '),
        csText(t.prescalers),
        t.t_pin ? code(t.t_pin) : 'ingen' + (t.note ? ' (' + t.note + ')' : ''),
        Object.entries(t.oc).map(([ch, p]) => 'OC' + n + ch + ' = ' + code(p)).join(', '),
        'ref',
      ]),
      notes: ['Timer 2 har sin egen prescaler-liste (32 og 128 findes kun her) og ingen T-pin.'],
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
    const formulas = {
      title: 'Formler',
      head: ['Hvad', 'Formel', 'Kilde'],
      rows: Object.entries(J.formulas).map(([k, v]) => [k.replace(/_/g, ' '), typeof v === 'number' ? String(v) : code(v), 'ref']),
    };
    return [
      ['timer-oversigt', 'Timere', overview],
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
        .map((r) => `<tr data-search="${esc(r.join(' ').toLowerCase())}">${r.map((c, i) => `<td>${i === srcCol ? srcBadge(c) : md.renderInline(c)}</td>`).join('')}</tr>`)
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
          (gr) => `<h3>${esc(gr.group)}</h3><div class="md"><table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${gr.rows
            .map((r) => `<tr data-search="${esc(r.join(' ').toLowerCase())}">${r.map((c, i) => `<td>${i === 6 ? srcBadge(c) : c ? md.renderInline(c) : ''}</td>`).join('')}</tr>`)
            .join('')}</tbody></table></div>`
        )
        .join('')}
    </section>`;
  }

  function page(main) {
    const sections = timerTables()
      .map(([id, label, t]) => [id, label, table(t, id)])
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
      <h1>Opslag: timere, C og assembly</h1>
      <p class="lead">Tabeller, formler, variabeltyper, operatorer og instruktioner samlet ét sted. ${srcBadge('ref')} kommer fra reference-tabellen (Hargaards timer-note), ${srcBadge('noter')} står i dine noter, ${srcBadge('databog')} er fra databogen / instruction set manual, ${srcBadge('C')} er C-standarden / avr-gcc.</p>
      <div class="actions" style="margin-top:0">${sections.map(([id, label]) => `<a class="btn small" href="#/opslag" data-jump="${id}">${esc(label)}</a>`).join('')}</div>
      <div class="field" style="max-width:420px"><label for="ref-search">Søg i tabellerne</label><input type="text" id="ref-search" placeholder="fx BRNE, uint16_t, &amp;&amp;, SBI" autocomplete="off" spellcheck="false"></div>
      ${sections.map((s) => s[2]).join('')}`;

    main.querySelectorAll('[data-jump]').forEach((a) =>
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const target = main.querySelector('#' + a.dataset.jump);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      })
    );
    const search = main.querySelector('#ref-search');
    search.addEventListener('input', () => {
      const q = search.value.trim().toLowerCase();
      main.querySelectorAll('tr[data-search]').forEach((tr) => tr.classList.toggle('hidden', q !== '' && !tr.dataset.search.includes(q)));
    });
  }

  APP.reference = { page };
})(this);
