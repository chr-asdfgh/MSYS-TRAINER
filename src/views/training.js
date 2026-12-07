// "Træning": generated exercises with typed answers and a full worked solution.
(function (g) {
  'use strict';
  const APP = g.APP;
  const TRAIN = g.TRAIN;
  const { md, store } = APP;
  const esc = md.escapeHtml;

  // Groups of exercise kinds. Each kind: { kind, title, desc, make(seed) }.
  function groups() {
    const out = [];
    const add = (title, desc, levels) => {
      if (!levels) return;
      out.push({ title, desc, kinds: Object.entries(levels).map(([kind, d]) => Object.assign({ kind }, d)) });
    };
    add('Assembly: cyklusser og løkketid', 'Tæl cyklusser i assemblykode, fra lige kode til indlejrede løkker, tid og baglæns.', TRAIN.asm && TRAIN.asm.LEVELS);
    add('AVR C: timing og typer', 'Tid og frekvens ud fra C-timerkode, hvor mange gange en løkke kører, og hvad der sker ved overløb.', TRAIN.c && TRAIN.c.KINDS);
    add('Timere: antal trin først', 'Normal, CTC, prescaler og PWM med metoden fra noterne (L13 §5b): regn antal trin, og oversæt så til TCNT, OCR, tid eller frekvens.', TRAIN.timer && TRAIN.timer.KINDS);
    add('Stack: PUSH, POP, CALL og RET', 'SP, hvad der ligger hvor i RAM, returadresser og typiske stack-fejl. Brug Stack-visualiseren til at se det trin for trin.', TRAIN.stack && TRAIN.stack.KINDS);
    add('Talsystemer og bits', 'Binær, hex, decimal, 2-komplement, addition med flag, BCD og bitoperationer.', TRAIN.num && TRAIN.num.KINDS);
    return out;
  }
  function findKind(kind) {
    for (const gr of groups()) {
      const i = gr.kinds.findIndex((k) => k.kind === kind);
      if (i >= 0) return { group: gr, def: gr.kinds[i], prev: gr.kinds[i - 1], next: gr.kinds[i + 1] };
    }
    return null;
  }
  APP.trainingKindTitle = (kind) => {
    const f = findKind(kind);
    return f ? `${f.group.title} · ${f.def.title}` : kind;
  };

  function statLine(kind) {
    const t = store.state.training[kind];
    if (!t || !t.attempts) return 'Ikke prøvet endnu';
    return `${t.correct} af ${t.attempts} rigtige (${Math.round((t.correct / t.attempts) * 100)} %)`;
  }

  // ---------- overview ----------
  function index(main) {
    main.innerHTML =
      `<h1>Træning</h1>
      <p class="lead">Nye, tilfældige opgaver hver gang. Skriv dit svar, og få hele mellemregningen bagefter. Forkerte opgaver kommer på fejllisten og kan tages om.</p>
      <p class="small">Vil du se det ske trin for trin? Prøv <a href="#/simulering">Simulering</a>: Stack, Timer (Normal og CTC) og ADC.</p>` +
      groups()
        .map(
          (gr) => `<h2>${esc(gr.title)}</h2><p class="muted">${esc(gr.desc)}</p>
        <div class="grid">${gr.kinds
          .map((k) => `<a class="card" href="#/traening/${k.kind}"><h3>${esc(k.title)}</h3><span class="small muted">${esc(k.desc)}</span><span class="small"><strong>${statLine(k.kind)}</strong></span></a>`)
          .join('')}</div>`
        )
        .join('');
  }

  // ---------- one exercise ----------
  const current = {}; // kind -> { ex, values, results }

  function drill(main, params) {
    const found = findKind(params.kind);
    if (!found) return APP.pages.notFound(main);
    const { group, def, prev, next } = found;
    let st = current[def.kind];
    if (params.seed) {
      const seed = Number(params.seed);
      if (!st || st.ex.seed !== seed || st.results) st = current[def.kind] = { ex: def.make(seed), values: {}, results: null, replay: true };
    } else if (!st || st.results || st.replay) {
      st = current[def.kind] = { ex: def.make(TRAIN.rng.newSeed()), values: {}, results: null };
    }
    render(main, group, def, prev, next, st);
  }

  function render(main, group, def, prev, next, st) {
    const ex = st.ex;
    const checked = !!st.results;
    const fields = ex.fields
      .map((f) => {
        const res = checked ? st.results[f.id] : null;
        const cls = res ? (res.ok ? 'correct' : 'wrong') : '';
        const hint = f.type === 'quantity' && f.unit ? `i ${f.unit}` : f.type === 'bin' ? 'binært' : f.type === 'hex' ? 'hex' : f.type === 'count' ? 'tal eller "uendelig"' : f.type === 'percent' ? '%' : f.type === 'flag' ? '0 eller 1' : '';
        return `<div class="field train-field">
          <label for="tf-${f.id}">${esc(f.label)}${hint ? ` <span class="muted small">(${hint})</span>` : ''}</label>
          <input type="text" id="tf-${f.id}" data-field="${f.id}" class="gap-input ${cls}" value="${esc(st.values[f.id] || '')}" autocomplete="off" spellcheck="false" ${checked ? 'disabled' : ''}>
          ${
            res
              ? res.ok
                ? '<span class="gap-feedback">✓ Rigtigt</span>'
                : `<span class="gap-feedback">✗ Rigtigt svar: <code>${esc(TRAIN.check.formatExpected(f))}</code></span>`
              : ''
          }
        </div>`;
      })
      .join('');

    let after = '';
    if (checked) {
      const ok = ex.fields.every((f) => st.results[f.id].ok);
      after = `
        <div class="result-banner ${ok ? 'ok' : 'bad'}">${ok ? '✓ Rigtigt!' : '✗ Ikke rigtigt'}</div>
        ${ex.annotated ? `<div class="panel"><strong>Koden med cyklusser pr. linje</strong><pre class="code"><code>${md.codeHtml(ex.annotated)}</code></pre></div>` : ''}
        <div class="panel"><strong>Løsning trin for trin</strong><ol class="steps">${ex.solution.map((s) => `<li>${ex.plainSolution ? md.renderInline(s) : APP.math.step(s)}</li>`).join('')}</ol></div>
        ${ex.figures && APP.stackFig ? `<div class="panel">${ex.figures.map((f) => APP.stackFig(f.snap, { title: f.title })).join('')}<div class="actions"><a class="btn" href="#/simulering/stak" data-act="visualise">Gå koden igennem i Stack-visualiseren →</a></div></div>` : ''}
        ${(ex.notes || []).map((n) => `<div class="callout info">ℹ ${md.renderInline(n)}</div>`).join('')}
        ${ex.sim && APP.simView ? `<div class="actions"><a class="btn" href="#/simulering/${ex.sim.mode}" data-act="simulate">Se det i simulatoren (${ex.sim.mode === 'normal' ? 'Normal mode' : 'CTC'}) →</a></div>` : ''}
        <div class="actions">
          <a class="btn primary" href="#/traening/${def.kind}" data-act="next">Næste opgave →</a>
          ${next ? `<a class="btn" href="#/traening/${next.kind}">Sværere: ${esc(next.title)}</a>` : ''}
        </div>`;
    } else {
      after = `<div class="actions"><button class="btn primary" data-act="check">Tjek svar</button><button class="btn" data-act="skip">Ny opgave</button><span class="muted small" data-msg></span></div>`;
    }

    main.innerHTML = `
      <div class="badges"><a href="#/traening" class="small">← Træning</a><span class="badge">${esc(group.title)}</span>${st.replay && store.state.trainingMistakes[def.kind + '|' + ex.seed] ? '<span class="badge bad">fra fejllisten</span>' : ''}</div>
      <h1>${esc(def.title)}</h1>
      <p class="lead">${esc(def.desc)}</p>
      <div class="actions" style="margin-top:0">
        ${prev ? `<a class="btn small" href="#/traening/${prev.kind}">← ${esc(prev.title)}</a>` : ''}
        ${next ? `<a class="btn small" href="#/traening/${next.kind}">${esc(next.title)} →</a>` : ''}
        <span class="muted small">${statLine(def.kind)}</span>
      </div>
      <div class="panel">
        <div class="q-text">${md.renderInline(ex.prompt)}</div>
        ${ex.code ? `<pre class="code"><code>${md.codeHtml(ex.code)}</code></pre>` : ''}
        <div class="form">${fields}</div>
      </div>
      ${after}`;

    const rerender = () => render(main, group, def, prev, next, st);
    const inputs = [...main.querySelectorAll('[data-field]')];
    const check = () => {
      for (const inp of inputs) st.values[inp.dataset.field] = inp.value;
      const results = {};
      for (const f of ex.fields) {
        results[f.id] = TRAIN.check.checkField(f, st.values[f.id]);
        if (results[f.id].error && !results[f.id].ok && (results[f.id].empty || results[f.id].value == null)) {
          main.querySelector('[data-msg]').textContent = `${f.label}: ${results[f.id].error}`;
          return;
        }
      }
      st.results = results;
      const ok = ex.fields.every((f) => results[f.id].ok);
      store.recordTraining(def.kind, ex.seed, ok);
      APP.refreshChrome();
      rerender();
    };
    inputs.forEach((inp, i) => {
      inp.addEventListener('input', () => (st.values[inp.dataset.field] = inp.value));
      inp.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (i < inputs.length - 1 && !inputs[i + 1].value) inputs[i + 1].focus();
        else check();
      });
    });
    const checkBtn = main.querySelector('[data-act="check"]');
    if (checkBtn) checkBtn.addEventListener('click', check);
    const skip = main.querySelector('[data-act="skip"]');
    if (skip) {
      skip.addEventListener('click', () => {
        current[def.kind] = { ex: def.make(TRAIN.rng.newSeed()), values: {}, results: null };
        if (location.hash !== `#/traening/${def.kind}`) location.hash = `#/traening/${def.kind}`;
        else drill(main, { kind: def.kind });
      });
    }
    const vis = main.querySelector('[data-act="visualise"]');
    if (vis) {
      vis.addEventListener('click', () => {
        const sv = APP.stackView.state;
        sv.exId = null;
        sv.code = ex.code;
        sv.retBytes = 2;
        sv.result = null;
      });
    }
    const simBtn = main.querySelector('[data-act="simulate"]');
    if (simBtn) simBtn.addEventListener('click', () => APP.simView.preset(ex.sim));
    const nextBtn = main.querySelector('[data-act="next"]');
    if (nextBtn) {
      nextBtn.focus({ preventScroll: true });
      nextBtn.addEventListener('click', (e) => {
        // same hash → hashchange would not fire
        if (location.hash === `#/traening/${def.kind}`) {
          e.preventDefault();
          drill(main, { kind: def.kind });
          g.scrollTo(0, 0);
        }
      });
    }
    if (!checked && inputs[0]) inputs[0].focus({ preventScroll: true });
  }

  APP.training = { index, drill, groups, current };
})(this);
