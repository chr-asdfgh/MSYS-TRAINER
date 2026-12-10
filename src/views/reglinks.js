// Clickable register names: every register or bit name in the page (TCCR0A, WGM02:00, CS12, ADMUX …)
// gets a dotted underline. A click opens a small pop-up with the register's bit table, what the bits
// do and links to the lesson section (data in data/registers.js).
(function (g) {
  'use strict';
  const APP = g.APP;
  const { md } = APP;
  const R = APP.registers;
  const esc = md.escapeHtml;
  // never inside links, buttons (answer options), form fields, figures, the page title or bit tables
  const SKIP = 'a, button, textarea, input, select, option, script, style, svg, h1, .reglink, .no-reglink, table.bittable';

  const cache = new Map();
  function resolve(token) {
    if (!cache.has(token)) cache.set(token, R.resolve(token));
    return cache.get(token);
  }

  function hasToken(s) {
    R.TOKEN_RE.lastIndex = 0;
    return R.TOKEN_RE.test(s);
  }

  function decorate(root) {
    if (!root || (root.nodeType === 1 && root.closest && root.closest(SKIP))) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const p = n.parentElement;
        if (!n.nodeValue || n.nodeValue.length < 3 || !p || p.closest(SKIP)) return NodeFilter.FILTER_REJECT;
        return hasToken(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      },
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const text = node.nodeValue;
      const frag = document.createDocumentFragment();
      let last = 0;
      let m;
      R.TOKEN_RE.lastIndex = 0;
      while ((m = R.TOKEN_RE.exec(text))) {
        if (!resolve(m[0])) continue;
        frag.append(text.slice(last, m.index));
        const s = document.createElement('span');
        s.className = 'reglink';
        s.tabIndex = 0;
        s.setAttribute('role', 'button');
        s.dataset.reg = m[0];
        s.title = `Hvad er ${m[0]}? Klik for bittabel`;
        s.textContent = m[0];
        frag.append(s);
        last = m.index + m[0].length;
      }
      if (!last) continue;
      frag.append(text.slice(last));
      node.parentNode.replaceChild(frag, node);
    }
  }

  // ---------- pop-up ----------
  let pop = null;
  let openedAt = 0; // scrollY when the pop-up was opened
  function close() {
    if (pop) pop.remove();
    pop = null;
  }
  function open(token, anchor) {
    const r = resolve(token);
    if (!r) return;
    close();
    pop = document.createElement('div');
    pop.className = 'reg-pop';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', r.title);
    pop.innerHTML = `<div class="reg-pop-head"><strong>${esc(r.title)}</strong><button type="button" class="reg-pop-x" aria-label="Luk" title="Luk (Esc)">×</button></div>
      <div class="reg-pop-body md">${md.renderMarkdown(r.md)}</div>
      <div class="reg-pop-links"><span class="muted">Læs mere:</span>${r.links.map((l) => `<a href="${l.href}">${esc(l.label)} →</a>`).join('')}</div>`;
    document.body.appendChild(pop);
    openedAt = g.scrollY;
    const hl = new Set(r.hl || []);
    pop.querySelectorAll('table.bittable td').forEach((td) => {
      if (hl.has(td.textContent.trim())) td.classList.add('hl');
    });
    decorate(pop.querySelector('.reg-pop-body'));
    // place it under the word, or above if there is more room there
    const a = anchor.getBoundingClientRect();
    const w = pop.offsetWidth;
    const h = pop.offsetHeight;
    const left = Math.max(8, Math.min(a.left, g.innerWidth - w - 8));
    let top = a.bottom + 6;
    if (top + h > g.innerHeight - 8 && a.top - 6 - h > 8) top = a.top - 6 - h;
    else if (top + h > g.innerHeight - 8) top = Math.max(8, g.innerHeight - h - 8);
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
    pop.querySelector('.reg-pop-x').addEventListener('click', close);
    pop.querySelector('.reg-pop-x').focus({ preventScroll: true });
  }

  document.addEventListener('click', (e) => {
    const t = e.target;
    if (!t || !t.closest) return;
    const link = t.closest('.reglink');
    if (link) {
      e.preventDefault();
      return open(link.dataset.reg, link);
    }
    if (pop && !pop.contains(t)) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && pop) return close();
    const t = e.target;
    if ((e.key === 'Enter' || e.key === ' ') && t && t.classList && t.classList.contains('reglink')) {
      e.preventDefault();
      open(t.dataset.reg, t);
    }
  });
  g.addEventListener('hashchange', close);
  // close when the page is scrolled away from the word (small scrolls keep it open)
  g.addEventListener('scroll', () => {
    if (pop && Math.abs(g.scrollY - openedAt) > 150) close();
  });
  g.addEventListener('resize', close);

  // decorate #main now and whenever its content changes
  function observe() {
    const main = document.getElementById('main');
    if (!main || main.__regObs) return;
    const obs = new MutationObserver((muts) => {
      obs.disconnect();
      for (const m of muts)
        for (const n of m.addedNodes) {
          if (n.nodeType === 1) decorate(n);
          else if (n.nodeType === 3 && n.parentElement && n.isConnected) decorate(n.parentElement);
        }
      obs.observe(main, { childList: true, subtree: true });
    });
    main.__regObs = obs;
    decorate(main);
    obs.observe(main, { childList: true, subtree: true });
  }

  APP.regLinks = { decorate, open, close, observe };
})(this);
