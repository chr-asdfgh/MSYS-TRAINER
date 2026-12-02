// Practice sessions: one question at a time (MCQ and fill), feedback with "why" for every
// option, explanation, and a summary at the end. Sessions live in memory so you can open
// the notes and come back to the same place.
(function (g) {
  'use strict';
  const APP = g.APP;
  const { md, ui, store, content } = APP;

  const sessions = {};

  function createSession(key, opts) {
    sessions[key] = {
      key,
      title: opts.title,
      href: opts.href,
      backHref: opts.backHref,
      ids: opts.ids.slice(),
      index: 0,
      results: {},
      qstate: {},
    };
    return sessions[key];
  }

  function getSession(key, opts) {
    return sessions[key] || createSession(key, opts);
  }

  function sourceBadge(q) {
    if (q.source === 'slide') return `<span class="badge slide">slide${q.slide != null ? ' s. ' + q.slide : ''}</span>`;
    return '<span class="badge ny" title="Eget spørgsmål, ikke fra slides">ny</span>';
  }

  function headerHtml(s, q) {
    const n = s.ids.length;
    const pct = Math.round((s.index / n) * 100);
    const lesson = content.lessonById[q.lesson];
    const diff = '●'.repeat(q.difficulty) + '○'.repeat(3 - q.difficulty);
    return `
      <div class="q-progress">
        <span>Spørgsmål ${s.index + 1} af ${n}</span>
        <div class="progress"><div style="width:${pct}%"></div></div>
        <button class="btn small" data-act="restart" title="Start runden forfra">Start forfra</button>
      </div>
      <div class="badges">
        <span class="badge" title="${md.escapeHtml(lesson ? lesson.title : q.lesson)}">${md.escapeHtml(q.lesson)}</span>
        <span class="badge">${md.escapeHtml(q.topic)}</span>
        <span class="badge" title="Sværhedsgrad ${q.difficulty} af 3">${diff}</span>
        ${sourceBadge(q)}
        <span class="muted small" data-qid="${md.escapeHtml(q.id)}">${md.escapeHtml(q.id)}</span>
      </div>`;
  }

  function codeBlock(code) {
    return code ? `<pre class="code"><code>${md.codeHtml(code)}</code></pre>` : '';
  }

  // SPEC §9: questions about shield buttons get a help text about the different "SW" names.
  // Shown after answering, so it cannot give the answer away (e.g. "T0 = PD7").
  const BUTTON_RE = /\bSW\d|knap|\bT0\b|\bINT[23]\b/i;
  function buttonHelp(q) {
    const text = [q.question, q.code || '', q.explanation].concat((q.options || []).map((o) => o.text + ' ' + o.why)).join(' ');
    if (!BUTTON_RE.test(text)) return '';
    return '<div class="callout info button-help">ℹ <strong>Knapper på shieldet:</strong> "SW0–SW7 (PORTA)" er ikke det samme som tælleknappen T0 = PD7 (også kaldt SW0) eller INT2/INT3-knapperne på PD2/PD3.</div>';
  }

  function notesButton(q) {
    return `<a class="btn" href="#/lektion/${encodeURIComponent(q.lesson)}/noter" data-act="notes">📖 Åbn noter til dette emne</a>`;
  }

  function nextButton(s) {
    const last = s.index >= s.ids.length - 1;
    return `<button class="btn primary" data-act="next">${last ? 'Se resultat' : 'Næste spørgsmål →'}</button>`;
  }

  // ---------- MCQ ----------
  function renderMcq(s, q, st) {
    if (!st.order) st.order = ui.shuffle(q.options.map((o) => o.id));
    const answered = st.chosen != null;
    const byId = {};
    for (const o of q.options) byId[o.id] = o;
    const letters = 'ABCDEFGH';
    const items = st.order
      .map((oid, i) => {
        const o = byId[oid];
        let cls = '';
        if (answered) {
          if (oid === q.answer) cls = 'correct';
          else if (oid === st.chosen) cls = 'wrong';
        }
        const txtCls = ui.looksLikeCode(o.text) ? 'txt mono' : 'txt';
        let why = '';
        if (answered) {
          const label = oid === q.answer ? (oid === st.chosen ? '✓ Dit svar, rigtigt' : '✓ Rigtigt svar') : oid === st.chosen ? '✗ Dit svar' : 'Hvorfor ikke';
          const whyCls = oid === q.answer ? 'correct' : oid === st.chosen ? 'wrong' : '';
          why = `<div class="why ${whyCls}"><strong>${label}:</strong> ${md.renderInline(o.why)}</div>`;
        }
        return `<li>
          <button class="opt ${cls}" data-opt="${md.escapeHtml(oid)}" ${answered ? 'disabled' : ''}>
            <span class="letter">${letters[i]}</span><span class="${txtCls}">${md.renderInline(o.text)}</span>
          </button>${why}</li>`;
      })
      .join('');

    let feedback = '';
    if (answered) {
      const ok = st.chosen === q.answer;
      feedback = `
        <div class="result-banner ${ok ? 'ok' : 'bad'}">${ok ? '✓ Rigtigt!' : '✗ Forkert'}</div>
        <div class="callout info"><strong class="title">Forklaring</strong>${md.renderInline(q.explanation)}</div>
        ${buttonHelp(q)}
        <div class="actions">${nextButton(s)}${ok ? '' : notesButton(q)}</div>`;
    }
    return `
      <div class="q-text">${md.renderInline(q.question)}</div>
      ${codeBlock(q.code)}
      <ol class="options">${items}</ol>
      ${feedback}`;
  }

  // ---------- Fill ----------
  function gapWidth(gap) {
    const all = gap.accept.concat(gap.options).map((x) => String(x).length);
    return Math.max(4, ...all) + 2;
  }

  function renderFill(s, q, st) {
    if (!st.mode) st.mode = store.get('fillMode') === 'drag' ? 'drag' : 'type';
    if (!st.values) st.values = {};
    if (!st.chipOrder) {
      st.chipOrder = {};
      for (const gp of q.gaps) st.chipOrder[gp.id] = ui.shuffle(gp.options);
    }
    const gapById = {};
    for (const gp of q.gaps) gapById[String(gp.id)] = gp;
    const checked = !!st.results;

    const parts = q.code.split(/\{\{(\w+)\}\}/);
    let codeHtml = '';
    parts.forEach((part, i) => {
      if (i % 2 === 0) {
        codeHtml += md.codeHtml(part);
        return;
      }
      const id = part;
      const val = st.values[id] || '';
      const res = checked ? (st.results[id] ? 'correct' : 'wrong') : '';
      if (st.mode === 'type') {
        codeHtml += `<input class="gap-input ${res}" data-gap="${md.escapeHtml(id)}" size="${gapWidth(gapById[id])}" value="${md.escapeHtml(val)}" autocomplete="off" spellcheck="false" aria-label="Hul ${md.escapeHtml(id)}" ${checked ? 'disabled' : ''}>`;
      } else {
        codeHtml += `<span class="gap-drop ${val ? 'filled' : ''} ${res}" data-drop="${md.escapeHtml(id)}" tabindex="0" title="${checked ? '' : val ? 'Klik for at fjerne' : 'Træk en brik hertil'}">${val ? md.escapeHtml(val) : 'hul ' + md.escapeHtml(id)}</span>`;
      }
    });

    let trays = '';
    if (st.mode === 'drag') {
      trays =
        '<div class="trays">' +
        q.gaps
          .map((gp) => {
            const id = String(gp.id);
            const chips = st.chipOrder[id]
              .map((opt) => {
                const used = st.values[id] === opt;
                return `<span class="chip ${used ? 'used' : ''}" draggable="${checked ? 'false' : 'true'}" data-chip-gap="${md.escapeHtml(id)}" data-value="${md.escapeHtml(opt)}" ${checked ? 'disabled' : ''}>${md.codeHtml(opt)}</span>`;
              })
              .join('');
            return `<div class="tray"><span class="tray-label">Hul ${md.escapeHtml(id)}:</span>${chips}</div>`;
          })
          .join('') +
        '</div>';
    }

    const switcher = `
      <div class="actions">
        <div class="mode-switch" role="group" aria-label="Udfyldningsmåde">
          <button data-mode="type" class="${st.mode === 'type' ? 'active' : ''}" ${checked ? 'disabled' : ''}>⌨ Skriv svar</button>
          <button data-mode="drag" class="${st.mode === 'drag' ? 'active' : ''}" ${checked ? 'disabled' : ''}>✋ Træk og slip</button>
        </div>
        <span class="muted small">${st.mode === 'type' ? 'Store/små bogstaver og mellemrum er ligegyldige.' : 'Træk en brik til hullet, eller klik på brikken.'}</span>
      </div>`;

    let feedback = '';
    if (checked) {
      const ok = q.gaps.every((gp) => st.results[String(gp.id)]);
      const lines = q.gaps
        .map((gp) => {
          const id = String(gp.id);
          const mine = st.values[id] || '';
          if (st.results[id]) return `<div class="gap-feedback">✓ Hul ${md.escapeHtml(id)}: <code>${md.codeHtml(mine)}</code></div>`;
          const others = gp.accept.slice(1);
          return `<div class="gap-feedback">✗ Hul ${md.escapeHtml(id)}: du skrev <code>${md.codeHtml(mine || '(tomt)')}</code>, rigtigt er <code>${md.codeHtml(gp.accept[0])}</code>${
            others.length ? ` <span class="muted">(godkendes også: ${others.map((a) => `<code>${md.codeHtml(a)}</code>`).join(', ')})</span>` : ''
          }</div>`;
        })
        .join('');
      feedback = `
        <div class="result-banner ${ok ? 'ok' : 'bad'}">${ok ? '✓ Alle huller er rigtige!' : '✗ Ikke helt rigtigt'}</div>
        ${lines}
        <div class="callout info"><strong class="title">Forklaring</strong>${md.renderInline(q.explanation)}</div>
        <div class="actions">${nextButton(s)}${ok ? '' : notesButton(q)}</div>`;
    } else {
      feedback = `
        <div class="actions"><button class="btn primary" data-act="check">Tjek svar</button><span class="muted small" data-msg></span></div>`;
    }

    return `
      <div class="q-text">${md.renderInline(q.question)}</div>
      ${switcher}
      <pre class="code fill"><code>${codeHtml}</code></pre>
      ${trays}
      ${feedback}`;
  }

  // ---------- Summary ----------
  function renderSummary(s) {
    const n = s.ids.length;
    const right = s.ids.filter((id) => s.results[id] === true).length;
    const wrongIds = s.ids.filter((id) => s.results[id] === false);
    const pct = n ? Math.round((right / n) * 100) : 0;
    const rows = s.ids
      .map((id) => {
        const q = content.questionById[id];
        const r = s.results[id];
        const mark = r === true ? '<span class="badge ok">✓</span>' : r === false ? '<span class="badge bad">✗</span>' : '<span class="badge">–</span>';
        return `<li>${mark}<span class="muted small">${md.escapeHtml(id)}</span><span class="grow">${md.renderInline(q.question)}</span></li>`;
      })
      .join('');
    return `
      <div class="panel">
        <h2 style="margin-top:0">Resultat: ${right} af ${n} rigtige (${pct} %)</h2>
        <div class="progress"><div style="width:${pct}%"></div></div>
        <div class="actions">
          <button class="btn primary" data-act="again">Øv igen</button>
          ${wrongIds.length ? `<button class="btn" data-act="retry-wrong">Øv de ${wrongIds.length} forkerte igen</button>` : ''}
          ${s.backHref ? `<a class="btn" href="${s.backHref}">Tilbage</a>` : ''}
        </div>
      </div>
      <ul class="list">${rows}</ul>`;
  }

  // ---------- Rendering + events ----------
  function render(container, s) {
    if (!s.ids.length) {
      container.innerHTML = `<div class="panel"><p>Der er ingen spørgsmål i denne runde.</p>${s.backHref ? `<a class="btn" href="${s.backHref}">Tilbage</a>` : ''}</div>`;
      return;
    }
    if (s.index >= s.ids.length) {
      container.innerHTML = renderSummary(s);
      wireSummary(container, s);
      return;
    }
    const q = content.questionById[s.ids[s.index]];
    const st = (s.qstate[q.id] = s.qstate[q.id] || {});
    container.innerHTML = headerHtml(s, q) + (q.type === 'mcq' ? renderMcq(s, q, st) : renderFill(s, q, st));
    wireQuestion(container, s, q, st);
  }

  function wireSummary(container, s) {
    container.querySelector('[data-act="again"]').addEventListener('click', () => {
      createSession(s.key, s);
      render(container, sessions[s.key]);
    });
    const retry = container.querySelector('[data-act="retry-wrong"]');
    if (retry) {
      retry.addEventListener('click', () => {
        const ids = s.ids.filter((id) => s.results[id] === false);
        const key = 'retry-' + Date.now();
        createSession(key, { title: 'Forkerte fra sidste runde', ids, backHref: s.backHref, href: '#/ov/' + key });
        location.hash = '#/ov/' + key;
      });
    }
  }

  function wireQuestion(container, s, q, st) {
    const rerender = () => render(container, s);
    container.querySelector('[data-act="restart"]').addEventListener('click', () => {
      createSession(s.key, s);
      render(container, sessions[s.key]);
    });
    const next = container.querySelector('[data-act="next"]');
    if (next) {
      next.addEventListener('click', () => {
        s.index++;
        rerender();
        window.scrollTo(0, 0);
      });
      next.focus({ preventScroll: true });
    }
    const notes = container.querySelector('[data-act="notes"]');
    if (notes) notes.addEventListener('click', () => (APP.returnTo = s.href));

    if (q.type === 'mcq') {
      container.querySelectorAll('[data-opt]').forEach((btn) =>
        btn.addEventListener('click', () => {
          if (st.chosen != null) return;
          st.chosen = btn.dataset.opt;
          const ok = st.chosen === q.answer;
          s.results[q.id] = ok;
          store.recordAnswer(q, ok);
          APP.refreshChrome();
          rerender();
        })
      );
      return;
    }

    // fill
    container.querySelectorAll('[data-mode]').forEach((btn) =>
      btn.addEventListener('click', () => {
        if (st.results || st.mode === btn.dataset.mode) return;
        st.mode = btn.dataset.mode;
        st.values = {};
        store.set('fillMode', st.mode);
        rerender();
      })
    );

    const check = () => {
      const missing = q.gaps.filter((gp) => !String(st.values[String(gp.id)] || '').trim());
      if (missing.length) {
        const msg = container.querySelector('[data-msg]');
        if (msg) msg.textContent = 'Udfyld alle huller først.';
        return;
      }
      st.results = {};
      for (const gp of q.gaps) st.results[String(gp.id)] = g.MSYS.answer.isAccepted(st.values[String(gp.id)], gp.accept);
      const ok = q.gaps.every((gp) => st.results[String(gp.id)]);
      s.results[q.id] = ok;
      store.recordAnswer(q, ok);
      APP.refreshChrome();
      rerender();
    };
    const checkBtn = container.querySelector('[data-act="check"]');
    if (checkBtn) checkBtn.addEventListener('click', check);

    if (st.mode === 'type') {
      const inputs = container.querySelectorAll('.gap-input');
      inputs.forEach((inp, i) => {
        inp.addEventListener('input', () => (st.values[inp.dataset.gap] = inp.value));
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (i < inputs.length - 1 && !inputs[i + 1].value) inputs[i + 1].focus();
            else check();
          }
        });
      });
      if (!st.results && inputs[0]) inputs[0].focus({ preventScroll: true });
      return;
    }

    // drag and drop (chips belong to one gap each)
    const place = (gap, value) => {
      if (st.results) return;
      st.values[gap] = value;
      rerender();
    };
    container.querySelectorAll('.chip').forEach((chip) => {
      chip.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', JSON.stringify({ gap: chip.dataset.chipGap, value: chip.dataset.value }));
        e.dataTransfer.effectAllowed = 'move';
      });
      chip.addEventListener('click', () => place(chip.dataset.chipGap, chip.dataset.value));
    });
    container.querySelectorAll('.gap-drop').forEach((drop) => {
      drop.addEventListener('dragover', (e) => {
        e.preventDefault();
        drop.classList.add('over');
      });
      drop.addEventListener('dragleave', () => drop.classList.remove('over'));
      drop.addEventListener('drop', (e) => {
        e.preventDefault();
        drop.classList.remove('over');
        let data;
        try {
          data = JSON.parse(e.dataTransfer.getData('text/plain'));
        } catch (err) {
          return;
        }
        if (data.gap !== drop.dataset.drop) {
          const msg = container.querySelector('[data-msg]');
          if (msg) msg.textContent = `Den brik hører til hul ${data.gap}.`;
          return;
        }
        place(data.gap, data.value);
      });
      const clear = () => {
        if (st.results || !st.values[drop.dataset.drop]) return;
        delete st.values[drop.dataset.drop];
        rerender();
      };
      drop.addEventListener('click', clear);
      drop.addEventListener('keydown', (e) => {
        if (e.key === 'Delete' || e.key === 'Backspace') clear();
      });
    });
  }

  APP.practice = { sessions, createSession, getSession, render };
})(this);
