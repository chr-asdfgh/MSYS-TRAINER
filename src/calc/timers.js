// ATmega2560 timer tables: widths, prescalers, WGM modes, COM meanings, register bit names, OC pins.
// Sources: notes L13 §2–3, L14 §3–4, L15 §3–4 (mode tables match the datasheet).
(function (g) {
  'use strict';

  const STD_CS = [null, 1, 8, 64, 256, 1024, 'ext-fall', 'ext-rise'];
  const T2_CS = [null, 1, 8, 32, 64, 128, 256, 1024];

  const OC_PINS = {
    0: { A: 'PB7', B: 'PG5' },
    1: { A: 'PB5', B: 'PB6', C: 'PB7' },
    2: { A: 'PB4', B: 'PH6' },
    3: { A: 'PE3', B: 'PE4', C: 'PE5' },
    4: { A: 'PH3', B: 'PH4', C: 'PH5' },
    5: { A: 'PL3', B: 'PL4', C: 'PL5' },
  };

  // kind: normal | ctc | fast | phase | reserved. top: a number or 'OCRA' / 'ICR'.
  const MODES8 = [
    { mode: 0, kind: 'normal', name: 'Normal', top: 0xff },
    { mode: 1, kind: 'phase', name: 'PWM, Phase Correct', top: 0xff },
    { mode: 2, kind: 'ctc', name: 'CTC', top: 'OCRA' },
    { mode: 3, kind: 'fast', name: 'Fast PWM', top: 0xff },
    { mode: 4, kind: 'reserved', name: 'Reserveret', top: null },
    { mode: 5, kind: 'phase', name: 'PWM, Phase Correct', top: 'OCRA' },
    { mode: 6, kind: 'reserved', name: 'Reserveret', top: null },
    { mode: 7, kind: 'fast', name: 'Fast PWM', top: 'OCRA' },
  ];

  const MODES16 = [
    { mode: 0, kind: 'normal', name: 'Normal', top: 0xffff },
    { mode: 1, kind: 'phase', name: 'PWM, Phase Correct, 8 bit', top: 0x00ff },
    { mode: 2, kind: 'phase', name: 'PWM, Phase Correct, 9 bit', top: 0x01ff },
    { mode: 3, kind: 'phase', name: 'PWM, Phase Correct, 10 bit', top: 0x03ff },
    { mode: 4, kind: 'ctc', name: 'CTC', top: 'OCRA' },
    { mode: 5, kind: 'fast', name: 'Fast PWM, 8 bit', top: 0x00ff },
    { mode: 6, kind: 'fast', name: 'Fast PWM, 9 bit', top: 0x01ff },
    { mode: 7, kind: 'fast', name: 'Fast PWM, 10 bit', top: 0x03ff },
    { mode: 8, kind: 'phase', name: 'PWM, Phase and Frequency Correct', top: 'ICR' },
    { mode: 9, kind: 'phase', name: 'PWM, Phase and Frequency Correct', top: 'OCRA' },
    { mode: 10, kind: 'phase', name: 'PWM, Phase Correct', top: 'ICR' },
    { mode: 11, kind: 'phase', name: 'PWM, Phase Correct', top: 'OCRA' },
    { mode: 12, kind: 'ctc', name: 'CTC', top: 'ICR' },
    { mode: 13, kind: 'reserved', name: 'Reserveret', top: null },
    { mode: 14, kind: 'fast', name: 'Fast PWM', top: 'ICR' },
    { mode: 15, kind: 'fast', name: 'Fast PWM', top: 'OCRA' },
  ];

  const KIND_LABEL = {
    normal: 'Normal mode',
    ctc: 'CTC mode',
    fast: 'Fast PWM',
    phase: 'Phase Correct PWM',
    reserved: 'Reserveret',
  };

  function timerInfo(n) {
    n = Number(n);
    if (![0, 1, 2, 3, 4, 5].includes(n)) throw new Error(`Timer ${n} findes ikke (0–5).`);
    const bits = n === 0 || n === 2 ? 8 : 16;
    return {
      n,
      bits,
      max: bits === 8 ? 255 : 65535,
      prescalers: n === 2 ? [1, 8, 32, 64, 128, 256, 1024] : [1, 8, 64, 256, 1024],
      cs: n === 2 ? T2_CS : STD_CS,
      channels: bits === 8 ? ['A', 'B'] : ['A', 'B', 'C'],
      modes: bits === 8 ? MODES8 : MODES16,
      pins: OC_PINS[n],
    };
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

  // Text for a COM setting in the given mode (L14 §3 and L15 §4; toggle rules from the datasheet).
  function comMeaning(kind, com, channel, mode, bits, n) {
    const oc = `OC${n != null ? n : 'n'}${channel}`;
    if (com === 0) return { text: `Frakoblet: ${oc}-benet er en normal port`, pwm: false };
    if (kind === 'normal' || kind === 'ctc') {
      return [null,
        { text: 'Toggle på compare match', toggle: true },
        { text: 'Clear på compare match', pwm: false },
        { text: 'Set på compare match', pwm: false }][com];
    }
    if (com === 1) {
      let toggles;
      if (bits === 8) toggles = channel === 'A' && (mode === 5 || mode === 7);
      else toggles = channel === 'A' && (kind === 'fast' ? mode === 14 || mode === 15 : mode >= 8 && mode <= 11);
      return toggles
        ? { text: `Toggle ${oc} på compare match (kun fordi WGM-topbit = 1)`, toggle: true }
        : { text: 'Frakoblet (01 giver kun toggle på kanal A når WGMn2/WGMn3 = 1)', pwm: false };
    }
    if (kind === 'fast') {
      return com === 2
        ? { text: 'Non-inverting: clear på match, set ved BOTTOM', pwm: true, inverting: false }
        : { text: 'Inverting: set på match, clear ved BOTTOM', pwm: true, inverting: true };
    }
    return com === 2
      ? { text: 'Non-inverting: clear på match ved optælling, set ved nedtælling', pwm: true, inverting: false }
      : { text: 'Inverting: set på match ved optælling, clear ved nedtælling', pwm: true, inverting: true };
  }

  const api = { STD_CS, T2_CS, OC_PINS, MODES8, MODES16, KIND_LABEL, COM_SHIFT, timerInfo, bitNamesA, bitNamesB, wgmFromRegs, comMeaning };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (g.MSYS = g.MSYS || {}).timers = api;
})(this);
