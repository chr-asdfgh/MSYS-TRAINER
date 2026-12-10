// Small Markdown renderer for the notes: headings, paragraphs, lists, tables (with or without
// header separator), fenced code blocks, blockquotes, hr, inline code, bold, italic, [ny] badges.
// Also used for inline text in questions. Content is escaped before any markup is added.
(function (g) {
  'use strict';

  // Formula typesetting (src/mathfmt.js), if loaded.
  function mathfmt() {
    if (typeof module !== 'undefined' && module.exports) return require('./mathfmt.js');
    return g.APP && g.APP.math;
  }

  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Visually group binary literals in nibbles (counted from the right) without changing the text.
  function nibbles(escaped) {
    return escaped.replace(/\b0b([01]{5,})\b/g, (m, digits) => {
      const groups = [];
      for (let end = digits.length; end > 0; end -= 4) groups.unshift(digits.slice(Math.max(0, end - 4), end));
      return '0b' + groups.map((x) => `<span class="nib">${x}</span>`).join('');
    });
  }

  // Code: escape and group binary literals. Whitespace, indentation and labels are untouched.
  function codeHtml(code) {
    return nibbles(escapeHtml(code));
  }

  // Code spans are swapped for placeholders first, so bold/italic can wrap around them
  // (e.g. **`|=` på TIFR**) while their content is never touched by the other rules.
  function renderInline(text) {
    if (text == null) return '';
    const codes = [];
    let s = String(text).replace(/`([^`]+)`/g, (m, c) => {
      codes.push(`<code>${codeHtml(c)}</code>`);
      return `\u0000${codes.length - 1}\u0000`;
    });
    let h = nibbles(escapeHtml(s));
    h = h.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    // Italic only for *word...* with no inner spaces at the edges and no word char right outside.
    h = h.replace(/(^|[^\w*])\*(?=[^\s*])([^*]*?[^\s*])\*(?![\w*])/g, '$1<em>$2</em>');
    h = h.replace(/\[ny\]/g, '<span class="badge ny" title="Egen tilføjelse, ikke fra slides">ny</span>');
    return h.replace(/\u0000(\d+)\u0000/g, (m, i) => codes[Number(i)]);
  }

  function splitRow(line) {
    let s = line.trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
    // "\|" is a literal pipe inside a cell (GFM), e.g. the C OR operator in L10 §6.
    return s.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
  }

  function renderTable(lines) {
    const isSep = (l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
    // Register bit tables ("| Bit | 7 | 6 | … | 0 |") get equal, centred columns like the datasheet.
    const head = splitRow(lines[0]);
    const isBits = head[0] === 'Bit' && head.length > 2 && head.slice(1).every((c) => /^\d+$/.test(c));
    let html = isBits ? '<table class="bittable">' : '<table>';
    let body = lines;
    if (lines.length > 1 && isSep(lines[1])) {
      html += '<thead><tr>' + splitRow(lines[0]).map((c) => `<th>${renderInline(c)}</th>`).join('') + '</tr></thead>';
      body = lines.slice(2);
    }
    html += '<tbody>' + body.map((l) => {
      const cells = splitRow(l);
      const cls = isBits && cells[0] === 'Efter reset' ? ' class="reset"' : '';
      return `<tr${cls}>` + cells.map((c) => `<td>${renderInline(c)}</td>`).join('') + '</tr>';
    }).join('') + '</tbody>';
    return html + '</table>';
  }

  function renderMarkdown(md) {
    const lines = String(md).replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let i = 0;
    let para = [];
    const flushPara = () => {
      if (para.length) out.push('<p>' + para.map(renderInline).join('<br>') + '</p>');
      para = [];
    };
    while (i < lines.length) {
      const line = lines[i];
      const t = line.trim();
      if (t.startsWith('```')) {
        const lang = t.slice(3).trim();
        flushPara();
        const buf = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('```')) buf.push(lines[i++]);
        i++; // closing fence
        // A block without language tag that only holds formulas is typeset as math.
        const formula = !lang && mathfmt() ? mathfmt().formulaBlock(buf.join('\n')) : null;
        out.push(formula || `<pre class="code"><code>${codeHtml(buf.join('\n'))}</code></pre>`);
        continue;
      }
      if (t === '') {
        flushPara();
        i++;
        continue;
      }
      const hm = t.match(/^(#{1,4})\s+(.*)$/);
      if (hm) {
        flushPara();
        const level = hm[1].length;
        out.push(`<h${level}>${renderInline(hm[2])}</h${level}>`);
        i++;
        continue;
      }
      if (/^(-{3,}|\*{3,})$/.test(t)) {
        flushPara();
        out.push('<hr>');
        i++;
        continue;
      }
      if (t.startsWith('>')) {
        flushPara();
        const buf = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) buf.push(lines[i++].trim().replace(/^>\s?/, ''));
        out.push(`<blockquote>${renderMarkdown(buf.join('\n'))}</blockquote>`);
        continue;
      }
      if (t.startsWith('|')) {
        flushPara();
        const buf = [];
        while (i < lines.length && lines[i].trim().startsWith('|')) buf.push(lines[i++]);
        out.push(renderTable(buf));
        continue;
      }
      if (/^[-*]\s+/.test(t) || /^\d+\.\s+/.test(t)) {
        flushPara();
        const ordered = /^\d+\./.test(t);
        const re = ordered ? /^\d+\.\s+/ : /^[-*]\s+/;
        const items = [];
        while (i < lines.length && re.test(lines[i].trim())) {
          let item = lines[i++].trim().replace(re, '');
          // continuation lines indented under the item
          while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !re.test(lines[i].trim())) item += '\n' + lines[i++].trim();
          items.push(item);
        }
        const tag = ordered ? 'ol' : 'ul';
        out.push(`<${tag}>` + items.map((it) => `<li>${it.split('\n').map(renderInline).join('<br>')}</li>`).join('') + `</${tag}>`);
        continue;
      }
      para.push(t);
      i++;
    }
    flushPara();
    return out.join('\n');
  }

  const api = { escapeHtml, codeHtml, renderInline, renderMarkdown };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (g.APP = g.APP || {}).md = api;
})(this);
