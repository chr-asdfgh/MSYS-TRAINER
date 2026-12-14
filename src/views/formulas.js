// "Formler": every formula as a card. The formula is drawn with input boxes in place of its
// variables; the column on the left names and explains each variable, and its ◉ picks the one
// to find. APP.formulaView.card(el, id) draws one card anywhere (also used by the pop-up).
(function (g) {
  'use strict';
  const APP = g.APP;
  const M = g.MSYS;
  const FX = M.formulas;
  const F = M.format;
  const T = M.timers;
  const { md } = APP;
  const esc = md.escapeHtml;
  const pretty = (s) => APP.math.prettyText(s);

  const TIMER_OPTIONS = [0, 1, 2, 3, 4, 5].map((n) => {
    const t = T.timerInfo(n);
    return { v: n, t: `Timer ${n} (${t.bits} bit${n === 2 ? ', egne prescalere' : ''})` };
  });

  // Values per formula, kept while the app is open (page and pop-up share them).
  const memory = {};
  function stateOf(f) {
    if (!memory[f.id]) memory[f.id] = { inputs: Object.assign({}, f.defaults), unknown: f.unknown, timer: 0, last: null };
    return memory[f.id];
  }

  // ---------- drawing the formula ----------
  function slot(f, st, k) {
    const def = f.vars[k];
    const sym = `<button type="button" class="fx-sym" data-pick="${k}" title="${esc(def.name)}${def.kind === 'max' ? '' : ' – klik for at finde denne'}">${pretty(def.sym)}</button>`;
    if (def.kind === 'max') return `<span class="fx-slot fixed"><span class="fx-sym">${pretty(def.sym)}</span><span class="fx-fixed" data-max>${T.timerInfo(st.timer).max}</span></span>`;
    if (k === st.unknown) return `<span class="fx-slot unk" data-slot="${k}">${sym}<output class="fx-res" data-res>?</output></span>`;
    if (def.kind === 'presc' || def.kind === 'adcps') {
      const list = FX.prescList(def, { timer: st.timer });
      const cur = String(st.inputs[k] || 'auto');
      const opts = ['auto', ...list].map((n) => `<option value="${n}" ${String(n) === cur ? 'selected' : ''}>${n}</option>`).join('');
      return `<span class="fx-slot" data-slot="${k}">${sym}<select data-in="${k}" aria-label="${esc(def.name)}">${opts}</select></span>`;
    }
    const ph = def.kind === 'q' ? def.unit : def.kind === 'pct' ? '%' : def.unit || '';
    return `<span class="fx-slot" data-slot="${k}">${sym}<input type="text" data-in="${k}" value="${esc(st.inputs[k] || '')}" placeholder="${esc(ph)}" autocomplete="off" spellcheck="false" aria-label="${esc(def.name)}"></span>`;
  }
  function lay(f, st, n) {
    if (typeof n === 'string') return f.vars[n] ? slot(f, st, n) : `<span class="fx-lit">${esc(n)}</span>`;
    const [type, ...rest] = n;
    if (type === 'frac') return `<span class="fx-frac"><span class="fx-num">${lay(f, st, rest[0])}</span><span class="fx-den">${lay(f, st, rest[1])}</span></span>`;
    if (type === 'paren') return `<span class="fx-row"><span class="fx-paren">(</span>${lay(f, st, rest[0])}<span class="fx-paren">)</span></span>`;
    if (type === 'pow') return `<span class="fx-pow">${lay(f, st, rest[0])}<span class="fx-sup">${lay(f, st, rest[1])}</span></span>`;
    return `<span class="fx-row">${rest.map((x) => lay(f, st, x)).join('')}</span>`;
  }

  function varTable(f, st) {
    const rows = Object.entries(f.vars)
      .map(([k, d]) => {
        const can = !!f.solve[k];
        const isU = k === st.unknown;
        const extra = d.kind === 'max' ? ` = <span class="mono" data-max>${T.timerInfo(st.timer).max}</span>` : '';
        return `<tr class="${isU ? 'is-unk' : ''}">
          <td>${can ? `<input type="radio" name="fx-u-${f.id}" value="${k}" ${isU ? 'checked' : ''} aria-label="Find ${esc(d.name)}">` : ''}</td>
          <td class="fx-vsym">${pretty(d.sym)}</td>
          <td><strong>${esc(d.name)}</strong>${extra}${d.unit && d.kind !== 'pct' ? ` <span class="muted small">[${esc(d.unit)}]</span>` : ''}<div class="muted small">${pretty(d.descFor ? d.descFor(st.timer) : d.desc)}</div></td>
        </tr>`;
      })
      .join('');
    return `<table class="fx-vt"><thead><tr><th title="Find">Find</th><th colspan="2">Variabel</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  function cardHtml(f, st) {
    const timerSel = f.timer
      ? `<label class="fx-timer">Timer <select data-timer>${TIMER_OPTIONS.map((o) => `<option value="${o.v}" ${o.v === st.timer ? 'selected' : ''}>${esc(o.t)}</option>`).join('')}</select></label>`
      : '';
    return `
      <div class="fx-head"><h3>${esc(f.title)}</h3><a class="fx-anchor" href="#/formler/${f.id}" title="Link til formlen">#</a></div>
      <p class="muted small fx-desc">${pretty(f.desc)}</p>
      <div class="fx-body">
        <div class="fx-vars">${timerSel}${varTable(f, st)}</div>
        <div class="fx-right">
          <div class="fx-formula">${slot(f, st, f.lhs)}<span class="fx-eq">=</span>${lay(f, st, f.layout)}</div>
          <div class="fx-out" aria-live="polite"></div>
        </div>
      </div>`;
  }

  // ---------- results ----------
  function graphFor(f, r, st) {
    if (!APP.figures || !r.ok) return '';
    const v = r.values;
    const t = T.timerInfo(st.timer);
    if ((f.id === 'ctc-pin' || f.id === 'ctc-match') && Number.isInteger(v.ocr) && v.ocr >= 0 && v.ocr <= t.max) {
      const tm = ((v.ocr + 1) * v.N) / v.fcpu;
      return APP.figures.timerGraph({ kind: 'ctc', max: t.max, ocr: v.ocr, period: `match hver ${F.si(tm, 's')}`, pinPeriod: `ben-periode = 2 · ${F.si(tm, 's')} = ${F.si(2 * tm, 's')}` });
    }
    if ((f.id === 'duty-non' || f.id === 'duty-inv') && Number.isInteger(v.ocr) && Number.isInteger(v.top) && v.top > 0 && v.ocr >= 0) {
      return APP.figures.timerGraph({ kind: 'fast', top: v.top, ocr: v.ocr, inverting: f.id === 'duty-inv', period: 'T' });
    }
    if (f.id === 'pwm-fast' || f.id === 'pwm-phase') {
      return APP.figures.timerGraph({ kind: f.id === 'pwm-fast' ? 'fast' : 'phase', top: v.top, ocr: Math.round(v.top / 2), inverting: false, period: F.si(1 / v.f, 's') });
    }
    return '';
  }
  function codeFor(f, r, st) {
    if (!r.ok) return '';
    const v = r.values;
    const t = T.timerInfo(st.timer);
    const n = t.n;
    if (f.id === 'normal' && Number.isInteger(v.x) && v.x >= 0 && v.x <= t.max) {
      const regs = M.reghelper.buildRegisters({ timer: n, mode: 0, cs: v.N, com: {} });
      return `TCNT${n}  = ${v.x};            // ${F.hex(v.x, t.bits / 4)}\nTCCR${n}A = 0b00000000;     // Normal mode\nTCCR${n}B = ${F.binC(regs.values.tccrB, 8)};     // prescaler ${v.N}`;
    }
    if ((f.id === 'ctc-pin' || f.id === 'ctc-match') && Number.isInteger(v.ocr) && v.ocr >= 0 && v.ocr <= t.max) {
      const pin = f.id === 'ctc-pin';
      const regs = M.reghelper.buildRegisters({ timer: n, mode: t.bits === 8 ? 2 : 4, cs: v.N, com: pin ? { A: 1 } : {} });
      return (pin ? `DDR${t.pins.A[1]} |= (1<<${t.pins.A[2]});   // OC${n}A = ${t.pins.A} som udgang\n` : '') + `TCCR${n}A = ${F.binC(regs.values.tccrA, 8)};\nTCCR${n}B = ${F.binC(regs.values.tccrB, 8)};\nOCR${n}A  = ${v.ocr};`;
    }
    if (f.id === 'ubrr' && Number.isInteger(v.ubrr) && v.ubrr >= 0 && v.ubrr <= 4095) {
      return `UBRR0H = ${v.ubrr >> 8};\nUBRR0L = ${v.ubrr & 255};      // UBRR = ${v.ubrr}`;
    }
    return '';
  }

  function update(el, f, st) {
    const r = FX.solve(f.id, st.inputs, st.unknown, { timer: st.timer });
    st.last = r;
    const res = el.querySelector('[data-res]');
    if (res) {
      res.textContent = r.ok ? r.display.replace(/ /g, ' ') : '?';
      res.classList.toggle('bad', r.ok && r.warnings.length > 0);
    }
    // "auto → 64": the prescaler auto picked, shown in the box itself
    el.querySelectorAll('select[data-in] option[value=auto]').forEach((o) => {
      const k = o.parentElement.dataset.in;
      o.textContent = r.ok && r.values[k] ? `auto → ${r.values[k]}` : 'auto';
    });
    const out = el.querySelector('.fx-out');
    const u = f.vars[st.unknown];
    if (!r.ok) {
      const missing = /mangler/.test(r.error);
      out.innerHTML = `<div class="callout ${missing ? 'info' : 'bad'}">${missing ? 'ℹ Udfyld de andre felter: ' : '<strong>Kan ikke regne:</strong> '}${pretty(r.error)}</div>`;
      return;
    }
    const graph = graphFor(f, r, st);
    const code = codeFor(f, r, st);
    out.innerHTML = `
      <div class="fx-answer">${pretty(u.sym)} = <strong>${esc(r.display)}</strong>${r.rounded ? ` <span class="muted small">(præcis ${esc(F.num(r.exact, { maxDecimals: 4 }))})</span>` : ''}</div>
      ${r.warnings.map((w) => `<div class="callout warn">⚠ ${pretty(w)}</div>`).join('')}
      <details class="fx-more" open><summary>Mellemregning</summary><ol class="steps">${r.steps.map((s) => `<li>${APP.math.step(s)}</li>`).join('')}</ol></details>
      ${r.table ? `<details class="fx-more"><summary>${esc(r.table.title)}</summary><table class="data"><tr>${r.table.head.map((h) => `<th>${pretty(h)}</th>`).join('')}</tr>${r.table.rows.map((row) => `<tr class="${row.fits ? 'fit' : ''} ${row.pick ? 'pick' : ''}">${row.cells.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table><span class="small muted">Mindste prescaler der passer giver bedst opløsning.</span></details>` : ''}
      ${graph ? `<details class="fx-more"><summary>Graf</summary>${graph}</details>` : ''}
      ${code ? `<details class="fx-more"><summary>C-kode</summary><pre class="code"><code>${md.codeHtml(code)}</code></pre></details>` : ''}
      ${r.notes.map((n) => `<div class="callout info small">ℹ ${pretty(n)}</div>`).join('')}`;
  }

  // Draw one formula card into el (el gets class fx-card). Returns el.
  function card(el, id) {
    const f = FX.BY_ID[id];
    const st = stateOf(f);
    el.classList.add('fx-card');
    el.dataset.fx = id;
    el.dataset.card = id;
    const draw = () => {
      el.innerHTML = cardHtml(f, st);
      update(el, f, st);
    };
    const pick = (k) => {
      if (k === st.unknown || !f.solve[k]) return;
      // keep the answer: it becomes an input for the next direction
      if (st.last && st.last.ok) {
        st.inputs[st.unknown] = FX.inputText(f.vars[st.unknown], st.last.value);
        // an auto prescaler becomes the value it picked, so the new direction can be computed
        for (const [pk, d] of Object.entries(f.vars)) {
          if ((d.kind === 'presc' || d.kind === 'adcps') && pk !== k && String(st.inputs[pk] || 'auto').toLowerCase() === 'auto') st.inputs[pk] = String(st.last.values[pk]);
        }
      }
      st.unknown = k;
      draw();
      const next = el.querySelector('[data-in]');
      if (next && next.focus) next.focus({ preventScroll: true });
    };
    el.addEventListener('input', (e) => {
      const k = e.target.dataset && e.target.dataset.in;
      if (!k) return;
      st.inputs[k] = e.target.value;
      update(el, f, st);
    });
    el.addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.in) {
        st.inputs[t.dataset.in] = t.value;
        update(el, f, st);
      } else if (t.dataset.timer != null) {
        st.timer = Number(t.value);
        for (const [k, d] of Object.entries(f.vars)) {
          if (d.kind === 'presc' && st.inputs[k] !== 'auto' && !FX.prescList(d, st).includes(Number(st.inputs[k]))) st.inputs[k] = 'auto';
        }
        draw();
      } else if (t.type === 'radio' && t.name === `fx-u-${f.id}`) pick(t.value);
    });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pick]');
      if (b && el.contains(b)) pick(b.dataset.pick);
    });
    draw();
    return el;
  }

  // ---------- page ----------
  const pageState = { q: '', topic: '' };
  function page(main, params) {
    main.innerHTML = `
      <div class="badges"><a href="#/lommeregnere" class="small">← Alle lommeregnere</a></div>
      <h1>Formler</h1>
      <p class="lead">Skriv tallene direkte i formlen. Vælg i <strong>Find</strong>-kolonnen til venstre, hvad du vil regne ud. Resultatet og mellemregningen kommer, mens du skriver. Klik på et symbol i formlen for at finde det i stedet.</p>
      <div class="fx-tools">
        <input type="search" id="fx-search" placeholder="Søg: baud, OCR, duty, ADC, delay …" value="${esc(pageState.q)}" autocomplete="off" aria-label="Søg i formler">
        <span class="muted small" id="fx-count" aria-live="polite"></span>
      </div>
      <div class="fx-chips" role="group" aria-label="Emner">
        <button type="button" data-topic="" class="${pageState.topic ? '' : 'on'}">Alle</button>
        ${FX.TOPICS.map((t) => `<button type="button" data-topic="${t.id}" class="${pageState.topic === t.id ? 'on' : ''}">${esc(t.title)}</button>`).join('')}
      </div>
      ${FX.TOPICS.map((t) => `<section class="fx-topic" data-topic-sec="${t.id}"><h2>${esc(t.title)}</h2>${FX.FORMULAS.filter((f) => f.topic === t.id).map((f) => `<div id="fx-${f.id}" data-card="${f.id}"></div>`).join('')}</section>`).join('')}
      <p class="muted small">Indlejrede løkker, timerregistre og talsystemer (Programmør-lommeregneren) har deres egne værktøjer under <a href="#/lommeregnere">Lommeregnere</a>.</p>`;
    main.querySelectorAll('[data-card]').forEach((el) => card(el, el.dataset.card));
    const input = main.querySelector('#fx-search');
    const filter = () => {
      const hits = new Set(FX.search(pageState.q));
      let n = 0;
      main.querySelectorAll('[data-card]').forEach((el) => {
        const f = FX.BY_ID[el.dataset.card];
        const show = hits.has(f.id) && (!pageState.topic || f.topic === pageState.topic);
        el.hidden = !show;
        if (show) n++;
      });
      main.querySelectorAll('[data-topic-sec]').forEach((s) => (s.hidden = !s.querySelector('[data-card]:not([hidden])')));
      main.querySelector('#fx-count').textContent = pageState.q || pageState.topic ? (n ? `${n} formler` : 'Ingen formler matcher.') : '';
      main.querySelectorAll('.fx-chips button').forEach((b) => b.classList.toggle('on', b.dataset.topic === pageState.topic));
    };
    input.addEventListener('input', () => {
      pageState.q = input.value;
      filter();
    });
    main.querySelector('.fx-chips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-topic]');
      if (!b) return;
      pageState.topic = b.dataset.topic;
      filter();
    });
    if (params && params.id && FX.BY_ID[params.id]) {
      // show the linked formula even if a filter would hide it
      pageState.q = '';
      pageState.topic = '';
      input.value = '';
      filter();
      const el = main.querySelector(`#fx-${params.id}`);
      setTimeout(() => {
        el.scrollIntoView({ block: 'start' });
        el.classList.add('flash');
        setTimeout(() => el.classList.remove('flash'), 1600);
      }, 0);
    } else filter();
  }

  APP.formulaView = { page, card, memory };
})(this);
