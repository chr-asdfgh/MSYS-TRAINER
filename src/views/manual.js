// Manual ("Manual" in the sidebar): short pages for fellow students. The figures are snapshots
// of the real components (stack visualiser, formula card, programmer calculator) with numbered
// markers, so they always match the app and follow the theme.
(function (g) {
  'use strict';
  const APP = g.APP;
  const esc = (s) => APP.md.escapeHtml(s);

  // ---------- helpers ----------
  const badge = (n) => `<span class="mn-b" aria-hidden="true">${n}</span>`;
  const legend = (items) => `<ol class="mn-legend">${items.map((t, i) => `<li>${badge(i + 1)}<span>${t}</span></li>`).join('')}</ol>`;
  const fig = (caption, inner, cls) => `<figure class="mn-fig ${cls || ''}"><figcaption>${caption}</figcaption><div class="mn-shot" inert>${inner}</div></figure>`;
  // Put numbered markers into a piece of HTML: marks = [[selector, n, where]]
  function mark(html, marks) {
    const box = document.createElement('div');
    box.innerHTML = html;
    for (const [sel, n, where] of marks) {
      const el = box.querySelector(sel);
      if (el) el.insertAdjacentHTML(where || 'afterbegin', badge(n));
    }
    return box.innerHTML;
  }

  // ---------- figures from the real components ----------
  function stackRun(id) {
    const ex = APP.stackView.EXAMPLES.find((e) => e.id === id);
    return g.TRAIN.stacksim.run(ex.code, { retBytes: 2 });
  }
  const posOf = (r, re, from) => r.trace.findIndex((s, i) => i >= (from || 0) && s.idx != null && re.test(r.prog.lines[s.idx].text));

  function visualiserFigure() {
    const r = stackRun('save');
    const pos = posOf(r, /PUSH\s+R17/);
    const p = APP.stackView.panels(r, pos);
    const controls = `<div class="actions sv-controls" style="margin:0 0 8px">${badge(1)}<span class="btn">⏮ Start</span><span class="btn">◀ Tilbage</span><span class="btn primary">Næste ▶</span><span class="btn">Slut ⏭</span><span class="muted small">Trin ${pos} af ${r.trace.length - 1}</span></div>`;
    const html =
      controls +
      `<div class="panel sv-desc">${mark(p.desc, [[".sv-step", 2]])}</div>
      <div class="sv-grid">
        <div class="panel sv-code"><strong>${badge(3)}Program</strong>${p.lines}</div>
        <div class="panel sv-stack">${mark(p.stack, [['figcaption', 4]])}</div>
        <div class="panel sv-regs">${mark(p.regs, [['strong', 5]])}</div>
      </div>`;
    return fig('Stack-visualiseren midt i eksemplet "Subrutine der gemmer registre"', html, 'wide');
  }

  function pushPopFigure() {
    const r = stackRun('pushpop');
    const iPush = posOf(r, /^\s*PUSH/);
    const iPop = posOf(r, /^\s*POP/, iPush);
    const snap = (i) => r.trace[i];
    const text = (i) => {
      const s = snap(i);
      return s.idx != null ? esc(r.prog.lines[s.idx].text.trim()) : 'start';
    };
    const cols = [
      [iPush - 1, 'Før'],
      [iPush, 'Efter'],
      [iPop, 'Efter'],
    ];
    const html = `<div class="mn-row3">${cols
      .map(([i, w]) => `<div><div class="mn-step">${w} <code>${i === iPush - 1 ? text(iPush) : text(i)}</code></div>${APP.stackFig(snap(i), { minRows: 4 })}</div>`)
      .join('')}</div>`;
    return fig('PUSH og POP set i RAM (eksemplet "PUSH og POP" fra L07)', html, 'wide');
  }

  function colourFigure() {
    const row = (cls, addr, byte, tag, sp) => `<div class="sf-row ${cls}"><span class="sf-addr">${addr}</span><span class="sf-cell">${byte}</span><span class="sf-tag">${tag}</span><span class="sf-sp">${sp || ''}</span></div>`;
    return `<div class="stack-fig mn-colours" inert>
      ${row('used', '0x21FF', '0x00', 'i brug (over SP)')}
      ${row('used just-written', '0x21FE', '0x42', 'lige skrevet (PUSH, CALL)')}
      ${row('free just-read', '0x21FD', '0x17', 'lige læst (POP, RET)')}
      ${row('free is-sp', '0x21FC', '<span class="muted">··</span>', 'ledig: SP peger her', '◀ SP')}
    </div>`;
  }

  function formulaFigure() {
    const memo = APP.formulaView.memory;
    const saved = memo['ctc-pin'];
    delete memo['ctc-pin']; // a fresh card with the default numbers
    const el = document.createElement('div');
    APP.formulaView.card(el, 'ctc-pin');
    if (saved) memo['ctc-pin'] = saved;
    else delete memo['ctc-pin'];
    const html = mark(el.outerHTML, [
      ['.fx-vt thead th', 1],
      ['[data-slot=f]', 2, 'beforebegin'],
      ['.fx-slot.unk', 3, 'afterend'],
      ['[data-slot=N]', 4, 'afterend'],
      ['.fx-more summary', 5, 'beforeend'],
    ]);
    return fig('Formlen for CTC-frekvens på benet (Lommeregnere → Formler)', html, 'wide');
  }

  function programmerFigure() {
    const P = g.MSYS.progcalc;
    const c = P.createCalc({ bits: 8, base: 'hex' });
    ['F', '0'].forEach((k) => c.digit(k));
    c.op('add');
    ['2', '0'].forEach((k) => c.digit(k));
    c.equals();
    const el = document.createElement('div');
    APP.progCalc.mount(el, { calc: c });
    const html = mark(el.innerHTML, [
      ['.pc-top', 1],
      ['.pc-display', 2],
      ['.pc-rows', 3],
      ['.pc-bits', 4],
      ['.pc-keys', 5, 'beforebegin'],
      ['.pc-side', 6],
    ]);
    return fig('Programmør-lommeregneren efter 0xF0 + 0x20 i 8 bit', html, 'wide');
  }

  function appFigure() {
    return fig(
      'Appens opbygning',
      `<div class="mn-app">
        <div class="mn-top"><b>MSYS Trainer</b><span>${badge(1)}Lektioner · Træning · Simulering · Lommeregnere · Opslag</span><span>${badge(2)}Fejl <i class="mn-red">3</i></span><span>${badge(3)}⬇ Eksportér ⬆ Importér</span><span>${badge(4)}☀ tema</span></div>
        <div class="mn-side">${badge(5)}<b>▾ Manual</b><b>▾ Lektioner</b><span>L02 Talsystemer</span><span>L07 Stacken</span><span>…</span><b>▸ Træning</b><b>▸ Simulering</b><b>▸ Lommeregnere</b></div>
        <div class="mn-main">${badge(6)}Noter, øvelser, opgaver og lommeregnere vises her.</div>
      </div>`
    );
  }

  function quizFigure() {
    const html = `<div class="panel">
      <div class="q-text">Hvilken prescaler giver TCNT0 et trin hvert 4 µs ved 16 MHz?</div>
      <ol class="options">
        <li><span class="opt wrong">${badge(1)}<span class="letter">A</span><span class="txt">8</span></span><div class="why wrong"><strong>✗ Dit svar:</strong> 8 / 16 MHz = 0,5 µs.</div></li>
        <li><span class="opt correct">${badge(2)}<span class="letter">B</span><span class="txt">64</span></span><div class="why correct"><strong>✓ Rigtigt svar:</strong> 64 / 16 MHz = 4 µs.</div></li>
        <li><span class="opt"><span class="letter">C</span><span class="txt">256</span></span><div class="why">${badge(3)}<strong>Hvorfor ikke:</strong> 256 / 16 MHz = 16 µs.</div></li>
      </ol>
      <div class="result-banner bad">✗ Forkert</div>
      <div class="actions"><span class="btn primary">Næste spørgsmål →</span><span class="btn">${badge(4)}Åbn noter til dette emne</span></div>
    </div>`;
    return fig('Et besvaret spørgsmål (eksempel)', html);
  }

  function drillFigure() {
    const html = `<div class="panel">
      <div class="q-text">Hvor lang tid tager løkken? (f_cpu = 16 MHz)</div>
      <pre class="code"><code>        LDI  R16,50
LOOP:   NOP
        DEC  R16
        BRNE LOOP</code></pre>
      <div class="form"><div class="field train-field"><label>${badge(1)}Tid <span class="muted small">(i µs)</span></label><span class="gap-input correct mn-input">12,5</span><span class="gap-feedback">✓ Rigtigt</span></div></div>
    </div>
    <div class="result-banner ok">✓ Rigtigt!</div>
    <div class="panel"><strong>${badge(2)}Løsning trin for trin</strong><ol class="steps"><li>${APP.math.step('Løkke: (50 − 1) · (2 + 2) + (2 + 1) = 199 cyklusser')}</li><li>${APP.math.step('Total = 1 + 199 = 200 cyklusser')}</li><li>${APP.math.step('Tid = 200 / 16 000 000 Hz = 12,5 µs')}</li></ol></div>
    <div class="actions"><span class="btn primary">${badge(3)}Næste opgave →</span><span class="btn">Sværere: …</span></div>`;
    return fig('En træningsopgave efter "Tjek svar" (eksempel)', html);
  }

  // ---------- pages ----------
  const PAGES = [
    {
      slug: 'kom-i-gang',
      title: 'Kom i gang',
      body: () => `
        <p class="lead">MSYS Trainer er en træner til MSYS-eksamen: AVR C og assembly på ATmega2560. Den har noter, øvelser, nye opgaver hver gang, lommeregnere og opslag.</p>
        <ul>
          <li><strong>Virker uden internet.</strong> Åbn <code>index.html</code> i Edge, Chrome eller Firefox. Der er intet login.</li>
          <li><strong>Dit fremskridt gemmes i browseren</strong> på den computer. Brug <strong>⬇ Eksportér</strong> for at gemme det som en fil og <strong>⬆ Importér</strong> for at hente det igen, fx på en anden computer.</li>
          <li><strong>Materialet kan have fejl.</strong> De kendte står under <a href="#/forbehold">Forbehold</a>. Tjek altid med slides.</li>
        </ul>
        ${appFigure()}
        ${legend([
          'Topmenuen: de store dele af appen.',
          '<strong>Fejl</strong> tæller de spørgsmål og opgaver, du har svaret forkert på.',
          'Gem og hent dit fremskridt som en fil.',
          'Skift mellem lyst og mørkt tema.',
          'Sidemenuen. Klik på en <strong>fed overskrift</strong> for at folde den sammen eller ud. Appen husker det.',
          'Indholdet.',
        ])}`,
    },
    {
      slug: 'lektioner',
      title: 'Lektioner og quiz',
      body: () => `
        <p class="lead">Hver lektion har tre faner: <strong>Noter</strong>, <strong>Øvelser</strong> og <strong>Fejl</strong>.</p>
        <ul>
          <li><strong>Noter:</strong> lektionens stof med formler og figurer.</li>
          <li><strong>Øvelser:</strong> multiple choice og "udfyld hullerne". Huller kan du skrive i eller fylde ved at trække brikker (⌨ / ✋). Appen husker dit valg.</li>
          <li><strong>Fejl:</strong> de spørgsmål fra lektionen, du har svaret forkert på. Svarer du rigtigt senere, forsvinder de. <strong>Fejl</strong> i topmenuen samler alle, og <strong>Øv alle fejl</strong> tager dem som én runde.</li>
        </ul>
        ${quizFigure()}
        ${legend([
          'Dit svar. Rødt betyder forkert.',
          'Det rigtige svar er grønt.',
          'Hver mulighed får en kort forklaring på, hvorfor den er rigtig eller forkert.',
          'Ved forkert svar kan du åbne noterne lige der, hvor emnet står. <strong>Tilbage til øvelsen</strong> bringer dig tilbage til samme spørgsmål.',
        ])}`,
    },
    {
      slug: 'traening',
      title: 'Træning',
      body: () => `
        <p class="lead">Under <a href="#/traening">Træning</a> laver appen nye opgaver hver gang, i niveauer fra let til svær: cyklusser og løkketid i assembly, AVR C (timere, løkker, typer), timere med metoden "antal trin først", stacken og talsystemer.</p>
        <p>Timer-opgaverne (Normal og CTC) har knappen <strong>Se det i simulatoren</strong>, der åbner timer-simulatoren med opgavens egne tal.</p>
        <h2>Prøveeksamen</h2>
        <p><a href="#/eksamen">Prøveeksamen</a> i topmenuen giver 22 multiple choice-spørgsmål med samme emner og point som et rigtigt sæt, men med nye tal hver gang. Vælg sæt: <strong>Som eksamen F23</strong> (214 point), <strong>Som testeksamen 2026</strong> (216 point), <strong>Genererede spørgsmål</strong> (22 nye spørgsmålstyper om emner, eksamenssættene ikke dækker, lavet af AI ud fra noterne), <strong>Genererede spørgsmål 2</strong> (22 spørgsmålstyper mere, fx talsystemer, C-typer, LDS/STS, CLKPR, ISR i assembly og MUX5), <strong>Genererede spørgsmål 3</strong> (22 typer mere, mest "læs koden, hvad sker der?"), <strong>Blandet (F23 + 2026)</strong> eller <strong>Blandet (alle sæt)</strong>. Ligger der tidligere eksamensopgaver på computeren, står de i deres egen gruppe nedenunder. Vælg også, om du vil se svarene <strong>efter aflevering</strong> (som til eksamen) eller <strong>med det samme</strong> efter hvert spørgsmål. Valgene huskes til næste gang. Svar på alle, tryk <strong>Aflever</strong>, og se point, rigtige svar og løsningen under hvert spørgsmål. Numrene i bjælken øverst hopper til et spørgsmål. <strong>⏸ Pause</strong> ved tiden stopper uret og skjuler spørgsmålene, til du trykker <strong>▶ Fortsæt</strong>. Dine afleverede sæt gemmes. Tryk <strong>Se svar på tidligere forsøg</strong> på siden Prøveeksamen og derefter <strong>Se svar</strong> for at se, hvad du svarede, hvad det rigtige svar var, og hvorfor. Du kan også vise kun de forkerte eller tage samme sæt igen.</p>
        <ul>
          <li>Skriv svaret og tryk <kbd>Enter</kbd> eller <strong>Tjek svar</strong>. Derefter får du hele løsningen trin for trin.</li>
          <li>Forkerte opgaver kommer på <strong>Fejl</strong>-listen og kan tages om med de samme tal.</li>
          <li>Knappen <strong>🧮 Lommeregner</strong> nederst til højre åbner lommeregneren og formlerne ved siden af opgaven.</li>
        </ul>
        ${drillFigure()}
        ${legend(['Svarfeltet. Enheden står i parentes.', 'Hele mellemregningen.', 'En ny opgave af samme slags, eller gå et niveau op.'])}
        <h2>Sådan skriver du svar</h2>
        <table class="data mn-table">
          <tr><th>Slags</th><th>Eksempler</th></tr>
          <tr><td>Heltal</td><td><code>124</code> · <code>0x7C</code> · <code>0b0111 1100</code> · <code>$7C</code> · <code>-5</code></td></tr>
          <tr><td>Binært felt</td><td><code>0b0100 0010</code> eller <code>01000010</code></td></tr>
          <tr><td>Hex-felt</td><td><code>0x3F</code> · <code>$3F</code> · <code>3F</code></td></tr>
          <tr><td>Tid og frekvens</td><td><code>1,5 ms</code> · <code>250 µs</code> (eller <code>us</code>) · <code>2 kHz</code>. Uden enhed bruges feltets enhed. 1 % afvigelse godkendes.</td></tr>
          <tr><td>Procent</td><td><code>25</code> eller <code>25 %</code> (±0,6 point)</td></tr>
          <tr><td>Antal gennemløb</td><td>et tal, eller <code>uendelig</code> hvis løkken aldrig stopper</td></tr>
        </table>
        <p class="muted small">Brug dansk komma (1,5). Mellemrum i tal er ligegyldige.</p>`,
    },
    {
      slug: 'stak',
      title: 'Simulering',
      body: () => `
        <p class="lead">Under <a href="#/simulering">Simulering</a> går du kode igennem trin for trin og ser registrene ændre sig. Der er syv simulatorer: <strong>Stack</strong>, <strong>Timer: Normal mode</strong>, <strong>Timer: CTC mode</strong>, <strong>ADC</strong>, <strong>PWM</strong>, <strong>UART</strong> og <strong>Interrupt</strong>. Piletasterne → ← går frem og tilbage i dem alle. Med <strong>▶ Afspil</strong> kører programmet af sig selv, så du kan følge ændringerne på skærmen. Vælg Langsom, Normal eller Hurtig ved siden af, og tryk <strong>⏸ Pause</strong> (eller en piletast) for at stoppe.</p>
        <h2>Stack</h2>
        <p><a href="#/simulering/stak">Stack-simulatoren</a> kører assembly én instruktion ad gangen og viser, hvad der sker med SP og stacken i RAM. Vælg et af de 10 eksempler, eller skriv din egen kode.</p>
        ${visualiserFigure()}
        ${legend([
          '<strong>Næste ▶</strong> og <strong>◀ Tilbage</strong> går ét trin frem eller tilbage. Piletasterne → ← gør det samme, og <kbd>Home</kbd>/<kbd>End</kbd> springer til start eller slut.',
          'Hvad den seneste instruktion gjorde, med de rigtige tal.',
          'Programmet: <strong>✓</strong> er lige udført, og <strong>▶</strong> kører som det næste. Venstre kolonne er <strong>ord-adresser</strong> i programhukommelsen. CALL og JMP fylder 2 ord, alt andet 1. Dem bruger du, når du skal finde en returadresse.',
          'Stacken i RAM fra RAMEND (0x21FF) og nedad. <strong>◀ SP</strong> peger på næste <em>ledige</em> byte. <strong>Lagt der af</strong> viser, hvem der skrev byten, fx R16 eller retur lav/høj.',
          'Registrene. SP er SPH:SPL. <strong>Kald-dybde</strong> er antal CALL eller interrupts, der ikke er vendt tilbage endnu.',
        ])}
        <h2>De to regler</h2>
        <div class="mn-rules">
          <div class="callout info"><strong>PUSH Rr:</strong> skriv Rr der, hvor SP peger, <em>derefter</em> SP − 1.</div>
          <div class="callout info"><strong>POP Rd:</strong> SP + 1 <em>først</em>, derefter læs byten ind i Rd.</div>
        </div>
        ${pushPopFigure()}
        <p>CALL gør det samme som to PUSH: den lægger returadressen (adressen <em>efter</em> CALL) på stacken, lav byte først. RET henter den med to POP. Derfor skal alle PUSH i en subrutine have en POP i <strong>omvendt rækkefølge</strong> før RET.</p>
        <h2>Farverne</h2>
        ${colourFigure()}
        <h2>2 eller 3 bytes pr. CALL</h2>
        <p>Slides regner med 2 bytes returadresse. Det skal du bruge til eksamen, og det er standardvalget. En rigtig ATmega2560 bruger 3 bytes, fordi dens PC er 22 bit. Vælg 3 bytes for at se forskellen.</p>
        <h2>Skriv din egen kode</h2>
        <ul>
          <li>Åbn <strong>Skriv din egen kode</strong> nederst og tryk <strong>Kør koden</strong>.</li>
          <li>Instruktioner: LDI, MOV, CLR, SER, INC, DEC, PUSH, POP, CALL, RCALL, RET, RETI, RJMP, JMP, LDS, STS, OUT/IN SPH/SPL, NOP, SEI og CLI. Labels skrives <code>NAVN:</code>, kommentarer med <code>;</code>, og <code>.ORG</code> flytter adressen.</li>
          <li><code>INT ISR</code> er ikke en rigtig instruktion. Den viser, hvor et interrupt rammer: PC gemmes på stacken, I slås fra, og den hopper til ISR.</li>
          <li>Fra en stack-opgave i Træning åbner knappen <strong>Gå koden igennem i Stack-visualiseren</strong> opgavens egen kode.</li>
        </ul>
        <h2>Når stack-simulatoren stopper med en fejl</h2>
        <table class="data mn-table">
          <tr><th>Besked</th><th>Betyder</th></tr>
          <tr><td>SP er ikke sat op</td><td>PUSH eller CALL før SPH og SPL er skrevet. Sæt SP til RAMEND først.</td></tr>
          <tr><td>POP med tom stack / RET med tom stack</td><td>Flere POP end PUSH, eller RET uden CALL.</td></tr>
          <tr><td>RET læser bytes, der aldrig er skrevet</td><td>Returadressen er tilfældig, typisk fordi en PUSH mangler sin POP.</td></tr>
          <tr><td>Ingen instruktion på den adresse</td><td>RET eller et hop gik til en forkert adresse. Programmet "kører vildt".</td></tr>
          <tr><td>Stack overflow</td><td>SP er kommet under SRAM (0x0200). Det sker typisk ved uendelig rekursion.</td></tr>
        </table>
        <h2>Timer: Normal og CTC</h2>
        <p>Koden er C-koden fra noterne: delay-metoden i 5 trin (L13) og CTC med toggle og compare-interrupt (L14). Vælg et eksempel, eller åbn <strong>Egne værdier</strong> og vælg timer, f_cpu, prescaler og TCNT eller OCR.</p>
        <table class="data mn-table">
          <tr><th>Knap</th><th>Gør</th></tr>
          <tr><td>Næste ▶</td><td>Kører næste linje. Venter CPU'en på flaget, hopper den til næste overflow eller match.</td></tr>
          <tr><td>+1 trin / +10 trin</td><td>Lader timeren tælle 1 eller 10 trin, så du kan se TCNT gå op.</td></tr>
          <tr><td>▶ Afspil</td><td>Tæller af sig selv, så ét delay eller ét match tager ca. 2 sekunder.</td></tr>
        </table>
        <p><strong>Regnestykket</strong> viser "antal trin først" med tallene, og hvor mange trin der er talt indtil nu. <strong>Grafen</strong> viser TCNT over tid som en savtand, og i CTC også firkantsignalet på OC-benet. Fejl-eksemplerne viser, hvad der sker, hvis flaget ikke nulstilles, eller DDR ikke er sat.</p>
        <h2>ADC</h2>
        <p>Manuel start fra L19. Under konverteringen viser <strong>Næste</strong> successiv approksimation én bit ad gangen: bit 9 (512) prøves først, og bitten beholdes, hvis tallet ikke bliver for stort. Skalaen nedenunder viser de tal, der stadig er mulige. Regnestykket bruger formlen fra forelæsningen (V_in · 1023 / V_ref), og der vises ADC-clock og antal clocks (25 første gang, derefter 13).</p>
        <h2>PWM</h2>
        <p>Fast PWM og Phase Correct fra L15. <strong>Næste</strong> hopper til næste hændelse: compare match, TOP eller BOTTOM. Træk i <strong>OCR-skyderen</strong> og se, at duty cycle ændres, mens frekvensen står stille. Grafen viser TCNT med OCR-linjen og benet nedenunder, så du kan se, at benet skifter præcis, hvor TCNT krydser OCR.</p>
        <h2>UART</h2>
        <p>Send-koden fra L17-18. <strong>Næste</strong> kører én linje, eller sender én bit på TX-linjen, når tegnet er på vej ud. Registrene viser UDR0, skifteregistret og flagene UDRE0, TXC0 og RXC0. Prikkerne på grafen er, hvor modtageren sampler. Med eksemplet <em>modtager på 4800 baud</em> ser du, hvorfor begge sider skal have samme baud rate.</p>
        <h2>Interrupt</h2>
        <p>INT0 fra L16 i C eller assembly. Kør opsætningen med <strong>Næste</strong>, og tryk så på knappen <strong>Tryk på knappen (PD0)</strong>. Derefter går Næste gennem sekvensen fra slide 403: PC på stacken, vektoren, ISR'en og RETI. Sekvensen og stacken vises ved siden af koden. Eksemplerne viser de fire ISC-indstillinger, prioritet mellem to interrupts og fejlene <em>sei() glemt</em>, <em>EIMSK glemt</em> og <em>RET i stedet for RETI</em>.</p>`,
    },
    {
      slug: 'lommeregnere',
      title: 'Lommeregnere',
      body: () => `
        <p class="lead">Under <a href="#/lommeregnere">Lommeregnere</a> er der <strong>Formler</strong>, <strong>Programmør-lommeregneren</strong> og nogle værktøjer. På opgavesider åbner <strong>🧮 Lommeregner</strong> nederst til højre de to første ved siden af opgaven.</p>
        <h2>Formler</h2>
        <p>Alle formlerne til timere, PWM, UART, ADC og cyklusser på én side. Søg (fx <em>baud</em>, <em>OCR</em>, <em>duty</em>), eller vælg et emne.</p>
        ${formulaFigure()}
        ${legend([
          '<strong>Find</strong>: vælg, hvad du vil regne ud. Ved siden af står, hvad hver variabel betyder.',
          'Skriv tallene direkte i formlen, med enhed: <code>16 MHz</code>, <code>1 kHz</code>, <code>500 µs</code>. Klik på symbolet over et felt for at finde det i stedet.',
          'Resultatet. Det er grønt, eller orange hvis der er en advarsel, fx hvis værdien ikke passer i registret.',
          'Prescaler <strong>auto</strong> vælger den mindste prescaler, der får registerværdien til at passe. Valgt timer bestemmer MAX og hvilke prescalere der findes.',
          'Mellemregning med tallene sat ind. Prescaler-tabel, graf og C-kode kan foldes ud.',
        ])}
        <h2>Programmør-lommeregner</h2>
        ${programmerFigure()}
        ${legend([
          'Ordbredde (8, 16 eller 32 bit) og fortolkning. Signed påvirker DEC-visningen samt ÷, mod og >> (aritmetisk skift).',
          'Det du skriver, og den igangværende regning.',
          'Samme værdi i HEX, DEC, OCT, BIN og Gray-kode, plus BCD. Klik på en linje for at skrive i det talsystem.',
          'Bit-rækken. Klik på en bit for at slå den til eller fra.',
          'Tasterne. Tastaturet virker også: 0–9, A–F, + − * / %, &amp; | ^ ~, &lt; og &gt; (skift), <kbd>Enter</kbd> og <kbd>Backspace</kbd>.',
          'Hver udregning med mellemregning og flag som i SREG: <strong>C</strong> mente/lån, <strong>V</strong> signed overflow, <strong>N</strong> negativ, <strong>Z</strong> nul.',
        ])}
        <h2>Værktøjer</h2>
        <ul>
          <li><strong>Cyklustæller:</strong> indlejrede DEC/BRNE-løkker (op til 3), med slide-eksemplerne som forudindstillinger.</li>
          <li><strong>Register-hjælper:</strong> vælg timer, mode, prescaler og COM, og få bits i TCCRnA/B og færdig C-kode.</li>
          <li><strong>Aflæs register:</strong> den modsatte vej. Klik på bittene, eller skriv værdien, og se, hvad de betyder. Virker for timere, ADC, UART og eksterne interrupts.</li>
          <li><strong>Læs timerkode:</strong> skriv TCCRnA/B, OCRn og TCNTn, og få mode, frekvens, tid og duty.</li>
        </ul>`,
    },
    {
      slug: 'opslag',
      title: 'Opslag og Forbehold',
      body: () => `
        <h2>Opslag</h2>
        <p><a href="#/opslag">Opslag</a> samler instruktioner med cyklusser, registre, timertabeller og formler. Skriv i søgefeltet, fx <em>BRNE</em>, så vises kun de rækker, der matcher.</p>
        <p><strong>Klikbare registernavne:</strong> overalt i appen (noter, løsninger, træning og simulatorer) er register- og bitnavne som <code>TCCR0B</code>, <code>WGM02:00</code>, <code>ADMUX</code> og <code>UCSR0C</code> understreget med prikker. Klik på et, så åbner et vindue med registrets bittabel (de nævnte bit er fremhævet), hvad bittene gør, og links til det afsnit i lektionen, der forklarer det. <a href="#/opslag/timer-bits">Timer-bits</a> under Opslag har alle timertabellerne på én side.</p>
        <h2>Forbehold</h2>
        <p><a href="#/forbehold">Forbehold</a> er listen over kendte fejl og uklarheder i noter og spørgsmål. Selve indholdet er ikke rettet, så tjek listen, hvis et svar virker forkert.</p>
        <h2>Fejl</h2>
        <p><a href="#/fejl">Fejl</a> samler alt, du har svaret forkert på: spørgsmål fra lektionerne og træningsopgaver. Tag dem om, indtil listen er tom.</p>`,
    },
  ];

  function page(main, slug) {
    const i = Math.max(0, PAGES.findIndex((p) => p.slug === slug));
    const p = PAGES[i];
    const prev = PAGES[i - 1];
    const next = PAGES[i + 1];
    main.innerHTML = `
      <div class="badges"><span class="badge">Manual</span><span class="muted small">${i + 1} af ${PAGES.length}</span></div>
      <h1>${esc(p.title)}</h1>
      <div class="manual">${p.body()}</div>
      <div class="actions mn-nav">
        ${prev ? `<a class="btn" href="#/manual/${prev.slug}">← ${esc(prev.title)}</a>` : ''}
        ${next ? `<a class="btn primary" href="#/manual/${next.slug}">${esc(next.title)} →</a>` : ''}
      </div>`;
    return p.slug;
  }

  APP.manual = { PAGES, page };
})(this);
