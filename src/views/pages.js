// Pages: lesson list (home), lesson tabs (notes → exercises → mistakes), mistakes, known caveats.
(function (g) {
  'use strict';
  const APP = g.APP;
  const { md, ui, store, content, practice } = APP;
  const esc = md.escapeHtml;

  // SPEC §6: known caveats, shown in the relevant lessons and on their own page.
  const CAVEATS = [
    {
      lessons: ['L05-06', 'ASM'],
      title: 'Slidequiz s. 105 (cyklustælling)',
      text: 'Facit 154005 forudsætter, at RET tager 4 cyklusser. En rigtig ATmega2560 bruger 5 (→ 154006). Tag slidens facit (154005) til eksamen.',
    },
    {
      lessons: ['L17-18'],
      title: 'Slide 504 (UART-modtagelse)',
      text: 'Sliden mangler en parentes. Korrekt er `(UCSR0A & 0b10000000) == 0`.',
    },
    {
      lessons: ['L15'],
      title: 'PWM Phase Correct-frekvens',
      text: 'Slides bruger `f_cpu / (N·2·(TOP+1))`, databogen `f_cpu / (N·2·TOP)`. Brug lærerens (slidens) formel til eksamen.',
    },
    {
      lessons: ['REF'],
      title: 'Uofficielle studienoter indeholder fejl',
      text: 'Fejllisten i "Reference: ekstra noter" (afsnit 6) viser bl.a. forkerte OC-pins for Timer 3/4/5 og prescaler 32/128 vist for alle timere. Tjek altid mod slides og databog.',
    },
    {
      lessons: ['L16'],
      title: 'Slide 25 vs. slide 422',
      text: 'De to slides er uenige om, hvilke shield-knapper der er INT2/3/4.',
    },
    // Found while reviewing the content. Listed only; the content itself is not changed.
    {
      lessons: ['ASM'],
      title: 'ASM-25: svar B (SBI TIFR1,0) er også rigtigt',
      text: 'Spørgsmålet kalder `SBI TIFR1,0` forkert ("read-modify-write"). Databogen for ATmega2560 siger, at SBI/CBI kun påvirker den angivne bit og godt må bruges på flag-registre. TIFR1 ligger på I/O-adresse 0x16 (under 0x20), så SBI virker. Både A og B nulstiller TOV1.',
    },
    {
      lessons: ['REF'],
      title: 'REF-22: forkert spænding i forklaringen',
      text: 'Forklaringen skriver "Bit 3: 1,08 V". Med trin 10 mV og bit 6+5 sat (0,96 V) giver bit 3 0,96 + 0,08 = **1,04 V**. Svaret (100 = 0b01100100) er rigtigt.',
    },
    {
      lessons: ['REF'],
      title: 'REF-18: forkert emne-mærke',
      text: 'Spørgsmålet handler om, at OC-pinden skal være udgang (DDR), men er mærket med emnet "tid-fra-cyklusser".',
    },
    {
      lessons: ['REF'],
      title: 'Ekstra noter: include-filens navn',
      text: 'Der står `.INCLUDE "M2560DEC.INC"`. Filen hedder **m2560def.inc** (def, ikke dec).',
    },
    {
      lessons: ['REF'],
      title: 'Ekstra noter: "max 255 × 255 = 65 025"',
      text: '255 × 255 passer, hvis begge registre startes med 255. Det største antal gennemløb får man ved at starte med 0 (DEC 0 → 255): **256 × 256 = 65 536**.',
    },
    {
      lessons: ['L07'],
      title: 'L07: SP før opsætning',
      text: 'Noten siger, at SP "peger et tilfældigt sted", hvis den ikke sættes op. Ifølge ATmega2560-databogen er startværdien for SPH:SPL efter reset = RAMEND (0x21FF). På ældre AVR\'er var den 0. Sæt den altid op, som slides siger.',
    },
    {
      lessons: ['REF'],
      title: 'Ekstra noter: "differentiel 2,5×"',
      text: 'Formuleringen ved ADC-konverteringstider er uklar: det fremgår ikke, hvad "2,5×" refererer til. Tjek mod slides/databog.',
    },
  ];

  // A notes section whose heading contains "Kendte fejl" (REF-ekstra-noter) is shown as a warning box (SPEC §9).
  function renderNote(mdText) {
    const lines = mdText.split('\n');
    const start = lines.findIndex((l) => /^##\s.*Kendte fejl/i.test(l));
    if (start < 0) return `<article class="md">${md.renderMarkdown(mdText)}</article>`;
    let end = lines.findIndex((l, i) => i > start && /^##\s/.test(l));
    if (end < 0) end = lines.length;
    const before = lines.slice(0, start).join('\n');
    const section = lines.slice(start, end).join('\n');
    const after = lines.slice(end).join('\n');
    return `<article class="md">${md.renderMarkdown(before)}<div class="callout warn error-list">${md.renderMarkdown(section)}</div>${after.trim() ? md.renderMarkdown(after) : ''}</article>`;
  }

  function caveatBoxes(lessonId) {
    return CAVEATS.filter((c) => c.lessons.includes(lessonId))
      .map((c) => `<div class="callout warn"><strong class="title">⚠ Kendt forbehold: ${esc(c.title)}</strong>${md.renderInline(c.text)}</div>`)
      .join('');
  }

  function lessonLabel(l) {
    return l.isAsm ? 'ASM' : l.id;
  }

  function mistakesIn(lessonId) {
    return store.mistakeIds().filter((id) => content.questionById[id] && content.questionById[id].lesson === lessonId);
  }

  // ---------- Home ----------
  function home(main) {
    const total = Object.keys(content.questionById).length;
    const answered = Object.keys(store.state.answers).filter((id) => content.questionById[id]).length;
    const mistakes = store.mistakeIds().filter((id) => content.questionById[id]).length;
    const cards = content.lessons
      .map((l) => {
        const p = store.lessonProgress(l.id, l.questions);
        const nm = mistakesIn(l.id).length;
        const base = `#/lektion/${encodeURIComponent(l.id)}`;
        return `
        <div class="card">
          <div class="badges" style="margin:0"><span class="badge">${esc(lessonLabel(l))}</span>${l.isAsm ? '<span class="badge slide">egen kategori</span>' : ''}</div>
          <h3>${esc(l.shortTitle)}</h3>
          <div class="progress" title="${p.pct} % rigtige"><div style="width:${p.pct}%"></div></div>
          <div class="small muted">${p.pct} % rigtige · ${p.answered}/${p.total} besvaret · sidst øvet: ${ui.formatDate(p.last)}</div>
          <div class="card-actions">
            <a class="btn small" href="${base}/noter">Noter</a>
            <a class="btn small primary" href="${base}/ovelser">Øvelser</a>
            <a class="btn small" href="${base}/fejl">Fejl${nm ? ` <span class="count-badge">${nm}</span>` : ''}</a>
          </div>
        </div>`;
      })
      .join('');
    main.innerHTML = `
      <h1>MSYS Trainer</h1>
      <p class="lead">Træn AVR C og assembly på ATmega2560 til MSYS-eksamen: noter, øvelser med forklaring til hvert svar, og timer-lommeregnere med mellemregninger.</p>
      <div class="summary">
        <div class="stat"><div class="k">Besvaret</div><div class="v">${answered}/${total}</div></div>
        <div class="stat"><div class="k">Fejl at øve</div><div class="v">${mistakes}</div></div>
      </div>
      <div class="actions">
        <a class="btn primary" href="#/traening">🏋 Træning: cyklusser, timing og talsystemer</a>
        <a class="btn" href="#/lommeregnere">🧮 Timer-lommeregnere</a>
        ${mistakes ? `<a class="btn" href="#/fejl">Øv dine fejl (${mistakes})</a>` : ''}
        <a class="btn" href="#/forbehold">⚠ Kendte forbehold</a>
        <a class="btn" href="#/opslag">📖 Opslag: tabeller og formler</a>
      </div>
      <h2>Lektioner</h2>
      <div class="grid">${cards}</div>
      <p class="footer-note">Fremskridt gemmes i denne browser. Brug "Eksportér" øverst for at tage en sikkerhedskopi.</p>`;
  }

  // ---------- Lesson (tabs) ----------
  function lessonHeader(l, tab) {
    const base = `#/lektion/${encodeURIComponent(l.id)}`;
    const nm = mistakesIn(l.id).length;
    const t = (id, label, extra) => `<a href="${base}/${id}" class="${tab === id ? 'active' : ''}">${label}${extra || ''}</a>`;
    return `
      <div class="badges"><span class="badge">${esc(lessonLabel(l))}</span><span class="muted small">${l.questions.length} spørgsmål</span></div>
      <h1>${esc(l.title)}</h1>
      <nav class="tabs">
        ${t('noter', 'Noter', '<span class="arrow">→</span>')}
        ${t('ovelser', 'Øvelser', '<span class="arrow">→</span>')}
        ${t('fejl', 'Fejl', nm ? ` <span class="count-badge">${nm}</span>` : '')}
      </nav>`;
  }

  function lesson(main, params) {
    const l = content.lessonById[params.id];
    if (!l) return notFound(main);
    const tab = params.tab || 'noter';
    const base = `#/lektion/${encodeURIComponent(l.id)}`;

    if (tab === 'noter') {
      const back = APP.returnTo
        ? `<div class="actions"><a class="btn primary" href="${APP.returnTo}" data-act="back">← Tilbage til øvelsen</a></div>`
        : '';
      const asmInfo = l.isAsm
        ? `<div class="callout info">Kategorien "${esc(l.title)}" bruger noterne fra lektion 5–6 (assembly, statusregister og delays). Timerberegninger fra kode står i noterne til lektion <a href="#/lektion/L13/noter">13</a>, <a href="#/lektion/L14/noter">14</a> og <a href="#/lektion/L15/noter">15</a>.</div>`
        : '';
      main.innerHTML =
        lessonHeader(l, tab) +
        back +
        asmInfo +
        caveatBoxes(l.id) +
        l.notes.map((n) => renderNote(n.md)).join('<hr>') +
        `<div class="actions"><a class="btn primary" href="${base}/ovelser">Videre til øvelser →</a></div>`;
      if (APP.figures) APP.figures.attach(main, l.id);
      const b =main.querySelector('[data-act="back"]');
      if (b) b.addEventListener('click', () => (APP.returnTo = null));
      return;
    }

    if (tab === 'ovelser') {
      main.innerHTML = lessonHeader(l, tab) + '<div data-practice></div>';
      const s = practice.getSession('lesson:' + l.id, {
        title: l.title,
        ids: l.questions.map((q) => q.id),
        href: `${base}/ovelser`,
        backHref: `${base}/noter`,
      });
      practice.render(main.querySelector('[data-practice]'), s);
      return;
    }

    if (tab === 'fejl') {
      const ids = mistakesIn(l.id);
      main.innerHTML =
        lessonHeader(l, tab) +
        (ids.length
          ? `<div class="actions"><button class="btn primary" data-act="practice">Øv fejl i denne lektion (${ids.length})</button></div>` + mistakeList(ids)
          : '<div class="panel">Ingen fejl i denne lektion lige nu. 🎉</div>') +
        '<p class="muted small">Et spørgsmål fjernes fra listen, når du svarer rigtigt på det.</p>';
      const btn = main.querySelector('[data-act="practice"]');
      if (btn) {
        btn.addEventListener('click', () => {
          const key = 'mistakes-' + l.id + '-' + Date.now();
          practice.createSession(key, { title: `Fejl i ${l.id}`, ids, href: '#/ov/' + key, backHref: `${base}/fejl` });
          location.hash = '#/ov/' + key;
        });
      }
      return;
    }
    notFound(main);
  }

  function mistakeList(ids) {
    return (
      '<ul class="list">' +
      ids
        .map((id) => {
          const q = content.questionById[id];
          const a = store.state.answers[id] || {};
          return `<li><span class="badge">${esc(q.lesson)}</span><span class="grow">${md.renderInline(q.question)}<div class="small muted">${esc(id)} · ${esc(q.topic)} · forkert ${a.wrong || 1} gang${(a.wrong || 1) === 1 ? '' : 'e'} · sidst ${ui.formatDate(store.state.mistakes[id])}</div></span></li>`;
        })
        .join('') +
      '</ul>'
    );
  }

  // ---------- All mistakes ----------
  function mistakes(main) {
    const ids = store.mistakeIds().filter((id) => content.questionById[id]);
    const tm = store.trainingMistakes();
    const trainingHtml = tm.length
      ? '<h2>Træningsopgaver</h2><p class="muted small">Den præcis samme opgave vises igen. Den forsvinder fra listen, når du løser den.</p><ul class="list">' +
        tm
          .map((m) => `<li><span class="grow">${esc(APP.trainingKindTitle(m.kind))}<div class="small muted">sidst forkert ${ui.formatDate(m.at)}</div></span><a class="btn small" href="#/traening/${encodeURIComponent(m.kind)}/${m.seed}">Prøv igen</a></li>`)
          .join('') +
        '</ul>'
      : '';
    const byLesson = content.lessons
      .map((l) => ({ l, ids: ids.filter((id) => content.questionById[id].lesson === l.id) }))
      .filter((x) => x.ids.length);
    main.innerHTML = `
      <h1>Øv dine fejl</h1>
      <p class="lead">Spørgsmål du har svaret forkert på. Et spørgsmål fjernes fra listen, når du svarer rigtigt på det.</p>
      ${
        ids.length
          ? `<div class="actions"><button class="btn primary" data-act="all">Øv alle fejl (${ids.length})</button></div>` +
            byLesson
              .map(
                (x) => `<h2>${esc(lessonLabel(x.l))} · ${esc(x.l.shortTitle)} <button class="btn small" data-lesson="${esc(x.l.id)}">Øv disse (${x.ids.length})</button></h2>${mistakeList(x.ids)}`
              )
              .join('')
          : tm.length
          ? ''
          : '<div class="panel">Ingen fejl at øve lige nu. 🎉 Besvar nogle spørgsmål under Lektioner.</div>'
      }${trainingHtml}`;
    const start = (list, title) => {
      const key = 'mistakes-' + Date.now();
      practice.createSession(key, { title, ids: list, href: '#/ov/' + key, backHref: '#/fejl' });
      location.hash = '#/ov/' + key;
    };
    const all = main.querySelector('[data-act="all"]');
    if (all) all.addEventListener('click', () => start(ids, 'Alle fejl'));
    main.querySelectorAll('[data-lesson]').forEach((b) =>
      b.addEventListener('click', () => {
        const x = byLesson.find((y) => y.l.id === b.dataset.lesson);
        start(x.ids, `Fejl i ${x.l.id}`);
      })
    );
  }

  // ---------- Generic session route (#/ov/<key>) ----------
  function session(main, params) {
    const s = practice.sessions[params.key];
    if (!s) {
      main.innerHTML = '<div class="panel">Runden findes ikke længere (siden er genindlæst). <a href="#/fejl">Gå til fejllisten</a>.</div>';
      return;
    }
    main.innerHTML = `<h1>${esc(s.title)}</h1><div data-practice></div>`;
    practice.render(main.querySelector('[data-practice]'), s);
  }

  // ---------- Caveats ----------
  function caveats(main) {
    main.innerHTML =
      '<h1>Kendte forbehold</h1><p class="lead">Steder hvor slides, databog og virkelighed ikke er enige. Vises også i de relevante lektioner.</p>' +
      CAVEATS.map(
        (c) =>
          `<div class="callout warn"><strong class="title">${esc(c.title)}</strong>${md.renderInline(c.text)}<div class="small" style="margin-top:6px">Lektion: ${c.lessons
            .map((id) => `<a href="#/lektion/${encodeURIComponent(id)}/noter">${esc(id)}</a>`)
            .join(', ')}</div></div>`
      ).join('');
  }

  function notFound(main) {
    main.innerHTML = '<h1>Siden findes ikke</h1><p><a href="#/">Til forsiden</a></p>';
  }

  APP.pages = { home, lesson, mistakes, session, caveats, notFound, CAVEATS, renderNote };
})(this);
