// App shell: top bar, sidebar, theme, export/import and hash router.
(function (g) {
  'use strict';
  const APP = g.APP;
  const { md, store, content, pages, calculators } = APP;
  const esc = md.escapeHtml;

  APP.returnTo = null;

  // ---------- theme ----------
  function applyTheme() {
    let theme = store.get('theme');
    if (!theme) theme = g.matchMedia && g.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    const btn = document.getElementById('theme-btn');
    if (btn) {
      const label = theme === 'dark' ? 'Lyst tema' : 'Mørkt tema';
      btn.innerHTML = `${theme === 'dark' ? '☀' : '🌙'}<span class="tlabel"> ${label}</span>`;
      btn.title = label;
    }
  }
  function toggleTheme() {
    const now = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    store.set('theme', now);
    applyTheme();
  }

  // ---------- chrome ----------
  function buildChrome() {
    document.body.innerHTML = `
      <header class="topbar">
        <a class="brand" href="#/"><img class="brand-logo" src="img/favicon-64.png" alt="" width="32" height="32">MSYS <span>Trainer</span></a>
        <nav class="topnav">
          <a href="#/" data-nav="home">Lektioner</a>
          <a href="#/traening" data-nav="train">Træning</a>
          <a href="#/simulering" data-nav="sim">Simulering</a>
          <a href="#/eksamen" data-nav="exam">Prøveeksamen</a>
          <a href="#/lommeregnere" data-nav="calc">Lommeregnere</a>
          <a href="#/opslag" data-nav="ref">Opslag</a>
          <a href="#/fejl" data-nav="fejl">Fejl <span class="count-badge hidden" id="mistake-count"></span></a>
          <a href="#/forbehold" data-nav="forbehold">Forbehold</a>
        </nav>
        <div class="topbar-tools">
          <button class="tbtn" id="export-btn" title="Eksportér: gem dit fremskridt som JSON-fil">⬇<span class="tlabel"> Eksportér</span></button>
          <button class="tbtn" id="import-btn" title="Importér: hent fremskridt fra en JSON-fil">⬆<span class="tlabel"> Importér</span></button>
          <button class="tbtn" id="theme-btn"></button>
        </div>
        <input type="file" id="import-file" accept=".json,application/json" class="hidden">
      </header>
      <div class="layout">
        <aside class="sidebar" id="sidebar"></aside>
        <main id="main"></main>
      </div>`;
    const lessonLinks = content.lessons
      .map((l) => `<a href="#/lektion/${encodeURIComponent(l.id)}/noter" data-lesson="${esc(l.id)}"><span class="sid">${esc(l.isAsm ? 'ASM' : l.id)}</span>${esc(l.shortTitle)}</a>`)
      .join('');
    const calcLinks = calculators.CALCS.map((c) => `<a href="${c.href || '#/lommeregner/' + c.slug}" data-calc="${c.slug}">${esc(c.slug === 'formler' ? 'Formler' : c.title)}</a>`).join('');
    const trainLinks = APP.training
      .groups()
      .map((gr) => gr.kinds.map((k) => `<a href="#/traening/${k.kind}" data-train="${k.kind}">${esc(k.title)}</a>`).join(''))
      .join('');
    const manualLinks = APP.manual ? APP.manual.PAGES.map((p) => `<a href="#/manual/${p.slug}" data-manual="${p.slug}">${esc(p.title)}</a>`).join('') : '';
    const side = document.getElementById('sidebar');
    side.innerHTML =
      (manualLinks ? sideGroup('manual', 'Manual', manualLinks) : '') +
      sideGroup('lessons', 'Lektioner', lessonLinks) +
      sideGroup('train', 'Træning', trainLinks) +
      sideGroup('sim', 'Simulering', APP.simView.PAGES.map((p) => `<a href="#/simulering/${p.slug}" data-sim="${p.slug}">${esc(p.title)}</a>`).join('')) +
      sideGroup('calc', 'Lommeregnere', calcLinks);
    side.addEventListener('click', (e) => {
      const head = e.target.closest('.side-head');
      if (!head) return;
      const grp = head.parentElement;
      // A group forced open (it holds the active page) still toggles its remembered state.
      grp.classList.remove('force-open');
      const open = grp.classList.toggle('collapsed') === false;
      head.setAttribute('aria-expanded', String(open));
      const c = Object.assign({}, store.get('sideCollapsed') || {});
      c[grp.dataset.group] = !open;
      store.set('sideCollapsed', c);
    });

    document.getElementById('theme-btn').addEventListener('click', toggleTheme);
    document.getElementById('export-btn').addEventListener('click', () => {
      const d = new Date();
      const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      APP.ui.downloadText(`msys-trainer-fremskridt-${stamp}.json`, store.exportJson());
    });
    const file = document.getElementById('import-file');
    document.getElementById('import-btn').addEventListener('click', () => file.click());
    file.addEventListener('change', () => {
      const f = file.files && file.files[0];
      if (!f) return;
      f.text().then((txt) => {
        try {
          store.importJson(txt);
          alert('Fremskridt importeret.');
          applyTheme();
          route();
        } catch (e) {
          alert('Import mislykkedes: ' + e.message);
        }
        file.value = '';
      });
    });
    applyTheme();
  }

  // One collapsible sidebar group. Collapsed state is remembered in the store.
  function sideGroup(id, title, links) {
    const collapsed = !!(store.get('sideCollapsed') || {})[id];
    return `<div class="side-group${collapsed ? ' collapsed' : ''}" data-group="${id}"><button type="button" class="side-head" aria-expanded="${!collapsed}"><span class="side-arrow" aria-hidden="true">▾</span>${esc(title)}</button><div class="side-links">${links}</div></div>`;
  }

  function refreshChrome() {
    const n = store.mistakeIds().filter((id) => content.questionById[id]).length + store.trainingMistakes().length;
    const badge = document.getElementById('mistake-count');
    if (badge) {
      badge.textContent = String(n);
      badge.classList.toggle('hidden', n === 0);
    }
    fitTopbar(); // the badge changes the width of the menu
  }
  APP.refreshChrome = refreshChrome;

  function setActive(nav, lessonId, calcSlug, trainKind, manualSlug, simSlug) {
    document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === nav));
    document.querySelectorAll('[data-lesson]').forEach((a) => a.classList.toggle('active', a.dataset.lesson === lessonId));
    document.querySelectorAll('[data-calc]').forEach((a) => a.classList.toggle('active', a.dataset.calc === calcSlug));
    document.querySelectorAll('[data-train]').forEach((a) => a.classList.toggle('active', a.dataset.train === trainKind));
    document.querySelectorAll('[data-manual]').forEach((a) => a.classList.toggle('active', a.dataset.manual === manualSlug));
    document.querySelectorAll('[data-sim]').forEach((a) => a.classList.toggle('active', a.dataset.sim === simSlug));
    // The group holding the active page is shown even if collapsed (the remembered choice is kept).
    document.querySelectorAll('.side-group').forEach((grp) => grp.classList.toggle('force-open', grp.classList.contains('collapsed') && !!grp.querySelector('.side-links a.active')));
  }

  // Top bar: if the menu does not fit on one line, the tool buttons first lose their text (icons only);
  // only if that is not enough does the menu wrap. --topbar-h follows the real height (sidebar, sticky bars).
  function fitTopbar() {
    const bar = document.querySelector('.topbar');
    const nav = bar && bar.querySelector('.topnav');
    if (!nav) return;
    const oneLine = () => {
      const tops = [...nav.children].map((a) => a.offsetTop);
      return Math.max(...tops) === Math.min(...tops);
    };
    bar.classList.remove('compact');
    if (!oneLine()) bar.classList.add('compact');
    document.documentElement.style.setProperty('--topbar-h', bar.offsetHeight + 'px');
  }

  // #/lektion/L13/noter/3 opens the notes at section "3." (after the router has scrolled to the top)
  function scrollToSection(main, sec) {
    const hs = [...main.querySelectorAll('h2, h3')];
    const h = hs.find((x) => x.textContent.trim().startsWith(sec + '.')) || hs.find((x) => x.textContent.toLowerCase().includes(sec.toLowerCase()));
    if (!h) return;
    setTimeout(() => {
      h.scrollIntoView({ block: 'start' });
      h.classList.add('flash');
      setTimeout(() => h.classList.remove('flash'), 1800);
    }, 0);
  }

  // ---------- router ----------
  function route() {
    const hash = decodeURIComponent((location.hash || '#/').slice(1));
    const parts = hash.split('/').filter(Boolean);
    const main = document.getElementById('main');
    const isNotes = parts[0] === 'lektion' && (parts[2] || 'noter') === 'noter';
    if (!isNotes) APP.returnTo = null;
    refreshChrome();

    if (parts.length === 0) {
      setActive('home');
      pages.home(main);
    } else if (parts[0] === 'lektion' && parts[1]) {
      setActive('home', parts[1]);
      if (parts[2] === 'fejl' && parts[3] === 'ov') location.hash = `#/lektion/${encodeURIComponent(parts[1])}/fejl`;
      else {
        pages.lesson(main, { id: parts[1], tab: parts[2] });
        if (parts[3] && (parts[2] || 'noter') === 'noter') scrollToSection(main, parts[3]);
      }
    } else if (parts[0] === 'fejl') {
      setActive('fejl');
      pages.mistakes(main);
    } else if (parts[0] === 'ov' && parts[1]) {
      setActive('fejl');
      pages.session(main, { key: parts[1] });
    } else if (parts[0] === 'traening') {
      setActive('train', null, null, parts[1]);
      if (parts[1]) APP.training.drill(main, { kind: parts[1], seed: parts[2] });
      else APP.training.index(main);
    } else if (parts[0] === 'stak') {
      location.replace('#/simulering/stak'); // old address of the Stack simulator
    } else if (parts[0] === 'eksamen') {
      setActive('exam');
      if (parts[1]) APP.examView.run(main, parts[1], parts[2], parts[3]);
      else APP.examView.index(main);
    } else if (parts[0] === 'simulering') {
      setActive('sim', null, null, null, null, parts[1]);
      if (parts[1]) APP.simView.page(main, parts[1]);
      else APP.simView.index(main);
    } else if (parts[0] === 'lommeregnere') {
      setActive('calc');
      calculators.index(main);
    } else if (parts[0] === 'lommeregner' && parts[1]) {
      setActive('calc', null, parts[1]);
      calculators.page(main, { slug: parts[1] });
    } else if (parts[0] === 'manual') {
      const slug = APP.manual.page(main, parts[1]);
      setActive(null, null, null, null, slug);
    } else if (parts[0] === 'formler') {
      setActive('calc', null, 'formler');
      APP.formulaView.page(main, { id: parts[1] });
    } else if (parts[0] === 'opslag') {
      setActive('ref');
      if (parts[1] === 'timer-bits') APP.reference.timerBits(main);
      else APP.reference.page(main);
    } else if (parts[0] === 'forbehold') {
      setActive('forbehold');
      pages.caveats(main);
    } else {
      setActive(null);
      pages.notFound(main);
    }
    // calculator pop-up on exercise pages (drills, lesson exercises, mistake rounds)
    const exercise = (parts[0] === 'traening' && !!parts[1]) || (parts[0] === 'lektion' && (parts[2] === 'ovelser' || parts[2] === 'fejl')) || parts[0] === 'ov' || (parts[0] === 'eksamen' && !!parts[1]);
    if (APP.calcPopup) APP.calcPopup.setAvailable(exercise);
    const label = main.querySelector('h1');
    document.title = (label ? label.textContent + ' · ' : '') + 'MSYS Trainer';
  }

  function start() {
    buildChrome();
    if (APP.regLinks) APP.regLinks.observe();
    fitTopbar();
    g.addEventListener('resize', fitTopbar);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitTopbar);
    g.addEventListener('hashchange', () => {
      route();
      g.scrollTo(0, 0);
    });
    route();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(this);
