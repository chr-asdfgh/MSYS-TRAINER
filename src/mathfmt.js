// Formula typesetting: turns plain formulas such as "f_cpu / (N · 2 · (TOP+1))" or "V_ref / 2^n"
// into MathML (stacked fractions, subscripts, superscripts), like Word's equation editor.
// Anything that is not clearly a formula is left as text, so prose and code are never mangled.
(function (g) {
  'use strict';

  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // ---------- tokenizer ----------
  const UNIT_RE = /^[  ]?(MHz|kHz|Hz|ms|µs|us|ns|mV|V|s|%|baud)(?![A-Za-z0-9_])/;

  function tokenize(s) {
    const toks = [];
    let i = 0;
    while (i < s.length) {
      const rest = s.slice(i);
      let m;
      if ((m = rest.match(/^[\s  ]+/))) {
        i += m[0].length;
        continue;
      }
      if ((m = rest.match(/^0x[0-9A-Fa-f]+/)) || (m = rest.match(/^0b[01]+(?:[  ][01]{4})*/))) {
        toks.push({ t: 'num', v: m[0] });
        i += m[0].length;
        continue;
      }
      if ((m = rest.match(/^\d{1,3}(?:[   ]\d{3})+(?:,\d+)?(?![\d])/)) || (m = rest.match(/^\d+(?:,\d+)?/))) {
        i += m[0].length;
        const um = s.slice(i).match(UNIT_RE);
        let unit = null;
        if (um) {
          unit = um[1] === 'us' ? 'µs' : um[1];
          i += um[0].length;
        }
        toks.push({ t: 'num', v: m[0], unit });
        continue;
      }
      if ((m = rest.match(/^[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)*/))) {
        toks.push({ t: 'id', v: m[0] });
        i += m[0].length;
        continue;
      }
      const ch = rest[0];
      if ('+−-·*/^()'.includes(ch)) {
        toks.push({ t: 'op', v: ch === '-' ? '−' : ch === '*' ? '·' : ch });
        i++;
        continue;
      }
      return null; // unknown character: not a formula
    }
    return toks;
  }

  // ---------- parser ----------
  // expr := term ((+|−) term)* ; term := unary ((·|/) unary)* ; unary := − unary | power
  // power := primary (^ unary)? ; primary := number | identifier | ( expr )
  function parse(text) {
    const toks = tokenize(text);
    if (!toks || !toks.length) return null;
    let p = 0;
    const peek = () => toks[p];
    const isOp = (v) => peek() && peek().t === 'op' && peek().v === v;
    function primary() {
      const t = peek();
      if (!t) throw 0;
      if (t.t === 'num' || t.t === 'id') {
        p++;
        return t.t === 'num' ? { t: 'num', v: t.v, unit: t.unit } : { t: 'id', v: t.v };
      }
      if (isOp('(')) {
        p++;
        const e = expr();
        if (!isOp(')')) throw 0;
        p++;
        return { t: 'paren', a: e };
      }
      throw 0;
    }
    function power() {
      const base = primary();
      if (isOp('^')) {
        p++;
        return { t: 'pow', a: base, b: unary() };
      }
      return base;
    }
    function unary() {
      if (isOp('−')) {
        p++;
        return { t: 'neg', a: unary() };
      }
      return power();
    }
    function term() {
      let acc = unary();
      while (isOp('·') || isOp('/')) {
        const op = peek().v;
        p++;
        const rhs = unary();
        acc = op === '/' ? { t: 'frac', a: acc, b: rhs } : { t: 'bin', op: '·', a: acc, b: rhs };
      }
      return acc;
    }
    function expr() {
      let acc = term();
      while (isOp('+') || isOp('−')) {
        const op = peek().v;
        p++;
        acc = { t: 'bin', op, a: acc, b: term() };
      }
      return acc;
    }
    try {
      const tree = expr();
      return p === toks.length ? tree : null;
    } catch (e) {
      return null;
    }
  }

  // ---------- MathML ----------
  const strip = (n) => (n.t === 'paren' ? n.a : n);
  function ident(name) {
    const parts = name.split('_');
    if (parts.length === 2 && parts[0].length <= 2) {
      return `<msub><mi>${esc(parts[0])}</mi><mi mathvariant="normal">${esc(parts[1])}</mi></msub>`;
    }
    if (parts.length > 1) return `<mtext>${esc(parts.join(' '))}</mtext>`;
    return `<mi>${esc(name)}</mi>`;
  }
  function ml(n) {
    switch (n.t) {
      case 'num':
        return `<mn>${esc(n.v.replace(/[   ]/g, ' '))}</mn>` + (n.unit ? `<mspace width="0.2em"></mspace><mi mathvariant="normal">${esc(n.unit)}</mi>` : '');
      case 'id':
        return ident(n.v);
      case 'bin':
        return `<mrow>${ml(n.a)}<mo>${n.op}</mo>${ml(n.b)}</mrow>`;
      case 'frac':
        return `<mfrac><mrow>${ml(strip(n.a))}</mrow><mrow>${ml(strip(n.b))}</mrow></mfrac>`;
      case 'pow':
        return `<msup><mrow>${ml(n.a)}</mrow><mrow>${ml(strip(n.b))}</mrow></msup>`;
      case 'neg':
        return `<mrow><mo>−</mo>${ml(n.a)}</mrow>`;
      case 'paren':
        return `<mrow><mo>(</mo>${ml(n.a)}<mo>)</mo></mrow>`;
      default:
        return '';
    }
  }
  const hasStructure = (n) => !!n && (n.t === 'frac' || n.t === 'pow' || (n.t === 'id' && /_/.test(n.v)) || ['a', 'b'].some((k) => n[k] && hasStructure(n[k])));

  // "lhs = rhs = …": each side becomes math; sides that are not formulas become <mtext>.
  // Returns null unless at least one side is a real formula with an operator.
  function equation(text) {
    if (/==|[;{}]/.test(text)) return null;
    const parts = text.split(/(=|≈)/);
    const sides = [];
    let mathSides = 0;
    let structured = false;
    for (let i = 0; i < parts.length; i += 2) {
      const raw = parts[i].trim();
      if (raw === '') return null;
      const tree = parse(raw);
      if (tree) {
        mathSides++;
        if (hasStructure(tree) || tree.t === 'bin') structured = true;
        sides.push(ml(tree));
      } else sides.push(`<mtext>${esc(raw)}</mtext>`);
      if (i + 1 < parts.length) sides.push(`<mo>${parts[i + 1]}</mo>`);
    }
    if (!mathSides || (!structured && parts.length < 3)) return null;
    return `<math class="fm"><mrow>${sides.join('')}</mrow></math>`;
  }

  function expression(text) {
    const tree = parse(String(text).trim());
    return tree ? `<math class="fm">${ml(tree)}</math>` : null;
  }

  // Plain text with light typography: x_y → subscript (single-letter base), a^b → superscript.
  function prettyText(text) {
    return esc(text)
      .replace(/\b([A-Za-z])_([A-Za-z0-9]{1,5})\b/g, '$1<sub>$2</sub>')
      .replace(/(\w)\^(\w+)/g, '$1<sup>$2</sup>');
  }

  // One calculation step: "Label: formula = numbers = result  (comment)" with "→" separators.
  // Lines that rely on column alignment (indent or 3+ spaces) stay monospace.
  function step(text) {
    const s = String(text);
    if (/^\s/.test(s)) return `<code class="step-code">${esc(s)}</code>`;
    let body = s;
    let comment = '';
    const cm = s.match(/^(.*?\S)\s{2,}(\([^()]*\))$/);
    if (cm) {
      body = cm[1];
      comment = cm[2];
    }
    // column-aligned text (e.g. "LDI R16,0xFF     1") stays monospace
    if (/\S {3,}\S/.test(body)) return `<code class="step-code">${esc(s)}</code>`;
    const segments = body.split(' → ').map((seg) => {
      let label = '';
      let rest = seg;
      const lm = seg.match(/^([^=]*?:)\s+(.*)$/);
      if (lm && !/[=/^]/.test(lm[1])) {
        label = lm[1];
        rest = lm[2];
      }
      const m = rest.includes('=') ? equation(rest) : null;
      return (label ? `<span class="step-label">${prettyText(label)}</span> ` : '') + (m || prettyText(rest));
    });
    return segments.join(' <span class="step-arrow">→</span> ') + (comment ? ` <span class="step-comment">${prettyText(comment)}</span>` : '');
  }

  // A notes code block that only contains formula lines ("T_delay = (MAX+1 − x) · N / f_cpu   (comment)")
  // becomes a formula block. Returns null for real code (C, assembly, diagrams).
  function formulaBlock(code) {
    const lines = String(code).split('\n').filter((l) => l.trim() !== '');
    if (!lines.length) return null;
    const out = [];
    for (const line of lines) {
      const chunks = line.trim().split(/\s{3,}/);
      const html = [];
      for (const chunk of chunks) {
        if (/^\(.*\)$/.test(chunk)) {
          html.push(`<span class="step-comment">${prettyText(chunk)}</span>`);
          continue;
        }
        if (!chunk.includes('=')) return null;
        const m = equation(chunk);
        if (!m) return null;
        html.push(m);
      }
      out.push(`<div class="formula-line">${html.join('<span class="formula-gap"></span>')}</div>`);
    }
    return `<div class="formula-block">${out.join('')}</div>`;
  }

  const api = { tokenize, parse, expression, equation, step, formulaBlock, prettyText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (g.APP = g.APP || {}).math = api;
})(this);
