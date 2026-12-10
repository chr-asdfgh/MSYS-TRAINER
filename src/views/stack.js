// "Stack-visualiser": step through a small program and watch SP and the stack in RAM.
// Also exports APP.stackFig(snapshot) so the stack drills can draw the same picture.
(function (g) {
  'use strict';
  const APP = g.APP;
  const TRAIN = g.TRAIN;
  const { md } = APP;
  const esc = md.escapeHtml;
  const S = () => TRAIN.stacksim;
  const hex = (v, d) => (v == null ? '?' : S().hex(v, d));

  const INIT = `; Sæt stack pointeren til toppen af RAM
        LDI  R16,HIGH(RAMEND)
        OUT  SPH,R16
        LDI  R16,LOW(RAMEND)
        OUT  SPL,R16
`;

  const EXAMPLES = [
    {
      id: 'init',
      title: 'Sæt SP op',
      text: 'SP er 16 bit (SPH:SPL). Den skal pege på toppen af RAM (RAMEND = 0x21FF), fordi stacken vokser nedad. HIGH(RAMEND) = 0x21 og LOW(RAMEND) = 0xFF.',
      code: INIT,
    },
    {
      id: 'pushpop',
      title: 'PUSH og POP (L07)',
      text: 'PUSH skriver på adressen SP peger på og trækker 1 fra SP. POP lægger 1 til SP og læser. Sidst ind = først ud (LIFO).',
      code: INIT + `        LDI  R20,0x10
        LDI  R21,0x20
        LDI  R22,0x30
        PUSH R20
        PUSH R21
        PUSH R22
        POP  R21      ; R21 = 0x30
        POP  R0       ; R0  = 0x20
        POP  R20      ; R20 = 0x10
`,
    },
    {
      id: 'swap',
      title: 'Byt to registre (slide 119)',
      text: 'PUSH R30, PUSH R31, POP R30, POP R31: fordi POP tager den sidste først, bytter R30 og R31 værdi.',
      code: INIT + `        LDI  R30,30
        LDI  R31,31
        PUSH R30
        PUSH R31
        POP  R30
        POP  R31
`,
    },
    {
      id: 'call',
      title: 'CALL og RET',
      text: 'CALL lægger adressen på NÆSTE instruktion (returadressen) på stacken, 2 bytes på slides. RET henter den igen. CALL fylder 2 ord i programhukommelsen, så returadressen er CALL-adressen + 2.',
      code: INIT + `        CALL SUB
HERE:   RJMP HERE
SUB:    LDI  R20,0x55
        RET
`,
    },
    {
      id: 'save',
      title: 'Subrutine der gemmer registre',
      text: 'En subrutine gemmer de registre, den ødelægger, med PUSH og henter dem med POP i OMVENDT rækkefølge, lige før RET. Så ligger returadressen øverst igen, når RET kører.',
      code: INIT + `        LDI  R16,0xAA
        LDI  R17,0xBB
        CALL SUB
HERE:   RJMP HERE
SUB:    PUSH R16
        PUSH R17
        LDI  R16,1
        LDI  R17,2
        POP  R17
        POP  R16
        RET
`,
    },
    {
      id: 'nested',
      title: 'Indlejrede kald',
      text: 'MAIN kalder A, og A kalder B. Hver CALL lægger en ny returadresse oven på den forrige (2 bytes pr. niveau). RET tager altid den øverste, så B vender tilbage til A, og A til MAIN.',
      code: INIT + `        CALL A
HERE:   RJMP HERE
A:      NOP
        CALL B
        RET
B:      NOP
        RET
`,
    },
    {
      id: 'int',
      title: 'Interrupt (ISR og RETI)',
      text: '"INT ISR" er ikke en rigtig instruktion: den viser, hvor et interrupt rammer. Hardwaren gemmer PC (adressen på næste instruktion) på stacken, slår I fra og hopper til ISR. RETI henter adressen og slår I til igen.',
      code: INIT + `        SEI
        LDI  R20,1
        INT  ISR      ; <- her kommer et interrupt
        LDI  R20,2
HERE:   RJMP HERE
ISR:    PUSH R20
        LDI  R20,0xFF
        POP  R20
        RETI
`,
    },
    {
      id: 'bug-push',
      title: 'Fejl: PUSH uden POP',
      text: 'SUB laver PUSH men glemmer POP. RET tager så de 2 øverste bytes (R16 og den høje returbyte) som returadresse og hopper et helt forkert sted hen.',
      code: INIT + `        CALL SUB
HERE:   RJMP HERE
SUB:    PUSH R16
        RET           ; mangler POP R16 først!
`,
    },
    {
      id: 'bug-order',
      title: 'Fejl: POP i forkert rækkefølge',
      text: 'POP i samme rækkefølge som PUSH bytter registrene. Det skal være omvendt rækkefølge.',
      code: INIT + `        LDI  R16,0x11
        LDI  R17,0x22
        PUSH R16
        PUSH R17
        POP  R16      ; forkert: burde være R17
        POP  R17
`,
    },
    {
      id: 'bug-nosp',
      title: 'Fejl: SP ikke sat op',
      text: 'Slides: uden opsætning ved man ikke, hvor SP peger. Simulatoren stopper derfor ved første PUSH. (På en rigtig ATmega2560 starter SP på RAMEND efter reset ifølge databogen, men gør som slides: sæt den altid op.)',
      code: `        LDI  R16,0x42
        PUSH R16
`,
    },
  ];

  // ---------- the stack picture (shared with the drills) ----------
  // snap: a trace entry from stacksim. opts: { minRows, title }
  function stackFig(snap, opts) {
    opts = opts || {};
    const RAMEND = S().RAMEND;
    const written = Object.keys(snap.mem).map(Number).filter((a) => a > RAMEND - 64); // ignore variables far below the stack
    let bottom = Math.min(RAMEND - (opts.minRows || 6) + 1, ...(snap.sp != null ? [snap.sp - 1] : []), ...written.map((a) => a - 1));
    bottom = Math.max(bottom, RAMEND - 23);
    const changed = new Set(snap.changed.mem || []);
    const read = new Set(snap.changed.read || []);
    const rows = [];
    for (let a = RAMEND; a >= bottom; a--) {
      const has = snap.mem[a] != null || a in snap.mem;
      const used = snap.sp != null && a > snap.sp;
      const isSp = snap.sp === a;
      const cls = ['sf-row', used ? 'used' : 'free', changed.has(a) ? 'just-written' : '', read.has(a) ? 'just-read' : '', isSp ? 'is-sp' : ''].join(' ');
      const tag = snap.tags[a] || '';
      rows.push(`<div class="${cls}">
        <span class="sf-addr">${hex(a, 4)}${a === RAMEND ? ' <span class="sf-ramend">RAMEND</span>' : ''}</span>
        <span class="sf-cell">${has ? hex(snap.mem[a]) : '<span class="muted">··</span>'}</span>
        <span class="sf-tag">${used && tag ? esc(tag) : has && !used ? '<span class="muted">(gammel værdi)</span>' : ''}</span>
        <span class="sf-sp">${isSp ? '◀ SP' : ''}</span>
      </div>`);
    }
    const spText = snap.sp == null ? 'SP ikke sat' : `SP = ${hex(snap.sp, 4)}`;
    return `<figure class="stack-fig" aria-label="Stacken i RAM">
      ${opts.title ? `<figcaption>${esc(opts.title)}</figcaption>` : ''}
      <div class="sf-head"><span>Adresse</span><span>Byte</span><span>Lagt der af</span><span></span></div>
      ${rows.join('')}
      <div class="sf-foot">↓ stacken vokser nedad · ${spText}</div>
    </figure>`;
  }

  // ---------- page ----------
  const state = { exId: 'pushpop', code: null, retBytes: 2, pos: 0, result: null };

  function usedRegs(prog) {
    const set = new Set();
    prog.lines.forEach((l) => l.args.forEach((a) => {
      const m = String(a).match(/^R(\d{1,2})$/i);
      if (m) set.add(Number(m[1]));
    }));
    return [...set].sort((a, b) => a - b);
  }

  function runCode() {
    state.result = S().run(state.code, { retBytes: state.retBytes });
    state.pos = 0;
  }

  function page(main) {
    const ex = EXAMPLES.find((e) => e.id === state.exId) || { id: null, code: EXAMPLES[1].code, text: "Koden fra din træningsopgave (2 bytes pr. CALL som på slides). Tryk Næste og følg SP." };
    if (state.code == null) state.code = ex.code;
    if (!state.result) runCode();
    main.innerHTML = `
      <div class="badges"><a href="#/simulering" class="small">← Simulering</a><span class="badge">Stack</span></div>
      <h1>Stack-visualiser</h1>
      <p class="lead">Gå kode igennem én instruktion ad gangen, og se hvad der sker med SP og stacken i RAM. Vælg et eksempel, eller skriv din egen kode.</p>
      <div class="actions" style="margin-top:0" role="group" aria-label="Eksempler">${EXAMPLES.map(
        (e) => `<button class="btn small ${e.id === state.exId ? 'primary' : ''}" data-ex="${e.id}">${esc(e.title)}</button>`
      ).join('')}</div>
      <div class="callout info" id="sv-intro">${md.renderInline(ex.text)}</div>
      <div class="actions" style="margin-top:0">
        <span class="small">Returadresse pr. CALL:</span>
        <label class="small"><input type="radio" name="sv-ret" value="2" ${state.retBytes === 2 ? 'checked' : ''}> 2 bytes (slides, til eksamen)</label>
        <label class="small"><input type="radio" name="sv-ret" value="3" ${state.retBytes === 3 ? 'checked' : ''}> 3 bytes (rigtig ATmega2560)</label>
      </div>
      <div class="actions sv-controls">
        <button class="btn" data-go="first" title="Til start (Home)">⏮ Start</button>
        <button class="btn" data-go="prev" title="Et trin tilbage (←)">◀ Tilbage</button>
        <button class="btn primary" data-go="next" title="Næste trin (→)">Næste ▶</button>
        <button class="btn" data-go="last" title="Til slut (End)">Slut ⏭</button>
        ${APP.simView ? APP.simView.helpers.autoBtn() : ''}
        <span class="muted small" id="sv-pos"></span>
      </div>
      <div class="panel sv-desc" id="sv-desc" aria-live="polite"></div>
      <div class="sv-grid">
        <div class="panel sv-code"><strong>Program</strong><div id="sv-lines"></div></div>
        <div class="panel sv-stack" id="sv-stack"></div>
        <div class="panel sv-regs" id="sv-regs"></div>
      </div>
      <details class="panel sv-edit"><summary><strong>Skriv din egen kode</strong></summary>
        <p class="small muted">Kendte instruktioner: LDI, MOV, CLR, SER, INC, DEC, PUSH, POP, CALL, RCALL, RET, RETI, RJMP, JMP, OUT/IN SPH/SPL, NOP, SEI, CLI. "INT label" simulerer et interrupt. Labels skrives som <code>NAVN:</code>, kommentarer med <code>;</code>.</p>
        <textarea id="sv-src" rows="12" spellcheck="false">${esc(state.code)}</textarea>
        <div class="actions"><button class="btn primary" id="sv-run">Kør koden</button></div>
      </details>`;

    main.querySelectorAll('[data-ex]').forEach((b) =>
      b.addEventListener('click', () => {
        state.exId = b.dataset.ex;
        state.code = EXAMPLES.find((e) => e.id === state.exId).code;
        runCode();
        page(main);
      })
    );
    main.querySelectorAll('input[name="sv-ret"]').forEach((r) =>
      r.addEventListener('change', () => {
        state.retBytes = Number(r.value);
        const keep = state.pos;
        runCode();
        state.pos = Math.min(keep, state.result.trace.length - 1);
        draw(main);
      })
    );
    main.querySelector('#sv-run').addEventListener('click', () => {
      state.code = main.querySelector('#sv-src').value;
      runCode();
      draw(main);
    });
    main.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => go(main, b.dataset.go)));
    if (!g.__svKeys) {
      g.__svKeys = true;
      g.addEventListener('keydown', (e) => {
        const m = document.getElementById('main');
        if (!m || !m.querySelector('#sv-lines') || /INPUT|TEXTAREA/.test((e.target && e.target.tagName) || '')) return;
        const map = { ArrowRight: 'next', ArrowLeft: 'prev', Home: 'first', End: 'last' };
        if (map[e.key]) {
          e.preventDefault();
          go(m, map[e.key]);
        }
      });
    }
    draw(main);
  }

  function go(main, where) {
    const n = state.result.trace.length;
    if (where === 'first') state.pos = 0;
    else if (where === 'prev') state.pos = Math.max(0, state.pos - 1);
    else if (where === 'next') state.pos = Math.min(n - 1, state.pos + 1);
    else state.pos = n - 1;
    draw(main);
  }

  // The four parts of the visualiser for one step, as HTML (also used by the manual).
  function panels(r, pos) {
    const snap = r.trace[Math.min(pos, r.trace.length - 1)];
    const nextIdx = (() => {
      // the line that will run next (the one after this snapshot)
      const nx = r.trace[pos + 1];
      return nx ? nx.idx : null;
    })();
    const out = {};
    out.lines = r.prog.lines.length
      ? `<table class="sv-table"><tbody>${r.prog.lines
          .map(
            (l, i) => `<tr class="${i === snap.idx ? 'done-now' : ''} ${i === nextIdx ? 'next-up' : ''}">
          <td class="sv-addr">${l.op === 'INT' ? '' : hex(l.addr, 4)}</td>
          <td class="sv-label">${l.label ? esc(l.label) + ':' : ''}</td>
          <td class="sv-instr"><code>${esc(l.text.replace(/^[A-Za-z_][A-Za-z0-9_]*:\s*/, ''))}</code></td>
          <td class="sv-mark">${i === snap.idx ? '✓' : i === nextIdx ? '▶' : ''}</td></tr>`
          )
          .join('')}</tbody></table>
        <p class="small muted">Adresser er ord-adresser i programhukommelsen. CALL/JMP fylder 2 ord.</p>`
      : '<p class="muted">Intet program.</p>';
    out.stack = stackFig(snap, { title: 'Stacken (SRAM)' });
    const regs = usedRegs(r.prog);
    const changedRegs = new Set(snap.changed.regs || []);
    out.regs = `<strong>Registre</strong>
      <table class="sv-regtable"><tbody>
        ${regs.map((n) => `<tr class="${changedRegs.has(n) ? 'just-written' : ''}"><th>R${n}</th><td>${hex(snap.regs[n])}</td></tr>`).join('')}
        <tr class="sep ${snap.changed.sp ? 'just-written' : ''}"><th>SPH</th><td>${hex(snap.sph)}</td></tr>
        <tr class="${snap.changed.sp ? 'just-written' : ''}"><th>SPL</th><td>${hex(snap.spl)}</td></tr>
        <tr class="${snap.changed.sp ? 'just-written' : ''}"><th>SP</th><td><strong>${snap.sp == null ? 'ikke sat' : hex(snap.sp, 4)}</strong></td></tr>
        <tr><th>PC</th><td>${hex(snap.pc, 4)}</td></tr>
        <tr><th>I-flag</th><td>${snap.I}</td></tr>
        <tr><th>Kald-dybde</th><td>${snap.depth}</td></tr>
      </tbody></table>
      <p class="small muted">Brugt stack: ${snap.sp == null ? '–' : `${S().RAMEND - snap.sp} byte`} (RAMEND − SP)</p>`;
    const line = snap.idx != null ? r.prog.lines[snap.idx] : null;
    const isLast = pos === r.trace.length - 1;
    out.desc =
      `<div class="sv-step ${snap.error ? 'bad' : snap.warn ? 'warn' : ''}">${line ? `<code>${esc(line.text.replace(/^[A-Za-z_][A-Za-z0-9_]*:\s*/, ''))}</code> → ` : ''}${esc(snap.desc)}</div>` +
      (isLast ? `<div class="small ${r.error ? 'bad-text' : 'muted'}" style="margin-top:6px">${esc(r.error ? 'Programmet stoppede med en fejl.' : r.halted || '')}</div>` : '');
    return out;
  }

  function draw(main) {
    const r = state.result;
    const p = panels(r, state.pos);
    const isLast = state.pos === r.trace.length - 1;
    main.querySelector('#sv-lines').innerHTML = p.lines;
    main.querySelector('#sv-stack').innerHTML = p.stack;
    main.querySelector('#sv-regs').innerHTML = p.regs;
    main.querySelector('#sv-desc').innerHTML = p.desc;
    main.querySelector('#sv-pos').textContent = `Trin ${state.pos} af ${r.trace.length - 1}`;
    main.querySelector('[data-go="prev"]').disabled = state.pos === 0;
    main.querySelector('[data-go="first"]').disabled = state.pos === 0;
    main.querySelector('[data-go="next"]').disabled = isLast;
    main.querySelector('[data-go="last"]').disabled = isLast;
  }

  APP.stackFig = stackFig;
  APP.stackView = { page, EXAMPLES, state, panels };
})(this);
