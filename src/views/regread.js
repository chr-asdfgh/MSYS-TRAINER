// "Aflæs register" page: click the bits (or type the value) of a control register and read what they mean.
// The meaning comes from calc/regread.js.
(function (g) {
  'use strict';
  const APP = g.APP;
  const { md } = APP;
  const RR = g.MSYS.regread;
  const F = g.MSYS.format;
  const esc = md.escapeHtml;

  // kept while the app is open
  const state = { group: 't1', fcpu: '16 MHz', values: {} };
  const val = (reg) => state.values[reg] || 0;

  function mount(el) {
    const grp = () => RR.GROUPS.find((x) => x.id === state.group);

    function draw() {
      const G = grp();
      el.innerHTML = `
        <div class="panel rr-in">
          <div class="rr-top">
            <div class="field"><label for="rr-group">Hvilke registre?</label><select id="rr-group">${RR.GROUPS.map((x) => `<option value="${x.id}" ${x.id === state.group ? 'selected' : ''}>${esc(x.title)}: ${x.regs.join(', ')}</option>`).join('')}</select></div>
            ${G.fcpu ? `<div class="field rr-fcpu"><label for="rr-fcpu">f_cpu</label><input type="text" id="rr-fcpu" value="${esc(state.fcpu)}" autocomplete="off" spellcheck="false"></div>` : ''}
            <button type="button" class="btn small" id="rr-clear">Sæt alt til 0</button>
          </div>
          <p class="muted small">Klik på en bit for at skifte mellem 0 og 1, eller skriv hele værdien i feltet. Du kan også sætte en kodelinje ind, fx <code>${G.regs[0]} = 0b01000010;</code></p>
          ${G.regs.map((reg) => `<div class="rr-reg" data-regbox="${reg}">
            <div class="rr-head"><label class="mono" for="rr-${reg}">${reg}</label><input type="text" id="rr-${reg}" data-reg="${reg}" value="${F.binC(val(reg), 8)}" autocomplete="off" spellcheck="false"><span class="muted small mono" data-hex></span><span class="bad-text small" data-err></span></div>
            <div class="rr-bits">${[7, 6, 5, 4, 3, 2, 1, 0].map((b) => `<button type="button" class="rr-bit" data-reg="${reg}" data-bit="${b}"></button>`).join('')}</div>
          </div>`).join('')}
        </div>
        <div id="rr-out" aria-live="polite"></div>`;
      update();
    }

    function update(typing) {
      const G = grp();
      const f = F.parseQuantity(state.fcpu, 'Hz');
      const okF = f.ok && f.value > 0;
      const r = RR.read(G.id, Object.fromEntries(G.regs.map((x) => [x, val(x)])), okF ? f.value : 16e6);
      for (const reg of G.regs) {
        const box = el.querySelector(`[data-regbox="${reg}"]`);
        const input = box.querySelector('input');
        if (input !== typing) {
          input.value = F.binC(val(reg), 8);
          box.querySelector('[data-err]').textContent = '';
        }
        box.querySelector('[data-hex]').textContent = `= ${F.hex(val(reg), 2)} = ${val(reg)}`;
        r.bits[reg].forEach((b) => {
          const btn = box.querySelector(`[data-bit="${b.bit}"]`);
          btn.classList.toggle('on', !!b.on);
          btn.classList.toggle('unused', !b.name);
          btn.setAttribute('aria-pressed', String(!!b.on));
          btn.title = `bit ${b.bit}: ${b.text}`;
          btn.innerHTML = `<span class="rr-no">${b.bit}</span><span class="rr-val">${b.on}</span><span class="rr-name">${b.name || '–'}</span>`;
        });
      }
      el.querySelector('#rr-out').innerHTML = `
        ${G.fcpu && !okF ? '<div class="callout warn">⚠ f_cpu kan ikke læses, så der er regnet med 16 MHz.</div>' : ''}
        <h2>Det betyder bittene</h2>
        <div class="panel"><table class="rr-sum"><tbody>${r.summary.map((s) => `<tr class="${s.main ? 'main' : ''}"><th>${md.renderInline(s.k)}</th><td>${md.renderInline(s.v)}</td></tr>`).join('')}</tbody></table></div>
        ${r.warnings.map((w) => `<div class="callout warn">⚠ ${md.renderInline(w)}</div>`).join('')}
        <h2>Bit for bit</h2>
        ${G.regs.map((reg) => `<div class="panel"><strong class="mono">${reg} = ${md.codeHtml(F.binC(val(reg), 8))}</strong>
          <table class="rr-list"><thead><tr><th>Bit</th><th>Navn</th><th>Værdi</th><th>Betydning</th></tr></thead><tbody>${r.bits[reg]
            .map((b) => `<tr class="${b.on ? 'on' : ''} ${b.name ? '' : 'unused'}"><td>${b.bit}</td><td class="mono">${b.name || '–'}</td><td class="mono">${b.on}</td><td>${md.renderInline(b.text)}</td></tr>`)
            .join('')}</tbody></table></div>`).join('')}`;
    }

    el.addEventListener('click', (e) => {
      const b = e.target.closest('.rr-bit');
      if (b) {
        state.values[b.dataset.reg] = val(b.dataset.reg) ^ (1 << Number(b.dataset.bit));
        update();
      } else if (e.target.id === 'rr-clear') {
        for (const reg of grp().regs) state.values[reg] = 0;
        update();
      }
    });
    el.addEventListener('input', (e) => {
      const t = e.target;
      if (t.id === 'rr-fcpu') {
        state.fcpu = t.value;
        update();
      } else if (t.dataset.reg) {
        const r = RR.parse(t.value);
        t.closest('.rr-reg').querySelector('[data-err]').textContent = r.ok ? '' : r.error;
        if (r.ok) {
          state.values[t.dataset.reg] = r.value;
          update(t);
        }
      }
    });
    el.addEventListener('change', (e) => {
      if (e.target.id === 'rr-group') {
        state.group = e.target.value;
        draw();
      }
    });
    draw();
  }

  APP.regRead = { mount, state };
})(this);
