// "Prøveeksamen": an exam-like set of 22 multiple-choice questions (same topics and points as F23,
// new numbers every time). Answer everything, hand in, and get points + explanations.
(function (g) {
  'use strict';
  const APP = g.APP;
  const TRAIN = g.TRAIN;
  const { md, store } = APP;
  const esc = md.escapeHtml;
  const LETTERS = 'ABCD';
  const runs = {}; // seed → { exam, answers, started, submitted, seconds }
  let tick = null;

  const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const results = () => store.get('examResults') || [];

  function index(main) {
    stopTick();
    const list = results();
    main.innerHTML = `
      <h1>Prøveeksamen</h1>
      <p class="lead">22 multiple choice-spørgsmål med samme emner og point som et rigtigt eksamenssæt, men med nye tal hver gang. Svar på alle, aflever, og se point, rigtige svar og forklaringer.</p>
      <div class="panel">
        <ul class="small">
          <li>Emner: timere (Normal, CTC, PWM), ADC, UART, interrupts, stack, porte, assembly-cyklusser, flag, 2-komplement og C → assembly.</li>
          <li>Spørgsmålene er skrevet til appen og ligner eksamen. De er ikke kopier af det rigtige eksamenssæt.</li>
          <li>Lommeregneren (nederst til højre) kan bruges undervejs.</li>
        </ul>
        <div class="actions">${Object.values(TRAIN.exam.SETS).map((s, i) => `<a class="btn ${i ? '' : 'primary'}" href="#/eksamen/${s.id}/${TRAIN.rng.newSeed()}" data-set="${s.id}" ${i ? '' : 'id="exam-start"'}>${esc(s.title)} (${s.questions.reduce((a, q) => a + q.points, 0)} point) →</a>`).join('')}</div>
      </div>
      ${
        list.length
          ? `<h2>Tidligere forsøg</h2><div class="md"><table><thead><tr><th>Dato</th><th>Sæt</th><th>Point</th><th>Procent</th><th>Tid</th><th></th></tr></thead><tbody>${list
              .map((r) => `<tr><td>${esc(new Date(r.at).toLocaleString('da-DK'))}</td><td>${esc((TRAIN.exam.SETS[r.set || 'f23'] || {}).title || '')}</td><td>${r.score} / ${r.max}</td><td>${Math.round((r.score / r.max) * 100)} %</td><td>${fmtTime(r.seconds)}</td><td><a href="#/eksamen/${r.set || 'f23'}/${r.seed}">Tag samme sæt igen</a></td></tr>`)
              .join('')}</tbody></table></div>`
          : ''
      }`;
  }

  function stopTick() {
    if (tick) clearInterval(tick);
    tick = null;
  }

  // #/eksamen/<set>/<seed>, or the older #/eksamen/<seed> (= set F23)
  function run(main, a, b) {
    stopTick();
    const setId = TRAIN.exam.SETS[a] ? a : 'f23';
    const seed = Number(TRAIN.exam.SETS[a] ? b : a) >>> 0;
    if (!seed) return index(main);
    const key = setId + '/' + seed;
    if (!runs[key] || runs[key].submitted) runs[key] = { exam: TRAIN.exam.makeExam(seed, setId), answers: {}, started: Date.now(), submitted: false, seconds: 0 };
    render(main, runs[key]);
  }

  function optionHtml(q, i, o, st) {
    const chosen = st.answers[q.id] === i;
    let cls = 'opt';
    if (st.submitted) cls += o.ok ? ' correct' : chosen ? ' wrong' : '';
    else if (chosen) cls += ' chosen';
    const body = o.code ? `<pre class="code exam-code"><code>${md.codeHtml(o.text)}</code></pre>` : `<span class="txt">${md.renderInline(o.text)}</span>`;
    return `<button class="${cls}" data-q="${q.id}" data-i="${i}" ${st.submitted ? 'disabled' : ''}><span class="letter">${LETTERS[i]}</span>${body}</button>`;
  }

  function questionHtml(q, st) {
    const a = st.answers[q.id];
    const ok = st.submitted && a != null && q.options[a].ok;
    let after = '';
    if (st.submitted) {
      const chosenWrong = a != null && !q.options[a].ok ? q.options[a] : null;
      after = `<div class="exam-after">
        <div class="result-banner ${ok ? 'ok' : 'bad'}">${ok ? `✓ Rigtigt: ${q.points} point` : a == null ? '✗ Ikke besvaret: 0 point' : '✗ Forkert: 0 point'}</div>
        ${chosenWrong ? `<div class="why wrong"><strong>Dit svar (${LETTERS[a]}):</strong> ${md.renderInline(chosenWrong.why || '')}</div>` : ''}
        <ol class="steps">${q.solution.map((s) => `<li>${md.renderInline(s)}</li>`).join('')}</ol>
        <a class="btn small" href="${q.link.href}">Øv det: ${esc(q.link.label)} →</a>
      </div>`;
    }
    return `<section class="panel exam-q ${st.submitted ? (ok ? 'is-ok' : 'is-bad') : a != null ? 'is-answered' : ''}" id="q-${q.n}">
      <div class="exam-head"><strong>Spørgsmål ${q.n}</strong> <span class="muted small">(${q.points} point) · ${esc(q.title)}</span></div>
      <div class="q-text">${md.renderInline(q.prompt)}</div>
      ${q.code ? `<pre class="code"><code>${md.codeHtml(q.code)}</code></pre>` : ''}
      <div class="options">${q.options.map((o, i) => optionHtml(q, i, o, st)).join('')}</div>
      ${after}
    </section>`;
  }

  function render(main, st) {
    const ex = st.exam;
    const answered = Object.keys(st.answers).length;
    const score = ex.questions.reduce((s, q) => s + (st.answers[q.id] != null && q.options[st.answers[q.id]].ok ? q.points : 0), 0);
    main.innerHTML = `
      <div class="badges"><a href="#/eksamen" class="small">← Prøveeksamen</a><span class="badge">${esc(ex.setTitle)} · sæt ${ex.seed}</span></div>
      <h1>Prøveeksamen: ${esc(ex.setTitle.replace(/^Som /, 'som '))}</h1>
      <div class="exam-bar panel">
        <span><strong id="exam-time">${fmtTime(st.submitted ? st.seconds : (Date.now() - st.started) / 1000)}</strong> <span class="muted small">tid</span></span>
        <span><strong id="exam-count">${answered}</strong> af ${ex.questions.length} besvaret</span>
        ${st.submitted ? `<span class="exam-score"><strong>${score} / ${ex.maxPoints} point</strong> (${Math.round((score / ex.maxPoints) * 100)} %)</span>` : `<button class="btn primary" id="exam-submit">Aflever</button>`}
        <span class="exam-nav">${ex.questions
          .map((q) => {
            const a = st.answers[q.id];
            const cls = st.submitted ? (a != null && q.options[a].ok ? 'ok' : 'bad') : a != null ? 'done' : '';
            return `<a href="#/eksamen/${ex.set}/${ex.seed}" data-jump="${q.n}" class="${cls}">${q.n}</a>`;
          })
          .join('')}</span>
      </div>
      ${st.submitted ? `<div class="result-banner ${score / ex.maxPoints >= 0.5 ? 'ok' : 'bad'}">Du fik ${score} af ${ex.maxPoints} point (${Math.round((score / ex.maxPoints) * 100)} %). Rigtige svar er grønne. Under hvert spørgsmål står løsningen.</div>` : ''}
      ${ex.questions.map((q) => questionHtml(q, st)).join('')}
      <div class="actions">${st.submitted ? `<a class="btn primary" href="#/eksamen/${ex.set}/${TRAIN.rng.newSeed()}">Nyt sæt (${esc(ex.setTitle.replace(/^Som /, 'som '))}) →</a><a class="btn" href="#/eksamen">Oversigt</a>` : '<button class="btn primary" id="exam-submit2">Aflever</button>'}</div>`;

    main.querySelectorAll('button.opt').forEach((b) =>
      b.addEventListener('click', () => {
        st.answers[b.dataset.q] = Number(b.dataset.i);
        const sec = b.closest('.exam-q');
        sec.querySelectorAll('button.opt').forEach((x) => x.classList.toggle('chosen', x === b));
        sec.classList.add('is-answered');
        main.querySelector('#exam-count').textContent = Object.keys(st.answers).length;
        const nav = main.querySelector(`[data-jump="${sec.id.slice(2)}"]`);
        if (nav) nav.classList.add('done');
      })
    );
    main.querySelectorAll('[data-jump]').forEach((a) =>
      a.addEventListener('click', (e) => {
        e.preventDefault();
        main.querySelector('#q-' + a.dataset.jump).scrollIntoView({ behavior: 'smooth', block: 'start' });
      })
    );
    const submit = () => {
      const left = ex.questions.length - Object.keys(st.answers).length;
      if (left && !g.confirm(`Du mangler at svare på ${left} spørgsmål. Aflever alligevel?`)) return;
      st.submitted = true;
      st.seconds = Math.round((Date.now() - st.started) / 1000);
      const sc = ex.questions.reduce((s, q) => s + (st.answers[q.id] != null && q.options[st.answers[q.id]].ok ? q.points : 0), 0);
      store.set('examResults', [{ set: ex.set, seed: ex.seed, at: Date.now(), score: sc, max: ex.maxPoints, seconds: st.seconds }].concat(results()).slice(0, 20));
      stopTick();
      render(main, st);
      g.scrollTo(0, 0);
    };
    ['#exam-submit', '#exam-submit2'].forEach((id) => {
      const b = main.querySelector(id);
      if (b) b.addEventListener('click', submit);
    });
    if (!st.submitted) {
      tick = setInterval(() => {
        const el = document.getElementById('exam-time');
        if (!el) return stopTick();
        el.textContent = fmtTime((Date.now() - st.started) / 1000);
      }, 1000);
    }
  }

  APP.examView = { index, run, runs };
})(this);
