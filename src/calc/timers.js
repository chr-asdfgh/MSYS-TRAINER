// ATmega2560 timer tables. Source of truth (SPEC §9): content/reference/timer-register-tables.json
// (prescalers/CS codes, OC and T pins, WGM modes with TOP, COM texts). This module only adds the
// derived logic: mode kind, register bit names, WGM decoding and the COM toggle rules.
(function (g) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const J = isNode
    ? require('../../content/reference/timer-register-tables.json')
    : g.MSYS_CONTENT && g.MSYS_CONTENT.data && g.MSYS_CONTENT.data['reference/timer-register-tables.json'];
  if (!J) throw new Error('timer-register-tables.json mangler i content/ (kør npm run sync).');

  // CS table as an array indexed by CSn2:0. 'ext falling T0' → 'ext-fall'.
  function csArray(prescalers) {
    const cs = [];
    for (const [code, v] of Object.entries(prescalers)) {
      cs[parseInt(code, 2)] = typeof v === 'string' ? (/falling/.test(v) ? 'ext-fall' : 'ext-rise') : v;
    }
    return cs;
  }

  function kindOf(name) {
    if (name === 'Reserved') return 'reserved';
    if (name === 'Normal') return 'normal';
    if (name === 'CTC') return 'ctc';
    if (/Fast PWM/.test(name)) return 'fast';
    return 'phase';
  }
  const topOf = (s) => (s === 'OCRnA' ? 'OCRA' : s === 'ICRn' ? 'ICR' : s ? parseInt(s, 16) : null);
  function modeList(table) {
    return Object.entries(table)
      .map(([mode, m]) => ({
        mode: Number(mode),
        kind: kindOf(m.name),
        jsonName: m.name,
        name: m.name === 'Reserved' ? 'Reserveret' : m.name,
        top: topOf(m.top),
      }))
      .sort((a, b) => a.mode - b.mode);
  }
  const MODES8 = modeList(J.wgm_8bit);
  const MODES16 = modeList(J.wgm_16bit);

  const KIND_LABEL = {
    normal: 'Normal mode',
    ctc: 'CTC mode',
    fast: 'Fast PWM',
    phase: 'Phase Correct PWM',
    reserved: 'Reserveret',
  };

  const INFO = {};
  for (const [key, t] of Object.entries(J.timers)) {
    const n = Number(key);
    const cs = csArray(t.prescalers);
    INFO[n] = {
      n,
      bits: t.bits,
      max: t.bits === 8 ? 255 : 65535,
      prescalers: cs.filter((v) => typeof v === 'number'),
      cs,
      channels: Object.keys(t.oc),
      modes: t.bits === 8 ? MODES8 : MODES16,
      pins: t.oc,
      tPin: t.t_pin,
      note: t.note || null,
    };
  }
  const OC_PINS = {};
  for (const n of Object.keys(INFO)) OC_PINS[n] = INFO[n].pins;

  function timerInfo(n) {
    n = Number(n);
    if (!INFO[n]) throw new Error(`Timer ${n} findes ikke (0–5).`);
    return INFO[n];
  }

  // Bit names, index = bit number (0..7). null = unused bit.
  function bitNamesA(n) {
    const t = timerInfo(n);
    return t.bits === 8
      ? [`WGM${n}0`, `WGM${n}1`, null, null, `COM${n}B0`, `COM${n}B1`, `COM${n}A0`, `COM${n}A1`]
      : [`WGM${n}0`, `WGM${n}1`, `COM${n}C0`, `COM${n}C1`, `COM${n}B0`, `COM${n}B1`, `COM${n}A0`, `COM${n}A1`];
  }
  function bitNamesB(n) {
    const t = timerInfo(n);
    return t.bits === 8
      ? [`CS${n}0`, `CS${n}1`, `CS${n}2`, `WGM${n}2`, null, null, `FOC${n}B`, `FOC${n}A`]
      : [`CS${n}0`, `CS${n}1`, `CS${n}2`, `WGM${n}2`, `WGM${n}3`, null, `ICES${n}`, `ICNC${n}`];
  }

  function wgmFromRegs(bits, a, b) {
    return bits === 8 ? (a & 3) | (((b >> 3) & 1) << 2) : (a & 3) | (((b >> 3) & 3) << 2);
  }

  const COM_SHIFT = { A: 6, B: 4, C: 2 };
  const COM_KEY = ['00', '01', '10', '11'];

  // COM = 01 in PWM toggles OCnA only in these modes (JSON com tables / datasheet).
  function pwmToggles(kind, mode, bits, channel) {
    if (channel !== 'A') return false;
    if (bits === 8) return mode === 5 || mode === 7; // WGM2 = 1
    return kind === 'fast' ? mode === 14 || mode === 15 : mode === 9 || mode === 11;
  }

  // Meaning of a COM setting. Texts come from the JSON com tables, with "OCn" replaced by the real pin name.
  function comMeaning(kind, com, channel, mode, bits, n) {
    const tn = n != null ? n : 'n';
    const oc = `OC${tn}${channel}`;
    const fill = (s) => s.replace(/OCn([ABC])/g, `OC${tn}$1`).replace(/OCn\b/g, oc);
    const table = kind === 'fast' ? J.com.fast_pwm : kind === 'phase' ? J.com.phase_correct : J.com.non_pwm;
    const text = fill(table[COM_KEY[com]]);
    if (com === 0) return { text, pwm: false };
    if (kind === 'normal' || kind === 'ctc') return { text, toggle: com === 1, pwm: false };
    if (com === 1) {
      return pwmToggles(kind, mode, bits, channel)
        ? { text: `Toggle ${oc} ved compare match (COM = 01 i mode ${mode})`, toggle: true, pwm: false }
        : { text: `Frakoblet. ${text}`, pwm: false };
    }
    const inverting = com === 3;
    if (kind === 'fast') return { text, pwm: true, inverting };
    return { text: `${text} (${inverting ? 'inverterende' : 'ikke-inverterende'})`, pwm: true, inverting };
  }

  const api = { TABLES: J, OC_PINS, MODES8, MODES16, KIND_LABEL, COM_SHIFT, timerInfo, bitNamesA, bitNamesB, wgmFromRegs, comMeaning, pwmToggles };
  if (isNode) module.exports = api;
  else (g.MSYS = g.MSYS || {}).timers = api;
})(this);
