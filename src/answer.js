// Answer comparison for fill exercises (shared by the app and the tests).
(function (g) {
  'use strict';

  // Whitespace is removed entirely and case is ignored, so "65536 - 62500"
  // matches "65536-62500" and "0xf4" matches "0xF4".
  function normalizeAnswer(s) {
    return String(s).replace(/\s+/g, '').toLowerCase();
  }

  function isAccepted(input, accept) {
    const n = normalizeAnswer(input);
    if (n === '') return false;
    return accept.some((a) => normalizeAnswer(a) === n);
  }

  const api = { normalizeAnswer, isAccepted };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (g.MSYS = g.MSYS || {}).answer = api;
})(this);
