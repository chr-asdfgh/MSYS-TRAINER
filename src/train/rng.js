// Seeded random numbers, so a generated exercise can be shown again exactly (from its seed).
(function (g) {
  'use strict';

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeRng(seed) {
    const next = mulberry32(seed >>> 0);
    const int = (a, b) => a + Math.floor(next() * (b - a + 1));
    return {
      next,
      int,
      pick: (arr) => arr[Math.floor(next() * arr.length)],
      chance: (p) => next() < p,
      shuffle(arr) {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) {
          const j = Math.floor(next() * (i + 1));
          [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
      },
    };
  }

  function newSeed() {
    return Math.floor(Math.random() * 2147483647) + 1;
  }

  const api = { makeRng, newSeed };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (g.TRAIN = g.TRAIN || {}).rng = api;
})(this);
