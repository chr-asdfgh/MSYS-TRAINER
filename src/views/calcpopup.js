// Calculator pop-up on exercise pages: a floating button opens a side panel with the programmer
// calculator and the formulas (search + one formula card). The page underneath stays usable, so
// the question can be read while calculating. Values are shared with the full pages.
(function (g) {
  'use strict';
  const APP = g.APP;
  const FX = g.MSYS.formulas;
  const esc = (s) => APP.md.escapeHtml(s);

  const st = { open: false, tab: 'prog', q: '', formula: 'ctc-pin', built: false };
  let btn = null;
  let panel = null;
  let prog = null;

  function build() {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cp-fab hidden';
    btn.id = 'calc-fab';
    btn.title = 'Åbn lommeregneren (programmør og formler)';
    btn.innerHTML = '<span aria-hidden="true">🧮</span> Lommeregner';
    btn.addEventListener('click', () => toggle(true));
    panel = document.createElement('aside');
    panel.className = 'cp-panel hidden';
    panel.id = 'calc-panel';
    panel.setAttribute('aria-label', 'Lommeregner');
    panel.innerHTML = `
      <div class="cp-head">
        <div class="cp-tabs" role="tablist">
          <button type="button" role="tab" data-tab="prog">Programmør</button>
          <button type="button" role="tab" data-tab="fx">Formler</button>
        </div>
        <button type="button" class="cp-close" title="Luk (Esc)" aria-label="Luk lommeregneren">✕</button>
      </div>
      <div class="cp-body" data-pane="prog"><div class="cp-prog"></div></div>
      <div class="cp-body" data-pane="fx">
        <input type="search" class="cp-search" placeholder="Søg formel: baud, OCR, duty …" autocomplete="off" aria-label="Søg formel">
        <div class="cp-list"></div>
        <div class="cp-card"></div>
      </div>`;
    document.body.append(btn, panel);
    prog = APP.progCalc.mount(panel.querySelector('.cp-prog'), { escClears: false });
    panel.querySelector('.cp-close').addEventListener('click', () => toggle(false));
    panel.querySelector('.cp-tabs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-tab]');
      if (b) {
        st.tab = b.dataset.tab;
        render();
      }
    });
    const search = panel.querySelector('.cp-search');
    search.addEventListener('input', () => {
      st.q = search.value;
      renderList();
    });
    panel.querySelector('.cp-list').addEventListener('click', (e) => {
      const b = e.target.closest('[data-f]');
      if (!b) return;
      st.formula = b.dataset.f;
      renderList();
      renderCard();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && st.open) {
        e.preventDefault();
        toggle(false);
      }
    });
    st.built = true;
  }

  function renderList() {
    const ids = FX.search(st.q);
    panel.querySelector('.cp-list').innerHTML = ids.length
      ? ids.map((id) => `<button type="button" data-f="${id}" class="${id === st.formula ? 'on' : ''}">${esc(FX.BY_ID[id].title)}</button>`).join('')
      : '<span class="muted small">Ingen formler matcher.</span>';
  }
  function renderCard() {
    const host = panel.querySelector('.cp-card');
    host.innerHTML = '';
    const el = document.createElement('div');
    host.append(el);
    APP.formulaView.card(el, st.formula);
  }
  function render() {
    panel.querySelectorAll('[data-tab]').forEach((b) => {
      b.classList.toggle('on', b.dataset.tab === st.tab);
      b.setAttribute('aria-selected', String(b.dataset.tab === st.tab));
    });
    panel.querySelectorAll('[data-pane]').forEach((p) => (p.hidden = p.dataset.pane !== st.tab));
    if (st.tab === 'prog') prog.redraw(); // the value is shared with the full page
    if (st.tab === 'fx') {
      panel.querySelector('.cp-search').value = st.q;
      renderList();
      renderCard();
    }
  }

  function toggle(open) {
    st.open = open;
    panel.classList.toggle('hidden', !open);
    btn.classList.toggle('hidden', open);
    document.body.classList.toggle('cp-open', open);
    if (open) render();
  }

  // Called by the router: show the button only on exercise pages.
  function setAvailable(yes) {
    if (!st.built) build();
    if (!yes) {
      if (st.open) toggle(false);
      btn.classList.add('hidden');
    } else if (!st.open) btn.classList.remove('hidden');
  }

  APP.calcPopup = { setAvailable, toggle, state: st };
})(this);
