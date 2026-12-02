// Small DOM and formatting helpers for the views.
(function (g) {
  'use strict';

  function shuffle(arr, rnd) {
    rnd = rnd || Math.random;
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  const MONTHS = ['jan.', 'feb.', 'mar.', 'apr.', 'maj', 'jun.', 'jul.', 'aug.', 'sep.', 'okt.', 'nov.', 'dec.'];
  function formatDate(ts) {
    if (!ts) return 'aldrig';
    const d = new Date(ts);
    const now = new Date();
    const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (d.toDateString() === now.toDateString()) return `i dag ${time}`;
    const y = new Date(now);
    y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return `i går ${time}`;
    return `${d.getDate()}. ${MONTHS[d.getMonth()]}`;
  }

  // Option texts that are code (C statements, register literals, assembly) are shown in monospace.
  const CODE_LIKE = /;|<<|>>|\b0b[01]{4,}|\b0x[0-9A-F]+\b|^(LDI|OUT|IN|STS|LDS|SBI|CBI|SBIS|SBIC|SBRS|SBRC|RJMP|JMP|CALL|RET|RETI|MOV|SER|CLR|DEC|INC|ADD|SUB|AND|ANDI|OR|ORI|EOR|PUSH|POP|BR[A-Z]+|ST|LD|SEI|CLI|NOP)\b|^(if|while|for|do)\b/;
  function looksLikeCode(text) {
    return CODE_LIKE.test(text) && !/`/.test(text);
  }

  // Create an element from an HTML string.
  function el(html) {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  function downloadText(filename, text) {
    const blob = new Blob([text], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 0);
  }

  const api = { shuffle, formatDate, looksLikeCode, el, downloadText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (g.APP = g.APP || {}).ui = api;
})(this);
