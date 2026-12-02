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
        : '<span class="badge ny" title="C-standarden / avr-gcc">C</span>';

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
    const sections = [
      ['c-typer', 'C-typer', table(D.cTypes, 'c-typer')],
      ['c-operatorer', 'C-operatorer', table(D.cOperators, 'c-operatorer')],
      ['c-idiomer', 'Bit-idiomer', table(D.cIdioms, 'c-idiomer')],
      ['asm', 'Assembly-instruktioner', asmTable()],
      ['sreg', 'SREG', table(D.sreg, 'sreg')],
      ['direktiver', 'Direktiver og registre', table(D.directives, 'direktiver')],
      ['adresser', 'Adresser (IN/OUT vs LDS/STS)', table(D.io, 'adresser')],
      ['praefikser', 'Talpræfikser', table(D.prefixes, 'praefikser')],
    ];
    main.innerHTML = `
      <h1>Opslag: C og assembly</h1>
      <p class="lead">Variabeltyper, operatorer og instruktioner samlet ét sted. Mærket ${srcBadge('noter')} står i dine noter, ${srcBadge('databog')} er fra databogen / instruction set manual, ${srcBadge('C')} er C-standarden / avr-gcc.</p>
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
