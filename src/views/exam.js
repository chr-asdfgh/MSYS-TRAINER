// "Prøveeksamen": 22 exam-like multiple-choice questions with new numbers every time.
// Choices on the start page (remembered): which set (F23, test exam 2026, generated, or mixed) and
// when the answers are shown (after hand-in, like the real exam, or straight after each answer).
// Every handed-in attempt is saved with its answers: #/eksamen/svar lists them, #/eksamen/svar/<at> shows one.
(function (g) {
  'use strict';
  const APP = g.APP;
  const TRAIN = g.TRAIN;
  const { md, store } = APP;
  const esc = md.escapeHtml;
  const LETTERS = 'ABCDE';
  const MODES = {
    slut: { title: 'Svar efter aflevering', desc: 'Som til eksamen: du ser først svarene, når du afleverer.' },
    straks: { title: 'Svar med det samme', desc: 'Du ser rigtigt/forkert og løsningen, så snart du har valgt et svar.' },
  };
  const runs = {}; // "set/seed/mode" → { exam, mode, answers, started, submitted, seconds }
  let tick = null;

  const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const results = () => store.get('examResults') || [];
  const prefs = () => {
    const p = Object.assign({ set: 'f23', mode: 'slut' }, store.get('examPrefs') || {});
    if (p.set === 'mixall') p.set = 'alle'; // the old "alle sæt", before set 3
    if (!TRAIN.exam.SETS[p.set]) p.set = 'f23'; // a local set that is not on this computer
    return p;
  };
  const modeTitle = (m) => (MODES[m || 'slut'] || MODES.slut).title;
  const pct = (score, max) => Math.round((score / max) * 100);
  const setTitle = (id) => (TRAIN.exam.SETS[id] || TRAIN.exam.SETS.f23).title;
  const setPoints = (s) => (s.questions ? `${s.questions.reduce((a, q) => a + q.points, 0)} point` : 'point efter de valgte spørgsmål');

  function index(main) {
    stopTick();
    const list = results();
    const p = prefs();
    const radio = (name, value, checked, title, desc) => `<label class="exam-choice ${checked ? 'on' : ''}"><input type="radio" name="${name}" value="${value}" ${checked ? 'checked' : ''}><span><strong>${esc(title)}</strong><span class="small muted">${esc(desc)}</span></span></label>`;
    const local = Object.values(TRAIN.exam.SETS).filter((s) => s.local);
    main.innerHTML = `
      <h1>Prøveeksamen</h1>
      <p class="lead">22 multiple choice-spørgsmål med samme emner og point som et rigtigt eksamenssæt, men med nye tal hver gang.</p>
      ${list.length ? `<div class="actions"><a class="btn" id="exam-history" href="#/eksamen/svar">Se svar på tidligere forsøg (${list.length}) →</a></div>` : ''}
      <div class="panel">
        <h3>Sæt</h3>
        <div class="exam-choices">
          ${radio('set', 'f23', p.set === 'f23', 'Som eksamen F23', `22 spørgsmål, ${setPoints(TRAIN.exam.SETS.f23)}`)}
          ${radio('set', 't26', p.set === 't26', 'Som testeksamen 2026', `22 spørgsmål, ${setPoints(TRAIN.exam.SETS.t26)}`)}
          ${radio('set', 'gen', p.set === 'gen', 'Genererede spørgsmål', `22 nye spørgsmål om emner, eksamenssættene ikke dækker (AI-genereret ud fra noterne), ${setPoints(TRAIN.exam.SETS.gen)}`)}
          ${radio('set', 'gen2', p.set === 'gen2', 'Genererede spørgsmål 2', `22 flere nye spørgsmål: talsystemer, C-typer, LDS/STS, CLKPR, ICR1, WGM-bits, ISR i assembly, UCSRnB, MUX5 m.m. (AI-genereret), ${setPoints(TRAIN.exam.SETS.gen2)}`)}
          ${radio('set', 'gen3', p.set === 'gen3', 'Genererede spørgsmål 3', `22 flere nye spørgsmål, mest "læs koden, hvad sker der?": ADC-kanal, WGM på Timer 1, blinkfrekvens, find fejlen, SBRS, UART-bits, F_CPU m.m. (AI-genereret), ${setPoints(TRAIN.exam.SETS.gen3)}`)}
          ${radio('set', 'mix', p.set === 'mix', 'Blandet (F23 + 2026)', '22 spørgsmål fra de to eksamenslignende sæt, uden genererede')}
          ${radio('set', 'alle', p.set === 'alle', 'Blandet (alle sæt)', '22 spørgsmål fra F23, 2026 og alle tre sæt genererede spørgsmål')}
        </div>
        ${local.length ? `<h3>Tidligere eksamensopgaver</h3>
        <p class="small muted">De rigtige opgaver med de samme tal hver gang. Kun rækkefølgen af svarene skifter. De ligger kun på denne computer.</p>
        <div class="exam-choices" id="exam-local">${local.map((s) => radio('set', s.id, p.set === s.id, s.title, s.desc)).join('')}</div>` : ''}
        <h3>Svar</h3>
        <div class="exam-choices">
          ${Object.entries(MODES).map(([k, m]) => radio('mode', k, p.mode === k, m.title, m.desc)).join('')}
        </div>
        <ul class="small muted">
          <li>Emner: timere (Normal, CTC, PWM), ADC, UART, interrupts, stack, porte, assembly-cyklusser, flag, talformater og C ↔ assembly.</li>
          <li>Spørgsmålene ${local.length ? 'i de øverste sæt ' : ''}er skrevet til appen og ligner eksamen. De er ikke kopier af de rigtige sæt.</li>
          <li>Genererede spørgsmål er lavet af AI ud fra noterne og kan indeholde fejl. Giv besked, hvis et svar ser forkert ud.</li>
          <li>Lommeregneren (nederst til højre) kan bruges undervejs.</li>
        </ul>
        <div class="actions"><a class="btn primary" id="exam-start" href="#/eksamen">Start prøveeksamen →</a></div>
        ${list.length ? '' : '<p class="small muted">Når du har afleveret et sæt, kommer der en knap øverst på siden, hvor du kan se dine svar, de rigtige svar og hvorfor.</p>'}
      </div>`;
    const start = main.querySelector('#exam-start');
    const update = () => {
      const set = main.querySelector('input[name=set]:checked').value;
      const mode = main.querySelector('input[name=mode]:checked').value;
      store.set('examPrefs', { set, mode });
      main.querySelectorAll('.exam-choice').forEach((l) => l.classList.toggle('on', l.querySelector('input').checked));
      start.href = `#/eksamen/${set}/${start.dataset.seed}/${mode}`;
    };
    start.dataset.seed = TRAIN.rng.newSeed();
    main.querySelectorAll('.exam-choices input').forEach((i) => i.addEventListener('change', update));
    update();
  }

  // "Tag samme sæt igen": same set and numbers as back then, but the answer mode chosen now
  const retakeHref = (r) => `#/eksamen/${r.set || 'f23'}/${r.seed}/${prefs().mode}`;

  // #/eksamen/svar: all earlier attempts
  function history(main) {
    const list = results();
    main.innerHTML = `
      <div class="badges"><a href="#/eksamen" class="small">← Prøveeksamen</a></div>
      <h1>Tidligere forsøg</h1>
      ${
        list.length
          ? `<p class="lead">Tryk <strong>Se svar</strong> for at se, hvad du svarede, hvad du skulle have svaret, og hvorfor.</p>
      <div class="exam-history">${list
        .map((r) => `<div class="panel exam-try">
          <div><strong>${esc(setTitle(r.set))}</strong><div class="small muted">${esc(new Date(r.at).toLocaleString('da-DK', { dateStyle: 'medium', timeStyle: 'short' }))} · ${esc(modeTitle(r.mode))} · tid ${fmtTime(r.seconds)}</div></div>
          <div class="exam-try-score"><strong>${r.score} / ${r.max} point</strong> <span class="muted">(${pct(r.score, r.max)} %)</span></div>
          <div class="actions"><a class="btn primary" data-review="${r.at}" href="#/eksamen/svar/${r.at}">Se svar →</a><a class="btn" data-retake="${r.set || 'f23'}/${r.seed}" href="${retakeHref(r)}">Tag samme sæt igen</a></div>
        </div>`)
        .join('')}</div>
      <div class="actions"><button class="btn" id="exam-clear" type="button">Ryd tidligere forsøg</button></div>`
          : '<p class="lead">Du har ingen gemte forsøg. Aflever en prøveeksamen, så kommer den her.</p><div class="actions"><a class="btn primary" href="#/eksamen">Til Prøveeksamen →</a></div>'
      }`;
    const clear = main.querySelector('#exam-clear');
    if (clear)
      clear.addEventListener('click', () => {
        if (!g.confirm(`Slet alle ${list.length} tidligere forsøg og svar? Det kan ikke fortrydes.`)) return;
        store.set('examResults', []);
        history(main);
      });
  }

  // #/eksamen/svar/<at>: one attempt with your answers, the right answers and the reasons
  function review(main, at) {
    const r = results().find((x) => String(x.at) === at);
    if (!r) return history(main);
    const exam = TRAIN.exam.makeExam(r.seed, r.set || 'f23');
    const st = { exam, mode: r.mode || 'slut', answers: Object.assign({}, r.answers), submitted: true, seconds: r.seconds, review: r, noAnswers: !r.answers };
    // the questions are made again from the set number; if the score no longer fits, they have changed since
    st.changed = exam.maxPoints !== r.max || (!!r.answers && scoreOf(st) !== r.score);
    render(main, st);
  }

  function stopTick() {
    if (tick) clearInterval(tick);
    tick = null;
  }

  // #/eksamen/<set>/<seed>/<mode>; older links #/eksamen/<set>/<seed> and #/eksamen/<seed> still work.
  function run(main, a, b, c) {
    stopTick();
    if (a === 'svar') return b ? review(main, b) : history(main);
    const hasSet = !!TRAIN.exam.SETS[a];
    const setId = hasSet ? a : 'f23';
    const seed = Number(hasSet ? b : a) >>> 0;
    const mode = MODES[hasSet ? c : b] ? (hasSet ? c : b) : 'slut';
    if (!seed) return index(main);
    const key = `${setId}/${seed}/${mode}`;
    if (!runs[key] || runs[key].submitted) runs[key] = { exam: TRAIN.exam.makeExam(seed, setId), mode, answers: {}, started: Date.now(), submitted: false, seconds: 0, pausedAt: null, pausedMs: 0 };
    render(main, runs[key]);
  }

  // elapsed time in seconds, without the time spent on pause
  const elapsed = (st) => ((st.pausedAt || Date.now()) - st.started - (st.pausedMs || 0)) / 1000;

  const revealed = (q, st) => st.submitted || (st.mode === 'straks' && st.answers[q.id] != null);
  const scoreOf = (st) => st.exam.questions.reduce((s, q) => s + (st.answers[q.id] != null && q.options[st.answers[q.id]].ok ? q.points : 0), 0);

  function optionHtml(q, i, o, st) {
    const chosen = st.answers[q.id] === i;
    const show = revealed(q, st);
    let cls = 'opt';
    if (show) cls += o.ok ? ' correct' : chosen ? ' wrong' : '';
    else if (chosen) cls += ' chosen';
    const body = o.code ? `<pre class="code exam-code"><code>${md.codeHtml(o.text)}</code></pre>` : `<span class="txt">${md.renderInline(o.text)}</span>`;
    return `<button class="${cls}" data-q="${q.id}" data-i="${i}" ${show ? 'disabled' : ''}><span class="letter">${LETTERS[i]}</span>${body}</button>`;
  }

  function questionHtml(q, st) {
    const a = st.answers[q.id];
    const show = revealed(q, st);
    const ok = show && a != null && q.options[a].ok;
    const right = q.options.findIndex((o) => o.ok);
    const answer = (i) => `<strong>${LETTERS[i]}</strong>${q.options[i].code ? '' : ': ' + md.renderInline(q.options[i].text)}`;
    let after = '';
    if (show) {
      const chosenWrong = a != null && !q.options[a].ok ? q.options[a] : null;
      after = `<div class="exam-after">
        ${st.noAnswers ? '' : `<div class="result-banner ${ok ? 'ok' : 'bad'}">${ok ? `✓ Rigtigt: ${q.points} point` : a == null ? '✗ Ikke besvaret: 0 point' : '✗ Forkert: 0 point'}</div>`}
        <div class="exam-answers">
          ${chosenWrong ? `<div class="mine"><span>Dit svar</span><div>${answer(a)}</div></div>` : ''}
          ${ok ? '' : `<div class="right"><span>Rigtigt svar</span><div>${answer(right)}</div></div>`}
        </div>
        ${chosenWrong && chosenWrong.why ? `<div class="why wrong"><strong>Derfor er ${LETTERS[a]} forkert:</strong> ${md.renderInline(chosenWrong.why || '')}</div>` : ''}
        <div class="exam-how"><strong>Derfor er ${LETTERS[right]} rigtigt:</strong></div>
        <ol class="steps">${q.solution.map((s) => `<li>${md.renderInline(s)}</li>`).join('')}</ol>
        <a class="btn small" href="${q.link.href}">Øv det: ${esc(q.link.label)} →</a>
      </div>`;
    }
    return `<section class="panel exam-q ${show && !st.noAnswers ? (ok ? 'is-ok' : 'is-bad') : a != null ? 'is-answered' : ''}" id="q-${q.n}">
      <div class="exam-head"><strong>Spørgsmål ${q.n}</strong> <span class="muted small">(${q.points} point) · ${esc(q.title)}</span></div>
      <div class="q-text">${md.renderInline(q.prompt)}</div>
      ${q.code ? `<pre class="code"><code>${md.codeHtml(q.code)}</code></pre>` : ''}
      <div class="options">${q.options.map((o, i) => optionHtml(q, i, o, st)).join('')}</div>
      ${after}
    </section>`;
  }

  function navClass(q, st) {
    const a = st.answers[q.id];
    if (st.noAnswers) return '';
    if (revealed(q, st)) return a != null && q.options[a].ok ? 'ok' : 'bad';
    return a != null ? 'done' : '';
  }

  function render(main, st) {
    const ex = st.exam;
    const answered = Object.keys(st.answers).length;
    const rev = st.review;
    const score = rev ? rev.score : scoreOf(st);
    const max = rev ? rev.max : ex.maxPoints;
    const wrong = ex.questions.filter((q) => st.answers[q.id] == null || !q.options[st.answers[q.id]].ok);
    const instant = st.mode === 'straks';
    const title = ex.setTitle.replace(/^Som /, 'som ');
    main.innerHTML = `
      <div class="badges">${rev ? '<a href="#/eksamen/svar" class="small">← Tidligere forsøg</a>' : '<a href="#/eksamen" class="small">← Prøveeksamen</a>'}<span class="badge">${esc(ex.setTitle)} · sæt ${ex.seed}</span><span class="badge">${esc(MODES[st.mode].title)}</span></div>
      <h1>${rev ? 'Svar' : 'Prøveeksamen'}: ${esc(title)}</h1>
      <div class="exam-bar panel">
        <span><strong id="exam-time">${fmtTime(st.submitted ? st.seconds : elapsed(st))}</strong> <span class="muted small">${st.pausedAt ? 'pause' : 'tid'}</span>${st.submitted ? '' : ` <button class="btn small" id="exam-pause" aria-pressed="${st.pausedAt ? 'true' : 'false'}">${st.pausedAt ? '▶ Fortsæt' : '⏸ Pause'}</button>`}</span>
        ${st.noAnswers ? '' : `<span><strong id="exam-count">${answered}</strong> af ${ex.questions.length} besvaret</span>`}
        ${instant && !st.submitted ? `<span id="exam-running"><strong>${score}</strong> point indtil nu</span>` : ''}
        ${st.submitted ? `<span class="exam-score"><strong>${score} / ${max} point</strong> (${pct(score, max)} %)</span>` : `<button class="btn primary" id="exam-submit">${instant ? 'Afslut' : 'Aflever'}</button>`}
        <span class="exam-nav">${ex.questions.map((q) => `<a href="#/eksamen" data-jump="${q.n}" class="${navClass(q, st)}">${q.n}</a>`).join('')}</span>
      </div>
      ${st.submitted ? `<div class="result-banner ${score / max >= 0.5 ? 'ok' : 'bad'}">Du fik ${score} af ${max} point (${pct(score, max)} %).${rev ? ` Forsøget er fra ${esc(new Date(rev.at).toLocaleString('da-DK', { dateStyle: 'medium', timeStyle: 'short' }))}.` : ''} Rigtige svar er grønne. Under hvert spørgsmål står løsningen.</div>` : ''}
      ${st.noAnswers ? '<div class="panel exam-note">Forsøget er fra før appen gemte dine svar, så den ved ikke, hvad du valgte. Du kan stadig se de rigtige svar og hvorfor. Nye forsøg gemmes med dine svar.</div>' : ''}
      ${st.changed ? '<div class="panel exam-note">Spørgsmålene i dette sæt er ændret siden, så de kan være anderledes end dem, du fik dengang.</div>' : ''}
      ${st.submitted && !st.noAnswers && wrong.length && wrong.length < ex.questions.length ? `<div class="exam-filter"><button class="btn small" type="button" data-show="alle" aria-pressed="true">Vis alle (${ex.questions.length})</button><button class="btn small" type="button" data-show="forkerte" aria-pressed="false">Vis kun forkerte (${wrong.length})</button></div>` : ''}
      ${st.pausedAt ? '<div class="panel exam-paused"><h2>Pause</h2><p>Tiden står stille, og spørgsmålene er skjult. Tryk <strong>▶ Fortsæt</strong> for at gå videre.</p></div>' : ''}
      <div id="exam-qs" ${st.pausedAt ? 'hidden' : ''}>${ex.questions.map((q) => questionHtml(q, st)).join('')}</div>
      <div class="actions">${rev ? `<a class="btn primary" href="#/eksamen/svar">← Tidligere forsøg</a><a class="btn" data-retake="${ex.set}/${ex.seed}" href="${retakeHref(rev)}">Tag samme sæt igen</a>` : st.submitted ? `<a class="btn primary" href="#/eksamen/${ex.set}/${TRAIN.rng.newSeed()}/${st.mode}">Nyt sæt (${esc(title)}) →</a><a class="btn" href="#/eksamen">Oversigt</a>` : `<button class="btn primary" id="exam-submit2">${instant ? 'Afslut' : 'Aflever'}</button>`}</div>`;

    const bindOptions = (root) =>
      root.querySelectorAll('button.opt').forEach((b) =>
        b.addEventListener('click', () => {
          const q = ex.questions.find((x) => x.id === b.dataset.q);
          st.answers[q.id] = Number(b.dataset.i);
          const sec = b.closest('.exam-q');
          if (instant) {
            // show the answer right away for this question
            sec.outerHTML = questionHtml(q, st);
            bindOptions(main.querySelector('#q-' + q.n));
            const run = main.querySelector('#exam-running strong');
            if (run) run.textContent = scoreOf(st);
          } else {
            sec.querySelectorAll('button.opt').forEach((x) => x.classList.toggle('chosen', x === b));
            sec.classList.add('is-answered');
          }
          main.querySelector('#exam-count').textContent = Object.keys(st.answers).length;
          const nav = main.querySelector(`[data-jump="${q.n}"]`);
          if (nav) nav.className = navClass(q, st);
        })
      );
    bindOptions(main);
    const filters = main.querySelectorAll('.exam-filter button');
    const showOnly = (onlyWrong) => {
      filters.forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.show === 'forkerte') === onlyWrong)));
      if (filters.length) ex.questions.forEach((q) => (main.querySelector('#q-' + q.n).hidden = onlyWrong && !wrong.includes(q)));
    };
    filters.forEach((b) => b.addEventListener('click', () => showOnly(b.dataset.show === 'forkerte')));
    main.querySelectorAll('[data-jump]').forEach((a) =>
      a.addEventListener('click', (e) => {
        e.preventDefault();
        showOnly(false);
        main.querySelector('#q-' + a.dataset.jump).scrollIntoView({ behavior: 'smooth', block: 'start' });
      })
    );
    const submit = () => {
      const left = ex.questions.length - Object.keys(st.answers).length;
      if (left && !g.confirm(`Du mangler at svare på ${left} spørgsmål. ${instant ? 'Afslut' : 'Aflever'} alligevel?`)) return;
      st.submitted = true;
      st.seconds = Math.round(elapsed(st));
      store.set('examResults', [{ set: ex.set, mode: st.mode, seed: ex.seed, at: Date.now(), score: scoreOf(st), max: ex.maxPoints, seconds: st.seconds, answers: Object.assign({}, st.answers) }].concat(results()).slice(0, 100));
      stopTick();
      render(main, st);
      g.scrollTo(0, 0);
    };
    ['#exam-submit', '#exam-submit2'].forEach((id) => {
      const b = main.querySelector(id);
      if (b) b.addEventListener('click', submit);
    });
    const pauseBtn = main.querySelector('#exam-pause');
    if (pauseBtn)
      pauseBtn.addEventListener('click', () => {
        if (st.pausedAt) {
          st.pausedMs = (st.pausedMs || 0) + (Date.now() - st.pausedAt);
          st.pausedAt = null;
        } else st.pausedAt = Date.now();
        stopTick();
        render(main, st);
      });
    if (!st.submitted && !st.pausedAt) {
      tick = setInterval(() => {
        const el = document.getElementById('exam-time');
        if (!el) return stopTick();
        el.textContent = fmtTime(elapsed(st));
      }, 1000);
    }
  }

  APP.examView = { index, run, history, review, runs, MODES };
})(this);
