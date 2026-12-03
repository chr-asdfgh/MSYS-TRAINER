// Programmer calculator UI (like Windows' Programmer mode). APP.progCalc.mount(el) draws it into
// any element; the page under Lommeregnere and the pop-up both use it and share one calculator.
(function (g) {
  'use strict';
  const APP = g.APP;
  const P = g.MSYS.progcalc;
  const esc = (s) => APP.md.escapeHtml(s);

  let calc = null;
  const getCalc = () => (calc = calc || P.createCalc({ bits: 8, base: 'hex' }));

  const BASES = [
    { b: 'hex', label: 'HEX' },
    { b: 'dec', label: 'DEC' },
    { b: 'oct', label: 'OCT' },
    { b: 'bin', label: 'BIN' },
    { b: 'gray', label: 'GRAY' },
  ];
  const VALID = { hex: /[0-9A-F]/, dec: /[0-9]/, oct: /[0-7]/, bin: /[01]/, gray: /[01]/ };

  // Keypad, 6 columns. [label, action, value, extra class]
  const KEYS = [
    ['AND', 'op', 'and', 'fn'], ['OR', 'op', 'or', 'fn'], ['XOR', 'op', 'xor', 'fn'], ['NOT', 'un', 'not', 'fn'], ['<<', 'op', 'shl', 'fn'], ['>>', 'op', 'shr', 'fn'],
    ['A', 'd', 'A'], ['B', 'd', 'B'], ['7', 'd', '7'], ['8', 'd', '8'], ['9', 'd', '9'], ['÷', 'op', 'div', 'op'],
    ['C', 'd', 'C'], ['D', 'd', 'D'], ['4', 'd', '4'], ['5', 'd', '5'], ['6', 'd', '6'], ['×', 'op', 'mul', 'op'],
    ['E', 'd', 'E'], ['F', 'd', 'F'], ['1', 'd', '1'], ['2', 'd', '2'], ['3', 'd', '3'], ['−', 'op', 'sub', 'op'],
    ['mod', 'op', 'mod', 'fn'], ['±', 'un', 'neg', 'fn'], ['0', 'd', '0'], ['⌫', 'bs', '', 'fn'], ['CE', 'ce', '', 'fn'], ['+', 'op', 'add', 'op'],
    ['Ryd', 'clr', '', 'fn wide2'], ['=', 'eq', '', 'eq wide4'],
  ];
  const KEY_TITLE = { and: 'AND (&)', or: 'OR (|)', xor: 'XOR (^)', not: 'NOT (~): vend alle bits', shl: 'Skift til venstre (<)', shr: 'Skift til højre (>)', neg: '2-komplement: −x', mod: 'Rest ved division (%)' };

  function groupEntry(st) {
    let s = st.fresh && st.entry === '' ? '0' : st.entry || '0';
    const neg = s.startsWith('-');
    if (neg) s = s.slice(1);
    if (st.base === 'bin' || st.base === 'gray' || st.base === 'hex') {
      const out = [];
      for (let i = s.length; i > 0; i -= 4) out.unshift(s.slice(Math.max(0, i - 4), i));
      s = out.join(' ');
    } else if (st.base === 'dec') s = s.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (neg ? '−' : '') + s;
  }

  function flagsHtml(f, overflow) {
    if (!f) return '';
    const parts = ['C', 'V', 'N', 'Z'].filter((k) => f[k] != null).map((k) => `<span class="pc-flag ${f[k] ? 'on' : ''}" title="${{ C: 'Carry (mente/lån)', V: 'Overflow (signed)', N: 'Negativ (bit 7/15/31)', Z: 'Nul' }[k]}">${k} = ${f[k]}</span>`);
    if (overflow) parts.push('<span class="pc-flag on" title="Resultatet passede ikke og er afskåret">afskåret</span>');
    return parts.join('');
  }

  function render(root, c) {
    const st = c.state;
    const v = P.views(st.value, st.bits);
    const rows = BASES.map(({ b, label }) => {
      const val = b === 'dec' ? (st.signed ? v.decSigned : v.dec) : v[b];
      const extra = b === 'dec' ? `<span class="muted small">${st.signed ? `unsigned ${v.dec}` : `signed ${v.decSigned}`}</span>` : '';
      return `<button type="button" class="pc-row ${st.base === b ? 'active' : ''}" data-base="${b}" title="Skriv i ${P.BASE_NAME[b]}"><span class="pc-lab">${label}</span><span class="pc-val mono">${esc(val)}</span>${extra}</button>`;
    }).join('');
    const bcdRow = `<div class="pc-row static" title="Packed BCD: hvert decimalt ciffer i sin egen nibble"><span class="pc-lab">BCD</span><span class="pc-val mono">${esc(v.bcd.bin)}</span><span class="muted small">${v.bcd.fits ? `= 0x${esc(v.bcd.hex)}` : `kræver ${v.bcd.digits.length * 4} bit`}</span></div>`;

    // one span per nibble, so a 32-bit row only wraps between nibbles
    const bitCells = [];
    for (let nb = st.bits / 4 - 1; nb >= 0; nb--) {
      let cells = '';
      for (let i = nb * 4 + 3; i >= nb * 4; i--) {
        const on = (st.value >> BigInt(i)) & 1n;
        cells += `<button type="button" class="pc-bit ${on ? 'on' : ''}" data-bit="${i}" title="bit ${i} (klik for at skifte)"><span class="pc-bn">${i}</span>${on}</button>`;
      }
      bitCells.push(`<span class="pc-nib">${cells}</span>`);
    }

    const keys = KEYS.map(([lab, act, val, cls]) => {
      const disabled = act === 'd' && !VALID[st.base].test(val);
      const pending = act === 'op' && st.op === val && st.fresh;
      return `<button type="button" class="pc-key ${cls || ''} ${pending ? 'pending' : ''}" data-act="${act}" data-val="${val}" ${disabled ? 'disabled' : ''} ${KEY_TITLE[val] ? `title="${esc(KEY_TITLE[val])}"` : ''}>${esc(lab)}</button>`;
    }).join('');

    const hist = st.history
      .map((h, i) => `<details class="pc-hist" ${i === 0 ? 'open' : ''}><summary><span class="mono">${esc(h.expr)} = <strong>${esc(h.result)}</strong></span> ${flagsHtml(h.flags, h.overflow)}</summary><ol class="steps">${h.steps.map((s) => `<li>${APP.md.renderInline(s)}</li>`).join('')}</ol></details>`)
      .join('');

    root.innerHTML = `
      <div class="pc">
        <div class="pc-main">
          <div class="pc-top">
            <div class="seg" role="group" aria-label="Ordbredde">${[8, 16, 32].map((b) => `<button type="button" data-bits="${b}" class="${st.bits === b ? 'on' : ''}">${b} bit</button>`).join('')}</div>
            <div class="seg" role="group" aria-label="Fortolkning">${[['0', 'unsigned'], ['1', 'signed']].map(([k, t]) => `<button type="button" data-signed="${k}" class="${st.signed === (k === '1') ? 'on' : ''}" title="${k === '1' ? 'Signed: DEC som 2-komplement; ÷, mod og >> regner med fortegn' : 'Unsigned: alle bits er talværdi'}">${t}</button>`).join('')}</div>
          </div>
          <div class="pc-display" aria-live="polite">
            <div class="pc-expr mono">${esc(st.expr) || '&nbsp;'}</div>
            <div class="pc-entry mono">${esc(groupEntry(st))}</div>
            ${st.error ? `<div class="pc-err">${esc(st.error)}</div>` : ''}
          </div>
          <div class="pc-rows">${rows}${bcdRow}</div>
          <div class="pc-bits">${bitCells.join('')}</div>
          <div class="pc-keys">${keys}</div>
          <p class="muted small pc-help">Tastatur: 0–9 A–F, + − * / %, &amp; | ^ ~, &lt; &gt; (skift), Enter, Backspace, Esc (ryd). Klik på HEX/DEC/OCT/BIN/GRAY for at vælge, hvad du skriver i.</p>
        </div>
        <div class="pc-side">
          <strong>Udregninger</strong>
          ${hist || '<p class="muted small">Regn noget, så kommer mellemregningen her: mente (C), overflow (V), bit for bit osv.</p>'}
        </div>
      </div>`;
  }

  // opts.escClears = false: Esc is left to the surrounding pop-up (which closes on Esc).
  // opts.calc: use this calculator instead of the shared one (the manual's demo).
  function mount(root, opts) {
    const escClears = !(opts && opts.escClears === false);
    const c = (opts && opts.calc) || getCalc();
    const redraw = () => render(root, c);
    root.addEventListener('click', (e) => {
      const t = e.target.closest('button');
      if (!t || !root.contains(t)) return;
      if (t.dataset.base) c.setBase(t.dataset.base);
      else if (t.dataset.bits) c.setBits(Number(t.dataset.bits));
      else if (t.dataset.signed) c.setSigned(t.dataset.signed === '1');
      else if (t.dataset.bit) c.toggleBit(Number(t.dataset.bit));
      else if (t.dataset.act) press(c, t.dataset.act, t.dataset.val);
      else return;
      redraw();
    });
    const onKey = (e) => {
      if (!document.contains(root)) return document.removeEventListener('keydown', onKey);
      if (!root.offsetParent) return; // hidden (closed pop-up)
      const tag = (e.target.tagName || '').toLowerCase();
      if ((tag === 'input' || tag === 'textarea' || tag === 'select') && !root.contains(e.target)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key;
      const map = { '+': ['op', 'add'], '-': ['op', 'sub'], '*': ['op', 'mul'], '/': ['op', 'div'], '%': ['op', 'mod'], '&': ['op', 'and'], '|': ['op', 'or'], '^': ['op', 'xor'], '<': ['op', 'shl'], '>': ['op', 'shr'], '~': ['un', 'not'], Enter: ['eq'], '=': ['eq'], Backspace: ['bs'], Escape: ['clr'], Delete: ['ce'] };
      if (k === 'Escape' && !escClears) return;
      let a = map[k];
      if (!a && /^[0-9a-fA-F]$/.test(k)) a = ['d', k.toUpperCase()];
      if (!a) return;
      if (a[0] === 'd' && !VALID[c.state.base].test(a[1])) return;
      e.preventDefault();
      press(c, a[0], a[1]);
      redraw();
    };
    document.addEventListener('keydown', onKey);
    redraw();
    return { redraw };
  }

  function press(c, act, val) {
    if (act === 'd') c.digit(val);
    else if (act === 'op') c.op(val);
    else if (act === 'un') c.unary(val);
    else if (act === 'eq') c.equals();
    else if (act === 'bs') c.backspace();
    else if (act === 'ce') c.clearEntry();
    else if (act === 'clr') c.clear();
  }

  APP.progCalc = { mount, getCalc };
})(this);
