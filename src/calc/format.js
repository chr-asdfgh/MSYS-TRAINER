// Number formatting (Danish style) and input parsing shared by all calculators.
(function (g) {
  'use strict';

  const NBSP = ' ';
  const MINUS = '−';

  // Remove floating-point noise such as 0.9999999999998.
  function clean(x) {
    return Number.parseFloat(x.toPrecision(12));
  }

  // Format a number with decimal comma. Default: at most 5 significant digits and
  // at most 3 decimals, trailing zeros removed; integer part grouped from 5 digits.
  function num(x, opts) {
    opts = opts || {};
    if (!Number.isFinite(x)) return String(x);
    x = clean(x);
    const maxDec = opts.maxDecimals != null ? opts.maxDecimals : 3;
    const maxSig = opts.maxSig != null ? opts.maxSig : 5;
    const intDigits = Math.max(1, Math.floor(Math.log10(Math.abs(x))) + 1);
    let dec = Math.min(maxDec, Math.max(0, maxSig - intDigits));
    if (opts.decimals != null) dec = opts.decimals;
    let s = Math.abs(x).toFixed(dec);
    if (opts.decimals == null && s.includes('.')) s = s.replace(/\.?0+$/, '');
    let [ip, fp] = s.split('.');
    if (opts.group !== false && ip.length >= 5) ip = ip.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
    const negative = x < 0 && Number(s) !== 0;
    return (negative ? MINUS : '') + ip + (fp ? ',' + fp : '');
  }

  // Integer without grouping (register values such as 49911 are easier to recognise ungrouped).
  function int(n) {
    return (n < 0 ? MINUS : '') + String(Math.abs(n));
  }

  const PREFIXES = {
    s: [[1, 's'], [1e-3, 'ms'], [1e-6, 'µs'], [1e-9, 'ns']],
    Hz: [[1e6, 'MHz'], [1e3, 'kHz'], [1, 'Hz']],
    V: [[1, 'V'], [1e-3, 'mV']],
  };

  // Value with the most readable SI prefix, e.g. 4e-6 s → "4 µs".
  function si(value, unit, opts) {
    const list = PREFIXES[unit];
    if (!list) return num(value, opts) + NBSP + unit;
    const a = Math.abs(clean(value));
    if (a === 0) return '0' + NBSP + unit;
    let pick = list[list.length - 1];
    for (const p of list) {
      if (a >= p[0] * (1 - 1e-12)) {
        pick = p;
        break;
      }
    }
    return num(value / pick[0], opts) + NBSP + pick[1];
  }

  function pct(ratio, opts) {
    return num(ratio * 100, Object.assign({ maxDecimals: 2 }, opts)) + NBSP + '%';
  }

  function hex(n, digits) {
    return '0x' + n.toString(16).toUpperCase().padStart(digits || 2, '0');
  }

  // "0b0100 0010": binary grouped in nibbles, for display.
  function binGroup(n, bits) {
    const s = n.toString(2).padStart(bits || 8, '0');
    return '0b' + s.replace(/(.{4})(?=.)/g, '$1 ');
  }

  // "0b01000010": binary as valid C literal.
  function binC(n, bits) {
    return '0b' + n.toString(2).padStart(bits || 8, '0');
  }

  const REG_ERROR = 'Ugyldig værdi: skriv 0b… (binær), 0x… (hex) eller et decimaltal.';

  // Parse a register value: 0b0100 0010, 0x42, $42, 66, or a bare 8/16-digit binary string.
  function parseRegister(input) {
    if (input == null) return { ok: false, error: REG_ERROR };
    let s = String(input).trim().replace(/[\s_]/g, '');
    if (s === '') return { ok: false, error: 'Feltet er tomt.' };
    let value;
    if (/^0b[01]+$/i.test(s)) value = parseInt(s.slice(2), 2);
    else if (/^0x[0-9a-f]+$/i.test(s)) value = parseInt(s.slice(2), 16);
    else if (/^\$[0-9a-f]+$/i.test(s)) value = parseInt(s.slice(1), 16);
    else if (/^[01]{8}$|^[01]{16}$/.test(s)) value = parseInt(s, 2);
    else if (/^\d+$/.test(s)) value = parseInt(s, 10);
    else return { ok: false, error: REG_ERROR };
    return { ok: true, value };
  }

  const UNIT_FACTORS = {
    Hz: { hz: 1, khz: 1e3, mhz: 1e6, '': 1 },
    s: { s: 1, ms: 1e-3, us: 1e-6, 'µs': 1e-6, 'μs': 1e-6, ns: 1e-9, '': 1 },
    V: { v: 1, mv: 1e-3, '': 1 },
    '': { '': 1 },
  };

  // Parse a physical quantity: "16 MHz", "3,6864 MHz", "16 000 000", "16e6", "100 µs".
  // A comma is read as decimal separator; spaces inside the number are thousand separators.
  function parseQuantity(input, unit) {
    const s = String(input == null ? '' : input).trim();
    if (s === '') return { ok: false, error: 'Feltet er tomt.' };
    const m = s.match(/^([+-]?[\d\s.,]*\d(?:[eE][+-]?\d+)?)\s*([a-zA-Zµμ]*)$/);
    if (!m) return { ok: false, error: `Ugyldigt tal: "${s}".` };
    const numText = m[1].replace(/\s+/g, '').replace(',', '.');
    const value = Number(numText);
    if (!Number.isFinite(value)) return { ok: false, error: `Ugyldigt tal: "${s}".` };
    const table = UNIT_FACTORS[unit || ''];
    const suffix = m[2].toLowerCase();
    if (!(suffix in table)) {
      return { ok: false, error: `Ukendt enhed "${m[2]}". Brug ${Object.keys(table).filter(Boolean).join(', ')}.` };
    }
    return { ok: true, value: clean(value * table[suffix]) };
  }

  // Small helper for calculators: build a result object.
  function result() {
    return { ok: true, values: {}, steps: [], warnings: [], notes: [] };
  }
  function fail(error) {
    return { ok: false, error, values: {}, steps: [], warnings: [], notes: [] };
  }

  function requirePositive(value, name) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
      return `${name} skal være et positivt tal.`;
    }
    return null;
  }

  const api = { NBSP, MINUS, clean, num, int, si, pct, hex, binGroup, binC, parseRegister, parseQuantity, result, fail, requirePositive };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (g.MSYS = g.MSYS || {}).format = api;
})(this);
