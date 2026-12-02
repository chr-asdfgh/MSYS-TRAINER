// Assembly delay-loop cycle counter (notes L05-06 §5–§6).
// A loop that runs n passes with W cycles of work per pass plus a branch costs
//   (n − 1) · (W + branchTaken) + (W + branchNotTaken)
// For an outer loop, W = pre + (cost of the inner loop) + post.
// A counter that starts at 0 runs 256 passes (DEC 0 → 255).
(function (g) {
  'use strict';
  const F = typeof module !== 'undefined' && module.exports ? require('./format.js') : g.MSYS.format;

  const LEVEL_NAMES = ['Indre løkke', 'Midterste løkke', 'Ydre løkke'];

  function isCount(x) {
    return Number.isInteger(x) && x >= 0 && x <= 255;
  }
  function isCycles(x) {
    return Number.isInteger(x) && x >= 0;
  }

  function countCycles(p) {
    const err = F.requirePositive(p.fcpu, 'f_cpu');
    if (err) return F.fail(err);
    const loops = p.loops || [];
    if (loops.length === 0) return F.fail('Angiv mindst én løkke.');
    if (loops.length > 3) return F.fail('Højst tre indlejrede løkker.');
    const bT = p.branchTaken != null ? p.branchTaken : 2;
    const bN = p.branchNotTaken != null ? p.branchNotTaken : 1;
    const setup = p.setup || 0;
    const tail = p.tail || 0;
    if (![bT, bN, setup, tail].every(isCycles)) return F.fail('Cyklustal skal være hele tal ≥ 0.');

    const r = F.result();
    const names = loops.length === 1 ? ['Løkke'] : loops.length === 2 ? ['Indre løkke', 'Ydre løkke'] : LEVEL_NAMES;
    r.steps.push(`Branch: ${bT} cyklusser når hoppet tages, ${bN} sidste gang (hoppet tages ikke).`);

    let inner = 0;
    const levels = [];
    for (let i = 0; i < loops.length; i++) {
      const L = loops[i];
      const name = names[i];
      if (!isCount(L.count)) return F.fail(`${name}: tællerværdi (LDI) skal være 0–255.`);
      const n = L.count === 0 ? 256 : L.count;
      const pre = L.pre || 0;
      const post = L.post || 0;
      const body = L.body || 0;
      if (![pre, post, body].every(isCycles)) return F.fail(`${name}: cyklustal skal være hele tal ≥ 0.`);
      const W = i === 0 ? body : pre + inner + post;
      const cost = (n - 1) * (W + bT) + (W + bN);
      if (L.count === 0) r.steps.push(`${name}: tælleren starter på 0, så den kører 256 gange (0 → 255 → … → 0).`);
      const wText = i === 0 ? `${W}` : `${pre} + ${F.num(inner)} + ${post} = ${F.num(W)}`;
      r.steps.push(`${name}: arbejde pr. gennemløb W = ${wText} cyklusser`);
      r.steps.push(`${name}: (${n} − 1) · (${F.num(W)} + ${bT}) + (${F.num(W)} + ${bN}) = ${F.num(cost)} cyklusser`);
      levels.push({ name, n, W, cost });
      inner = cost;
    }
    const total = setup + inner + tail;
    r.steps.push(`Total = før løkkerne + løkker + efter = ${setup} + ${F.num(inner)} + ${tail} = ${F.num(total)} cyklusser`);
    const time = total / p.fcpu;
    r.steps.push(`Tid = cyklusser / f_cpu = ${F.num(total)} / ${F.num(p.fcpu)}${F.NBSP}Hz = ${F.si(time, 's')}`);
    r.values = { total, time, levels };
    return r;
  }

  const api = { countCycles };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (g.MSYS = g.MSYS || {}).cycles = api;
})(this);
