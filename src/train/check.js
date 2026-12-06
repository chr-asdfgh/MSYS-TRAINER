// Checks a typed answer against a field of a generated exercise.
// Field: { id, label, type, expected, unit?, tol? }
//   int      whole number (decimal, 0x…, 0b…, $…, may be negative), exact (or ± tol if given)
//   bin      must be written in binary (0b… or only 0/1), exact
//   hex      must be written in hex (0x…, $… or hex digits), exact
//   quantity number with unit; without a unit the field's unit is assumed; relative tolerance (default 1 %)
//   percent  number (optionally with %), absolute tolerance in percentage points (default 0,6)
//   count    whole number, or "uendelig"/"∞" for an endless loop (expected = Infinity)
//   flag     0 or 1
(function (g) {
  'use strict';
  const F = typeof module !== 'undefined' && module.exports ? require('../calc/format.js') : g.MSYS.format;

  const UNIT_BASE = {
    ns: ['s', 1e-9], 'µs': ['s', 1e-6], us: ['s', 1e-6], ms: ['s', 1e-3], s: ['s', 1],
    Hz: ['Hz', 1], kHz: ['Hz', 1e3], MHz: ['Hz', 1e6],
  };

  function clean(s) {
    return String(s == null ? '' : s).trim();
  }

  function parseInteger(s) {
    let t = clean(s).replace(/[\s_]/g, '');
    let sign = 1;
    if (/^[-−]/.test(t)) {
      sign = -1;
      t = t.slice(1);
    }
    let v = null;
    if (/^0b[01]+$/i.test(t)) v = parseInt(t.slice(2), 2);
    else if (/^0x[0-9a-f]+$/i.test(t)) v = parseInt(t.slice(2), 16);
    else if (/^\$[0-9a-f]+$/i.test(t)) v = parseInt(t.slice(1), 16);
    else if (/^\d+$/.test(t)) v = parseInt(t, 10);
    return v == null ? null : sign * v;
  }

  function checkField(field, input) {
    const raw = clean(input);
    if (raw === '') return { ok: false, empty: true, error: 'Skriv et svar.' };
    const t = field.type;
    let value = null;

    if (t === 'int' || t === 'flag') {
      value = parseInteger(raw);
      if (value == null) return { ok: false, error: 'Skriv et helt tal (decimal, 0x… eller 0b…).' };
      if (t === 'flag' && value !== 0 && value !== 1) return { ok: false, error: 'Et flag er 0 eller 1.' };
      if (field.tol) return { ok: Math.abs(value - field.expected) <= field.tol, value };
      return { ok: value === field.expected, value };
    }
    if (t === 'bin') {
      const s = raw.replace(/[\s_]/g, '').replace(/^0b/i, '');
      if (!/^[01]+$/.test(s)) return { ok: false, error: 'Skriv svaret binært (fx 0b0100 0010).' };
      value = parseInt(s, 2);
      return { ok: value === field.expected, value };
    }
    if (t === 'hex') {
      const s = raw.replace(/[\s_]/g, '').replace(/^(0x|\$)/i, '');
      if (!/^[0-9a-f]+$/i.test(s)) return { ok: false, error: 'Skriv svaret i hex (fx 0x3F).' };
      value = parseInt(s, 16);
      return { ok: value === field.expected, value };
    }
    if (t === 'count') {
      if (/^(uendelig\w*|∞|endless|aldrig|forever|inf)$/i.test(raw)) value = Infinity;
      else {
        value = parseInteger(raw);
        if (value == null) return { ok: false, error: 'Skriv et helt tal, eller "uendelig" hvis løkken aldrig stopper.' };
      }
      return { ok: value === field.expected, value };
    }
    if (t === 'percent') {
      const p = F.parseQuantity(raw.replace(/%$/, '').trim(), '');
      if (!p.ok) return { ok: false, error: 'Skriv et tal i procent (fx 25 eller 24,9).' };
      value = p.value;
      const tol = field.tol != null ? field.tol : 0.6;
      return { ok: Math.abs(value - field.expected) <= tol, value };
    }
    if (t === 'quantity') {
      const [base, factor] = UNIT_BASE[field.unit] || ['', 1];
      const hasUnit = /[a-zA-Zµμ]\s*$/.test(raw);
      const p = F.parseQuantity(raw, hasUnit ? base : '');
      if (!p.ok) return { ok: false, error: `Skriv et tal${field.unit ? ` (i ${field.unit}, eller med enhed)` : ''}.` };
      value = hasUnit ? p.value : p.value * factor;
      const tol = field.tol != null ? field.tol : 0.01;
      const exp = field.expected;
      const ok = exp === 0 ? Math.abs(value) < 1e-12 : Math.abs(value - exp) <= tol * Math.abs(exp);
      return { ok, value };
    }
    return { ok: false, error: 'Ukendt felttype.' };
  }

  // How the expected answer is shown after checking.
  function formatExpected(field) {
    const v = field.expected;
    switch (field.type) {
      case 'bin':
        return F.binGroup(v, field.bits || 8);
      case 'hex':
        return F.hex(v, field.digits || 2);
      case 'count':
        return v === Infinity ? 'uendelig (løkken stopper aldrig)' : String(v);
      case 'percent':
        return F.num(v, { maxDecimals: 2 }) + F.NBSP + '%';
      case 'quantity': {
        const [base] = UNIT_BASE[field.unit] || [''];
        return base ? F.si(v, base) : F.num(v);
      }
      default:
        return v < 0 ? F.MINUS + String(-v) : String(v);
    }
  }

  const api = { checkField, formatExpected, parseInteger };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (g.TRAIN = g.TRAIN || {}).check = api;
})(this);
